# LLM Pre-Overhaul Backup — 2026-05-31

**Git branch**: `backup/llm-pre-overhaul`
**Commit**: `e57ab6cd7e2e66d0214f36d01a98cf98d252cae8`
**Remote**: https://github.com/myitscloud-org/shiroscout (branch pushed to origin)

## Purpose

This backup captures the entire AI/LLM subsystem before overhauling configurations and prompts. Use this for diffing or rollback reference.

## Files

| File | Original Path | Description |
|---|---|---|
| `llm.rs` | `src-tauri/src/llm.rs` | Provider implementations (Anthropic, OpenAI-compat, Gemini, Ollama), factory, detection, connection testing (527 lines) |
| `config.rs` | `src-tauri/src/config.rs` | `LlmProviderEntry` struct, `default_provider_catalog()` (9 providers), `AppConfig` LLM fields + `merge()` (414 lines) |
| `main.rs` | `src-tauri/src/main.rs` | Tauri commands: `ai_chat`, `ai_analyze_session` (with large system prompt, lines ~578-773), `collect_diagnostic_events`, `test_llm_connection`, `detect_local_llms`, `list_provider_models`, `save_llm_config` (1639 lines total) |
| `Cargo.toml` | `src-tauri/Cargo.toml` | Rust dependencies (reqwest, serde, async_trait, keyring, etc.) |

## Restore Instructions

To restore from this backup:

```bash
# From git branch:
git checkout backup/llm-pre-overhaul -- src-tauri/src/llm.rs src-tauri/src/config.rs src-tauri/src/main.rs src-tauri/Cargo.toml

# OR from local backup:
# Copy files back manually from backups/llm-2026-05-31/ to their original paths
```

## Key Areas Documented

- **Provider architecture**: `LlmProvider` trait, 4 concrete implementations (Anthropic, OpenAiCompatible, Gemini, Ollama)
- **9 registered providers**: Anthropic, OpenAI, Gemini, DeepSeek, Mistral, Groq, OpenRouter, Ollama, LM Studio
- **System prompt**: The large Windows Systems Engineer prompt used by `ai_analyze_session` (~200 lines)
- **AI analysis pipeline**: `collect_diagnostic_events` → `ai_analyze_session` → structured JSON remediation output
- **Fallback parser**: Hex code extraction + timestamp parsing for degraded-mode analysis
- **Multi-provider config**: `save_llm_config` / `load_llm_config` / primary + fallback logic
- **Local detection**: `detect_local_providers()` probes Ollama and LM Studio on startup