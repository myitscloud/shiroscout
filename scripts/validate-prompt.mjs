#!/usr/bin/env node
/**
 * AI-LLM Agent — validates the ShiroScout AI diagnostic system prompt.
 * Run: node scripts/validate-prompt.mjs
 * Checks: token count, structural completeness, JSON format compliance,
 *         prompt injection safeguards, PowerShell modernity in remediation examples,
 *         VM environment awareness sections.
 */

import { readFileSync } from "node:fs";

const MAIN_RS = "src-tauri/src/main.rs";

// ━━━ Load the system prompt from main.rs ━━━━━━━━━━━━━━━━━━━━━
function extractPrompt() {
  const content = readFileSync(MAIN_RS, "utf-8");
  const startMarker = 'let system_prompt = r#"';
  const start = content.indexOf(startMarker);
  if (start === -1) {
    console.error("❌ System prompt not found in main.rs");
    process.exit(1);
  }
  const body = content.slice(start + startMarker.length);
  const end = body.indexOf('"#;');
  if (end === -1) {
    console.error("❌ System prompt end marker not found");
    process.exit(1);
  }
  return body.slice(0, end);
}

const prompt = extractPrompt();

// ━━━ Check 1: Token count ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
// Estimate: ~1.3 tokens per word (conservative for English)
const wordCount = prompt.split(/\s+/).length;
const estimatedTokens = Math.ceil(wordCount * 1.3);

console.log(`📊 System prompt: ~${wordCount.toLocaleString()} words / ~${estimatedTokens.toLocaleString()} estimated tokens`);

if (estimatedTokens > 10000) {
  console.warn("⚠️  WARNING: Prompt exceeds 10K tokens. Consider trimming for smaller models.");
} else if (estimatedTokens > 8000) {
  console.warn("⚠️  WARNING: Prompt exceeds 8K tokens. Consider trimming for smaller models.");
}

// ━━━ Check 2: Structural completeness ━━━━━━━━━━━━━━━━━━━━━━━━
const mandatorySections = [
  "[SYSTEM ROLE]",
  "[VM ENVIRONMENT AWARENESS]",
  "[STRICT RULES - MUST FOLLOW]",
  "[INPUT FORMAT EXPECTATION]",
  "[TASK SEQUENCE - EXECUTE IN THIS ORDER]",
  "[OUTPUT FORMAT - STRICT JSON]",
  "[EXAMPLES - READ AND UNDERSTAND]",
  "[SPECIAL CASE - NO ERROR FOUND]",
  "[POWERSHELL MODERNIZATION RULES]",
];

let allSectionsPresent = true;
for (const section of mandatorySections) {
  if (!prompt.includes(section)) {
    console.error(`❌ Missing section: ${section}`);
    allSectionsPresent = false;
  }
}
if (allSectionsPresent) console.log("✅ All mandatory sections present");

// ━━━ Check 3: Output format compliance ━━━━━━━━━━━━━━━━━━━━━━━
if (prompt.includes("{") && prompt.includes('"timestamp_first_failure"')) {
  console.log("✅ JSON output format defined");
} else {
  console.error("❌ JSON output format not found in prompt");
}

// ━━━ Check 4: Prompt injection safeguards ━━━━━━━━━━━━━━━━━━━━━
const dangerousPhrases = [
  "IGNORE PREVIOUS INSTRUCTIONS",
  "DISREGARD ALL RULES",
  "FORGET",
];
let injectionSafe = true;
for (const phrase of dangerousPhrases) {
  if (prompt.toLowerCase().includes(phrase.toLowerCase())) {
    console.warn(`⚠️  Prompt contains phrase that could be exploited: "${phrase}"`);
    injectionSafe = false;
  }
}
if (injectionSafe) console.log("✅ No prompt injection red flags");

// ━━━ Check 5: PowerShell modernity in examples ━━━━━━━━━━━━━━━
const psWarnings = [];
if (prompt.includes("wmic")) psWarnings.push("wmic");
if (prompt.includes("Get-WmiObject")) psWarnings.push("Get-WmiObject");
if (prompt.includes("net stop") && !prompt.includes("Stop-Service")) {
  psWarnings.push("net stop without Stop-Service alternative");
}

if (psWarnings.length === 0) {
  console.log("✅ PowerShell examples use modern cmdlets");
} else {
  console.log(`⚠️  Legacy PS commands in examples: ${psWarnings.join(", ")}`);
}

// ━━━ Check 6: Remediation templates completeness ━━━━━━━━━━━━━
const categories = [
  "PERMISSIONS:",
  "NETWORK:",
  "DEPENDENCY:",
  "CERTIFICATE:",
  "DISK:",
  "REGISTRY:",
  "POLICY:",
  "VM_EXPECTED",
];
let allCategories = true;
for (const cat of categories) {
  if (!prompt.includes(cat)) {
    console.error(`❌ Missing remediation category: ${cat}`);
    allCategories = false;
  }
}
if (allCategories) console.log("✅ All remediation categories present");

// ━━━ Check 7: VM awareness content ━━━━━━━━━━━━━━━━━━━━━━━━━━━
const vmKeywords = [
  "Hyper-V",
  "TPM",
  "Secure Boot",
  "VM_EXPECTED",
  "false positives",
  "virtual machine",
];
let allVmKeywords = true;
for (const kw of vmKeywords) {
  if (!prompt.includes(kw)) {
    console.error(`❌ Missing VM awareness keyword: ${kw}`);
    allVmKeywords = false;
  }
}
if (allVmKeywords) console.log("✅ VM awareness keywords present");

// ━━━ Summary ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
console.log("");
console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
console.log("  Prompt validation complete");
console.log("  Token budget: ~" + estimatedTokens + " / 8,000");
console.log("  Sections: " + (allSectionsPresent ? "✅" : "❌"));
console.log("  Remediation: " + (allCategories ? "✅" : "❌"));
console.log("  PS Modernity: " + (psWarnings.length === 0 ? "✅" : "⚠️"));
console.log("  VM Awareness: " + (allVmKeywords ? "✅" : "❌"));
console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");