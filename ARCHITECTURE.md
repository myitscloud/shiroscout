# ARCHITECTURE.md — Project Map & Commands

> Environment doctrine lives in one place: charter (`AGENTS.md` §2) — **the
> agent's terminal is Windows PowerShell; the product is Windows 11 only.**

## The one distinction that matters

| Question                         | Answer                                                     |
| -------------------------------- | ---------------------------------------------------------- |
| What shell do I type into?       | **PowerShell (`pwsh`)** — all commands run on Windows      |
| What OS does the code target?    | **Windows 11 only** — `x86_64-pc-windows-msvc`, always     |
| Can I run/test the app here?     | **Yes.** Full verification suite runs natively              |
| Can I make it compile on Linux?  | **Never.** A failing Windows-target check means the code is wrong *for Windows* |

## Directory layout

- `src-tauri/` — Rust backend. `Cargo.toml` lives **here**, not at the root; every `cargo`
  command runs from this directory.
- `src/` — React 18 + TypeScript frontend; `tauri-commands.ts` is the typed IPC wrapper
  (the only file that calls `invoke()`).
- `scripts/` (`*.ps1`) — PowerShell 7 layer, executed on Windows via `ps_runner.rs` (Tier 2 of
  architect rule W0).
- Root — `package.json`, Vite config, governance files (`AGENTS.md`, `.continue/agents/`,
  `SESSION_PROTOCOL.md`), memory files (`TODO.md`, `MEMORY.md`, `FEATURES.json`,
  `DECISIONS.md`).

## Common commands (all run natively in PowerShell)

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
npm run test -- --run    # vitest
npm run build            # tsc + vite

# PowerShell script analysis
Invoke-ScriptAnalyzer -Path <script.ps1> -Severity Warning
Invoke-Pester -CI

# Full bundle (requires signing cert)
# npm run tauri build
```

## Layer map (charter C3 — touch one, read all three)

```
React component ──▶ tauri-commands.ts ──▶ #[tauri::command] (Rust) ──▶ native windows-rs (Tier 1)
                     (typed wrapper)         Result<T, String> (W8)  └▶ ps_runner.rs → *.ps1 (Tier 2)
```

Doctrine for choosing a tier: architect rule **W0** (native-first Chain of Trust) in
`.continue/agents/windows-systems-architect.md`. Session mechanics: `SESSION_PROTOCOL.md`.
