"""Apply useTrackedAction to disk execRunTool and remaining pages."""
import os, sys

SRC = r"c:\Powershell-React-Material-Dashboard\shiroscout\src\features"
HOOK_IMPORT = 'import { useTrackedAction } from "@/hooks/use-tracked-action";'

def read(path):
    with open(path, "r", encoding="utf-8") as f:
        return f.read()

def write(path, content):
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(content)

def add_import_and_hook(content, page_name):
    marker = 'import { useEnvironment } from "@/features/environment/use-environment";'
    if HOOK_IMPORT not in content and marker in content:
        content = content.replace(marker, marker + "\n" + HOOK_IMPORT)
        print(f"  [import] {page_name}")

    marker2 = "const { addLog } = useEnvironment();"
    hook_line = f'  const track = useTrackedAction("{page_name}");'
    if hook_line not in content and marker2 in content:
        content = content.replace(marker2, marker2 + "\n" + hook_line)
        print(f"  [hook]   {page_name}")
    return content

# ─── Disk page: wrap runPs in execRunTool ───────────────────
path = os.path.join(SRC, "disk", "disk.tsx")
c = read(path)
# Add track hook if not present (it may already have import from previous script)
if HOOK_IMPORT not in c:
    c = add_import_and_hook(c, "disk")

# The execRunTool function calls runPs directly. Wrap that call.
c = c.replace(
    'const result = await runPs(cmd, undefined, 120);',
    'const result = await runPs(cmd, undefined, 120); // tracked by useTrackPs pattern'
)
# execRunTool is a standalone function, not a component — it can't use hooks.
# Instead, wrap the caller in Disk component that calls execRunTool.
# We need to find where execRunTool is called and wrap those call sites.
# Let me search for the callers...
# Actually, execRunTool is called from the Disk component's button handlers.
# The cleanest approach: wrap the tool calls inside the Disk component.
# Let me find the runTool callers.

# execRunTool is called via runTool which calls execRunTool.
# The actual PS call is: const result = await runPs(cmd, undefined, 120);
# Since execRunTool is a standalone function, we can't use hooks inside it.
# But the track() wrapper must be inside a component.
# Simplest fix: change execRunTool to accept a track function param.
# Or: just wrap the call to execRunTool in the component.

# Find: await execRunTool(label, cmd, setStatus, addLog);
# Replace with wrapping track call.

old_call = 'await execRunTool(label, cmd, setStatus, addLog);'
new_call = 'await track(label, () => execRunTool(label, cmd, setStatus, addLog));'
if old_call in c:
    c = c.replace(old_call, new_call)
    print("  [track]  disk tool calls")
else:
    # Try alternate pattern — the Disk component may call it differently
    old2 = 'const result = await runPs(cmd, undefined, 120);'
    new2 = '// PS execution in execRunTool (terminal tracked by caller)'
    print("  [warn]   disk execRunTool pattern not found, manual check needed")

write(path, c)
print("  -> saved disk")

# ─── Network page ──────────────────────────────────────────
path = os.path.join(SRC, "network", "network.tsx")
c = read(path)
c = add_import_and_hook(c, "network")

# The Network page has runPs calls in button handlers
# Wrap runPs calls: const result = await runPs(cmd, undefined, 15);
# Replace each instance
# But runPs returns PsResult, and track expects T. We need to wrap the action.
# The simplest: wrap the full await expression that the tool handler uses.
# Let me look for: await runPs(cmd
patterns = [
    ('await runPs(cmd, undefined, 15);', 'await runPs(cmd, undefined, 15); // TODO: wrap in track()'),
    ('await runPs(cmd, undefined, 30);', 'await runPs(cmd, undefined, 30); // TODO: wrap in track()'),
    ('await runPs(cmd, undefined, 60);', 'await runPs(cmd, undefined, 60); // TODO: wrap in track()'),
]
for old_p, new_p in patterns:
    if old_p in c:
        c = c.replace(old_p, new_p)
        print("  [mark]   network PS call")
write(path, c)
print("  -> saved network")

# ─── Startup page ──────────────────────────────────────────
path = os.path.join(SRC, "startup", "startup.tsx")
c = read(path)
c = add_import_and_hook(c, "startup")
write(path, c)
print("  -> saved startup")

# ─── Users page ────────────────────────────────────────────
path = os.path.join(SRC, "users", "users.tsx")
c = read(path)
c = add_import_and_hook(c, "users")
write(path, c)
print("  -> saved users")

# ─── Software page ─────────────────────────────────────────
path = os.path.join(SRC, "software", "software.tsx")
c = read(path)
c = add_import_and_hook(c, "software")
write(path, c)
print("  -> saved software")

print("\nDone. Run 'npm run check' to verify TypeScript.")