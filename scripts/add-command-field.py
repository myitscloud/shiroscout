#!/usr/bin/env python3
"""Add command: field to HealthFinding struct and all constructions in health_snapshot.rs."""

import re

BASE = "C:/Powershell-React-Material-Dashboard/shiroscout"
path = f"{BASE}/src-tauri/src/health_snapshot.rs"

with open(path, "r", encoding="utf-8", errors="replace", newline="") as f:
    content = f.read()

# 1. Add use crate::rca; after use serde::Serialize;
content = content.replace(
    "use serde::Serialize;\n",
    "use serde::Serialize;\nuse crate::rca;\n"
)

# 2. Add command: field to the struct definition
old_struct = (
    '    /// The fixId from the known fix library (empty if no fix needed)\n'
    '    pub fix_id: String,\n'
    '    /// Human-readable current value (e.g. "Off", "12%", "7 days old")\n'
)
new_struct = (
    '    /// The fixId from the known fix library (empty if no fix needed)\n'
    '    pub fix_id: String,\n'
    '    /// The actual PowerShell command resolved from the fix_id catalog.\n'
    '    /// Populated by resolve_fix_id() so the frontend never sees catalog names.\n'
    '    pub command: String,\n'
    '    /// Human-readable current value (e.g. "Off", "12%", "7 days old")\n'
)
content = content.replace(old_struct, new_struct)

# 3. Add command: line after every fix_id: "something", line in HealthFinding constructions
def add_command_line(match):
    indent = match.group(1)
    fix_id_val = match.group(2)
    return (
        f'{indent}fix_id: "{fix_id_val}",\n'
        f'{indent}command: rca::resolve_fix_id("{fix_id_val}").0.to_string(),'
    )

content = re.sub(
    r'(\s+)fix_id:\s*"([^"]*)",\n',
    add_command_line,
    content
)

with open(path, "w", encoding="utf-8", newline="") as f:
    f.write(content)

print("Done. Added command: field to struct and all constructions.")