import re

# ===== group-policy.tsx =====
with open('src/features/group-policy/group-policy.tsx', 'r') as f:
    lines = f.readlines()

# Remove isDomainLocked declaration (2 lines)
result = []
skip = False
for line in lines:
    if 'const isDomainLocked =' in line:
        skip = True
        continue
    if skip and 'env.envType' in line:
        skip = False
        continue
    result.append(line)

content = ''.join(result)

# Remove the ternary block {isDomainLocked ? ( ... ) : (
content = re.sub(r'\s*\{isDomainLocked \? \([\s\S]*?\)\s*:\s*\(', '', content)

# Clean up orphaned closing braces
content = re.sub(r'\)\}\s*\n\s*\}', '}', content)

with open('src/features/group-policy/group-policy.tsx', 'w') as f:
    f.write(content)

print('group-policy.tsx done')

# ===== sccm.tsx =====
with open('src/features/sccm/sccm.tsx', 'r') as f:
    content = f.read()

# Remove SccmLocked function
content = re.sub(
    r'// ─── Shared locked overlay ────────────────────[\s\S]*?(?=\nfunction ToolBtn)',
    '',
    content
)

# Remove const isSccmLocked lines
content = re.sub(
    r'\s*const isSccmLocked = env\.sccm !== "running";\n',
    '',
    content
)

# Remove {isSccmLocked ? (null) : ( patterns
content = re.sub(
    r'\s*\{isSccmLocked \? \(\s*null\s*\)\s*:\s*\(',
    '',
    content
)

# Remove {isSccmLocked ? (<SccmLocked ... ) : ( patterns
content = re.sub(
    r'\s*\{isSccmLocked \? \([\s\S]*?<SccmLocked[\s\S]*?\)\s*:\s*\(',
    '',
    content
)

# Remove orphaned closing braces
content = re.sub(r'\)\}\s*\n\s*\}', '}', content)

with open('src/features/sccm/sccm.tsx', 'w') as f:
    f.write(content)

print('sccm.tsx done')