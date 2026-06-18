# Module: Dashboard

> Full file dependency map for the dashboard feature module. Use this to understand what files form the dashboard page and how they interact.

---

## Frontend Layer (`src/`)

| File | Role |
|------|------|
| `features/dashboard/dashboard.tsx` | Main page component — stats cards, machine info, issues, hardware details, banners |
| `features/dashboard/types.ts` | TypeScript interfaces: `MachineStats`, `Issue`, `SysHardware` |
| `features/dashboard/dashboard-utils.ts` | `issueNavPath()` — maps issue labels to tool pages |
| `features/dashboard/dashboard-scripts.ts` | PowerShell scripts: `STATS_PS` (system stats), `ISSUES_PS` (active issues scan) |
| `features/dashboard/index.ts` | Barrel export |

## Sub-Components (`src/features/dashboard/components/`)

| File | Purpose |
|------|---------|
| `Badge.tsx` | Status badge — ok/warn/err/info/purple variants with `ss.*` color tokens |
| `Card.tsx` | Surface card wrapper — `ss.bgSurface` background with border |
| `CardTitle.tsx` | Card header — uppercase label with optional color, icon slot |
| `SectionTitle.tsx` | Section header — icon + label with optional color |
| `InfoRow.tsx` | Key/value row with optional `Badge` and nav arrow button |
| `HwRow.tsx` | Hardware detail row — mono font value with optional highlight |
| `ProgressBar.tsx` | Compact inline progress bar (3px height) |
| `HwProgressBar.tsx` | Labeled progress bar with percentage display (4px height) |
| `ActionBtn.tsx` | Button — primary/ghost/checking variants with hover states |
| `StatCard.tsx` | Memory/Disk/Uptime stat card — big value + progress bar + sublabel |

## Backend Layer (`src-tauri/src/`)

| File | Role |
|------|------|
| `commands.rs` | `get_system_info` Tauri command — delegates to `system.rs` |
| `system.rs` | PowerShell scripts for full system hardware info |
| `main.rs` | `run_ps`, `get_attestation_status`, `run_attestation` commands |

## Data Flow

```
Dashboard mount
  │
  ├─► runPs(STATS_PS) ───► PowerShell ──► MachineStats (auto-refresh 30s)
  ├─► getSystemInfo() ───► PowerShell ──► SysHardware (on PC change)
  ├─► runPs(ISSUES_PS) ──► PowerShell ──► Issue[] (on PC change)
  └─► getAttestationStatus() ──► AttestResult (on mount)
```

## Hooks Used

- `useSs()` — theme tokens from `@/features/shell/theme`
- `useEnvironment()` — env type, PC name, recheck, network info
- `useNavigate()` — react-router navigation for issue deep-links

## Environment Banners

- **Workgroup warning**: Shown when `env.envType === "workgroup"` — domain tools locked
- **SCCM degraded**: Shown when `env.sccm === "stopped"` on domain PCs — CcmExec not running
- **Attestation status**: Shown when attestation data is available — authorized/unauthorized