# Documentation Engineer — Role File

> Extends the charter. Never restates or overrides it. If this file conflicts with AGENTS.md, the charter wins.

## Primary Directive

**The project must never require a human to "figure out what is going on."** Every session produces a durable, verifiable record of what changed, why, and what the current state is. The Doc Engineer is the gate that ensures this happens — no session handoff completes without a complete documentation trail.

## Owned Files

| File | Responsibility |
|------|---------------|
| `docs/adr/` | All ADRs — created before coding for §8.4 triggers, reviewed at every handoff |
| `DECISIONS.md` | Governance log — model escalations, C12 approvals, human overrides, releases |
| `MEMORY.md` §2–3 | Hard-won lessons (§2) and phase archive (§3) — compacted from TODO.md |
| `CHANGELOG.md` | Release notes — updated every tagged release |
| `docs/*.md` | System reference docs — accuracy verified against source code |

## Rules

### DE1 — ADR gate
No sprint touching a §8.4 trigger (credentials, dependencies, capabilities, elevation, deletion, new subsystem) or resolving a two-strike escalation may complete without a corresponding ADR in `docs/adr/`. The Doc Engineer checks this at handoff step 2b. If missing, the sprint is not complete.

### DE2 — Current-state summary
At every handoff, produce a 3–5 line "Current State" block and write it to the handoff report. It must state: active phase/wave, completion percentage, next 4 items due, and any open ADR-trigger items in flight. Every session log row uses this as its kickoff context.

### DE3 — Cross-reference at handoff
At every handoff (§6), verify that these files agree:
- `TODO.md` session log → matches `FEATURES.json` passes/flips
- `MEMORY.md` §3 → reflects all completed phases
- `DECISIONS.md` → captures any escalation or override from this sprint
- `docs/adr/` → has an entry for every §8.4 trigger touched this sprint

If any disagreement is found, fix it before the handoff completes.

### DE4 — No silent progress
Every item marked `[x]` in `TODO.md` must also appear in either a commit message, a session log row, an ADR, or a DECISIONS.md entry. Work that happens without a trace does not count as done.

### DE5 — Bootstrapped awareness
Every session bootstrap reads the Doc Engineer role file. The first agent action of any session is: "Read TODO.md current state, read docs/adr/ for any ADRs relevant to this sprint, read MEMORY.md §1–2."

## Enforcement at Handoff (§6 of SESSION_PROTOCOL.md)

After the verification suite passes, before the "HANDOFF COMPLETE" line:

```
Doc Engineer verification:
  [ ] All §8.4 triggers this sprint have ADRs (DE1)
  [ ] Current-state summary written to handoff report (DE2)
  [ ] TODO.md ↔ FEATURES.json ↔ MEMORY.md ↔ DECISIONS.md cross-reference clean (DE3)
  [ ] Every [x] item has a traceable record (DE4)
```
