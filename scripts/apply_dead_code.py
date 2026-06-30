#!/usr/bin/env python3
"""Apply #[allow(dead_code)] above Rust items flagged by cargo check."""
import subprocess, re, os

os.chdir(os.path.join(os.path.dirname(__file__), '..', 'src-tauri'))

result = subprocess.run(['cargo', 'check'], capture_output=True, text=True)
stderr = result.stderr

# Parse warnings with line numbers
warnings = {}  # filepath -> set of (lineno, item_text)
for line in stderr.split('\n'):
    m = re.match(r'warning:.*?(\S+\.rs):(\d+):(\d+)', line)
    if m:
        fp, ln = m.group(1), int(m.group(2))
        warnings.setdefault(fp, set()).add(ln)

# Read item text from each line to annotate correctly
for fp, lines in warnings.items():
    if not os.path.exists(fp):
        continue
    with open(fp, 'r', encoding='utf-8') as f:
        content = f.read()
    lines_list = content.split('\n')
    
    changes = 0
    # Need to process line by line and find the correct parent scope
    for line_no in sorted(lines, reverse=True):
        idx = line_no - 1
        if idx >= len(lines_list):
            continue
        if idx > 0 and lines_list[idx-1].strip().startswith('#[allow(dead_code)]'):
            continue
        if idx > 1 and lines_list[idx-2].strip().startswith('#[allow(dead_code)]'):
            continue
        # Check if within a block that already has allow
        lines_list.insert(idx, '#[allow(dead_code)]')
        changes += 1
    
    if changes:
        with open(fp, 'w', encoding='utf-8') as f:
            f.write('\n'.join(lines_list))
        print(f"{fp}: {changes} annotations")
    else:
        print(f"{fp}: no changes")

print("Done")