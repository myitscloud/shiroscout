#!/usr/bin/env python3
"""
scripts/migrate-useSs.py

Migrates all feature .tsx files from static `ss` import to reactive `useSs()` hook.

Strategy:
1. Find all .tsx files in src/features/ that import { ss } from theme
2. Replace the import: { ss } -> { useSs }
3. For each React component function/arrow-function in the file,
   add `const ss = useSs();` as the first line inside the function body
4. All existing `ss.xxx` references continue to work unchanged

This is a best-effort script. Some edge cases may need manual fixes.
Run `npm run build` after to catch any issues.
"""

import os
import re
import sys

FEATURES_DIR = os.path.join("src", "features")

# Pattern to match the import line
IMPORT_PATTERN = re.compile(
    r'import\s*\{\s*ss\s*(,\s*useSs)?\s*\}\s*from\s*["\']@/features/shell/theme["\']'
)

# Patterns for function/component declarations
# We look for: export function Foo(..., export default function Foo(..., function Foo(...
FUNC_PATTERNS = [
    # export function ComponentName({props}) {
    re.compile(
        r'((?:export\s+)?(?:default\s+)?function\s+(\w+)\s*\(\s*(?:\{[^}]*\}|[^)]*)\s*\)\s*\{)'
    ),
    # const ComponentName = ({props}) => {
    re.compile(
        r'(const\s+(\w+)\s*=\s*(?:React\.)?(?:memo\()?\s*(?:\((?:\{[^}]*\}|[^)]*)\)|(\w+))\s*=>\s*\{)'
    ),
]


def has_useSs_in_function(content: str, match_end: int) -> bool:
    """Check if useSs() is already called within the first 300 chars after match_end."""
    snippet = content[match_end : match_end + 300]
    return "useSs()" in snippet


def process_file(filepath: str) -> bool:
    """Process a single file. Returns True if changes were made."""
    with open(filepath, "r", encoding="utf-8") as f:
        content = f.read()

    original = content

    # Skip if no ss import
    if not IMPORT_PATTERN.search(content):
        return False

    relpath = os.path.relpath(filepath)
    print(f"Processing: {relpath}")

    # Step 1: Replace import
    content = IMPORT_PATTERN.sub('import { useSs } from "@/features/shell/theme"', content)

    # Step 2: Find all function declarations and add `const ss = useSs();`
    changes = 0
    for pattern in FUNC_PATTERNS:
        for match in pattern.finditer(content):
            func_name = match.group(2) or match.group(3) or "anonymous"
            match_end = match.end()

            # Skip if useSs() already present
            if has_useSs_in_function(content, match_end):
                continue

            # Skip non-component functions (hooks, helpers)
            # Components are PascalCase or start with useXxx
            if func_name and func_name[0].islower() and not func_name.startswith("use"):
                continue

            # Insert `const ss = useSs();` after the opening brace
            insert_pos = match_end
            indent = "  "  # 2 spaces

            # Check if there's already content after the brace
            rest = content[insert_pos:].lstrip()
            if rest.startswith("\n"):
                # There's a newline after the brace, insert before it
                content = (
                    content[:insert_pos]
                    + f"\n{indent}const ss = useSs();"
                    + content[insert_pos:]
                )
            else:
                content = (
                    content[:insert_pos]
                    + f"\n{indent}const ss = useSs();"
                    + content[insert_pos:]
                )

            changes += 1
            print(f"  -> Added useSs() to '{func_name}'")

    if content != original:
        with open(filepath, "w", encoding="utf-8") as f:
            f.write(content)
        print(f"  ✓ Saved ({changes} components updated)")
        return True
    else:
        print("  - No changes needed")
        return False


def main():
    total_files = 0
    total_changed = 0

    for root, dirs, files in os.walk(FEATURES_DIR):
        # Skip node_modules
        dirs[:] = [d for d in dirs if d != "node_modules"]
        for fname in files:
            if fname.endswith(".tsx"):
                filepath = os.path.join(root, fname)
                try:
                    changed = process_file(filepath)
                    total_files += 1
                    if changed:
                        total_changed += 1
                except Exception as e:
                    print(f"  ERROR processing {filepath}: {e}", file=sys.stderr)

    print()
    print("=" * 50)
    print(f"Migration complete!")
    print(f"Files scanned: {total_files}")
    print(f"Files modified: {total_changed}")
    print("=" * 50)
    print()
    print("Next steps:")
    print("  1. Run 'npm run build' to check for TypeScript errors")
    print("  2. Fix any remaining issues manually")
    print("  3. Test the app in light mode")


if __name__ == "__main__":
    main()
