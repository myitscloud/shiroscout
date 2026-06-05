"""Fix network.tsx: wrap runPs in track()."""
import os

path = r"c:\Powershell-React-Material-Dashboard\shiroscout\src\features\network\network.tsx"

with open(path, "r", encoding="utf-8") as f:
    c = f.read()

# Wrap the runPs call in track()
c = c.replace(
    'const result = await runPs(cmd, undefined, 30);',
    'const result = await track(cmd.slice(0, 60), () => runPs(cmd, undefined, 30));'
)

# Also fix the useCallback dependency to include track
c = c.replace(
    '[addLog, setToolStatus]',
    '[addLog, setToolStatus, track]'
)

with open(path, "w", encoding="utf-8", newline="\n") as f:
    f.write(c)

print("network.tsx: wrapped runPs in track()")