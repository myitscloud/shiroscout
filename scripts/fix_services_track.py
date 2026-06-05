"""Fix services.tsx — add track hook with env+addLog destructuring variant."""
import os

path = r"c:\Powershell-React-Material-Dashboard\shiroscout\src\features\services\services.tsx"

with open(path, "r", encoding="utf-8") as f:
    c = f.read()

# Add track hook after the env+addLog line
c = c.replace(
    'const { env, addLog } = useEnvironment();',
    'const { env, addLog } = useEnvironment();\n  const track = useTrackedAction("services");'
)

with open(path, "w", encoding="utf-8", newline="\n") as f:
    f.write(c)

print("services: track hook added")