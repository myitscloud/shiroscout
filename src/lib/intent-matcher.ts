// src/lib/intent-matcher.ts
//
// Hybrid keyword-intent matcher for the AI Diagnostics chat.
// Loads the local intent library (ai-intents.json) and matches
// non-technical user symptom descriptions to available PowerShell
// commands. Falls back to full LLM when confidence is below threshold.
//
// Safety tiers:
//   BASIC    → auto-present the fix immediately
//   ADVANCED → present with confirmation gate
//   HIGH RISK → double-confirm with reboot/data-loss warnings

// ─── Types ────────────────────────────────────────────────────

export type SafetyTier = "BASIC" | "ADVANCED" | "HIGH RISK";

export interface ProblemScenario {
  problem: string;
  symptoms: string[];
  whyItWorks: string;
  preconditions: string[];
  postconditions: string[];
}

export interface UserSearchPhrase {
  phrase: string;
  intent: string;
}

export interface IntentCommand {
  id: string;
  buttonName: string;
  category: string;
  powershellCommand: string;
  tauriCommand: string;
  tauriArgs?: Record<string, unknown>;
  safetyTier: SafetyTier;
  safetyLevel: number;
  problemScenarios: ProblemScenario[];
  userSearchPhrases: UserSearchPhrase[];
  relevantEventIds: number[];
  keywords: string[];
  rebootRequired?: boolean;
  background?: boolean;
  durationEstimate?: string;
  confirmationRequired?: boolean;
}

export interface IntentLibrary {
  version: string;
  generatedAt: string;
  sourceFiles: string[];
  totalCommands: number;
  commands: IntentCommand[];
}

export interface MatchResult {
  command: IntentCommand;
  score: number;
  phraseMatches: string[];
  keywordMatches: string[];
  safetyResponse: string;
}

export type MatchOutcome =
  | { type: "high"; result: MatchResult }
  | { type: "medium"; results: MatchResult[] }
  | { type: "low"; results: MatchResult[] }
  | { type: "none"; results: MatchResult[] };

// ─── Stop words for tokenization ──────────────────────────────

const STOP_WORDS = new Set([
  "a", "an", "the", "is", "are", "was", "were", "be", "been", "being",
  "have", "has", "had", "do", "does", "did", "will", "would", "could",
  "should", "may", "might", "can", "shall", "to", "of", "in", "for",
  "on", "with", "at", "by", "from", "as", "into", "through", "during",
  "before", "after", "above", "below", "between", "out", "off", "over",
  "under", "again", "further", "then", "once", "here", "there", "when",
  "where", "why", "how", "all", "both", "each", "few", "more", "most",
  "other", "some", "such", "no", "nor", "not", "only", "own", "same",
  "so", "than", "too", "very", "just", "because", "but", "and", "or",
  "if", "while", "that", "this", "it", "its", "me", "my", "i", "im",
  "ive", "you", "your", "he", "she", "they", "them", "we", "us",
  "about", "get", "got", "getting", "got", "really", "actually",
  "please", "help", "something", "anything", "anyone", "someone",
  "try", "trying", "tried", "need", "want", "wont", "dont", "cant",
]);

// ─── Tokenizer ────────────────────────────────────────────────

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t));
}

// ─── Longest Common Subsequence Ratio ─────────────────────────
// Returns a score between 0 and 1

