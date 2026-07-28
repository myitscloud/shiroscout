# Contributing to ShiroScout

> "Shiro" (白) = Clean | Clear | Precise. "Scout" = Investigate | Discover | Report.

Thank you for your interest in contributing to ShiroScout! This document provides guidelines and instructions for contributing.

## Code of Conduct

Please read and follow our [Code of Conduct](CODE_OF_CONDUCT.md).

## Getting Started

### Prerequisites

- Node.js 20+ (see `.nvmrc` for pinned version)
- Rust stable (see `rust-toolchain.toml` for pinned channel and target)
- Windows 10/11 (required for Tauri development)

### Setup

```bash
# Clone the repository
git clone https://github.com/myitscloud/shiroscout.git
cd shiroscout

# Install pre-commit hooks
git config core.hooksPath .githooks

# Install frontend dependencies
npm install

# Run in development mode
npm run tauri dev
```

## Development Workflow

### Branch Strategy

- `main` — stable, release-ready
- `feature/*` — new features
- `fix/*` — bug fixes
- `docs/*` — documentation changes

### Commit Messages

Use conventional commits:

```
feat: add remote service manager
fix: correct PowerShell timeout handling
docs: update README with new features
refactor: extract sidebar icons to separate components
test: add unit tests for triage module
chore: update dependencies
```

### Before Committing

1. **TypeScript check**: `npm run typecheck`
2. **Lint**: `npm run check`
3. **Build**: `npm run tauri build` (or `npm run build` for frontend only)
4. **Rust check**: `cargo check --manifest-path src-tauri/Cargo.toml`

### Pull Request Process

1. Create a feature/fix branch from `main`
2. Make your changes
3. Run all checks (lint, typecheck, build)
4. Update documentation if needed
5. Submit a PR with a clear description of changes
6. Ensure CI passes

## Code Standards

### TypeScript/React

- Use TypeScript strict mode
- Define interfaces for all data structures
- Use path aliases (`@/`, `@features/`, `@lib/`, `@components/`)
- Use MUI v5 components and theme tokens
- Add barrel exports (`index.ts`) for feature modules
- Use `safeInvoke()` for all Tauri command calls

### Rust

- Run `cargo check` before committing
- Add `#[cfg(test)]` modules for unit tests
- Use `ShiroError` enum for error handling
- Document public functions with Rustdoc
- Use `detect_powershell()` instead of hardcoded paths

### PowerShell

- Use `-NoProfile` flag
- Use `Get-CimInstance` instead of `Get-WmiObject`
- Validate all hostnames before remote execution
- Never bypass the denylist

## Testing

- Frontend: Vitest + React Testing Library
- Rust: `cargo test`
- Run tests before submitting PRs

## Questions?

Open a [GitHub Discussion](https://github.com/myitscloud/shiroscout/discussions) or check the [documentation](docs/).
