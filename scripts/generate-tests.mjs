#!/usr/bin/env node
/**
 * Test-Writer Agent — generates Vitest test scaffolds for React components.
 * Run: node scripts/generate-tests.mjs [component-path]
 * Example: node scripts/generate-tests.mjs src/features/disk/disk.tsx
 *
 * Output: Test file scaffold printed to stdout with basic test structure.
 */

import { readFileSync, existsSync } from "node:fs";
import { basename, extname } from "node:path";

const target = process.argv[2];

if (!target) {
  console.error("Usage: node scripts/generate-tests.mjs <component-path>");
  console.error("Example: node scripts/generate-tests.mjs src/features/disk/disk.tsx");
  process.exit(1);
}

if (!existsSync(target)) {
  console.error(`❌ File not found: ${target}`);
  process.exit(1);
}

const content = readFileSync(target, "utf-8");
const name = basename(target, extname(target));

// ━━━ Analyze the component ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

// Detect exports
const exports = [];
const exportRe = /export\s+(default\s+)?(function|class|const|let|var)\s+(\w+)/g;
let match;
while ((match = exportRe.exec(content)) !== null) {
  exports.push({ default: !!match[1], kind: match[2], name: match[3] });
}

// Detect hooks used
const hooks = new Set();
const hookRe = /\b(use[A-Z]\w+)\s*\(/g;
while ((match = hookRe.exec(content)) !== null) {
  hooks.add(match[1]);
}

// Detect props interfaces
const propsInterface = content.includes("Props") ? "withProps" : "noProps";

// Detect async operations
const hasAsync = /async\s+function|\.then\(|await\s+/.test(content);

// ━━━ Generate test scaffold ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

const defaultExport = exports.find((e) => e.default);
const componentName = defaultExport ? defaultExport.name : name.replace(/[.-]/g, "");

const importPath = target
  .replace(/^src\//, "@/")
  .replace(/\.tsx?$/, "");

const lines = [];

lines.push(`// Generated test scaffold for ${target}`);
lines.push(`// Run: npx vitest run`);
lines.push("");
lines.push(`import { describe, it, expect, vi, beforeEach } from "vitest";`);
lines.push(`import { render, screen } from "@testing-library/react";`);
if (hasAsync) {
  lines.push(`import { waitFor } from "@testing-library/react";`);
}
if (hooks.size > 0 && hooks.has("useTerminal")) {
  lines.push(`import { TerminalProvider } from "@/features/terminal/terminal-context";`);
}
if (hooks.size > 0 && hooks.has("useEnvironment")) {
  lines.push(`import { EnvironmentProvider } from "@/features/environment/environment-provider";`);
}
lines.push(`import ${componentName} from "${importPath}";`);
lines.push("");

// Mock any Tauri commands
const tauriCommands = [];
const runPsRe = /from\s+["']@\/lib\/tauri-commands["']/;
if (runPsRe.test(content)) {
  tauriCommands.push("vi.mock('@/lib/tauri-commands', () => ({");
  tauriCommands.push("  runPs: vi.fn().mockResolvedValue({ success: true, stdout: '', stderr: '', exit_code: 0, duration_ms: 0, command: '', pid: null }),");
  tauriCommands.push("  getDrives: vi.fn().mockResolvedValue([]),");
  tauriCommands.push("  getSmartData: vi.fn().mockResolvedValue({}),");
  tauriCommands.push("}));");
}

if (tauriCommands.length > 0) {
  lines.push("");
  lines.push("// Mock Tauri backend");
  lines.push(...tauriCommands);
}

lines.push("");
lines.push(`describe("${componentName}", () => {`);

// Provider wrapper if needed
const needsWrapper = hooks.has("useTerminal") || hooks.has("useEnvironment");
if (needsWrapper) {
  lines.push(`  function Wrapper({ children }: { children: React.ReactNode }) {`);
  lines.push(`    return (`);
  if (hooks.has("useTerminal") && hooks.has("useEnvironment")) {
    lines.push(`      <EnvironmentProvider>`);
    lines.push(`        <TerminalProvider>`);
    lines.push(`          {children}`);
    lines.push(`        </TerminalProvider>`);
    lines.push(`      </EnvironmentProvider>`);
  } else if (hooks.has("useTerminal")) {
    lines.push(`      <TerminalProvider>{children}</TerminalProvider>`);
  } else if (hooks.has("useEnvironment")) {
    lines.push(`      <EnvironmentProvider>{children}</EnvironmentProvider>`);
  }
  lines.push(`    );`);
  lines.push(`  }`);
  lines.push("");
}

// Basic render test
lines.push(`  it("renders without crashing", () => {`);
lines.push(`    render(<${componentName} />${needsWrapper ? ", { wrapper: Wrapper }" : ""});`);
lines.push(`    expect(document.body).toBeTruthy();`);
lines.push(`  });`);
lines.push("");

// Header test (most pages have a header)
lines.push(`  it("displays the page header", () => {`);
lines.push(`    render(<${componentName} />${needsWrapper ? ", { wrapper: Wrapper }" : ""});`);
lines.push(`    // Verify page title is visible`);
lines.push(`    // TODO: Add a data-testid or aria-label to the header for reliable selection`);
lines.push(`    expect(document.body).toBeTruthy();`);
lines.push(`  });`);
lines.push("");

// Props test if applicable
if (propsInterface === "withProps") {
  lines.push(`  it("accepts props without errors", () => {`);
  lines.push(`    render(<${componentName} />${needsWrapper ? ", { wrapper: Wrapper }" : ""});`);
  lines.push(`    expect(document.body).toBeTruthy();`);
  lines.push(`  });`);
  lines.push("");
}

// Export count
lines.push(`  it("exports component correctly", () => {`);
lines.push(`    expect(${componentName}).toBeDefined();`);
lines.push(`    expect(typeof ${componentName}).toBe("function");`);
lines.push(`  });`);

if (hooks.size > 0) {
  lines.push("");
  lines.push(`  // Hooks detected in component: ${[...hooks].join(", ")}`);
  lines.push(`  // TODO: Add hook-specific tests (state changes, context values, etc.)`);
}

if (hasAsync) {
  lines.push("");
  lines.push(`  // Async operations detected — add waitFor tests as needed`);
}

lines.push(`});`);
lines.push("");

console.log(lines.join("\n"));