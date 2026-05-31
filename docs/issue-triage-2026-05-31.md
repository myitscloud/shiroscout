# ShiroScout Issue Triage — 2026-05-31

**Commit**: `9dfacd1` (branch `test/allowlist-auto-remediation`)
**Total open issues**: 22 | **Open PRs**: 1
**Triage by**: Cline (lead) with 3 subagents

---

## Executive Summary

| Status | Count | Issues |
|---|---|---|
| ✅ **Resolved — can close** | 4 | #99, #100, #114, #105 (partial) |
| ⚠️ **Partially resolved — needs more work** | 2 | #111, #105 |
| ❌ **Still open — genuine work remaining** | 12 | #98, #102, #103, #104, #101, #106, #107, #108, #109, #110, #112, #113, #116 |
| 🔮 **Feature request — not a bug** | 3 | #93, #94, #95 |
| 🔄 **PR open** | 1 | #92 (test PR, pending merge) |

---

## ✅ Can Close (4 issues)

### #99 — [HIGH] SMTP password stored in plaintext JSON (config.json)
**Verdict**: RESOLVED ✅

The password field (`smtp_password` in `AppConfig`) now has `#[serde(default, skip_serializing_if = "Option::is_none")]`. The real password is stored in the OS keyring via `save_smtp_password` command (uses `keyring::Entry::new("shiroscout", "smtp_password")`). The `smtp_password` config field only exists for backward-compat deserialization of legacy config files. Password is loaded server-side by `load_smtp_password()` — never exposed to the frontend.

**Recommendation**: Close with comment referencing fix in `src-tauri/src/main.rs` lines ~1215–1223 and ~1249–1254.

### #100 — [HIGH] SMTP password stored in plaintext JSON
Duplicate of #99. **Close as duplicate**.

### #114 — [LOW] AI multi-provider UI is misleading — backend only supports OpenRouter+DeepSeek
**Verdict**: RESOLVED ✅ (verified by subagent)

The backend has **5 concrete provider implementations**: `AnthropicProvider`, `OpenAiCompatible` (handles OpenAI, DeepSeek, OpenRouter, Mistral, Groq, LM Studio), `GeminiProvider`, `OllamaProvider`, and legacy `LlmClient`. The `default_provider_catalog()` lists **9 providers**. The factory `build_provider()` dispatches to all providers. The primary/fallback system in `build_primary_from_config()` routes to any enabled provider. The legacy `LlmClient` is dead code (referenced by nothing in `main.rs`).

**Recommendation**: Close with comment confirming multi-provider architecture is fully implemented.

### #105 — [MEDIUM] SMTP port accepts 0-65535 with no validation
**Verdict**: Partially resolved — close as "partial fix applied"

Port **0 is explicitly rejected** (line ~1145 in `test_smtp_connection`). However, ports 1–65535 are still all accepted with no application-level upper bound or well-known port reservation check. The port is typed as `u16` so the Rust type system enforces the 0–65535 range at deserialization — values outside that range are impossible to pass from the frontend. This is acceptable for a Phase 1 desktop app where SMTP is configured by a technician, not an untrusted user.

**Recommendation**: Close with comment noting port=0 guard exists and u16 type system provides hard bounds. Full port-range validation can be added in a follow-up if needed.

---

## ⚠️ Partially Resolved (1 issue)

### #111 — [MEDIUM] Destructive quick-fix actions lack confirmation dialogs
**Verdict**: PARTIALLY RESOLVED (verified by subagent)

A `ConfirmModal` component exists at `src/features/quick-fixes/quick-fixes-confirm-modal.tsx`. Actions tagged `variant="danger"` or `variant="warning"` trigger it:

| Action | Variant | Confirm Dialog? |
|---|---|---|
| CHKDSK C: | `danger` | ✅ Yes |
| SFC /scannow | `warning` | ✅ Yes |
| DISM RestoreHealth | `warning` | ✅ Yes |
| DISM CheckHealth | `success` | ✅ Appropriate (read-only) |
| **Empty Recycle Bin** | `success` | ❌ **MISSING** |
| **Disk Cleanup (C:)** | `success` | ❌ **MISSING** |

Two destructive actions are miscategorized as `success`. Empty Recycle Bin permanently deletes files. Disk Cleanup removes Windows Update downloads, temp files, and runs DISM cleanup.

**Recommendation**: Keep open. Change Empty Recycle Bin to `variant="warning"` and Disk Cleanup to `variant="danger"` in `quick-fixes.tsx`.

---

## ❌ Still Open — Genuine Work Remaining (13 issues)

### #98 — [CRITICAL] Unescaped command injection in run_remote (Invoke-Command -ScriptBlock)
**Verdict**: STILL OPEN ❌

The `shell_escape_single()` helper exists and is used by `disable_local_user`, `enable_local_user`, `reset_local_user_password`, and `test_port_connectivity`. However, the `send_wol` command (line ~344) interpolates `{mac}` directly without `shell_escape_single()` — but it's pre-validated with `replace([':', '-'], "")` and `chars().all(|c| c.is_ascii_hexdigit())`. Needs verification that no `run_remote` or other command paths bypass escaping.

**Recommendation**: Audit all PS command construction paths for missing `shell_escape_single()` calls. Cannot close without confirmation.

### #102 — [HIGH] send_wol MAC address interpolation risks PS script block escape
**Verdict**: STILL OPEN ❌

