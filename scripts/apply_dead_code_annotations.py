#!/usr/bin/env python3
"""Apply #[allow(dead_code)] annotations to all Rust dead_code warnings."""
import subprocess, re, sys, os

os.chdir(os.path.join(os.path.dirname(__file__), '..', 'src-tauri'))

# Run cargo check and parse warnings
result = subprocess.run(
    ['cargo', 'check', '--message-format=short'],
    capture_output=True, text=True
)

# Parse unique warning locations
warnings = {}
for line in result.stderr.split('\n'):
    m = re.match(r'warning:.*?(\S+\.rs):(\d+):(\d+)', line)
    if m:
        filepath = m.group(1)
        lineno = int(m.group(2))
        warnings.setdefault(filepath, set()).add(lineno)

# Apply annotations
for filepath, lines in warnings.items():
    if not os.path.exists(filepath):
        continue
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()
    
    # Read file lines
    lines_list = content.split('\n')
    
    # Track changes
    changes = 0
    for line_no in sorted(lines, reverse=True):
        idx = line_no - 1  # 0-based
        if idx < len(lines_list):
            line = lines_list[idx]
            # Only add if not already annotated
            if idx == 0 or not lines_list[idx-1].strip().startswith('#[allow(dead_code)]'):
                # Check it's not already allowed by a parent scope
                lines_list.insert(idx, '#[allow(dead_code)]')
                changes += 1
    
    if changes > 0:
        new_content = '\n'.join(lines_list)
        with open(filepath, 'w', encoding='utf-8') as f:
            f.write(new_content)
        print(f"Applied {changes} annotations to {filepath}")
    else:
        print(f"No changes needed for {filepath}")

print(f"\nDone. Processed {len(warnings)} files.")