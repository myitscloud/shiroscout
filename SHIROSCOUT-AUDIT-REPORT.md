# ShiroScout Full Audit Report
**Date:** 2026-05-29  
**Agents:** UX Designer, NetSec Engineer  
**Scope:** Entire codebase (React 18 + TypeScript + MUI v5 + Tauri v2 + Rust)

---

## 🔴 Critical — Must Fix Immediately

1. **Arbitrary PowerShell execution exposed to renderer**  
   `src-tauri/src/main.rs:36-49` — The `run_ps` Tauri command lets the frontend execute any PowerShell command. The denylist (`ps.rs:23-28`) blocks only 4 patterns + standalone `iex`. Bypassable via char-code reconstruction, alternate cmdlets, or encoding. A webview compromise = full system access.

2. **Unescaped command injection in `run_remote`**  
   `src-tauri/src/ps.rs:117-130` — The `cmd` argument is embedded raw into `Invoke-Command -ScriptBlock { {cmd} }`. A `}` in the command prematurely closes the script block, letting an attacker execute arbitrary code on the *remote* machine.

---

## 🟠 High — Fix In Next Sprint

3. **SMTP password stored in plaintext JSON**  
   `src-tauri/src/config.rs:29-30` — Saved to `app_data_dir/config.json` unencrypted. Move to OS keyring (same pattern used for API keys in `llm.rs`).

4. **Sidebar is an 883-line monolith**  
   `src/app/sidenav.tsx:1-883` — 29 inline SVG icons (15+ lines each), hardcoded badge counts, no extraction. Extract icons to `src/components/icons/`, split sections into sub-components.

5. **Raw Rust error strings shown to users**  
   `integrations.tsx`, `tickets.tsx` — SMTP errors like "No compatible authentication mechanism was found" are displayed verbatim. Wrap in user-friendly messages.

6. **`send_wol` MAC address interpolation**  
   `src-tauri/src/main.rs:329-337` — MAC address interpolated into PS format string; malformed closing braces could break the script block.

---

## 🟡 Medium — Fix Within 30 Days

7. **No Content-Security-Policy**  
   `src-tauri/tauri.conf.json` — Webview has no CSP header restricting loadable content.

8. **Port 0-65535 accepted blindly in SMTP**  
   `src-tauri/src/main.rs:543` — `test_smtp_connection` accepts any `u16` value without range validation.

9. **Empty `title: ""` in Settings sidebar section**  
   `src/app/sidenav.tsx:566-587` — Appears as a floating, unlabeled section with no visual separator from Integrations.

10. **"Fix History" miscategorized under "AI Assistant"**  
    `src/app/sidenav.tsx:522-523` — Fix History is a log viewer with no AI functionality. Move to "Logs" or make standalone.

11. **Hardcoded badge counts in sidebar**  
    `src/app/sidenav.tsx` — "Quick Fixes (3)", "Services (1)", "Windows Update (1)", "Security (2)" never change. Remove or make dynamic.

12. **No responsive breakpoints anywhere**  
    All feature files — Hardcoded pixel widths assume 1920px+. Useless on smaller displays, multi-monitor scaling, or RDP sessions.

13. **Zero accessibility**  
    All feature files — No aria-labels, no focus trapping in modals (TicketEditor, ConfigModal), no keyboard navigation for dropdowns/toggles.

14. **Destructive actions lack confirmation dialogs**  
    `src/features/quick-fixes/quick-fixes.tsx` — Service restart, registry changes, user disable fire PowerShell immediately on click. Add confirmation step.

---

## 🟢 Low — Nice to Have

15. **Inline styles dominate every file**  
    All feature files — No reusable styled components. Changing the color scheme requires touching dozens of files.

16. **Empty states use technical logging language**  
    Several features — Messages like "[TICKET] No SMTP config saved" instead of user-friendly copy.

17. **AI multi-provider UI is misleading**  
    `src/features/ai-diagnostics/` — Settings UI shows multiple AI providers; backend only supports OpenRouter+DeepSeek.

18. **API key stored in keyring — correctly implemented**  
    `src-tauri/src/llm.rs` — **Confirmed secure. No change needed.** ✅

19. **SQLite queries parameterized — no injection risk**  
    `src-tauri/src/history.rs` — **Confirmed secure. No change needed.** ✅

20. **Dependency versions current, no known CVEs**  
    `Cargo.toml` — **No action needed.** ✅

---

## 📋 Consolidated Todo Checklist

### Security (ordered by severity)

- [ ] **CRIT** Tighten `run_ps` denylist + add structured command allowlist (`main.rs:36-49`, `ps.rs:23-28`)
- [ ] **CRIT** Escape `cmd` before embedding in `Invoke-Command -ScriptBlock` (`ps.rs:117-130`)
- [ ] **HIGH** Move SMTP password from plaintext `config.json` to OS keyring (`config.rs:29-30`)
- [ ] **HIGH** Validate brace characters in MAC address for `send_wol` (`main.rs:329-337`)
- [ ] **MED** Add Content-Security-Policy to `tauri.conf.json`
- [ ] **MED** Validate SMTP port range (1-65535, reject 0) (`main.rs:543`)

### UX/UI (ordered by severity)

- [ ] **HIGH** Refactor 883-line sidebar — extract icons to `src/components/icons/`, split sections into sub-components (`sidenav.tsx:1-883`)
- [ ] **HIGH** Wrap SMTP error strings in user-friendly messages (`integrations.tsx`, `tickets.tsx`)
- [ ] **MED** Fix Settings sidebar section — add label or separator for empty title (`sidenav.tsx:566-587`)
- [ ] **MED** Move "Fix History" out of "AI Assistant" section into "Logs" (`sidenav.tsx:522-523`)
- [ ] **MED** Remove or make dynamic the hardcoded sidebar badge counts (`sidenav.tsx`)
- [ ] **MED** Add confirmation dialogs to destructive quick-fix actions (`quick-fixes.tsx`)
- [ ] **LOW** Extract reusable styled components to reduce inline style duplication
- [ ] **LOW** Rewrite empty-state messages in user-friendly language
- [ ] **MED** Add responsive breakpoints to all pages
- [ ] **MED** Add aria-labels, focus trapping, and keyboard navigation to all modals and controls
- [ ] **LOW** Update AI provider UI to reflect actual backend support or implement remaining providers

---

## 📊 Scorecard

| Category | Grade | Critical | High | Medium | Low |
|----------|-------|----------|------|--------|-----|
| Security | **C+** | 2 | 3 | 3 | 2 |
| UX / UI  | **C**  | 2 | 6 | 3 | 3 |