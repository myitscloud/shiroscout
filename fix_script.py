import sys
sys.stdout.reconfigure(encoding="utf-8")
with open("src/session_recorder.rs","rb") as f:
    data = f.read()
idx = data.find(b"fn html_escape")
if idx >= 0:
    print("Found at", idx)
    print(data[idx:idx+250])
else:
    print("Not found")
