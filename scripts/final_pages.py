"""Apply useTrackedAction to Network, Startup, Software, Users pages."""
import os

SRC = r"c:\Powershell-React-Material-Dashboard\shiroscout\src\features"
HOOK_IMPORT = 'import { useTrackedAction } from "@/hooks/use-tracked-action";'

def read(path):
    with open(path, "r", encoding="utf-8") as f:
        return f.read()

def write(path, content):
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(content)

def patch(page, page_name):
    path = os.path.join(SRC, page)
    c = read(path)

    # Add import after useEnvironment
    marker = 'import { useEnvironment } from "@/features/environment/use-environment";'
    if HOOK_IMPORT not in c and marker in c:
        c = c.replace(marker, marker + "\n" + HOOK_IMPORT)
        print(f"  [import] {page_name}")

    # Add track hook — handle both {addLog} and {env, addLog} variants
    for variant in ['const { addLog } = useEnvironment();', 'const { env, addLog } = useEnvironment();']:
        if variant in c and f'useTrackedAction("{page_name}")' not in c:
            c = c.replace(variant, variant + f'\n  const track = useTrackedAction("{page_name}");')
            print(f"  [hook]   {page_name}")
            break

    write(path, c)
    print(f"  -> saved {page_name}")

# Apply to all four remaining pages
patch("network/network.tsx", "network")
patch("startup/startup.tsx", "startup")
patch("software/software.tsx", "software")
patch("users/users.tsx", "users")

print("\nDone.")