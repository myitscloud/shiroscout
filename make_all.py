import os
os.makedirs("src/features/batchops", exist_ok=True)
with open("src/features/batchops/types.ts","w") as f:
    f.write("export type X = string;")
print("ok")
