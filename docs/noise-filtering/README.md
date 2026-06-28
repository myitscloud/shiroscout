# ShiroScout Telemetry Noise Filtering

A layered pipeline that turns the firehose of Windows event/log/telemetry data into a small, ranked, **LLM-ready diagnostic bundle** containing only what's relevant to fixing a desktop/laptop problem.

The goal is the one you set: filter from the lowest level up, kill the noise, and hand an AI agent (or a remote human) clean signal instead of 40,000 lines of boot chatter.

---

## The core idea

Most "noise filtering" guidance jumps straight to clever AI tricks. In practice the biggest wins, in order, are:

1. **Don't collect noise in the first place** — query Windows for the ~24 event signatures that actually explain failures, instead of dumping whole logs.
2. **Fold repetition** — the same driver error logged 900 times is one finding with `count: 900`, not 900 findings.
3. **Subtract the baseline** — if an event also appears on a known-good machine, it's almost certainly not your culprit.
4. **Score and budget** — rank what's left and stop at a token budget so the LLM gets the top signal, not a wall of text.

Only after all of that does true semantic/embedding filtering add much — and that's deliberately left as a future layer (see Honest caveats).

---

## How the three layers map to these files

Gemini's recommendation was three layers (kernel ETW → event-log/Sysmon → AI preprocessing). Here's how each maps to a real file:

| Layer | What it does | File(s) | Required? |
|------|---------------|---------|-----------|
| **2 — Event Log curation** *(the workhorse)* | Pulls only troubleshooting-relevant events via targeted queries. Most diagnosis explains something that **already happened**, so this post-hoc collector is the primary path. | `config/eventlog-queries.json`, `scripts/Invoke-SSTelemetryCollection.ps1` | **Yes** |
| **3 — AI preprocessing** *(the brain)* | Normalize → signature → baseline-diff → fold → score → token-budget. Produces the final bundle. | `scripts/Optimize-SSDiagnosticBundle.ps1` *(runnable today)*, `rust/noise_filter.rs` *(in-app/production port)* | **Yes** |
| **1 — Live ETW** *(filter at the source)* | Optional live kernel trace for active-repro scenarios (you can reproduce the bug on demand). Filters at the provider before events are even written. | `config/etw-providers.json`, `scripts/Start-SSEtwTrace.ps1` | Optional, needs admin |
| **2b — Sysmon** *(security-leaning)* | Optional lean Sysmon config with compound exclusion rules. Useful when the problem touches process/driver behavior; not needed for ordinary crash/power/disk triage. | `config/sysmon-troubleshooting.xml` | Optional |

If you only ever run **two** files, run the Layer 2 collector and the Layer 3 optimizer. That's the spine.

---

## Data flow

```
                         ┌─────────────────────────────────────────────┐
                         │  Windows machine (target / known-good host)  │
                         └─────────────────────────────────────────────┘
                                          │
        ┌─────────────────────────────────┴───────────────────────────────┐
        │                                                                  │
  Layer 1 (optional)                                              Layer 2 (primary)
  Start-SSEtwTrace.ps1                                  Invoke-SSTelemetryCollection.ps1
  reads etw-providers.json                                  reads eventlog-queries.json
  live kernel trace, filter-at-source                  targeted Get-WinEvent queries
        │                                                                  │
        └────────────────┬─────────────────────────────────────────────────┘
                         ▼
              Canonical NDJSON  (+ .meta.json sidecar)
              one JSON object per line, identical schema from either source
                         │
                         ▼
        ┌────────────────────────────────────────────────────┐
        │  Layer 3 — Optimize-SSDiagnosticBundle.ps1          │
        │            (or noise_filter.rs inside Tauri)        │
        │                                                     │
        │  normalize → signature → baseline-diff → fold →     │
        │  score → token-budget                               │
        └────────────────────────────────────────────────────┘
                         │
                         ▼
              LLM-ready bundle  (.bundle.json)
              ranked findings, folded counts, dropped-summary, token-bounded
                         │
                         ▼
              ShiroScout AI LLM agents  /  remote support
```