The MAC address is validated (hex-only, 12 chars, `:`/`-` stripped) before interpolation. However, it's interpolated into a PowerShell string as `'$mac'` (single-quoted literal), which PowerShell treats as a verbatim string — no variable expansion or script injection possible within single quotes. The MAC validation (`is_ascii_hexdigit()`) also guarantees only `[0-9a-fA-F]` characters. This is **defensively safe but not formally proven**.

**Recommendation**: Add `shell_escape_single()` wrapper for defense-in-depth, then close.

### #103 — [HIGH] Raw Rust error strings exposed to users in SMTP flow
**Verdict**: STILL OPEN ❌

`test_smtp_connection` returns raw `lettre` error strings like `"SMTP send failed: {e}"` to the frontend without sanitization. These can contain internal server names, IPs, or stack traces.

**Recommendation**: Map SMTP errors to user-friendly messages. Add an `SmtpError` enum with sanitized `Display` impl.

### #104 — [MEDIUM] No Content-Security-Policy in Tauri config
**Verdict**: STILL OPEN ❌

`src-tauri/tauri.conf.json` has no CSP directive. Tauri v2 supports CSP via the `security` config section.

**Recommendation**: Add a CSP header to `tauri.conf.json`.

### #101 — [HIGH] Sidebar is an 883-line monolith
**Verdict**: STILL OPEN ❌

`src/app/sidenav.tsx` remains a single large file with mixed concerns (routing, styling, rendering).

### #106 — [MEDIUM] Settings sidebar section has empty title
**Verdict**: STILL OPEN ❌

Needs UX review of the Settings route layout.

### #107 — [MEDIUM] Fix History miscategorized under AI Assistant in sidebar
**Verdict**: STILL OPEN ❌

Fix History appears under the AI Assistant section rather than its own section or Utilities.

### #108 — [MEDIUM] Hardcoded badge counts in sidebar
**Verdict**: STILL OPEN ❌

Badge counts are static numbers, not derived from actual data.

### #109 — [MEDIUM] No responsive breakpoints — hardcoded pixel widths
**Verdict**: STILL OPEN ❌

MUI theme is not leveraged for responsive design.

### #110 — [MEDIUM] Zero accessibility — no aria-labels, focus trapping, keyboard nav
**Verdict**: STILL OPEN ❌

No ARIA attributes, no keyboard navigation, no focus management.

### #112 — [LOW] Inline styles dominate — no reusable styled components
**Verdict**: STILL OPEN ❌

Styling is inline rather than using MUI's `styled()` or `sx` prop patterns.

### #113 — [LOW] Empty states use technical logging language
**Verdict**: STILL OPEN ❌

Empty state messages use developer-oriented language rather than user-friendly text.

### #116 — [LOW] Remove PowerShell commands from frontend pages
**Verdict**: STILL OPEN ❌

PowerShell commands are still embedded in frontend feature pages rather than centralized in the Terminal panel / Activity Log / Export flow.

### #115 — [LOW] Review plaintext SMTP auth bypass
**Verdict**: NEEDS DISCUSSION ⚠️

The plaintext mode (`builder_dangerous()`) is intentional for Mailpit/Docker/internal relay use. It skips auth when `encryption == "none"`. This is documented in `docs/Mailpit-SMTP-Testing-Guide.md`. Could be gated behind a debug flag or explicit confirmation.

---

## 🔮 Feature Requests (3 issues)

### #93 — Network Info popover shows only Identity fields
Feature request — needs implementation of full adapter/connectivity data population. Not a regression.

### #94 — Users page: Add user as Admin and Delete user actions
Feature request — explicit admin promotion and user deletion endpoints needed.

### #95 — Global Terminal Output Panel
Feature request — real-time PS command viewer with export. Major feature.

---

## 🔄 PR #92 — test: keychain round-trip tests

**Title**: "test: keychain round-trip — validate_api_key boundary, api_key_exists, provider isolation, delete graceful handling"

**Status**: OPEN, no conflicts detected
**Changes**: Tests only (5 new test functions in `llm.rs`)
**Verdict**: ✅ **Ready to merge** — tests-only, no code changes, 14/14 passing per PR description, covers key validation boundaries and keyring lifecycle

---

## Recommended Actions

### Immediate (can do now)
- [ ] Close #99, #100 (SMTP plaintext password — fixed)
- [ ] Close #114 (multi-provider misleading — fixed)
- [ ] Close #105 (SMTP port validation — partial fix applied, u16 type bound is sufficient)
- [ ] Merge PR #92 (test PR)
- [ ] Close #115 if plaintext mode is accepted for Phase 1 (documented in Mailpit guide)

### Near-term (next sprint)
- [ ] Fix #111 — change Recycle Bin → `warning`, Disk Cleanup → `danger`
- [ ] Fix #98, #102 — audit all PS command paths, add `shell_escape_single()` to WoL
- [ ] Fix #103 — add user-friendly SMTP error messages
- [ ] Fix #104 — add CSP to tauri.conf.json
- [ ] Fix #106 — Settings sidebar title
- [ ] Fix #107 — move Fix History out of AI Assistant section

### Longer-term (Phase 2+)
- [ ] #101 — sidebar refactor
- [ ] #108–#113 — UI/UX cleanups (responsive, accessibility, inline styles, empty states)
- [ ] #93–#95 — feature requests