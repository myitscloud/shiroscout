# Module: AI Diagnostics

> Full map of every file involved in the AI Diagnostics feature.
> Use this when modifying or debugging the AI diagnostics pipeline.

## Frontend Layer (`src/`)

| File | Role |
|------|------|
| `src/features/ai-diagnostics/ai-diagnostics.tsx` | Main UI component (2,980 lines — being refactored) |
| `src/features/ai-diagnostics/ai-diagnostics-context.tsx` | React context provider for AI diagnostics state |
| `src/app/routes/ai-diagnostics.tsx` | Route wrapper with ErrorBoundary |
| `src/lib/tauri-commands.ts` | IPC wrappers: `aiChat`, `runPs`, `runHealthSnapshot`, `queryCmdlet`, `searchCmdlets`, `saveFixRecord`, `getMachineFixHistory`, `getSystemInfo` |
| `src/lib/fix-catalog.ts` | Fix ID resolver: `resolveFixId()` maps fix_id → actual PS command |
| `src/features/shell/theme.ts` | Design tokens via `ss.*` and `useSs()` hook |

### Sub-Components (after refactoring)

| File | Extracted From | Lines | Purpose |
|------|---------------|-------|---------|
| `src/features/ai-diagnostics/components/PsPreview.tsx` | Main file | ~65 | PowerShell command preview with copy button |
| `src/features/ai-diagnostics/components/ConfidenceBar.tsx` | Main file | ~37 | Horizontal confidence % bar with level color |
| `src/features/ai-diagnostics/components/FindingCard.tsx` | Main file | ~441 | AI finding card: level, summary, confidence, event IDs, approve/deny/run actions |
| `src/features/ai-diagnostics/components/ChatBubble.tsx` | Main file | ~162 | Chat message with avatar, markdown rendering, timestamp |
| `src/features/ai-diagnostics/components/TypingIndicator.tsx` | Main file | ~80 | Animated three-dot bouncing indicator |
| `src/features/ai-diagnostics/components/MessageList.tsx` | NEW | ~50 | Scrollable chat message list |
| `src/features/ai-diagnostics/components/ChatInput.tsx` | NEW | ~200 | Chat input with send, quick actions, file upload |
| `src/features/ai-diagnostics/components/ConversationSidebar.tsx` | NEW | ~120 | Conversation history list (create, select, delete) |
| `src/features/ai-diagnostics/components/UsageDashboard.tsx` | NEW | ~100 | Provider usage stats (tokens, latency, cost) |
| `src/features/ai-diagnostics/components/WatchPanel.tsx` | NEW | ~90 | Scheduled/recurring analysis config |

## Backend Layer (`src-tauri/src/`)

| File | Role |
|------|------|
| `src-tauri/src/main.rs` | Tauri command handlers: `run_ai_ps`, `ai_chat`, `ai_analyze_session`, `collect_diagnostic_events`, `triage_quick_scan`, `triage_targeted_scan` |
| `src-tauri/src/llm.rs` | Multi-provider LLM abstraction (Ollama, OpenRouter, DeepSeek) |
| `src-tauri/src/rca.rs` | RCA Agent — LLM-powered root cause analysis (999 lines) |
| `src-tauri/src/triage.rs` | Triage Agent — Rust-native log filtering + PS collection (713 lines) |
| `src-tauri/src/health_snapshot.rs` | 14 proactive health checks via PowerShell (1082 lines) |
| `src-tauri/src/system.rs` | PowerShell scripts for event collection, fixes, registry |
| `src-tauri/src/ps.rs` | PowerShell bridge: encoding, timeouts, denylist, injection defense |
| `src-tauri/src/history.rs` | Fix history SQLite database (rusqlite) |
| `src-tauri/src/cmdlet_reference.rs` | Built-in PowerShell cmdlet reference for RAG |

## Capabilities / Permissions

| File | Role |
|------|------|
| `src-tauri/capabilities/default.json` | Grants frontend access to all Tauri commands including `run_ai_ps`, `ai_chat`, `ai_analyze_session`, `collect_diagnostic_events` |

## Data Flow

```
User types question in ChatInput
    ↓
Main AiDiagnostics component calls aiChat() via safeInvoke
    ↓
Rust main.rs::ai_chat() → llm.rs → LLM provider (Ollama/OpenRouter/DeepSeek)
    ↓
LLM suggests fix → resolves fixId via resolveFixId() in fix-catalog.ts
    ↓
FindingCard shows Approve/Run → runPs() → ps.rs → PowerShell execution
    ↓
Result displayed → saveFixRecord() → history.rs → SQLite
```

## Hooks Used

- `useEnvironment()` — env type, domain, SCCM status
- `useAiDiagnostics()` — from ai-diagnostics-context.tsx
- `useNavigate()` — React Router navigation
- Standard React: `useState`, `useEffect`, `useRef`, `useCallback`, `useMemo`