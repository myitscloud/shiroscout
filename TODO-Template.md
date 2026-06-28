# ShiroScout Master Pipeline
//This is a template TODO.md file. Have cline read this and adapt TODO.md file for the specific project it is working on.

## [ACTIVE PHASE] Phase 3: System Diagnostics
> OPERATOR INSTRUCTION: Only execute unchecked items in this section. Ignore the Backlog. 
> Remember: Complete EXACTLY TWO (2) items, then trigger the Handoff Ritual.

- [x] Create `get_os_info` FFI function in `src-tauri/src/diagnostics.rs`.
- [x] Wire `get_os_info` to `ps_runner.rs` for fallback WMI querying.
- [ ] Create TypeScript interface `OsInfoPayload` in `src/types/diagnostics.ts`.
- [ ] Build React component `<OsInfoCard />` to display payload data.
- [ ] Write unit test for `<OsInfoCard />` rendering state.
- [ ] Create `get_network_adapters` FFI function in `src-tauri/src/network.rs`.
- [ ] Connect network adapter payload to Tauri IPC router.

---

## [BACKLOG] Future Phases
> DO NOT execute these items. They are for planning only.

### Phase 4: Active Directory Integration
- [ ] Implement `Get-ADUser` wrapper in PowerShell runner.
- [ ] Build frontend data table for AD user results.

### Phase 5: Secure Wipe Utility
- [ ] Research Go/Linux bootable environment bridging.
- [ ] Draft cryptographic certificate generation schema.

---

## [SESSION LOG]
> OPERATOR INSTRUCTION: Append completed work here before triggering the Handoff Ritual. If this section exceeds 100 lines, move older entries to MEMORY.md.

**[2026-06-28] Session End**
- Completed `get_os_info` Rust implementation.
- Wired fallback WMI logic.
- Tests passing. Handed off for context clear.