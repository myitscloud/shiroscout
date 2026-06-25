// src/features/vault/types.ts
// TypeScript types for the Credential Vault system.

export type VaultStatus = "uninitialized" | "locked" | "unlocked";

export interface VaultStatusResponse {
  secretCount: number;
  secretKeys: string[];
  status: VaultStatus;
}

export type PasswordStrength =
  | "empty"
  | "weak"
  | "fair"
  | "strong"
  | "very-strong";

export interface PasswordStrengthResult {
  color: string;
  label: string;
  level: PasswordStrength;
  score: number;
}

export interface VaultContextValue {
  /** True while a vault operation is in progress (setup, unlock, etc.) */
  busy: boolean;
  /** Change the master password. */
  changePassword: (oldPassword: string, newPassword: string) => Promise<void>;
  /** Error message from the last failed operation */
  error: string | null;
  /** Shorthand: vaultStatus === "locked" */
  isLocked: boolean;
  /** Shorthand: vaultStatus === "uninitialized" */
  isUninitialized: boolean;
  /** Shorthand: vaultStatus === "unlocked" */
  isUnlocked: boolean;
  /** True while vault_status() is being called on mount */
  loading: boolean;
  /** Lock the vault. Wipes secrets from memory. */
  lock: () => Promise<void>;
  /** Reset the vault. All secrets lost. */
  reset: () => Promise<void>;
  /** Number of encrypted secrets */
  secretCount: number;
  /** List of available secret keys when unlocked */
  secretKeys: string[];
  /** Set up the vault for the first time. Returns available secret keys. */
  setup: (masterPassword: string) => Promise<string[]>;
  /** Unlock the vault. Returns available secret keys. */
  unlock: (masterPassword: string) => Promise<string[]>;
  /** Current vault status */
  vaultStatus: VaultStatus;
}

/** Evaluate password strength. Returns level, score 0-100, label, and color. */
export function evaluatePasswordStrength(
  password: string
): PasswordStrengthResult {
  if (!password) {
    return { level: "empty", score: 0, label: "", color: "#666" };
  }

  let score = 0;
  if (password.length >= 8) {
    score += 15;
  }
  if (password.length >= 12) {
    score += 10;
  }
  if (password.length >= 16) {
    score += 10;
  }
  if (/[a-z]/.test(password)) {
    score += 10;
  }
  if (/[A-Z]/.test(password)) {
    score += 15;
  }
  if (/[0-9]/.test(password)) {
    score += 15;
  }
  if (/[^a-zA-Z0-9]/.test(password)) {
    score += 15;
  }
  if (password.length >= 20) {
    score += 10;
  }

  // Deduplicate score to cap at 100
  score = Math.min(score, 100);

  if (score < 25) {
    return { level: "weak", score, label: "Weak", color: "#e74c3c" };
  }
  if (score < 50) {
    return { level: "fair", score, label: "Fair", color: "#e67e22" };
  }
  if (score < 75) {
    return { level: "strong", score, label: "Strong", color: "#27ae60" };
  }
  return {
    level: "very-strong",
    score,
    label: "Very Strong",
    color: "#1abc9c",
  };
}
