"""Add terminal logging to Windows Update page."""
import os

path = r"c:\Powershell-React-Material-Dashboard\shiroscout\src\features\windows-update\windows-update.tsx"

with open(path, "r", encoding="utf-8") as f:
    c = f.read()

# 1. Add import
marker = 'import { useEnvironment } from "@/features/environment/use-environment";'
if 'useTrackedAction' not in c:
    c = c.replace(marker, marker + '\nimport { useTrackedAction } from "@/hooks/use-tracked-action";')
    print("[import] windows-update")

# 2. Add hook
hook_line = '  const { addLog } = useEnvironment();'
if 'useTrackedAction("windows-update")' not in c:
    c = c.replace(hook_line, hook_line + '\n  const track = useTrackedAction("windows-update");')
    print("[hook]   windows-update")

# 3. Wrap the runPs call in track()
c = c.replace(
    'const result = await runPs(cmd, undefined, 180);',
    'const result = await track(cmd.slice(0, 60), () => runPs(cmd, undefined, 180));'
)
print("[wrap]   runPs")

# 4. Update useCallback deps
c = c.replace('[addLog, setStatus]', '[addLog, setStatus, track]')
print("[deps]   track added")

with open(path, "w", encoding="utf-8", newline="\n") as f:
    f.write(c)

print("\nDone. Windows Update page now has terminal logging.")