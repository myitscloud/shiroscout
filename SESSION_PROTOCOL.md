# SESSION_PROTOCOL.md — Sprint Loop & Memory System

This file operationalizes charter §9. It is read at every session bootstrap. The charter and role files remain in force at all times.

## 1. Why sessions are capped

The model cannot measure its own context window — **never guess at it.** The item count *is* the
budget: **8 items per session, then a mandatory handoff and a fresh chat.** End the sprint early
(at an item boundary, with the ritual) if any context-exhaustion symptom appears: wrong directory,
Linux/Windows conflation, forgetting the pinned `windows` crate version, re-asking answered
questions, or drifting from the item's stated scope.

## 2. Memory & tracking files (each has exactly one job)

| File                   | Job                                        | Read                         | Written                          |
| ---------------------- | ------------------------------------------ | ---------------------------- | -------------------------------- |
| `TODO.md`              | Work queue of record + session log         | Bootstrap (Current State + active phase only) | Handoff (checkboxes, metrics, log row) |
| `FEATURES.json`        | Findings/ticket registry                   | When sprint touches its area | Handoff (`"passes": true` when a finding is fixed) |
| `MEMORY.md`            | **Binding** truths (§1) & lessons (§2); archive (§3) | Every bootstrap — §1–2 override model instincts | Handoff: new hard-won lessons; TODO log compaction |
| `DECISIONS.md`         | Governance log only: model escalations, C12 dependency records, human overrides, releases | On demand | Only when one of those events occurs |
| `AAA_Status_TASKS.html`| Human dashboard (write-only for agents)    | Never (don't load it)        | Handoff, via anchored insertion (§6.6) |
| `THREAT_MODEL.md`      | Security Engineer's living threat model    | Security reviews             | Security reviews                 |
| `docs/adr/`            | Architecture Decision Records              | Bootstrap: ADRs relevant to current sprint | Handoff: new ADRs for §8.4 triggers (DE1) |

The Continue extension's vector memory may surface recalled "lessons." Treat recalls as hints;
`MEMORY.md` and the charter are the authority whenever they disagree.

## 3. Verification (native Windows)

Both editing and verification happen on Windows 11. There is no container/target split.
Verification runs directly on the machine with these commands (per charter §7):

```powershell
# Rust
cd src-tauri
cargo fmt --check
cargo check
cargo clippy --all-targets -- -D warnings
cargo test
cd ..

# Frontend
npm run typecheck
npm run lint
npm run test -- --run
npm run build

# PowerShell script analysis
Invoke-ScriptAnalyzer -Path <script.ps1> -Severity Warning

# Full bundle (requires signing cert)
# npm run tauri build

# E2E
# npx playwright test
```

**Hard rule: `cargo check` must produce zero warnings.** A warning is a defect — it will be
flagged by pre-commit hooks (`.githooks/pre-commit`) and must be fixed before commit, never
left to accumulate. `cargo test` and `npm run build` are the authoritative build gates.
CI (`windows-latest`) uses the same commands.
The only exception: `npm run tauri build` requires a code signing certificate, so
it should be confirmed rather than assumed available.

**Hard rule:** never fix a failing check by making code compile on Linux (no `#[cfg(unix)]`
escapes, no host-triple builds, no cross-platform shims). If a Windows-target check fails, the
code is wrong for Windows — fix it for Windows.

## 4. Session lifecycle

1. **Bootstrap (read in order):** `AGENTS.md` → your role file → this file → `MEMORY.md` (§1–2
   binding) → `TODO.md` (CURRENT STATE table + active phase section only — not the whole file) →
   `docs/adr/` (ADRs relevant to the sprint's touchpoints) →
   `src-tauri/Cargo.toml` for the pinned `windows` crate version (read it, never recall it).
2. **Confirm bootstrap in one block:** repo path, active phase/wave, pinned
   `windows` version, and the next 8 unchecked items.
3. **Status render:** active phase items as 🟢 done / 🟡 partial / ⚪ not started.
4. **Sprint selection:** default **8** items, in file order, from the active phase only.
   Halve to 4 when items span 2+ layers (C3 items). Items that hit charter §8.4 stop-and-ask
   triggers (capabilities/CSP, credentials, elevation, deletions, dependencies) are **never**
   batched into an autonomous sprint — they run solo with the human present.
5. **Confirmation gate — ask exactly:** *"Anything to address besides these 8 items, or shall I
   begin?"* Proceed only on "Begin".

## 5. Execution laws (during the sprint)

- **EL1 — Inter-item recheck.** Between every item, verify aloud in one line: current directory;
  right layer per C3.
- **EL2 — Per-item verification.** Rust items: `cargo check` minimum. Frontend items:
  `npm run typecheck`. Script items: ScriptAnalyzer. Full verification suite runs at sprint end.
  Mark `[x]` only after the item's verification passes. After marking `[x]`, run
  `git status --short` to confirm only the intended files changed, then commit-and-push:
  `git commit -m "item X.Y.Z: <summary>"` and `git push origin main`.
- **EL3 — Three-attempt rule (per item).** Three auto-fix attempts. Still failing → revert the
  item's changes, mark it 🟡 in `TODO.md` with the error verbatim and your hypothesis, and move
  on. The **same problem failing across two sessions** → model escalation per charter §8.5 and
  `.continue/agents/orchestrator.md`; record it in `DECISIONS.md`.
- **EL4 — Approval matrix.** Autonomous for ordinary edits. Requires the
  human: dependency add/remove (C12), file/directory deletion, system configuration, and all
  charter §8.4 triggers.
- **EL5 — Scope.** The item's text defines the scope (C14). Adjacent mess gets a note in the
  handoff report, not a drive-by fix.
- **EL6 — ADR check between items.** Between every item that touches a §8.4 trigger (C15), confirm
  aloud: "ADR written before coding? Yes/No." If no, stop and write the ADR before proceeding.

## 6. Handoff Ritual (after item 8, or at early termination)

1. Run full verification suite; paste the output summary into the report.
2. **Git check & push** — run `git status --short` to confirm the working tree is clean. If any
   unstaged/untracked files remain, check if they should be committed or ignored. Then run
   `git push origin main` (or the active branch) to ensure all changes are on GitHub.
3. Commit: `session NNN: <one-line summary>` (git identity per config).
4. `TODO.md`: check off completed items, update the CURRENT STATE metrics, append a Session Log
   row — Verification column reads the gate outputs. Then run `git status --short` to verify the
   working tree is clean, commit with `git commit -m "session NNN: <summary>"`, and push with
   `git push origin main`.
5. `FEATURES.json`: flip `"passes": true` on any finding this sprint fixed.
6. `MEMORY.md`: append newly learned hard-won lessons to §2 (evidence required — a lesson is
   something that *failed*, not a preference). If `TODO.md` exceeds 800 lines, move its oldest
   Session Log rows into `MEMORY.md` §3.
7. `AAA_Status_TASKS.html` — **anchored insertion only, never string concatenation** (blind
   prepending puts markup before `<!DOCTYPE html>` and corrupts the file): insert one new `<tr>`
   as the first data row of the Session Log table, and update the "Last Updated" subtitle line
   and summary numbers in place.
8. `DECISIONS.md`: entry only if an escalation, C12 approval, override, or notable skip occurred.
9. **Doc Engineer verification (DE1–DE4):** Run the 4 checks from `agents/documentation-engineer.md`:
   - [ ] All §8.4 triggers this sprint have ADRs
   - [ ] Current-state summary written to handoff report
   - [ ] TODO.md ↔ FEATURES.json ↔ MEMORY.md ↔ DECISIONS.md cross-reference clean
   - [ ] Every `[x]` item has a traceable record (commit, session log, ADR, or DECISIONS entry)
10. List any verification commands that need human confirmation (e.g., `npm run tauri build` requiring a signing cert).
11. End with exactly: **"HANDOFF COMPLETE: <N> items finished, all gates passing, all files committed and pushed to GitHub. Start a new chat and paste the Kickoff Prompt to continue."**

## 7. Failure traps

- ❌ Guessing context-window percentage instead of honoring the 8-item cap
- ❌ A fourth fix attempt on the same item (EL3)
- ❌ Marking `[x]` before verification passes
- ❌ Concatenating HTML instead of anchored insertion (§6.6)
- ❌ Editing `MEMORY.md` §1–2 truths without evidence, or letting Continue's vector recalls override them
- ❌ Batching a §8.4-trigger item into an autonomous sprint
- ❌ Carrying prior chat transcripts into a new session instead of relying on the memory files
- ❌ Touching a §8.4 trigger without writing an ADR first (C15)
- ❌ Handing off without running Doc Engineer verification (DE1–DE4)
