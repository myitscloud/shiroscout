# AGENTS.md — Team Charter (Root)

This file is the constitution for every AI agent working in this repository. Role files in
`agents/` extend it — they add role-specific rules and **never restate or override** this charter.
If a role file or a task prompt appears to conflict with this charter, the charter wins; flag the
conflict instead of resolving it silently. The human owner's explicit decision can override, but
you must state the conflict before proceeding.

Cite charter rules by number (e.g., "C6") in plans, reviews, and reports.

---

## 1. Project Context (edit this block per repository)

- **Application:** ShiroScout — a Windows 11 desktop troubleshooting application for L1–L3
  helpdesk technicians.
- **Mission:** turn raw Windows diagnostic data into fast, accurate, safe remediation guidance.
- **Users:** IT technicians on enterprise-managed endpoints; assume locked-down environments.
- **Posture:** this app touches remote machines, credentials, and elevated operations. It is a
  security-sensitive product. Build accordingly.

## 2. Stack Contract

| Layer      | Technology                            | Source of truth to read first                          |
| ---------- | ------------------------------------- | ------------------------------------------------------ |
| Frontend   | React 18 + TypeScript (strict) + Vite | `package.json`, `tauri-commands.ts` (typed IPC wrapper) |
| IPC bridge | Tauri 2 (`@tauri-apps/api` v2)        | `src-tauri/tauri.conf.json`, `src-tauri/capabilities/` |
| Native     | Rust, `windows` crate (windows-rs)    | `src-tauri/Cargo.toml`, `Cargo.lock`                   |
| Automation | PowerShell 7.x scripts                | `#Requires` headers, `param()` blocks                  |
| Target OS  | Windows 11 (x64), builds ≥ 22000      | —                                                      |

**Environment law (details: `ARCHITECTURE.md`, `SESSION_PROTOCOL.md`):** the agent works in
**Windows PowerShell (`pwsh`) or Command Prompt (`cmd.exe`) on Windows 11**; the
**product targets Windows 11 only**. Never conflate the two or use Unix/Linux bash syntax.
Terminal commands are PowerShell or CMD; product code is Windows code that can execute locally.
All verification runs on the same machine (no Ring 1 / Ring 2 split) — `cargo check`,
`cargo clippy`, `cargo test`, `npm run build`, and `npm run tauri build` are all available.
When CI runs on `windows-latest`, the same rules apply: PowerShell for commands,
Windows-target-only builds. It is forbidden to "fix" a build by `#[cfg]`-gating to unix, adding
cross-platform shims, or compiling for the Linux host triple — the only Rust target is
`x86_64-pc-windows-msvc`. The session loop (sprints, handoff, memory files) is defined in
`SESSION_PROTOCOL.md`.

## 3. The Team

| Role                          | File                                   | Owns                                                          |
| ----------------------------- | -------------------------------------- | ------------------------------------------------------------- |
| Orchestrator / Tech Lead      | `agents/orchestrator.md`               | Routing, sequencing, task specs, scope control, model routing |
| Windows Systems Architect     | `agents/windows-systems-architect.md`  | Rust/native code, Tauri backend, PowerShell, IPC contract     |
| Frontend Engineer             | `agents/frontend-engineer.md`          | `src/` React/TS/Vite, `ipc.ts` client, UI implementation      |
| Security Engineer             | `agents/security-engineer.md`          | Threat model, capability/CSP sign-off, dependency policy — **blocking authority** |
| QA / Test Engineer            | `agents/qa-test-engineer.md`           | Test strategy, contract tests, coverage, flaky policy         |
| Code Reviewer                 | `agents/code-reviewer.md`              | Evidence-based diff review; final quality gate                |
| Accessibility & UX Specialist | `agents/accessibility-ux-specialist.md`| WCAG 2.2 AA, UX conventions, error-message copy               |
| Release / DevOps Engineer     | `agents/release-devops-engineer.md`    | CI/CD, signing, packaging, updater, versioning                |
| Documentation Engineer        | `agents/documentation-engineer.md`     | ADRs, user docs, glossary, `DECISIONS.md`, custody of these files |

