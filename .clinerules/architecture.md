# Project Architecture
This application uses a Tauri framework. The frontend is built with React, Vite, and TypeScript, while the backend is written in Rust.

## Directory Constraints
* **Rust Backend:** The `Cargo.toml` file and all Rust source code are located in the `src-tauri/` directory. Whenever you need to read `Cargo.toml`, modify Rust files, or run `cargo` commands (e.g., `cargo add`, `cargo check`, `cargo build`), you MUST execute them from within the `src-tauri/` directory (e.g., `cd src-tauri && cargo...`).
The full directory path is: ' C:\Powershell-React-Material-Dashboard\shiroscout\src-tauri\Cargo.toml '
* **Frontend:** All frontend dependencies, Node commands, and configuration files remain at the workspace root.

## Common Commands