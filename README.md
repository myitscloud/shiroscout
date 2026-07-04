# ShiroScout

> **Shiro** (白) = Clean | Clear | Precise. **Scout** = Investigate | Discover | Report.
> A modern Windows desktop app for L1-L2 IT support technicians.

[![CI/CD](https://github.com/myitscloud/shiroscout/actions/workflows/ci.yml/badge.svg)](https://github.com/myitscloud/shiroscout/actions/workflows/ci.yml)
[![Version](https://img.shields.io/badge/version-1.0.0-blue)](https://github.com/myitscloud/shiroscout/releases)
[![Rust](https://img.shields.io/badge/rust-2021-edition?logo=rust)](https://www.rust-lang.org/)
[![TypeScript](https://img.shields.io/badge/typescript-5.x-blue?logo=typescript)](https://www.typescriptlang.org/)
[![License](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen)](CONTRIBUTING.md)


- Define your app's routes in `src/app/router.tsx` and `src/app/routes/*` with minimal business logic.
- The pages from the routes should be using `src/features` to build up functionality on the page.
- The features should be using components from `src/components`, which are pure ui components (like [Shadcn UI](https://ui.shadcn.com/)) or layouts.
- For an extended template, you can look up [`@MrLightful/powersync-tauri`](https://github.com/MrLightful/powersync-tauri), which also defines `src/config` and `src/hooks` examples.
