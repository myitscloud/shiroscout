# 008: Noise Filter Pipeline (Collect → Optimize → Bundle)

**Status:** Accepted  
**Date:** 2026-07-27

## Context

ShiroScout collects Windows telemetry events (ETW, event logs) to send to AI agents for analysis. Raw telemetry is verbose, repetitive, and exceeds LLM context windows. Without filtering, agents receive thousands of low-signal events and miss the few important ones.

## Decision

A three-stage pipeline:

1. **Collect:** `Invoke-SSTelemetryCollection.ps1` gathers raw NDJSON events from ETW providers and Windows Event Log
2. **Optimize:** `noise_filter.rs` subtracts baseline events (known-good patterns), scores remaining events by relevance, deduplicates, and truncates to a token budget
3. **Bundle:** The resulting `Bundle` struct (scored events + summary + metadata) is sent to the AI agent

The baseline is stored as NDJSON + `meta.json` in `config/baselines/<name>.*`. The noise filter module owns all scoring and deduplication logic.

## Consequences

- **Positive:** Agents receive only high-signal events — dramatically reduces token usage and improves accuracy.
- **Positive:** Baseline comparison catches regression patterns automatically.
- **Negative:** Requires a known-good baseline to be captured per environment.
- **Negative:** Scoring heuristics need tuning per environment (addressed by configurable `score_threshold`).

## Compliance

Verify:
- Raw NDJSON never goes directly to any agent — always through `noise_filter.rs::optimize()`
- `Bundle` is the only telemetry type crossing the agent boundary
- No agent bypasses the noise filter (grep agent call sites for `optimize`)