function lcsRatio(a: string, b: string): number {
  const aLen = a.length;
  const bLen = b.length;
  if (aLen === 0 || bLen === 0) return 0;

  // Build LCS table
  const dp: number[][] = Array.from({ length: aLen + 1 }, () =>
    new Array(bLen + 1).fill(0)
  );
  for (let i = 1; i <= aLen; i++) {
    for (let j = 1; j <= bLen; j++) {
      if (a[i - 1] === b[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }
  return (2 * dp[aLen][bLen]) / (aLen + bLen);
}

// ─── Phrase match scoring ─────────────────────────────────────

function phraseScore(query: string, phrases: UserSearchPhrase[]): number {
  const qLower = query.toLowerCase().trim();
  let bestScore = 0;

  for (const p of phrases) {
    const score = lcsRatio(qLower, p.phrase.toLowerCase());
    if (score > bestScore) bestScore = score;
  }
  return bestScore;
}

// ─── Keyword match scoring ────────────────────────────────────

function keywordScore(queryTokens: string[], keywords: string[]): number {
  if (keywords.length === 0) return 0;
  let hits = 0;
  for (const token of queryTokens) {
    // Also check partial matches (e.g., "browser" matches "browser")
    for (const kw of keywords) {
      if (kw.includes(token) || token.includes(kw)) {
        hits++;
        break;
      }
    }
  }
  return hits / Math.max(queryTokens.length, keywords.length);
}

// ─── Main matching function ───────────────────────────────────
//
// Algorithm:
//   1. Tokenize user query (lowercase, remove stop words)
//   2. For each command in the intent library:
//      a. Score against userSearchPhrases (LCS ratio, 70% weight)
//      b. Score against keywords (token overlap, 30% weight)
//      c. Composite score = phrase * 0.7 + keyword * 0.3
//   3. Sort by composite score descending
//   4. Apply thresholds:
//      ≥ 0.80 → HIGH confidence
//      ≥ 0.60 → MEDIUM confidence
//      ≥ 0.40 → LOW confidence
//      < 0.40 → LLM fallback (no match)

export function matchIntent(
  query: string,
  library: IntentLibrary
): MatchOutcome {
  const tokens = tokenize(query);
  const results: MatchResult[] = [];

  for (const cmd of library.commands) {
    const pScore = phraseScore(query, cmd.userSearchPhrases);
    const kScore = keywordScore(tokens, cmd.keywords);
    const composite = pScore * 0.7 + kScore * 0.3;

    if (composite > 0.25) {
      // Collect which phrases matched (for transparency)
      const qLower = query.toLowerCase().trim();
      const phraseMatches = cmd.userSearchPhrases
        .filter((p) => lcsRatio(qLower, p.phrase.toLowerCase()) > 0.4)
        .map((p) => p.phrase);

      const keywordMatches = cmd.keywords.filter(
        (kw) =>
          tokens.some((t) => kw.includes(t) || t.includes(kw))
      );

      // Build safety-aware response text
      let safetyResponse: string;
      switch (cmd.safetyTier) {
        case "BASIC":
          safetyResponse = `I found a fix: **${cmd.buttonName}**. ${cmd.problemScenarios[0]?.whyItWorks ?? ""} Ready to run it now?`;
          break;
        case "ADVANCED":
          safetyResponse = `I can help with **${cmd.buttonName}**. This will ${cmd.problemScenarios[0]?.symptoms.slice(0, 2).join(" and ") ?? "make changes to your system"}. ${
            cmd.rebootRequired ? "⚠️ A reboot is required afterward." : ""
          } Ready to proceed?`;
          break;
        case "HIGH RISK":
          safetyResponse = `⚠️ **WARNING: High-Risk Action**\n\nI found **${
            cmd.buttonName
          }** which addresses your issue. However, this is a _high-risk_ operation: ${
            cmd.problemScenarios[0]?.whyItWorks ?? ""
          } ${
            cmd.rebootRequired
              ? "This WILL require a reboot and may take 30-120 minutes."
              : "This CANNOT be undone."
          }\n\nAre you absolutely sure you want to proceed?`;
          break;
        default:
          safetyResponse = `I found a potential fix: **${cmd.buttonName}**. Would you like to try it?`;
      }

      results.push({
        command: cmd,
        score: composite,
        phraseMatches,
        keywordMatches,
        safetyResponse,
      });
    }
  }

  // Sort by score descending
  results.sort((a, b) => b.score - a.score);

  // Apply thresholds
  if (results.length === 0) {
    return { type: "none", results: [] };
  }

  const top = results[0].score;

  if (top >= 0.80) {
    return { type: "high", result: results[0] };
  }
  if (top >= 0.60) {
    return { type: "medium", results: results.slice(0, 3) };
  }
  if (top >= 0.40) {
    return { type: "low", results: results.slice(0, 3) };
  }

  return { type: "none", results: results.slice(0, 5) };
}

// ─── Format the match into a chat message ─────────────────────

export function formatMatchMessage(
  outcome: MatchOutcome
): string | null {
  switch (outcome.type) {
    case "high": {
      return outcome.result.safetyResponse;
    }
    case "medium": {
      const list = outcome.results
        .map(
          (r) =>
            `- **${r.command.buttonName}** (${r.command.category}, ${r.command.safetyTier}): ${
              r.command.problemScenarios[0]?.symptoms.slice(0, 2).join("; ") ?? "No details available"
            }`
        )
        .join("\n");
      return `I found ${outcome.results.length} possible fixes for your issue. Here are the most relevant:\n\n${list}\n\nWhich one sounds like your situation?`;
    }
    case "low": {
      const list = outcome.results
        .map(
          (r) =>
            `- **${r.command.buttonName}** (${Math.round(r.score * 100)}% chance match)`
        )
        .join("\n");
      return `I'm not entirely sure, but here are a few possibilities:\n\n${list}\n\nDo any of these match what you're experiencing? If not, I can run a deeper analysis.`;
    }
    case "none":
    default:
      return null; // no match → LLM fallback
  }
}

// ─── Load the intent library from the JSON file ───────────────

let cachedLibrary: IntentLibrary | null = null;

export async function loadIntentLibrary(): Promise<IntentLibrary> {
  if (cachedLibrary) return cachedLibrary;

  try {
    // Dynamic import of the JSON file
    const mod = await import("@/config/ai-intents.json");
    cachedLibrary = (mod.default ?? mod) as IntentLibrary;
    return cachedLibrary;
  } catch {
    // Return empty library if file not found
    const empty: IntentLibrary = {
      version: "0.0.0",
      generatedAt: new Date().toISOString(),
      sourceFiles: [],
      totalCommands: 0,
      commands: [],
    };
    cachedLibrary = empty;
    return empty;
  }
}

// ─── Greeting text ────────────────────────────────────────────

export const AI_GREETING = `How may I help you today? You can describe what's wrong in plain English. For example:

• "I am using a web browser and cannot get to Google.com"
• "My printer is frozen"
• "My computer keeps freezing up"
• "I can't connect to the internet but I'm on WiFi"
• "Windows updates keep failing to install"

I'll find the right automated tool to fix it. What's happening?`;

// ─── System prompt augmentation for LLM fallback ──────────────

export function buildAugmentedSystemPrompt(
  library: IntentLibrary,
  basePrompt: string
): string {
  if (library.commands.length === 0) return basePrompt;

  const commandList = library.commands
    .map(
      (c) =>
        `- ${c.buttonName} [${c.safetyTier}] (${c.category}): addresses ${
          c.problemScenarios[0]?.symptoms.slice(0, 2).join(", ") ?? "various issues"
        }`
    )
    .join("\n");

  return `${basePrompt}

You have access to the following local diagnostic and repair tools. When a user describes symptoms that match one of these tools, suggest it directly with the exact button name. Do NOT suggest commands not in this list.

Available Tools:
${commandList}
`;
}