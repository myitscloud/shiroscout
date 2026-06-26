---
name: agentic-error-recovery
description: Harden AI execution workflows against failures. Invoke when a build fails, a Rust panic or borrow-checker error occurs, a Tauri IPC payload mismatch appears, or an agent gets stuck repeating the same fix. Enforces loop guards, the one-step rule, double-loop diagnostic triage, and idempotent fallbacks.
---

# Skill: Agentic Error Recovery & Double-Loop Debugging

You have encountered an error or entered a failing loop. **Stop standard execution immediately.** You are now operating under the Error Recovery Protocol. Do not blindly rewrite the code. Work through these steps in order.

## 1. The Loop Guard (Halt)

- Acknowledge the failure explicitly.
- Count how many times you have attempted *this specific fix*. **If this is attempt #3 or greater, you are in a single-loop trap — do NOT modify the source file again.** Switch to diagnosis (Step 3) or escalate to the lead with what you've learned.

## 2. The One-Step Rule

- Extract the *exact* error message — the specific Rust borrow-checker trace, the Vite/ESLint error, the serde `missing field` / `unknown field` message, or the Tauri IPC deserialization error.
- Pair that error with exactly **one** immediate path to a fix:
  - Missing dependency → a single install / `Cargo.toml` edit.
  - Type or serde mismatch → align the one struct/interface that disagrees (remember DTOs are `camelCase` via `rename_all`; LLM-facing structs use `deny_unknown_fields`).
  - Architectural contradiction → build a diagnostic tool (Step 3) rather than guessing.

## 3. Double-Loop Triage (Diagnostic Generation)

If the error is not superficially obvious (e.g., an opaque Tauri IPC payload mismatch or a PowerShell bridge returning unexpected JSON shape):

1. Write a **temporary, deterministic** logging script or unit test whose only job is to isolate the point of failure (e.g., a serde round-trip test on the exact payload, or a PS snippet that prints the raw JSON before Rust deserializes it).
2. Execute the diagnostic.
3. Report the finding in **plain language before the machine codes** — e.g.: "The network fallback returned a null array because the CIM query timed out, so Rust got `null` where it expected `[]`, producing the 500." Then show the raw error.

## 4. Fallback Idempotency

- Ensure your proposed fix is **idempotent** — running it twice must not corrupt state or double-apply a change.
- For any network call, remote-control action, or PowerShell execution, enforce a **hard timeout** (e.g., `timeoutSeconds: 5`) and return a **safe default** on failure (empty array, `Result::Err(String)`), never a panic that takes down the Tauri app thread.
- This mirrors the backend contract: PowerShell uses `-ErrorAction SilentlyContinue` / `try-catch`, and every `#[tauri::command]` returns `Result<T, String>`.

## 5. Exit Criteria

You may leave the recovery protocol only when **all** of these hold:

1. The diagnostic test passes.
2. The primary build succeeds (`cargo check` and `npm run check` clean).
3. **`PROGRESS.md` (repo root) is updated** with the root cause and the methodology used to bypass it — so a future agent does not repeat the same mistake. If the fix changed an architectural assumption, also note it where decisions are tracked.

Then delete any temporary diagnostic scripts you created, and hand the result back to the lead.
