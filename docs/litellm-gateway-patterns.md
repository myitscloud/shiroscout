# litellm Gateway Patterns → ShiroScout `llm.rs`

Extracted from `_agent-repos/litellm/` for architectural reference.

## Provider Abstraction Pattern

litellm defines a single interface that every LLM provider must implement:

```
completion(model, messages, **kwargs) → ModelResponse
```

All providers (Anthropic, OpenAI, Gemini, Ollama, etc.) are called through this one function. The caller never knows which provider is being used.

**ShiroScout equivalent**: The `LlmProvider` trait in `llm.rs` should expose a unified `completion()` method. Currently, each provider (Anthropic, OpenAI, Gemini, Ollama) has separate code paths. Consolidate behind a single trait.

## Fallback / Retry Chain

litellm's router supports a priority-ordered list of providers. When the primary fails (rate limit, timeout, auth error), it automatically falls back to the next:

```
providers: [anthropic/claude-sonnet-4, openai/gpt-4o, gemini/gemini-2.5-flash]
fallback_strategy: on_rate_limit | on_timeout | on_auth_error
```

**ShiroScout gap**: `llm.rs` currently has NO fallback. If the selected provider fails, the request fails. Implementation plan:
1. Add a `fallback_chain: Vec<LlmProviderEntry>` to `AppConfig`
2. In the completion handler, wrap each provider call in a retry loop
3. On failure, log the error and try the next provider
4. Return success from the first provider that responds

## Rate Limiting / Token Budget

litellm tracks tokens per minute (TPM) and requests per minute (RPM) per provider. It can queue or reject requests that exceed budgets.

```
litellm.set_rate_limit("anthropic/claude-sonnet-4", rpm=50, tpm=200000)
```

**ShiroScout gap**: No rate limiting. If a user rapidly asks the AI chat questions, ShiroScout could hit provider rate limits with no warning. Implementation plan:
1. Add a `tokens_used_this_minute` counter per provider
2. Before each request, check if within budget
3. If over budget, queue with exponential backoff or show a "rate limited" message in the UI

## Cost Tracking

litellm tracks cost per request (input tokens × input price + output tokens × output price) and maintains a running total.

```
response_cost = litellm.completion_cost(completion_response)
print(f"Total spend: ${litellm.spend_logs['total_cost']}")
```

**ShiroScout gap**: No cost tracking. Implementation plan:
1. Add a `cost_per_1k_input` and `cost_per_1k_output` field to `LlmProviderEntry`
2. After each completion, calculate cost from `usage.prompt_tokens` and `usage.completion_tokens`
3. Store in SQLite (reuse `history.rs`'s database) for reporting

## Streaming

litellm streams responses as Server-Sent Events (SSE). Each chunk contains a `delta` with the next piece of text.

**ShiroScout status**: `llm.rs` has `stream_chat()` methods for Anthropic and OpenAI that return `Box<dyn Stream>`. The Tauri frontend event system can receive these chunks. The AI chat UI needs to consume the stream.

## When to Implement

| Feature | Priority | Effort |
|---------|----------|--------|
| Provider abstraction (unified trait) | **P0** — foundation for everything else | Medium |
| Fallback / retry chain | **P1** — prevents user-facing failures | Low |
| Rate limiting | **P2** — nice to have, not blocking | Low |
| Cost tracking | **P3** — optional, useful for IT budgeting | Low |
| Streaming UI | **P0** — required for acceptable chat UX | Medium |