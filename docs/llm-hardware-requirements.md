# ShiroScout — LLM Local Inference Hardware Requirements

Applies to Ollama and LM Studio local providers. Cloud providers (Anthropic, OpenAI, Gemini, DeepSeek, etc.) have no local hardware requirements.

---

## Minimum Hardware (Entry-Level)

Gets you into the "instant speed" zone for standard 7B/8B models running at 4-bit or 5-bit quantization.

| Component | Requirement | Notes |
|-----------|------------|-------|
| **GPU** | Nvidia RTX 3060 (12GB) or RTX 4060 Ti (16GB) | 12GB VRAM minimum for model weights + KV cache. Nvidia required — Ollama and LM Studio use CUDA. |
| **System RAM** | 32GB DDR4 or DDR5 | 16GB is too tight; 32GB ensures the OS and background tools don't swap to disk. |
| **CPU** | Intel i5/i7 12th Gen+ or AMD Ryzen 5/7 5000 series+ | Modern with decent single-core speeds. The GPU does the heavy lifting. |

---

## Recommended Hardware (Sweet Spot)

For massive Event Viewer log exports, deeply nested PowerShell scripts, or running 14B+ reasoning models.

| Component | Requirement | Notes |
|-----------|------------|-------|
| **GPU** | Nvidia RTX 3090 or RTX 4090 (24GB) | 24GB VRAM is the gold standard. Runs 14B models uncompressed, 32B models with light quantization. |
| **System RAM** | 64GB DDR5 (6000MHz+) | Zero friction between OS, tools, and GPU for heavy log analysis workloads. |
| **CPU** | Intel i7/i9 14th Gen+ or AMD Ryzen 7/9 7000/9000+ | 8+ Performance Cores recommended. |

---

## Summary Rule of Thumb

> **Look for a machine with at least an Nvidia GPU with 12GB VRAM, paired with 32GB of system memory.**
> This shifts the experience from "horrible lag" to "instant answers."

---

## Recommended Models (GPU Required)

Once a compatible GPU is available, these models replace tiny CPU-only alternatives:

| Model | Min VRAM | Best Use Case |
|-------|----------|---------------|
| `qwen2.5-coder:7b` (or `14b`) | 12GB – 16GB | Raw PowerShell syntax, scripting logic, and structural programming. Unmatched for code. |
| `deepseek-r1:14b` (Distilled) | 16GB – 24GB | "Thinking" model. Paste a wall of cryptic Windows Event Viewer XML errors and it deduces the root cause. |
| `llama3.1:8b` | 12GB | Exceptional general IT helpdesk knowledge, hardware quirks, and OS troubleshooting. |
| `phi4-mini:3.8b` | 8GB | Lightweight local option for basic RCA tasks. Smaller, faster, but less capable than 7B+ models. |

---

## ShiroScout Modelfile

The project ships a `Modelfile` at the repo root that bakes the RCA system prompt into a named Ollama model (`shiroscout-engine`), eliminating ~600 tokens of system prompt cost on every analysis call.

```
ollama create shiroscout-engine -f ./Modelfile
```

To change the base model, edit the `FROM` line in the Modelfile and re-run the create command.