#!/usr/bin/env node
/**
 * ShiroScout Reviewer Agent — project-specific code quality rules.
 * Run: node scripts/shiroscout-rules.mjs
 * CI: Always runs in CI, fails on violations.
 */

import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, extname } from "node:path";

const ROOT = process.env.GITHUB_WORKSPACE || ".";
const VIOLATIONS = [];

// ━━━ Rule 1: PowerShell Modernity ━━━━━━━━━━━━━━━━━━━━━━━━━━━━
function checkPsModernity(filePath, content) {
  const lines = content.split("\n");

  // Detect wmic
  lines.forEach((line, i) => {
    if (/\bwmic\b/i.test(line)) {
      VIOLATIONS.push(
        `[PS-MODERNITY] ${filePath}:${i + 1} — wmic is deprecated since Win10 21H1 (removed in Win11 24H2+). Use Get-CimInstance instead.`
      );
    }
    if (/\bGet-WmiObject\b/i.test(line)) {
      VIOLATIONS.push(
        `[PS-MODERNITY] ${filePath}:${i + 1} — Get-WmiObject is legacy DCOM. Use Get-CimInstance instead.`
      );
    }
    if (/\bnet stop\b|\bnet start\b/i.test(line) && !/winsock|tcpip|wuauserv/.test(line)) {
      VIOLATIONS.push(
        `[PS-MODERNITY] ${filePath}:${i + 1} — 'net stop/start' is legacy. Prefer Stop-Service/Start-Service cmdlets for Windows services.`
      );
    }
    if (/\bInvoke-WmiMethod\b/i.test(line)) {
      VIOLATIONS.push(
        `[PS-MODERNITY] ${filePath}:${i + 1} — Invoke-WmiMethod is legacy DCOM. Use Invoke-CimMethod instead.`
      );
    }
  });
}

// ━━━ Rule 2: Tauri Command Security Gates ━━━━━━━━━━━━━━━━━━━━━
function checkTauriSecurity(filePath, content) {
  // This is a heuristic — the full Rust AST check is in ci.yml via clippy
  if (filePath.endsWith(".rs") && content.includes("tauri::command")) {
    const hasStateParam = content.includes("state: tauri::State");
    const hasAuthCheck = content.includes("check_authorized");
    if (hasStateParam && !hasAuthCheck) {
      // Only flag if it looks like a destructive command (has Service, Process, Kill, Stop, Start)
      if (/kill|stop|start|restart|delete|remove|disable|reset|execute/i.test(content)) {
        VIOLATIONS.push(
          `[TAURI-SEC] ${filePath} — Tauri command accepts state but may be missing check_authorized() gate. Verify manually.`
        );
      }
    }
  }
}

// ━━━ Rule 3: Hook Dependency Arrays ━━━━━━━━━━━━━━━━━━━━━━━━━
function checkHookDeps(filePath, content) {
  const lines = content.split("\n");
  for (let i = 0; i < lines.length; i++) {
    if (
      lines[i].includes("eslint-disable-next-line react-hooks/exhaustive-deps") ||
      lines[i].includes("biome-ignore lint/correctness/useExhaustiveDependencies")
    ) {
      VIOLATIONS.push(
        `[HOOK-DEPS] ${filePath}:${i + 1} — Explicit dependency suppression found. Verify the exclusion is intentional and documented.`
      );
    }
  }
}

// ━━━ Rule 4: Direct invoke() calls (should use tauri-commands.ts wrappers) ━━
function checkTauriInvoke(filePath, content) {
  if (filePath.endsWith(".tsx") || filePath.endsWith(".ts")) {
    const isTauriCommandsFile = filePath.includes("tauri-commands");
    // Check for direct invoke() calls in non-wrapper files
    if (!isTauriCommandsFile && /\binvoke\s*\(\s*["']/.test(content)) {
      const lines = content.split("\n");
      lines.forEach((line, i) => {
        if (/\binvoke\s*\(\s*["']/.test(line) && !/import.*invoke/.test(line)) {
          VIOLATIONS.push(
            `[TAURI-INVOKE] ${filePath}:${i + 1} — Direct invoke() call found. Use typed wrapper from @/lib/tauri-commands.ts instead.`
          );
        }
      });
    }
  }
}

// ━━━ Rule 5: Unused SimpleTable references ━━━━━━━━━━━━━━━━━━━━━
function checkSimpleTable(filePath, content) {
  if (filePath.endsWith(".tsx") && /\bSimpleTable\b/.test(content)) {
    VIOLATIONS.push(
      `[COMPONENT] ${filePath} — Uses deprecated SimpleTable component. Migrate to proper table component.`
    );
  }
}

// ━━━ Walk all source files ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
function walk(dir) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      if (entry === "node_modules" || entry === "dist" || entry === "target") continue;
      walk(full);
    } else {
      const ext = extname(entry);
      if ([".tsx", ".ts", ".rs"].includes(ext)) {
        try {
          const content = readFileSync(full, "utf-8");
          checkPsModernity(full, content);
          checkTauriSecurity(full, content);
          checkHookDeps(full, content);
          checkTauriInvoke(full, content);
          checkSimpleTable(full, content);
        } catch { /* binary or unreadable */ }
      }
    }
  }
}

walk(join(ROOT, "src"));
walk(join(ROOT, "src-tauri", "src"));

// ━━━ Report ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
if (VIOLATIONS.length > 0) {
  console.log(`\n❌ ShiroScout Rules — ${VIOLATIONS.length} violation(s) found:\n`);
  VIOLATIONS.forEach((v) => console.log(`  ${v}`));
  console.log("");
  process.exit(1);
} else {
  console.log("✅ ShiroScout Rules — all checks passed\n");
}