# openclaw Agent Routing Patterns → ShiroScout AI Harness

Extracted from `_agent-repos/openclaw/` for architectural reference.

## Multi-Agent Routing Architecture

openclaw routes incoming messages to specialized agent handlers based on message type, channel, and content. This pattern directly applies to ShiroScout's AI harness design.

```
Incoming Request
       │
       ▼
┌─────────────────┐
│  Router/Dispatcher │  ← Classifies: diagnostic? remediation? general?
└────────┬────────┘
         │
    ┌────┼────┬──────────┐
    ▼    ▼    ▼          ▼
┌──────┐ ┌──────┐ ┌──────┐ ┌──────────┐
│Diag  │ │Remed │ │Docs  │ │General   │
│Agent │ │Agent │ │Agent │ │Chat Agent│
└──┬───┘ └──┬───┘ └──┬───┘ └────┬─────┘
   │        │        │           │
   ▼        ▼        ▼           ▼
PowerShell  PowerShell  Knowledge   LLM
Commands   Commands    Base        Chat
```

## Agent Specialization for ShiroScout

Each agent type has a distinct system prompt and tool set:

### Diagnostic Agent
- **Trigger**: User asks "why is X not working?", "check Y"
- **System prompt**: "You are a Windows system diagnostician. Your job is to investigate and explain. Do NOT propose fixes."
- **Available tools**: All read-only Tauri commands (`get_service_status`, `get_event_logs`, `get_process_list`, `get_disk_info`, `get_network_info`)
- **Output**: Structured diagnosis with evidence from tool results

### Remediation Agent
- **Trigger**: User asks "fix X", "restart Y", "install Z"
- **System prompt**: "You are a Windows system remediation specialist. Always verify the current state before acting. Confirm destructive actions with the user."
- **Available tools**: All read + write Tauri commands (`restart_service`, `stop_process`, `install_update`, `run_custom_ps`)
- **Output**: Action confirmation with before/after state comparison

### Documentation Agent
- **Trigger**: User asks "what does X do?", "how to configure Y"
- **System prompt**: "You are a Windows IT documentation specialist. Provide clear, step-by-step guidance."
- **Available tools**: Knowledge base search (future feature), general LLM knowledge
- **Output**: Formatted documentation with code examples

### General Chat Agent
- **Trigger**: Everything else (catch-all)
- **System prompt**: "You are an IT support assistant..."
- **Available tools**: All diagnostic tools + general LLM knowledge
- **Output**: Conversational support

## Plugin-Based Middleware

openclaw uses a middleware pipeline that processes every message before it reaches the agent:

```
Message → [Auth] → [Sanitize] → [Classify] → [Route] → Agent → [Format] → Response
```

**ShiroScout middleware opportunities**:

| Middleware | Purpose |
|-----------|---------|
| **Auth/Audit** | Log every AI interaction to SQLite for compliance |
| **Sanitize** | Strip sensitive data (passwords, tokens) from AI prompts |
| **Classify** | Determine which agent handles this request |
| **Denylist Check** | Block dangerous PS commands before the AI suggests them |
| **Format** | Format AI output with ShiroScout's UI components |

## Session & Context Management

openclaw maintains per-conversation sessions with:
- **Conversation ID**: Unique identifier for each chat thread
- **Message history**: Full array of user/AI/tool messages
- **Context window**: Truncated to fit within LLM token limits (oldest messages dropped first)
- **Persistent context**: Key facts extracted and stored separately (e.g., "this PC is on domain CONTOSO")

**ShiroScout implementation**:
- Each chat saved to a file or SQLite row by conversation ID
- When the user switches PCs (e.g., diagnosing PC-A then PC-B), start a new conversation
- The AI should carry over general knowledge but understand it's talking about a different machine

## Error Handling & Degradation

openclaw's routing approach to errors:

```
If agent fails → try fallback agent (more general)
If fallback fails → return graceful error with suggestions
If all fail → log error + notify user + offer manual steps
```

**ShiroScout mapping**:
- If the Diagnostic Agent's PowerShell command fails (access denied) → tell the user "I need admin rights to run that diagnostic"
- If the LLM provider fails → fall back to next provider (from litellm pattern)
- If everything fails → show the technician the raw PowerShell error and suggest running it manually

## When to Implement

| Feature | Priority | Effort |
|---------|----------|--------|
| Agent classification (diagnostic vs. chat) | **P1** — needed for safe AI use | Low |
| Read-only tool set for diagnostic agent | **P1** — prevents accidental changes | Low |
| Middleware: audit logging | **P2** — compliance feature | Low |
| Middleware: sensitive data sanitization | **P2** — security feature | Medium |
| Multi-agent architecture (4 agents) | **P3** — future enhancement | High |