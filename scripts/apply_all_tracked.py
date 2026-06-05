"""Apply useTrackedAction to all 5 remaining pages with precise handler wrapping."""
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
    """Add import and hook to a component. Returns modified content."""
    # Add import
    marker = 'import { useEnvironment } from "@/features/environment/use-environment";'
    if HOOK_IMPORT not in content and marker in content:
        content = content.replace(marker, marker + "\n" + HOOK_IMPORT)
        print(f"  [import] {page_name}")

    # Add track hook - handle both hook destructuring patterns
    for variant in [
        'const { addLog } = useEnvironment();',
        'const { env, addLog } = useEnvironment();'
    ]:
        if variant in content and f'useTrackedAction("{page_name}")' not in content:
            content = content.replace(
                variant,
                variant + f'\n  const track = useTrackedAction("{page_name}");'
            )
            print(f"  [hook]   {page_name}")
            break
    return content

def wrap_call(content, old, new, label):
    """Replace old call with new, track if change was made."""
    if old in content:
        content = content.replace(old, new)
        print(f"  [wrap]   {label}")
    else:
        print(f"  [MISS]   {label} -- pattern not found")
    return content

# ─── Disk Page ───────────────────────────────────────────────
path = os.path.join(SRC, "disk", "disk.tsx")
c = read(path)
c = add_import_and_hook(c, "disk")

# Wrap the call to execRunTool inside runTool
c = wrap_call(
    c,
    'await execRunTool(label, cmd, setStatus, addLog);',
    'await track(label, () => execRunTool(label, cmd, setStatus, addLog));',
    'disk:runTool->execRunTool'
)
write(path, c)

# ─── Network Page ───────────────────────────────────────────
path = os.path.join(SRC, "network", "network.tsx")
c = read(path)
c = add_import_and_hook(c, "network")

# Wrap runPs call in runTool
c = wrap_call(
    c,
    'const result = await runPs(cmd, undefined, 30);',
    'const result = await track(cmd.slice(0, 60), () => runPs(cmd, undefined, 30));',
    'network:runTool->runPs'
)
write(path, c)

# ─── Startup Page ───────────────────────────────────────────
path = os.path.join(SRC, "startup", "startup.tsx")
c = read(path)
c = add_import_and_hook(c, "startup")

# Wrap runPs call in toggleEntry
c = wrap_call(
    c,
    'const result = await runPs(cmd);',
    "const result = await track(`toggle-${entry.name}`, () => runPs(cmd));",
    'startup:toggleEntry->runPs'
)
write(path, c)

# ─── Software Page ──────────────────────────────────────────
path = os.path.join(SRC, "software", "software.tsx")
c = read(path)
c = add_import_and_hook(c, "software")

# Wrap runPs call in handleUninstall
# The call spans multiple lines, so match the first line only
c = wrap_call(
    c,
    'const result = await runPs(',
    'const result = await track(`uninstall-${app.name}`, () => runPs(',
    'software:handleUninstall->runPs'
)
write(path, c)

# ─── Users Page ─────────────────────────────────────────────
path = os.path.join(SRC, "users", "users.tsx")
c = read(path)
c = add_import_and_hook(c, "users")

# dispatchUserAction is a standalone function. The call site in the component is:
# await dispatchUserAction(username, action, ...)
# Wrap at the call site
c = wrap_call(
    c,
    'await dispatchUserAction(username, action, entry.accountDisabled, setUserEntries, addLog, setPending);',
    'await track(`${action}-${username}`, () => dispatchUserAction(username, action, entry.accountDisabled, setUserEntries, addLog, setPending));',
    'users:dispatchUserAction'
)
write(path, c)

print("\nDone. Run npx tsc --noEmit to verify.")