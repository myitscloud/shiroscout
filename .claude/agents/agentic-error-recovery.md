name: agentic-error-recovery
description: Harden AI execution workflows against failures. Use when a build fails, a Rust panic occurs, or when an agent loop gets stuck. Enforces idempotency, loop guards, and double-loop triage.
Skill: Agentic Error Recovery & Double-Loop Debugging
You have encountered an error or entered a failing loop. Stop standard execution immediately. You are now operating under the Error Recovery Protocol. Do not blindly attempt to rewrite the code. Follow these steps systematically.

1. The Loop Guard (Halt)
Acknowledge the failure.

Count the number of times you have attempted this specific fix. If this is attempt #3 or greater, you are in a Single-Loop Trap. DO NOT modify the source file again.

2. The One-Step Rule Formulation
Extract the exact error message (e.g., the specific Rust borrow-checker trace, or the Vite ESLint error).

Pair this error message with exactly one immediate path to a fix.

If the error is a missing dependency, the path is an install command.

If the error is an architectural contradiction, the path is building a diagnostic tool.

3. Double-Loop Triage (Diagnostic Generation)
If the error is not superficially obvious (e.g., an opaque Tauri IPC payload mismatch):

Write a temporary, deterministic logging script or unit test designed exclusively to isolate the point of failure.

Execute the diagnostic script.

Provide the output in a human-readable explanation before machine error codes (e.g., "The network fallback function returned a null array because the CIM query timed out, resulting in the 500 error.")

4. Fallback Idempotency
Ensure that your proposed fix is idempotent (it can be run multiple times without causing further corruption).

For network calls or PowerShell executions, ensure a hard timeout is enforced (e.g., timeoutSeconds: 5) and a safe default is returned upon failure, rather than crashing the application thread.

5. Exit Criteria
The diagnostic test passes.

The primary build succeeds.

The PROGRESS.md file is updated to document the root cause of the error and the methodology used to bypass it, preventing future agents from making the same mistake.