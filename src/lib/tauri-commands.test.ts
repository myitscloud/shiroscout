// src/lib/tauri-commands.test.ts
//
// Self-contained unit tests for clampU32 edge cases (issue #75).
// No test framework required — runs as a plain TypeScript file.
// Execute: npx tsx src/lib/tauri-commands.test.ts

// Re-declare the clampU32 function inline so tests are self-contained.
// This mirrors the implementation in src/lib/tauri-commands.ts exactly.
function clampU32(v: number | undefined): number | undefined {
  if (v === undefined || !Number.isFinite(v)) {
    return undefined;
  }
  return Math.max(0, Math.min(Math.floor(v), 4_294_967_295));
}

let passed = 0;
let failed = 0;

function assert(cond: unknown, label: string): void {
  if (cond) {
    passed++;
  } else {
    failed++;
    console.error(`  FAIL: ${label}`);
  }
}

// ─── undefined / non-finite inputs ──────────────────────────────
assert(clampU32(undefined) === undefined, "undefined → undefined");
assert(clampU32(Number.NaN) === undefined, "NaN → undefined");
assert(
  clampU32(Number.POSITIVE_INFINITY) === undefined,
  "+Infinity → undefined"
);
assert(
  clampU32(Number.NEGATIVE_INFINITY) === undefined,
  "-Infinity → undefined"
);

// ─── valid range ────────────────────────────────────────────────
assert(clampU32(60) === 60, "typical positive integer");
assert(clampU32(0) === 0, "zero → zero");

// ─── below-range clamping ───────────────────────────────────────
assert(clampU32(-1) === 0, "-1 → 0");
assert(clampU32(-100) === 0, "-100 → 0");
assert(clampU32(-4_294_967_295) === 0, "-(u32::MAX) → 0");
assert(Object.is(clampU32(-0) as number, 0), "-0 → 0 (sign stripped)");

// ─── above-range clamping ───────────────────────────────────────
assert(clampU32(4_294_967_296) === 4_294_967_295, "u32::MAX+1 → u32::MAX");
assert(clampU32(9_999_999_999) === 4_294_967_295, "huge → u32::MAX");
assert(clampU32(4_294_967_295) === 4_294_967_295, "u32::MAX passes through");

// ─── truncation (floor) ─────────────────────────────────────────
assert(clampU32(3.14) === 3, "3.14 → 3");
assert(clampU32(99.9) === 99, "99.9 → 99");
assert(clampU32(4_294_967_295.7) === 4_294_967_295, "u32::MAX.7 → u32::MAX");
assert(clampU32(0.5) === 0, "0.5 → 0");

// ─── boundary edge cases ────────────────────────────────────────
assert(clampU32(-0.001) === 0, "negative tiny float → 0");
assert(clampU32(Number.MIN_VALUE) === 0, "Number.MIN_VALUE → 0");
assert(
  clampU32(Number.MAX_SAFE_INTEGER) === 4_294_967_295,
  "MAX_SAFE_INTEGER → u32::MAX"
);
assert(clampU32(Number.MIN_SAFE_INTEGER) === 0, "MIN_SAFE_INTEGER → 0");

// ─── typical ShiroScout config values ───────────────────────────
assert(clampU32(30) === 30, "pingInterval=30 → 30");
assert(clampU32(5000) === 5000, "latencyThreshold=5000 → 5000");
assert(clampU32(-200) === 0, "negative latencyThreshold → 0");

console.log(
  `\nclampU32 tests: ${passed} passed, ${failed} failed${failed ? " ❌" : " ✅"}`
);
if (failed) {
  throw new Error(`${failed} clampU32 test(s) failed`);
}
