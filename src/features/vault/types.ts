// src/features/vault/types.ts
// TypeScript types for the Credential Vault system.

export type VaultStatus = "uninitialized" | "locked" | "unlocked";

export interface VaultStatusResponse {
  status: VaultStatus;
  secretKeys: string[];
  secretCount: number;
}

export type PasswordStrength =
  | "empty"
  | "weak"
  | "fair"
  | "strong"
  | "very-strong";

export interface PasswordStrengthResult {
  level: PasswordStrength;
  score: number;
  label: string;
  color: string;
}

export interface VaultContextValue {
  /** Current vault status */
  vaultStatus: VaultStatus;
  /** True while vault_status() is being called on mount */
  loading: boolean;
  /** True while a vault operation is in progress (setup, unlock, etc.) */
  busy: boolean;
  /** Error message from the last failed operation */
  error: string | null;
  /** Shorthand: vaultStatus === "uninitialized" */
  isUninitialized: boolean;
  /** Shorthand: vaultStatus === "locked" */
  isLocked: boolean;
  /** Shorthand: vaultStatus === "unlocked" */
  isUnlocked: boolean;
  /** List of available secret keys when unlocked */
  secretKeys: string[];
  /** Number of encrypted secrets */
  secretCount: number;
  /** Set up the vault for the first time. Returns available secret keys. */
  setup: (masterPassword: string) => Promise<string[]>;
  /** Unlock the vault. Returns available secret keys. */
  unlock: (masterPassword: string) => Promise<string[]>;
  /** Lock the vault. Wipes secrets from memory. */
  lock: () => Promise<void>;
  /** Change the master password. */
  changePassword: (oldPassword: string, newPassword: string) => Promise<void>;
  /** Reset the vault. All secrets lost. */
  reset: () => Promise<void>;
}

/** Evaluate password strength. Returns level, score 0-100, label, and color. */
export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  if (!password) {
    return { level: "empty", score: 0, label: "", color: "#666" };
  }

  let score = 0;
  if (password.length >= 8) score += 15;
  if (password.length >= 12) score += 10;
  if (password.length >= 16) score += 10;
  if (/[a-z]/.test(password)) score += 10;
  if (/[A-Z]/.test(password)) score += 15;
  if (/[0-9]/.test(password)) score += 15;
  if (/[^a-zA-Z0-9]/.test(password)) score += 15;
  if (password.length >= 20) score += 10;

  // Deduplicate score to cap at 100
  score = Math.min(score, 100);

  if (score < 25) return { level: "weak", score, label: "Weak", color: "#e74c3c" };
  if (score < 50) return { level: "fair", score, label: "Fair", color: "#e67e22" };
  if (score < 75) return { level: "strong", score, label: "Strong", color: "#27ae60" };
  return { level: "very-strong", score, label: "Very Strong", color: "#1abc9c" };
}