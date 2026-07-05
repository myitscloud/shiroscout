# ARCHITECTURE.md — Project Map & Commands

> Replaces the previous version, which carried Cline-era `cmd.exe` shell rules that contradicted
> other files. Environment doctrine now lives in one place: charter (`AGENTS.md` §2) — **the
> agent's terminal is Linux bash (Agent Zero container); the product is Windows 11 only.**

## The one distinction that matters

| Question                         | Answer                                                     |
| -------------------------------- | ---------------------------------------------------------- |
| What shell do I type into?       | **bash** (Linux container) — `ls`, `grep`, `&&` all fine    |
| What OS does the code target?    | **Windows 11 only** — `x86_64-pc-windows-msvc`, always     |
| Can I run/test the app here?     | **No.** Static checks only (Ring 1); execution is Ring 2 (Windows host/CI) |
| Can I make it compile on Linux?  | **Never.** A failing Windows-target check means the code is wrong *for Windows* |

## Directory layout

- `src-tauri/` — Rust backend. `Cargo.toml` lives **here**, not at the root; every `cargo`
  command runs from this directory.
- `src/` — React 18 + TypeScript frontend; `tauri-commands.ts` is the typed IPC wrapper
  (the only file that calls `invoke()`).
- `scripts/` (`*.ps1`) — PowerShell 7 layer, executed on Windows via `ps_runner.rs` (Tier 2 of
  architect rule W0).
- Root — `package.json`, Vite config, governance files (`AGENTS.md`, `agents/`,
  `SESSION_PROTOCOL.md`), memory files (`TODO.md`, `MEMORY.md`, `FEATURES.json`,
  `DECISIONS.md`).

## Common commands — Ring 1 `[CONTAINER — bash]`

```bash
cd src-tauri && cargo fmt --check
cargo check  --target x86_64-pc-windows-msvc
cargo clippy --target x86_64-pc-windows-msvc --all-targets -- -D warnings
cd ..
npm run typecheck && npm run lint
npm run test -- --run          # vitest
npm run build                  # tsc + vite — OS-neutral, valid on Linux
pwsh -NoProfile -c "Invoke-ScriptAnalyzer -Path <script.ps1> -Severity Warning"
pwsh -NoProfile -c "Invoke-Pester -CI"   # Windows-only cmdlets stubbed (SESSION_PROTOCOL §3)
```

## Common commands — Ring 2 `[HOST — Windows PowerShell / CI]`

```powershell
cd src-tauri; cargo test        # authoritative unit/integration run
npm run tauri build             # full bundle / MSI
# plus E2E smoke and manual app checks per the sprint's handoff list
```

## Layer map (charter C3 — touch one, read all three)

```
React component ──▶ tauri-commands.ts ──▶ #[tauri::command] (Rust) ──▶ native windows-rs (Tier 1)
                     (typed wrapper)         Result<T, String> (W8)  └▶ ps_runner.rs → *.ps1 (Tier 2)
```

Doctrine for choosing a tier: architect rule **W0** (native-first Chain of Trust) in
`agents/windows-systems-architect.md`. Session mechanics: `SESSION_PROTOCOL.md`.
