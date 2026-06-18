# Module: Services (Windows Service Management)

> Full file dependency map for the Services feature.
> Use this when modifying or debugging service management.

## Frontend Layer (`src/`)

| File | Role |
|------|------|
| `src/features/services/services.tsx` | Main UI component (1,334 lines) |
| `src/app/routes/services.tsx` | Route wrapper |
| `src/lib/tauri-commands.ts` | IPC wrappers: `getServices`, `startService`, `stopService`, `restartService`, `runPs` |

### Sub-Components (refactored)

| File | Purpose |
|------|---------|
| `src/features/services/components/ServiceStatusBadge.tsx` | Service status pill (Running/Stopped/Paused) |
| `src/features/services/components/StartupBadge.tsx` | Startup type pill (Auto/Manual/Disabled) |
| `src/features/services/components/SvcBtn.tsx` | Service action button (Start/Stop/Restart) with multi-state |
| `src/features/services/components/FilterTab.tsx` | Filter tab button (All/Running/Stopped/Automatic) |

## Backend Layer (`src-tauri/src/`)

| File | Role |
|------|------|
| `src-tauri/src/main.rs` | 4 Tauri commands: `get_services`, `start_service`, `stop_service`, `restart_service` |
| `src-tauri/src/system.rs` | 4 PowerShell scripts: `get_services()`, `start_service()`, `stop_service()`, `restart_service()` |
| `src-tauri/src/ps.rs` | PowerShell execution bridge |

## Tauri Commands

| Command | Async | Auth Gated | Parameters |
|---------|-------|------------|-----------|
| `get_services` | ✅ | ❌ (read-only) | `target: Option<String>` |
| `start_service` | ✅ | ✅ | `state`, `name: String`, `target: Option<String>` |
| `stop_service` | ✅ | ✅ | `state`, `name: String`, `target: Option<String>` |
| `restart_service` | ✅ | ✅ | `state`, `name: String`, `target: Option<String>` |

## Data Flow

```
ServiceRow clicks Start/Stop/Restart
    ↓
SvcBtn → safeInvoke (startService / stopService / restartService)
    ↓
Rust main.rs → ps::run_ps() → PowerShell 7.x
    ↓
PowerShell: Start-Service / Stop-Service / Restart-Service
    ↓
Result returned → ServiceRow updates status
```

## PowerShell Commands Used

- `Get-Service` — list all services with properties
- `Start-Service {name} -Verbose` — start a service
- `Stop-Service {name} -Force` — stop a service
- `Restart-Service {name} -Force` — restart a service