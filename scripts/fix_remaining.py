"""Fix services and disk pages with useTrackedAction hook."""
import os

SRC = r"c:\Powershell-React-Material-Dashboard\shiroscout\src\features"
HOOK_IMPORT = 'import { useTrackedAction } from "@/hooks/use-tracked-action";'

def read(path):
    with open(path, "r", encoding="utf-8") as f:
        return f.read()

def write(path, content):
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(content)

# ─── Services Page ───────────────────────────────────────────
path = os.path.join(SRC, "services", "services.tsx")
c = read(path)

# Add import
marker = 'import { useEnvironment } from "@/features/environment/use-environment";'
if HOOK_IMPORT not in c:
    c = c.replace(marker, marker + "\n" + HOOK_IMPORT)
    print("[import] services")

# Add hook after useEnvironment destructuring
marker2 = "const { addLog } = useEnvironment();"
if "useTrackedAction" not in c.split("const track")[0]:
    c = c.replace(marker2, marker2 + '\n  const track = useTrackedAction("services");')
    print("[hook]   services")

# Wrap service calls in track()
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
print("[calls]  services")
write(path, c)
print("-> saved services")

# ─── Disk Page ───────────────────────────────────────────────
path = os.path.join(SRC, "disk", "disk.tsx")
c = read(path)

# Add import if missing
if HOOK_IMPORT not in c:
    c = c.replace(
        'import { useEnvironment } from "@/features/environment/use-environment";',
        'import { useEnvironment } from "@/features/environment/use-environment";\n' + HOOK_IMPORT
    )
    print("[import] disk")

# Add track hook after useEnvironment
marker2 = "const { addLog } = useEnvironment();"
if "const track" not in c:
    c = c.replace(marker2, marker2 + '\n  const track = useTrackedAction("disk");')
    print("[hook]   disk")

write(path, c)
print("-> saved disk")

print("\nDone. Run npx tsc --noEmit to verify.")