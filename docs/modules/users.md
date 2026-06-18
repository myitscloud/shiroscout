# Module: Users (Local User Management)

> Full file dependency map for the Users feature.
> Use this when modifying or debugging local user management.

## Frontend Layer (`src/`)

| File | Role |
|------|------|
| `src/features/users/users.tsx` | Main UI component (1,361 lines) |
| `src/app/routes/users.tsx` | Route wrapper (lazy-loaded) |
| `src/lib/tauri-commands.ts` | IPC wrappers: `getLocalUsers`, `disableLocalUser`, `enableLocalUser`, `resetLocalUserPassword` |

### Sub-Components (refactored)

| File | Extracted From | Purpose |
|------|---------------|---------|
| `src/features/users/components/StatusBadge.tsx` | Main file | User status pill (Active/Locked/Disabled/PasswordExpired) |
| `src/features/users/components/ActionBtn.tsx` | Main file | Multi-state action button (idle/running/done/error) — reusable |
| `src/features/users/components/UserRow.tsx` | Main file | Single user row with expand, status, actions, password reset |
| `src/features/users/components/AddUserForm.tsx` | Main file | Create New Local User form |

## Backend Layer (`src-tauri/src/`)

| File | Role |
|------|------|
| `src-tauri/src/main.rs` | 4 Tauri commands: `get_local_users`, `disable_local_user`, `enable_local_user`, `reset_local_user_password` |
| `src-tauri/src/ps.rs` | PowerShell execution bridge (PW ver detection, encoding, timeouts) |
| `src-tauri/src/system.rs` | Cross-cutting PowerShell scripts |

## Tauri Commands

| Command | Async | Auth Gated | Returns |
|---------|-------|------------|---------|
| `get_local_users` | ✅ | ❌ (read-only) | `Result<Vec<LocalUserRecord>, String>` |
| `disable_local_user` | ✅ | ✅ | `Result<(), String>` |
| `enable_local_user` | ✅ | ✅ | `Result<(), String>` |
| `reset_local_user_password` | ✅ | ✅ | `Result<(), String>` |

## Data Flow

```
UserRow clicks Enable/Disable/Reset Password
    ↓
dispatchUserAction() → safeInvoke (enableLocalUser / disableLocalUser / resetLocalUserPassword)
    ↓
Rust main.rs command → ps::run_local() → PowerShell 7.x
    ↓
PowerShell: Disable-LocalUser / Enable-LocalUser / Set-LocalUser -Password
    ↓
Result returned → UserRow updates status badge
```

## PowerShell Commands Used

- `Get-LocalUser` — list all local users
- `Get-LocalGroupMember -Group Administrators` — check admin membership
- `Disable-LocalUser` — disable a user account
- `Enable-LocalUser` — enable a user account
- `Set-LocalUser -Password` — reset password (must-change flag supported)