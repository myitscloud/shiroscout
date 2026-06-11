import base64
import os

content = """// test content line 2
"""

path = r"c:\Powershell-React-Material-Dashboard\shiroscout\src\components\common\styled.tsx"
with open(path, "w") as f:
    f.write(content)
print("Written successfully")