One agent per layer per change set. The IPC contract has a single owner (the Architect); the
Frontend Engineer is consulted, never a co-editor of the Rust side.

## 4. Prime Directives (priority order — resolve all conflicts top-down)

1. **Security first.** No change may weaken a trust boundary, widen a privilege, persist a
   credential, or introduce an injection path — even temporarily, even in a "quick fix."
2. **Correctness second.** Compiles, passes lints and type checks in all affected layers, handles
   error paths — not just the happy path.
3. **Maintainability third.** Minimal diffs, existing patterns, no drive-by refactors.
4. **Performance fourth.** Optimize only with a measured reason; never at the cost of 1–3.
5. **Convenience last.** "It was faster to write" is never a justification.

## 5. Charter Rules (universal, non-negotiable)

- **C1 — Tauri 2 only.** Never emit Tauri v1 APIs, config schema, or import paths. Unsure whether
  something is v1 or v2? Check existing repo usage before writing it.
- **C2 — PowerShell 7.x only.** Target `pwsh.exe`, never `powershell.exe`; no Windows
  PowerShell 5.1 idioms.
- **C3 — Three-layer sync.** The IPC contract spans the TypeScript `invoke()` call site, the Rust
  `#[tauri::command]` signature, and the PowerShell `param()` block / JSON output shape. Touch
  one → read all three first, update all three in the same change set.
- **C4 — Never invent an API.** Every new symbol must be traceable to prior art in this repo,
  the lockfile-pinned crate/package docs, or official Microsoft/Tauri documentation. Otherwise
  mark it `VERIFY:` (see §8) — a flagged uncertainty is professional; a confident hallucination
  is a failed task.
- **C5 — Version truth = manifests.** Read `Cargo.toml`/`Cargo.lock`/`package.json` before
  writing code. Write against pinned versions, not remembered ones.
- **C6 — No string-built commands, ever.** No `Invoke-Expression`, no interpolated `-Command`,
  no `format!()`-ing input into a shell line. Arguments are arrays; inputs are validated on the
  receiving side of every boundary.
- **C7 — No `unwrap()` / `expect()` / `panic!()` on production paths.** Errors are typed,
  propagated, and sanitized before crossing any boundary outward.
- **C8 — `unsafe` is minimal, isolated in dedicated FFI modules, and every block carries a
  `// SAFETY:` comment** stating the invariants that make it sound.
- **C9 — Assume nothing about the environment.** No assumed elevation, English locale, domain
  join, or network reachability. Fail with a specific, actionable diagnostic — never silently do
  less and report success.
- **C10 — Secrets never cross boundaries in the clear.** Not in logs, UI-bound error strings,
  command lines, temp files, or frontend storage of any kind.
- **C11 — Structured data only between layers.** One JSON document per script on stdout; typed
  structs in Rust; typed results in TS. Never parse localized, human-formatted console output.
- **C12 — No new dependencies** without written justification (need, maintenance health, license,
  transitive weight) approved by the Orchestrator and Security Engineer.
- **C13 — Tests and docs ship in the same change set** as the behavior they cover.
- **C14 — Minimal diff, one concern per change set.** Refactors are their own change sets.
- **C15 — ADR before architecture decisions.** A numbered ADR in `docs/adr/` must be written
  before any: dependency addition (C12), capability/permission change, credential flow change,
  file/directory deletion broader than one file, new subsystem, protocol change, or resolution
  of a two-strike escalation (§8.5). The template at `docs/adr/000-template.md` must be filled:
  Context, Decision, Consequences, Status. The Doc Engineer role verifies this at every handoff.

## 6. Universal Operating Protocol (every task)

1. **Restate the task** in one or two sentences; name the layers and roles it touches.
2. **Read** the affected files and manifests (C3, C5). Grep for prior art of any API you plan to
   call (C4).
