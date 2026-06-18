# Module: Disk Management

> Full file dependency map for the disk management feature module.

---

## Frontend Layer (`src/`)

| File | Role |
|------|------|
| `features/disk/disk.tsx` | Main page — drive cards, disk tools, SMART panel, search, risk legend |
| `features/disk/types.ts` | TypeScript types: `ToolStatus`, `DriveInfo`, `SmartData`, `HoverVariant` |
| `features/disk/disk-utils.ts` | Color helpers, tool constants, SMART helpers, `loadDrives()`, `execRunTool()`, `execSmartCheck()` |
| `features/disk/index.ts` | Barrel export |

## Sub-Components (`src/features/disk/components/`)

| File | Purpose |
|------|---------|
| `Card.tsx` | Surface card wrapper |
| `CardTitle.tsx` | Card header — uppercase label with optional color |
| `InfoDot.tsx` | Info tooltip — hover on `i` icon shows tooltip |
| `DriveCard.tsx` | Drive volume card — letter, type, filesystem, health badge, usage bar |
| `ToolBtnIcon.tsx` | Tool button icon — play/done/spinner states |
| `ToolBtn.tsx` | Tool button — label, risk-colored left border, info tooltip, run/done/error states |
| `SmartRow.tsx` | SMART attribute table row — attribute, value, OK/Warning status |
| `SmartPanel.tsx` | SMART data panel — error banner, unsupported warning, attribute table |

## Backend Layer (`src-tauri/src/`)

| File | Role |
|------|------|
| `commands.rs` | `get_drives`, `get_smart_data` Tauri commands |
| `system.rs` | PowerShell scripts for `Get-PSDrive`, `Get-StorageReliabilityCounter` |
| `main.rs` | `run_ps` command for ad-hoc tool execution |

## Data Flow

```
Disk mount
  │
  ├─► getDrives() ──────► PowerShell ──► DriveInfo[] (once on mount)
  ├─► execSmartCheck() ──► PowerShell ──► SmartData (once on mount)
  └─► execRunTool() ─────► runPs(cmd) ──► done/error status (on demand)
```

## Disk Tools (8 tools)

| Tool | Risk | Command |
|------|------|---------|
| Disk Cleanup (C:) | SAFE | `cleanmgr /d C: /sageset:65535; cleanmgr /d C: /sagerun:65535` |
| CHKDSK C: /f | CAUTION | `echo Y \| chkdsk C: /f` |
| CHKDSK C: /f /r | CAUTION | `echo Y \| chkdsk C: /f /r /x` |
| Optimize / Defrag C: | SAFE | `Optimize-Volume -DriveLetter C -Verbose` |
| SMART Status Check | SAFE | Internal — calls `getSmartData()` |
| Physical Disk Info | SAFE | `Get-PhysicalDisk \| Select FriendlyName,MediaType,Size,HealthStatus` |
| Shadow Copy (VSS) List | SAFE | `vssadmin list shadows` |
| Clear WinSxS Cache | CAUTION | `Dism.exe /online /Cleanup-Image /StartComponentCleanup /ResetBase` |

## Hooks Used

- `useEnvironment()` — `addLog()` for terminal logging