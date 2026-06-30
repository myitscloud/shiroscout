# Project Architecture
This application uses a Tauri framework. The frontend is built with React, Vite, and TypeScript, while the backend is written in Rust.

## Directory Constraints

* **Rust Backend:** The `Cargo.toml` file and all Rust source code are located in the `src-tauri/` directory. Whenever you need to read `Cargo.toml`, modify Rust files, or run `cargo` commands (e.g., `cargo add`, `cargo check`, `cargo build`), you MUST execute them from within the `src-tauri/` directory. 
  * **To execute commands:** First change into the directory using `cd src-tauri && cargo <command>`.
  * **Relative Path:** The workspace-relative path to the manifest is `./src-tauri/Cargo.toml`.
  
* **Frontend:** All frontend dependencies, Node commands, and configuration files remain at the workspace root (`./`).

## Common Commands
- `npm run typecheck` — TypeScript type checking
- `npm run test` — Run Vitest frontend tests
- `npm run build` — Full production build (tsc + vite)
- `cd src-tauri && cargo check` — Rust compilation check
- `cd src-tauri && cargo test` — Run Rust unit tests
- `cd src-tauri && cargo build` — Full Tauri build

## Environment & Command Execution Rules

### 1. OS Context & Terminal Constraints
* **Primary OS:** Windows.
* **Default Shell:** Windows Command Prompt (`cmd.exe`) unless `pwsh` (PowerShell) is explicitly specified or active in the current terminal session.
* **Crucial Rule:** Do not assume a Unix/Linux bash environment. 

### 2. Forbidden Navigation & File-Viewing Commands
Do not attempt to use Unix-like utilities for file navigation, viewing, or stream manipulation, as they do not exist natively in the standard Windows `cmd` environment.
* **NEVER USE:** `head`, `tail`, `cat`, `grep`, `sed`, `awk`, `ls`, or `clear`.

### 3. Command Distinctions (CMD vs. PWSH)
Always verify the active shell type before executing commands. Follow these strict translations depending on the environment:

| Action | Windows Command Prompt (`cmd`) | PowerShell (`pwsh`) | Forbidden Unix Command |
| :--- | :--- | :--- | :--- |
| **View start of file** | `more +0 <filename>` (or use internal read tools) | `Get-Content <file> -First 10` | `head` |
| **View end of file** | Use native VS Code / Cline file reading | `Get-Content <file> -Tail 10` | `tail` |
| **View entire file** | `type <filename>` | `Get-Content <file>` | `cat` |
| **Search text** | `findstr "pattern" <filename>` | `Select-String -Pattern "pattern"` | `grep` |
| **List directory** | `dir` | `Get-ChildItem` (or `dir`) | `ls` |

### 4. Instruction for Cline Execution
* Prioritize using your native internal VS Code extension tools (like `view_file` or `search_grep`) to inspect files rather than shell commands whenever possible. 
* If you must use the terminal, ensure syntax matches the active Windows shell exactly. Do not mix Unix syntax into Windows environments.