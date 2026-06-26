import os
os.makedirs("src/features/batchops", exist_ok=True)
os.makedirs("src/app/routes", exist_ok=True)

with open("src/features/batchops/types.ts","w",newline="\n") as f:
    f.write("// types.ts\nexport interface BatchTarget {\n  hostname: string;\n  status: string;\n  output: string;\n  error: string;\n  durationMs: number;\n}\n")

print("done")
