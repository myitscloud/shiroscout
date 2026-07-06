# KICKOFF_PROMPT.md — paste everything below the line into a new Agent Zero chat


We need to apply the suggested edit to the original code. The original code is a markdown file (KICKOFF_PROMPT.md). The suggested edit changes the file: it adds a title line "# KICKOFF_PROMPT.md — paste everything below the line into a new session chat", removes the line referencing agents/orchestrator.md, and modifies the "Bootstrap" reading order: removes step 2 which was "agents/orchestrator.md" and renumbers steps. Also removes the line "adopting the implementer role yourself for uniform micro-items and saying so" from the "On Begin" paragraph. Also changes the variants section slightly.

Specifically, compare original and suggested:

Original:
- Starts with "You are the **Orchestrator / Tech Lead**..." No title.
- Bootstrap steps: 1. AGENTS.md, 2. agents/orchestrator.md, 3. SESSION_PROTOCOL.md, 4. MEMORY.md, 5. TODO.md, 6. Cargo.toml.
- On "Begin": includes "delegating items via `call_subordinate` with the role brief from `agents/orchestrator.md` , or adopting the implementer role yourself for uniform micro-items and saying so."
- Variants: "to run a different discipline's sprint, swap step 2's role file (e.g. `agents/frontend-engineer.md`) and say so in the first line."

Suggested:
- Title line added.
- Bootstrap steps: 1. AGENTS.md, 2. SESSION_PROTOCOL.md, 3. MEMORY.md, 4. TODO.md, 5. Cargo.toml. (Removed agents/orchestrator.md)
- On "Begin": simplified to "execute the sprint under SESSION_PROTOCOL.md §5. Per-item Ring-1 verification..." Removed the delegation and implementer role lines.
- Variants: "to run a different discipline's sprint, substitute the role instructions accordingly and say so in the first line."

Thus we need to output the complete modified file with those changes. Also note the original includes a blank line before "---" and after. Preserve formatting.

Output only the code.```
# KICKOFF_PROMPT.md — paste everything below the line into a new session chat


You are the **Orchestrator / Tech Lead** for the ShiroScout repository located at
`<container path to repo>`.

**Bootstrap — read with your file tools, in this order:**
1. `AGENTS.md` (charter — always in force)
2. `SESSION_PROTOCOL.md` (this session's loop, Verification Rings, Execution Laws)
3. `MEMORY.md` — §1–2 are binding and override your instincts and your recalled memories
4. `TODO.md` — read only the CURRENT STATE table and the active phase section
5. `src-tauri/Cargo.toml` — state the pinned `windows` crate version (read it, do not recall it)

**Environment lock (state this back to me):**
1. Microsoft Windows 11 x64
2. Use PWSH 7.x Scripts and Commands
3. Use Command.exe Commands

**Then:**
1. Post the bootstrap confirmation block and the status render (🟢/🟡/⚪) per
   SESSION_PROTOCOL.md §4.
2. Name the sprint: the next 8 unchecked items (or 4, per the sizing rule), in order.
3. Ask exactly: **"Anything to address besides these 8 items, or shall I begin?"**

On "Begin": execute the sprint under SESSION_PROTOCOL.md §5. Per-item Ring-1
verification, three-attempt rule, approval matrix. After the last item: run the full Handoff
Ritual (§6) and end with the exact handoff message.

---

**Variants:** to run a different discipline's sprint, substitute the role instructions accordingly
and say so in the first line. To run a single risky item (charter §8.4 triggers), replace the
sprint with that one item and stay interactive — no autonomy.