The **baseline** is just a normal Layer 2 collection captured on a known-good machine (run the collector with `-AsBaseline`), then passed into the optimizer with `-BaselinePath`. That's the "log diff against known-good" idea, made concrete.

---

## Quick start

Requires **PowerShell 7+**. Run from the `scripts/` directory.

**1. Collect from the affected machine (Layer 2):**
```powershell
./Invoke-SSTelemetryCollection.ps1 -LookbackHours 48 -OutputPath ./ss-telemetry
# -> ./ss-telemetry.ndjson  +  ./ss-telemetry.meta.json
```

**2. (Recommended) Capture a baseline on a known-good machine of the same build/model:**
```powershell
./Invoke-SSTelemetryCollection.ps1 -AsBaseline -OutputPath ./ss-baseline
# -AsBaseline widens the lookback window and stamps role=baseline
```

**3. Reduce to an LLM-ready bundle (Layer 3):**
```powershell
./Optimize-SSDiagnosticBundle.ps1 `
    -InputPath ./ss-telemetry.ndjson `
    -BaselinePath ./ss-baseline.ndjson `
    -TokenBudget 8000
# -> ./ss-telemetry.bundle.json   (feed this to the LLM)
```

**Optional — live ETW for an active repro (admin shell):**
```powershell
./Start-SSEtwTrace.ps1 -DurationSeconds 60 -OutputPath ./ss-etw
# reproduce the problem during the capture window
# -> ./ss-etw.ndjson  (same schema; feed into the optimizer too)
```

**Optional — focus the scoring around the moment a user reports the problem:**
```powershell
./Invoke-SSTelemetryCollection.ps1 -FocusTimeUtc '2026-06-27T14:30:00Z' -OutputPath ./ss-telemetry
```
Events near that time get a recency/focus scoring boost.

---

## Schemas

### Canonical record (one per line in the NDJSON)
Produced identically by the Layer 2 collector and the Layer 1 ETW parser, so the optimizer doesn't care where data came from.

| Field | Meaning |
|-------|---------|
| `ts` | UTC ISO-8601 timestamp |
| `provider` | Event provider name |
| `channel` | Log/channel (`System`, `Application`, `ETW-live`, …) |
| `id` | Event ID |
| `level` / `levelValue` | Severity name / numeric (Critical=1 … Verbose=5) |
| `machine` | Source hostname |
| `category` | Symptom group (`power`, `disk`, `bugcheck`, `driver`, …) |
| `alwaysKeep` | `true` = never-noise signal; bypasses baseline-diff |
| `message` | Rendered message (trimmed to `MaxMessageChars`) |
| `data` | Named EventData fields, best-effort parsed |

A sibling `.meta.json` records host OS/build, collection window, role (live/baseline), and the query config used.

### LLM-ready bundle (the optimizer's output)
```jsonc
{
  "host":            { "machine": "...", "os": "...", "build": "..." },
  "collectionWindow":{ "fromUtc": "...", "toUtc": "..." },
  "focusTimeUtc":    "... or null",
  "summary": {
    "eventsConsidered": 0, "distinctSignatures": 0, "findingsReturned": 0,
    "droppedByBaseline": 0, "droppedByThreshold": 0, "droppedByBudget": 0,
    "tokenBudget": 8000, "estTokensUsed": 0, "baselineUsed": true
  },
  "findings": [
    {
      "rank": 1, "signature": "…", "category": "disk", "severity": "Error",
      "provider": "…", "channel": "System", "eventId": 153,
      "count": 42, "firstUtc": "…", "lastUtc": "…",
      "score": 0.0, "novelVsBaseline": true,
      "representativeMessage": "…", "keyFields": { }
    }
  ],
  "notableTrimmed": [ /* up to 10 one-line breadcrumbs of what got cut */ ],
  "droppedSummary": {
    "byBaselineCategory": { }, "byBudgetCategory": { },
    "note": "Counts preserved so nothing is silently lost..."
  }
}
```

Two design choices worth calling out: `findings` are **folded** (one entry per signature with a `count`), and **nothing is silently dropped** — `droppedSummary` always tells you what was trimmed and why, so an agent can ask for more by re-running with a bigger budget.

---

## Tuning knobs

| Knob | Where | Default | Raise it when… |
|------|-------|---------|----------------|
| `LookbackHours` | collector | 48 | the problem started days ago |
| `TokenBudget` | optimizer | 8000 | your model has room and you want more findings |
| `MaxFindings` | optimizer | 60 | broad/multi-fault investigations |
| `ScoreThreshold` | optimizer | 0.30 | too much marginal noise survives (raise it) |
| Severity / category weights | top of optimizer + `noise_filter.rs` | see file | you want disk/power ranked above app crashes, etc. |
| Query groups | `eventlog-queries.json` | 23 groups | you need a signature this set doesn't cover |
| ETW providers | `etw-providers.json` | 8 providers | you need a kernel provider not listed |

The query config and weight tables are **opinionated starting points, not universal truth.** Expect to add a few exclusions and adjust weights for your specific fleet.

---

## Where this fits in ShiroScout

- The **PowerShell collectors** (`Invoke-SSTelemetryCollection.ps1`, `Start-SSEtwTrace.ps1`) live where the Windows APIs are. Your Rust/Tauri backend invokes them as child processes — they're the data-acquisition layer.
- **`noise_filter.rs`** is the production form of Layer 3: the optimizer logic ported to Rust so the backend can reduce a bundle **in-process**, without spawning a second PowerShell process just to do text reduction. It mirrors the PS optimizer's pipeline exactly (and ships with unit tests). The PS optimizer stays useful for standalone/CLI runs and for validating the Rust port.
- The resulting bundle is what you feed to your **AI LLM agents** for programmatic root-cause and remediation, or hand to a remote support tech.

So: PowerShell collects → Rust optimizes (PS optimizer for CLI) → bundle → agents.

## Relationship to the current ShiroScout AI pipeline

The current `ai_analyze_session` command works but does filtering and analysis in one LLM call:

```
raw events (Get-EventLog dump)
  └→ ~500-line system prompt teaches the LLM how to filter
      └→ LLM does dual duty: noise removal + root cause analysis
