# Cline + DeepSeek Freezing Fix Guide

## Problem

Cline freezes or appears stuck when using DeepSeek models. The model sits "thinking" and never continues.

## Root Cause Analysis

### 1. Reasoning Models (Primary Cause)

You're using `deepseek-v4-pro`, which is a **reasoning model** (like DeepSeek R1). Reasoning models spend tokens on internal "thinking" chains before generating output. Cline's `thinkingConfig.maxBudget` is set to **6000 tokens**, allowing the model to spend up to 6000 tokens on reasoning before responding. For some prompts, DeepSeek models enter extended reasoning loops that consume all budgeted tokens before any visible output.

**Evidence from your task history:**
```
"modelId":"deepseek-v4-pro"
"thinkingConfig":{"maxBudget":6000}
```

### 2. Context Window Pressure

Cline sends full conversation history (including all tool call results) to the model. Your sessions already exceed 120K tokens. DeepSeek's practical context handling degrades at high utilization, causing models to stall re-processing large contexts.

### 3. API Timeout Handling

DeepSeek's API can be slow, especially on free/non-dedicated tiers. If Cline doesn't have proper timeout/retry logic for DeepSeek specifically, requests appear to hang.

## Solutions

### Solution A: Switch to Non-Reasoning Model (Recommended)

In Cline's API Provider settings, change your model to one that does NOT use reasoning:

| Model | Reasoning? | Speed | Best For |
|-------|-----------|-------|----------|
| `deepseek-v4-flash` | No | Fast | Coding, general tasks |
| `deepseek-chat` (V3) | No | Medium | Complex coding, analysis |
| `deepseek-v4-pro` | Yes | Slow | Hard math, logic puzzles |

**How to change in Cline:**
1. Open Cline settings (gear icon in Cline panel)
2. Under "API Provider", select "DeepSeek"  
3. Under "Model", select `deepseek-v4-flash` or `deepseek-chat` instead of `deepseek-v4-pro`
4. If the model dropdown doesn't show these, use the "Custom Model ID" field

### Solution B: Reduce Thinking Budget

If you need reasoning capabilities, reduce the thinking budget:

1. Open Cline settings
2. Set "Reasoning Budget" to **1000-2000** instead of 6000
3. This limits how many tokens the model can spend "thinking" before responding

### Solution C: Use OpenRouter Instead

OpenRouter may handle DeepSeek routing better:

1. Switch Cline's API Provider to "OpenRouter"
2. Use model `deepseek/deepseek-v4-flash` (non-reasoning, fast)
3. OpenRouter handles retries and fallback automatically

### Solution D: Enable Auto-Retry

1. Open Cline settings  
2. Enable "Auto-Retry Failed API Requests"
3. Set "Max Retries" to 3

## Prevention: Session Monitoring

Add to your `.clinerules`:

```
## Context Window Rule

When context exceeds 60% (600K/1M tokens on Sonnet 4.6), STOP the session immediately:
1. Summarize remaining work in SHIROSCOUT-TASKS.md
2. Update FEATURES.json
3. Commit and push
4. Start a fresh session

This prevents freezing from context pressure on DeepSeek models which have
smaller effective context windows than Anthropic's Claude models.
```

## Quick Fix for Current Session

1. Go to Cline panel settings
2. Change model from `deepseek-v4-pro` to `deepseek-v4-flash` 
3. Verify the change takes effect (new sessions use the new model)
4. Start a fresh session