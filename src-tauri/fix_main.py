#!/usr/bin/env python3
"""Fix remaining PsOptions initializers in main.rs."""
import re

fpath = r'C:\Powershell-React-Material-Dashboard\shiroscout\src-tauri\src\main.rs'
with open(fpath, 'r', encoding='utf-8') as f:
    content = f.read()

result = []
i = 0
count = 0

while i < len(content):
    m = re.search(r'PsOptions\s*\{', content[i:])
    if not m:
        result.append(content[i:])
        break
    
    result.append(content[i:i + m.start()])
    start_idx = i + m.start()
    brace_start = i + m.end() - 1
    
    depth = 1
    j = brace_start + 1
    while j < len(content) and depth > 0:
        if content[j] == '{':
            depth += 1
        elif content[j] == '}':
            depth -= 1
        j += 1
    
    block = content[start_idx:j]
    
    if 'require_allowlist' not in block:
        # Insert require_allowlist: false before the closing brace
        close_idx = block.rfind('}')
        before_close = block[:close_idx].rstrip()
        if before_close.endswith(',') or before_close.endswith('{'):
            new_block = block[:close_idx] + ' require_allowlist: false' + block[close_idx:]
        else:
            new_block = block[:close_idx] + ', require_allowlist: false' + block[close_idx:]
        result.append(new_block)
        count += 1
    else:
        result.append(block)
    
    i = j

new_content = ''.join(result)
if new_content != content:
    with open(fpath, 'w', encoding='utf-8') as f:
        f.write(new_content)
    print(f'Fixed {count} remaining initializers in main.rs')
else:
    print('No changes needed')