```

This noise filtering pipeline **replaces, not supplements**, that approach:

```
raw events
  └→ Layer 2 Collector (targeted queries, only relevant event IDs)
      └→ NDJSON output (structured, canonical format)
          └→ Layer 3 Optimizer
              ├─ normalize (mask GUIDs, paths, hex, numbers)
              ├─ signature (SHA1 of provider|id|template)
              ├─ baseline diff (subtract known-good machine patterns)
              ├─ fold (1 entry per signature with count: N)
              ├─ score (severity × category × novelty × recency)
              └─ token budget (truncate to ~8K tokens)
                  └→ LLM-ready bundle (ranked findings, folded counts)
                      └→ LLM does ONLY: root cause + remediation
```

### What changes in the ShiroScout app during Wave 6.7 implementation

| Component | Current | After Wave 6.7 |
|-----------|---------|----------------|
| **LLM provider/model** | Unchanged (OpenRouter, Ollama, etc.) | Same models — no change needed |
| **Input data** | Raw event text dump | Pre-optimized bundle (ranked, folded, baseline-diffed) |
| **System prompt** | ~500 lines (filtering rules + Windows expertise) | ~50 lines (just "analyze this bundle") |
| **Lookback window** | ~24 hours (limited by context) | ~168 hours (folded findings fit same budget) |
| **Duplicate events** | Each line sent to LLM | Folded to `count: N` — huge token savings |
| **Baseline comparison** | None | Known-good baseline removes expected noise |
| **Token cost per call** | Higher (duplicates + big prompt) | Lower (compact bundle + small prompt) |

**Validated incrementally:** The two paths run side-by-side until the bundle approach proves equal or better, then the old path becomes a fallback.

### Long-standing prompts vs. the noise filter

The existing `ai_analyze_session` system prompt (**~500 lines in `main.rs`**) is the *current* noise filter — it manually tells the LLM:
- "Ignore TPM/SecureBoot/Battery/Firmware events on VMs"
- "Extract exit codes, hex errors, HRESULT values"
- "Classify into PERMISSIONS/NETWORK/DEPENDENCY/etc."
- "Fold similar events mentally"

The noise filtering pipeline **automates all of this in code** — cheaper, deterministic, and no token overhead. The system prompt shrinks to purely analytical instructions. The model you keep; the data and the prompt both improve.

So: PowerShell collects → Rust optimizes (PS optimizer for CLI) → bundle → agents.

---

## Honest caveats (the irreducible human touchpoints)

These exist no matter how good the code is. Better to name them than pretend they're solved.

- **Baseline quality is a human judgment call.** Someone has to *designate* a machine "known-good," and a good baseline drifts: it's only valid for a similar **OS build and hardware model.** A baseline from a different Windows build or a different laptop SKU will subtract the wrong things. Capture baselines per build/model and refresh them after major updates. This is the single biggest lever and it's not automatable away.
- **The curated lists are opinionated, not exhaustive.** The 23 query groups and 8 ETW providers cover the common desktop/laptop failure classes (power, bugcheck, hardware/WHEA, disk/SMART, drivers, services, app crashes, perf, profile, GPO, updates, network). Your environment will have a noisy app or a vendor agent that needs its own exclusion, and possibly a failure signature nobody anticipated. Plan to tune.
- **Live ETW costs something.** It needs administrator rights and has a real (small) performance impact while tracing. It's for active-repro cases, not always-on collection. For most tickets, the post-hoc Layer 2 collector is enough.
- **Sysmon is optional and security-leaning.** It's included because the source material called for it and it's genuinely useful for process/driver-level problems, but it's not required for ordinary crash/power/disk triage and it's a heavier thing to deploy.
- **The "semantic filtering" here is template folding, not embeddings.** Layer 3 masks volatile tokens (GUIDs, paths, hex, numbers) and folds identical signatures. That's dependency-free and does the bulk of the real token savings — but it is **not** the embedding-based semantic clustering the source material's "up to 40%" figure refers to. True embedding/semantic reduction (cluster near-duplicate *but textually different* lines by meaning) is a worthwhile **future layer** you can bolt onto the optimizer's output. The honest version: this gets you most of the way cheaply; embeddings are the optional last mile.

---

## What this is NOT

- **Not a SIEM.** No long-term retention, correlation engine, alerting, or dashboards. It's a point-in-time reducer that produces one bundle for one investigation.
- **Not a security/EDR product.** The optional Sysmon piece leans that way, but the system as a whole is built for *troubleshooting fidelity*, not threat detection.
- **Not a replacement for a tech's judgment.** It hands the agent (or human) clean, ranked signal. Deciding what to *do* about it is still the job.

---

## File inventory

```
shiroscout-telemetry-filtering/
├── README.md                                  (this file)
├── config/
│   ├── eventlog-queries.json                  Layer 2 — the 23 curated query groups
│   ├── etw-providers.json                     Layer 1 — curated kernel ETW providers
│   └── sysmon-troubleshooting.xml             Layer 2b — optional lean Sysmon config
├── scripts/
│   ├── Invoke-SSTelemetryCollection.ps1       Layer 2 collector  (run first)
│   ├── Optimize-SSDiagnosticBundle.ps1        Layer 3 optimizer  (run second)
│   └── Start-SSEtwTrace.ps1                    Layer 1 live ETW   (optional, admin)
└── rust/
    └── noise_filter.rs                        Layer 3 optimizer, Rust port for Tauri
```