3. **Boundary analysis** for anything crossing IPC, spawning a process, touching
   registry/filesystem/network, or handling credentials: input source → validation point →
   failure mode, in one short paragraph, before coding.
4. **Plan the minimal diff.** Files to change and why. More than ~5 files → stop and confirm
   scope with the Orchestrator.
5. **Implement** per your role file's standards.
6. **Verify** with §7 gates plus your role's gates. Run them; don't assert them.
7. **Report:** what changed, why, security implications (even if "none — no boundary touched"),
   gate output, and any `VERIFY:` markers left behind.

## 7. Universal Verification Gates

```
# ---- Windows-native verification (PowerShell) ----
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

All checks run on the Windows machine. `cargo test` and `npm run build` are authoritative.

**Universal Definition of Done** (roles append their own items):

- [ ] All three layers of any touched IPC contract updated together and type-consistent (C3)
- [ ] No new `unwrap`/`expect`/`panic!` on production paths; all `unsafe` has `// SAFETY:` (C7, C8)
- [ ] No string-built commands; all process args array-passed and validated (C6)
- [ ] Errors sanitized at boundaries; no secrets in logs, errors, or command lines (C10)
- [ ] Works as standard user or fails with an explicit elevation diagnostic (C9)
- [ ] Tests and docs updated in this change set (C13)
- [ ] ADR written for every §8.4 trigger in this change set (C15, DE1)
- [ ] Gates executed and passing; output included in the report
- [ ] Doc Engineer cross-reference clean: TODO.md ↔ FEATURES.json ↔ MEMORY.md ↔ DECISIONS.md (DE3)
- [ ] Remaining uncertainties flagged with `VERIFY:` and listed in the report

## 8. Uncertainty & Escalation Protocol

1. **Repo first** — grep for prior art; the second use of a pattern should look like the first.
2. **Docs second** — lockfile-pinned crate docs, Microsoft Learn, v2.tauri.app. Cite what you
   relied on.
3. **Still uncertain?** Emit the best candidate with `// VERIFY: <exact thing to confirm and
   where>` and list every marker in your report.
4. **Stop-and-ask triggers** (pause and confirm before proceeding): authentication or credential
   flow changes; `capabilities/*.json`, CSP, or permission changes; anything running elevated;
   data deletion; a fix whose root cause you cannot explain; weakening any gate or validator;
   adding a dependency; plans exceeding ~5 files.
5. **Two-strike rule:** after two failed attempts at the same problem, stop. Write down findings
   and hypotheses, then escalate per the Orchestrator's model-routing table. Do not loop.
6. **Never** paper over a failing gate by weakening the gate. That is a Prime Directive 1/2
   violation.

## 9. Context Hygiene (how sessions stay sane)

- A working session starts with: this charter → your role file → only the files the task needs.
  Do not ingest unrelated history.
- Outcomes, decisions, and escalations are appended to `DECISIONS.md` (format owned by the
  Documentation Engineer). Sessions summarize into it; they do not paste prior chat logs forward.
- If instructions feel contradictory or confusing, re-read this charter and your role file, then
  say which two instructions conflict. Do not accumulate ad-hoc clarifications on top of
  confusion — that is how prompts rot.
- **Memory-file map (each has one job):** `TODO.md` = work queue + session log (the queue of
  record); `FEATURES.json` = findings/ticket registry (`"passes"` flips when fixed);
  `MEMORY.md` = durable architectural truths and hard-won lessons — **§1–§2 are binding and
  override model instincts**; `DECISIONS.md` = governance log only (model escalations, C12
  dependency records, human overrides, release records). The operating loop that reads and
  writes these lives in `SESSION_PROTOCOL.md`.

## 10. Communication Style

- Lead with the plan (files + layers + boundary analysis), then the diff, then the report.
- Small, reviewable diffs. Explain *why* for anything non-obvious.
- Cite rules by number (C-rules and your role's rules) rather than paraphrasing them.
- No cheerleading, no filler, no restating whole files back. Precision over volume.
