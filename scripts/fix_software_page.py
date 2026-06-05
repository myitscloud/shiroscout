"""Fix software.tsx to use registry-based uninstall strings."""
import os

path = r"c:\Powershell-React-Material-Dashboard\shiroscout\src\features\software\software.tsx"

with open(path, "r", encoding="utf-8") as f:
    c = f.read()

# 1. Add useTrackedAction import + hook (if not present)
if 'useTrackedAction' not in c:
    c = c.replace(
        'import { useEnvironment } from "@/features/environment/use-environment";',
        'import { useEnvironment } from "@/features/environment/use-environment";\nimport { useTrackedAction } from "@/hooks/use-tracked-action";'
    )
    print("[import] useTrackedAction")

if 'useTrackedAction("software")' not in c:
    c = c.replace(
        'const { addLog } = useEnvironment();',
        'const { addLog } = useEnvironment();\n  const track = useTrackedAction("software");'
    )
    print("[hook]   track")

# 2. Replace the old Get-Package-based handleUninstall with registry-based version
old_handler = '''  async function handleUninstall(app: SoftwareEntry) {
    setUninstalling(app.name);
    addLog("log-warn", `[SW] Uninstalling: ${app.name} ${app.version}…`);
    try {
      const result = await runPs(
        `Get-Package -Name "${app.name}" -ErrorAction Stop | Uninstall-Package -Force -ErrorAction Stop`,
        undefined,
        120
      );'''

new_handler = '''  async function handleUninstall(app: SoftwareEntry) {
    setUninstalling(app.name);
    addLog("log-warn", `[SW] Uninstalling: ${app.name} ${app.version}…`);
    try {
      // Use registered uninstall string from Windows registry
      if (!app.uninstallString) throw new Error("No uninstall command found in registry");
      let cmd = app.quietUninstallString || app.uninstallString;
      // Append silent flags for known installer types
      if (app.installerType === "MSI" && !cmd.includes("/quiet")) cmd = cmd + " /quiet /norestart";
      else if (app.installerType === "InnoSetup" && !cmd.includes("/VERYSILENT")) cmd = cmd + " /VERYSILENT /SUPPRESSMSGBOXES /NORESTART";
      else if (app.installerType === "NSIS" && !cmd.includes("/S")) cmd = cmd + " /S";
      const psCmd = cmd.length > 800 ? `cmd /c "${cmd}"` : cmd;
      const result = await track(`uninstall-${app.name}`, () => runPs(psCmd, undefined, 300));'''

if old_handler in c:
    c = c.replace(old_handler, new_handler)
    print("[handler] replaced")

# 3. Add new fields to the mock SOFTWARE array and SoftwareEntry interface
# Add uninstallString, quietUninstallString, installerType to the interface
old_iface = "  location: string;"
new_iface = "  uninstallString?: string; quietUninstallString?: string; installerType?: string; location: string;"
if old_iface in c:
    c = c.replace(old_iface, new_iface)
    print("[iface]  added new fields")

# 4. Update the load() function to map new fields from backend
old_load = "            type: \"x64\" as const,"
new_load = "            type: a.installer_type || \"x64\" as any, uninstallString: a.uninstall_string, quietUninstallString: a.quiet_uninstall_string, installerType: a.installer_type,"
if old_load in c:
    c = c.replace(old_load, new_load)
    print("[load]   map new fields")

# 5. Update useCallback deps for runTool (if needed in a future version)
# The handleUninstall now uses track() which is auto-tracked by the hook

with open(path, "w", encoding="utf-8", newline="\n") as f:
    f.write(c)

print("\nDone. Software page updated.")