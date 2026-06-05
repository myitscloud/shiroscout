"""Fix remaining build errors: network.tsx missing track, and unused imports."""
import os, sys

SRC = r"c:\Powershell-React-Material-Dashboard\shiroscout\src\features"

def read(path):
    with open(path, "r", encoding="utf-8") as f:
        return f.read()

def write(path, content):
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(content)

# ─── Fix 1: network.tsx — add useTrackedAction import & track hook ──────────
path = os.path.join(SRC, "network", "network.tsx")
c = read(path)

# Add import if not present
if 'useTrackedAction' not in c:
    c = c.replace(
        'import { useEnvironment } from "@/features/environment/use-environment";',
        'import { useEnvironment } from "@/features/environment/use-environment";\nimport { useTrackedAction } from "@/hooks/use-tracked-action";'
    )
    print("[import] network: useTrackedAction")

# Add track hook after the pcName line
c = c.replace(
    'const { pcName, addLog } = useEnvironment();\n  const [tools, setTools]',
    'const { pcName, addLog } = useEnvironment();\n  const track = useTrackedAction("network");\n  const [tools, setTools]'
)
print("[hook]   network: track")
write(path, c)
print("  -> saved network.tsx")

# ─── Fix 2: disk.tsx — remove unused executeFix ──────────────────────────
path = os.path.join(SRC, "disk", "disk.tsx")
c = read(path)
c = c.replace(', executeFix', '')
write(path, c)
print("  -> saved disk.tsx (removed unused executeFix)")

print("\nDone. Run npx tsc --noEmit to verify.")