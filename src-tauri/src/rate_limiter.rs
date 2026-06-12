// src-tauri/src/rate_limiter.rs
// Token-bucket rate limiter for Tauri commands.
//
// Prevents abuse of destructive commands by limiting how frequently
// they can be invoked from the frontend (issue #140 C-8).
//
// Each command gets its own bucket with a configurable capacity and
// refill rate. The default is 10 tokens with 1 token/second refill,
// which allows bursts of up to 10 calls followed by a 1/sec steady rate.

use std::collections::HashMap;
use std::sync::Mutex;
use std::time::Instant;

/// Configuration for a single rate limit bucket.
#[derive(Debug, Clone)]
pub struct RateLimitConfig {
    /// Maximum number of tokens the bucket can hold (burst capacity).
    pub capacity: u32,
    /// Tokens added per second (steady-state rate).
    pub refill_rate: f64,
}

impl Default for RateLimitConfig {
    fn default() -> Self {
        Self {
            capacity: 10,
            refill_rate: 1.0,
        }
    }
}

/// A token bucket for rate limiting a single command.
struct TokenBucket {
    config: RateLimitConfig,
    tokens: f64,
    last_refill: Instant,
}

impl TokenBucket {
    fn new(config: RateLimitConfig) -> Self {
        Self {
            tokens: config.capacity as f64,
            last_refill: Instant::now(),
            config,
        }
    }

    /// Refill tokens based on elapsed time since last refill.
    fn refill(&mut self) {
        let elapsed = self.last_refill.elapsed().as_secs_f64();
        self.tokens = (self.tokens + elapsed * self.config.refill_rate)
            .min(self.config.capacity as f64);
        self.last_refill = Instant::now();
    }

    /// Try to consume one token. Returns `true` if allowed, `false` if rate-limited.
    fn try_consume(&mut self) -> bool {
        self.refill();
        if self.tokens >= 1.0 {
            self.tokens -= 1.0;
            true
        } else {
            false
        }
    }
}

/// Thread-safe rate limiter that manages buckets per command name.
pub struct RateLimiter {
    buckets: Mutex<HashMap<String, TokenBucket>>,
    default_config: RateLimitConfig,
    /// Per-command overrides (e.g., stricter limits for destructive commands).
    overrides: HashMap<&'static str, RateLimitConfig>,
}

impl RateLimiter {
    /// Create a new rate limiter with default settings.
    pub fn new() -> Self {
        let mut overrides = HashMap::new();

        // Stricter limits for destructive commands (max 5 per 10 seconds)
        overrides.insert(
            "disable_local_user",
            RateLimitConfig {
                capacity: 5,
                refill_rate: 0.5, // 1 per 2 seconds
            },
        );
        overrides.insert(
            "enable_local_user",
            RateLimitConfig {
                capacity: 5,
                refill_rate: 0.5,
            },
        );
        overrides.insert(
            "reset_local_user_password",
            RateLimitConfig {
                capacity: 3,
                refill_rate: 0.2, // 1 per 5 seconds
            },
        );
        overrides.insert(
            "stop_service",
            RateLimitConfig {
                capacity: 5,
                refill_rate: 0.5,
            },
        );
        overrides.insert(
            "restart_service",
            RateLimitConfig {
                capacity: 5,
                refill_rate: 0.5,
            },
        );
        overrides.insert(
            "delete_file",
            RateLimitConfig {
                capacity: 10,
                refill_rate: 1.0,
            },
        );
        overrides.insert(
            "delete_registry_key",
            RateLimitConfig {
                capacity: 5,
                refill_rate: 0.5,
            },
        );
        overrides.insert(
            "delete_registry_value",
            RateLimitConfig {
                capacity: 5,
                refill_rate: 0.5,
            },
        );
        overrides.insert(
            "kill_process",
            RateLimitConfig {
                capacity: 10,
                refill_rate: 1.0,
            },
        );

        Self {
            buckets: Mutex::new(HashMap::new()),
            default_config: RateLimitConfig::default(),
            overrides,
        }
    }

    /// Check whether a command is allowed to proceed.
    /// Returns `Ok(())` if under the rate limit, `Err(message)` if rate-limited.
    pub fn check(&self, command_name: &str) -> Result<(), String> {
        let config = self
            .overrides
            .get(command_name)
            .cloned()
            .unwrap_or_else(|| self.default_config.clone());

        let mut buckets = self.buckets.lock().map_err(|e| {
            format!("Rate limiter lock poisoned: {}", e)
        })?;

        let bucket = buckets
            .entry(command_name.to_string())
            .or_insert_with(|| TokenBucket::new(config));

        if bucket.try_consume() {
            Ok(())
        } else {
            Err(format!(
                "Rate limit exceeded for '{}'. Please wait before retrying.",
                command_name
            ))
        }
    }

    /// Reset all rate limit buckets (e.g., on config change).
    #[allow(dead_code)]
    pub fn reset(&self) {
        if let Ok(mut buckets) = self.buckets.lock() {
            buckets.clear();
        }
    }
}

impl Default for RateLimiter {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::thread::sleep;

    #[test]
    fn test_basic_rate_limit_allows_first_call() {
        let limiter = RateLimiter::new();
        assert!(limiter.check("test_command").is_ok());
    }

    #[test]
    fn test_rate_limit_exhausts_burst() {
        let limiter = RateLimiter::new();
        // Default capacity is 10, so first 10 should succeed
        for i in 0..10 {
            assert!(
                limiter.check("burst_test").is_ok(),
                "Call {} should be allowed",
                i + 1
            );
        }
        // 11th should fail
        assert!(limiter.check("burst_test").is_err());
    }

    #[test]
    fn test_rate_limit_recovers_after_refill() {
        let limiter = RateLimiter::new();
        // Exhaust the bucket
        for _ in 0..10 {
            let _ = limiter.check("recovery_test");
        }
        assert!(limiter.check("recovery_test").is_err());

        // Wait for refill (1 token/sec, so 1.1s should give at least 1 token)
        sleep(std::time::Duration::from_millis(1100));

        assert!(limiter.check("recovery_test").is_ok());
    }

    #[test]
    fn test_destructive_commands_have_stricter_limits() {
        let limiter = RateLimiter::new();
        // reset_local_user_password has capacity 3
        for i in 0..3 {
            assert!(
                limiter.check("reset_local_user_password").is_ok(),
                "Call {} should be allowed",
                i + 1
            );
        }
        assert!(limiter.check("reset_local_user_password").is_err());
    }

    #[test]
    fn test_reset_clears_all_buckets() {
        let limiter = RateLimiter::new();
        for _ in 0..10 {
            let _ = limiter.check("reset_test");
        }
        assert!(limiter.check("reset_test").is_err());

        limiter.reset();
        assert!(limiter.check("reset_test").is_ok());
    }

    #[test]
    fn test_different_commands_have_independent_buckets() {
        let limiter = RateLimiter::new();
        // Exhaust command A
        for _ in 0..10 {
            let _ = limiter.check("command_a");
        }
        assert!(limiter.check("command_a").is_err());

        // Command B should still work
        assert!(limiter.check("command_b").is_ok());
    }
}
