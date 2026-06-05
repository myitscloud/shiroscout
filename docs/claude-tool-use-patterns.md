# Claude Tool-Use Patterns → ShiroScout AI Diagnostics

Extracted from `_agent-repos/claude-quickstarts/` for architectural reference.

## The Tool-Use Loop (Agent Pattern)

Claude's computer-use pattern follows a strict loop that directly applies to ShiroScout's AI-assisted diagnostics:

```
1. USER: "Diagnose why service X is failing"
2. AI: requests tool call → get_service_status("X")
3. SYSTEM: executes PowerShell → returns service status JSON
4. AI: analyzes result, requests next tool → get_event_log("X", last=50)
5. SYSTEM: executes PowerShell → returns event log entries
6. AI: synthesizes diagnosis → "Service X failed because [reason]. Suggestion: restart with dependency Y."
7. AI: requests tool call → restart_service("X")
8. SYSTEM: executes PowerShell → returns restart result
9. AI: requests tool call → get_service_status("X") [verify]
10. AI: "Service X is now running. Issue resolved."
```

## Tool Definition Schema

Claude tools are defined as JSON schemas. This maps directly to Tauri commands:

```json
{
  "name": "get_service_status",
  "description": "Get the status of a Windows service by name. Returns Status, StartType, and DependentServices.",
  "input_schema": {
    "type": "object",
    "properties": {
      "service_name": {
        "type": "string",
        "description": "The exact service name (not display name)"
      }
    },
    "required": ["service_name"]
  }
}
```

**ShiroScout mapping**: Every `#[tauri::command]` in `commands.rs` should have a corresponding tool definition that the AI chat can use. The tool's `name` = the Tauri command name. The tool's `input_schema` = the command's parameter types.

## System Prompt Structure

The claude-quickstarts repo demonstrates a specific system prompt format for tool-using agents:

```
You are an IT diagnostics assistant running inside ShiroScout, a Windows PC management tool.
You have access to the following tools to diagnose and fix Windows issues:

[list of all available Tauri commands as tool schemas]

When diagnosing an issue:
1. First, gather information using the appropriate diagnostic tools
2. Analyze the results before proposing a fix
3. Always verify a fix worked by re-running the diagnostic tool
4. If a tool fails, try an alternative approach
5. Never execute destructive commands (Stop-Service, Restart-Computer) without user confirmation
```

**ShiroScout implementation**: This system prompt should be constructed dynamically in `llm.rs` by enumerating all registered Tauri commands and their schemas.

## Multi-Turn State Management

Claude manages conversation state as a growing messages array:

```
[
  {role: "system", content: "You are an IT assistant..."},
  {role: "user", content: "Why can't I print?"},
  {role: "assistant", content: "Let me check...", tool_calls: [...]},
  {role: "tool", tool_call_id: "abc", content: "{service JSON}"},
  {role: "assistant", content: "The Print Spooler service is stopped..."}
]
```

**ShiroScout gap**: The AI chat UI currently dumps messages but doesn't render tool calls distinctly. Implementation plan:
1. Add a `tool_call` message type to the chat UI that renders as a collapsible "Running: Get-Service Spooler" card
2. Add a `tool_result` message type that renders the JSON response in a formatted code block
3. The user should see what tools the AI is running and their results (transparency for IT diagnostics)

## Forced Tool Use vs. Free Chat

Claude supports two modes:
- **Auto**: AI decides when to call tools
- **Any**: AI must use at least one tool (forces diagnostic action)
- **Tool**: AI can ONLY use specified tools (sandboxed mode)

**ShiroScout recommendation**: Default to "Auto" for general chat. Offer a "Deep Diagnostic" mode that forces tool use — the AI MUST run diagnostics before responding.

## Error Recovery Patterns

When a tool call fails (e.g., service not found, access denied), the AI should:
1. Acknowledge the failure explicitly
2. Try an alternative diagnostic approach
3. If alternatives also fail, explain what it needs (e.g., "I need admin rights to check that service")

This prevents the AI from hallucinating fixes when it can't actually run diagnostics.

## When to Implement

| Feature | Priority | Effort |
|---------|----------|--------|
| Tool definitions from Tauri commands | **P0** — required for AI to call PowerShell | Medium |
| Dynamic system prompt with tool list | **P0** — required for AI to know what it can do | Low |
| Tool call rendering in chat UI | **P1** — transparency for IT diagnostics | Medium |
| Forced diagnostic mode | **P2** — power-user feature | Low |
| Error recovery patterns | **P1** — prevents hallucinated fixes | Low |