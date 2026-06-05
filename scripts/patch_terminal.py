"""Add terminal panel logging to ShiroScout feature pages."""
import os, sys, re

SRC = r"c:\Powershell-React-Material-Dashboard\shiroscout\src\features"

IMPORT_UE = 'import { useEnvironment } from "@/features/environment/use-environment";'
IMPORT_UT = 'import { useTerminal } from "@/features/terminal/terminal-context";'
HOOK_STMT = "const { addLog } = useEnvironment();"
TERM_HOOK = "  const { startEntry, finishEntry, failEntry } = useTerminal();"

def patch(path, name):
    with open(path, "r", encoding="utf-8") as f:
        content = f.read()
    orig = content

    # 1. Add useTerminal import (once)
    if IMPORT_UE in content and IMPORT_UT not in content:
        content = content.replace(IMPORT_UE, IMPORT_UE + "\n" + IMPORT_UT)
        print(f"  [import] {name}")

    # 2. Add terminal hook destructuring (once)
    if HOOK_STMT in content and "startEntry" not in content:
        content = content.replace(HOOK_STMT, HOOK_STMT + "\n" + TERM_HOOK)
        print(f"  [hook]   {name}")

    if content != orig:
        with open(path, "w", encoding="utf-8", newline="\n") as f:
            f.write(content)
        print(f"  -> saved {name}")
    else:
        print(f"  = no change {name}")

if __name__ == "__main__":
    for page, name in [
        ("processes/processes.tsx", "processes"),
        ("disk/disk.tsx", "disk"),
        ("services/services.tsx", "services"),
    ]:
        patch(os.path.join(SRC, page), name)
    print("Done.")