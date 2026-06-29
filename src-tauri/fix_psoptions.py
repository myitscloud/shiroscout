#!/usr/bin/env python3
"""Fix all PsOptions initializers to include require_allowlist: false."""
import os
import re

def fix_psoptions_initializers(content: str) -> str:
    """Replace PsOptions { ... } with PsOptions { ..., require_allowlist: false }
    handling nested braces properly."""
    
    # We need to match PsOptions { ... } where ... can contain nested braces
    # Strategy: find "PsOptions {" then track brace depth to find matching "}"
    
    result = []
    i = 0
    while i < len(content):
        # Look for PsOptions { pattern
        m = re.search(r'PsOptions\s*\{', content[i:])
        if not m:
            result.append(content[i:])
            break
        
        # Everything before the PsOptions
        result.append(content[i:i + m.start()])
        
        start_idx = i + m.start()
        brace_start = i + m.end() - 1  # position of '{'
        
        # Track braces to find matching '}'
        depth = 1
        j = brace_start + 1
        while j < len(content) and depth > 0:
            if content[j] == '{':
                depth += 1
            elif content[j] == '}':
                depth -= 1
            j += 1
        
        # The PsOptions initializer is from start_idx to j
        block = content[start_idx:j]
        
        # Check if require_allowlist is already present
        if 'require_allowlist' in block:
            result.append(block)
        else:
            # Insert require_allowlist: false before the closing brace
            close_idx = block.rfind('}')
            before_close = block[:close_idx].rstrip()
            
            # Check if we need a comma
            if not before_close.endswith(',') and not before_close.endswith('{'):
                new_block = block[:close_idx] + ', require_allowlist: false' + block[close_idx:]
            else:
                new_block = block[:close_idx] + ' require_allowlist: false' + block[close_idx:]
            result.append(new_block)
        
        i = j
    
    return ''.join(result)


def main():
    src_dir = r'C:\Powershell-React-Material-Dashboard\shiroscout\src-tauri\src'
    # Additionally check src-tauri root and test dirs
    check_dirs = [src_dir, r'C:\Powershell-React-Material-Dashboard\shiroscout\src-tauri\tests']
    
    total_fixed = 0
    for check_dir in check_dirs:
        if not os.path.isdir(check_dir):
            continue
        for root, dirs, files in os.walk(check_dir):
            for fname in files:
                if not fname.endswith('.rs'):
                    continue
                fpath = os.path.join(root, fname)
                with open(fpath, 'r', encoding='utf-8') as f:
                    content = f.read()
                
                if 'require_allowlist' in content:
                    continue  # already fixed
                
                new_content = fix_psoptions_initializers(content)
                if new_content != content:
                    with open(fpath, 'w', encoding='utf-8') as f:
                        f.write(new_content)
                    count = new_content.count('require_allowlist: false')
                    print(f'Fixed {fpath} ({count} initializers)')
                    total_fixed += count
    
    print(f'\nTotal initializers fixed: {total_fixed}')


if __name__ == '__main__':
    main()