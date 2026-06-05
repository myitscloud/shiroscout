"""Apply useTrackedAction hook to feature pages that run PowerShell actions."""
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
    """Add import statement and hook usage to a page component."""
    # Add import after useEnvironment import
    marker = 'import { useEnvironment } from "@/features/environment/use-environment";'
    if HOOK_IMPORT not in content and marker in content:
        content = content.replace(marker, marker + "\n" + HOOK_IMPORT)
        print(f"  [import] {page_name}")

    # Add hook call after useEnvironment destructuring
    marker2 = "const { addLog } = useEnvironment();"
    hook_line = f'  const track = useTrackedAction("{page_name}");'
    if hook_line not in content and marker2 in content:
        content = content.replace(marker2, marker2 + "\n" + hook_line)
        print(f"  [hook]   {page_name}")

    return content

# ─── Services Page ───────────────────────────────────────────
path = os.path.join(SRC, "services", "services.tsx")
c = read(path)
c = add_import_and_hook(c, "services")

# Wrap the three service calls in track()
# Change: if (action === "start") await startSvc(svc.name);
# To:     if (action === "start") await track(`start-${svc.name}`, () => startSvc(svc.name));
c = c.replace(
    'if (action === "start") await startSvc(svc.name);',
    'if (action === "start") await track(`start-${svc.name}`, () => startSvc(svc.name));'
)
c = c.replace(
    'else if (action === "stop") await stopSvc(svc.name);',
    'else if (action === "stop") await track(`stop-${svc.name}`, () => stopSvc(svc.name));'
)
c = c.replace(
    'else await restartSvc(svc.name);',
    'else await track(`restart-${svc.name}`, () => restartSvc(svc.name));'
)
write(path, c)
print("  -> saved services")

# ─── Processes Page ──────────────────────────────────────────
path = os.path.join(SRC, "processes", "processes.tsx")
c = read(path)
c = add_import_and_hook(c, "processes")

# Wrap killProcessBackend in track()
c = c.replace(
    'await killProcessBackend(proc.pid);',
    'await track(`kill ${proc.name}`, () => killProcessBackend(proc.pid));'
)
write(path, c)
print("  -> saved processes")

# ─── Disk Page ──────────────────────────────────────────────
path = os.path.join(SRC, "disk", "disk.tsx")
c = read(path)
c = add_import_and_hook(c, "disk")
write(path, c)
print("  -> saved disk")

print("Done.")