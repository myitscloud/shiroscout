"""Test DeepSeek API connection with more detail."""
import os
import sys
import urllib.request
import json

api_key = os.environ.get("DEEPSEEK_API_KEY", "")
if not api_key:
    print("DEEPSEEK_API_KEY not set!")
    sys.exit(1)

print(f"API key: {api_key[:8]}...{api_key[-4:]}")

# Test 1: List models
url = "https://api.deepseek.com/v1/models"
req = urllib.request.Request(url, headers={"Authorization": f"Bearer {api_key}"})
try:
    with urllib.request.urlopen(req, timeout=15) as resp:
        data = json.loads(resp.read())
        print(f"Models endpoint SUCCESS: {json.dumps(data, indent=2)[:500]}")
except Exception as e:
    print(f"Models endpoint FAILED: {type(e).__name__}: {e}")
    if hasattr(e, 'read'):
        print(f"  Body: {e.read().decode()}")

# Test 2: Chat completion
url2 = "https://api.deepseek.com/v1/chat/completions"
body = json.dumps({
    "model": "deepseek-chat",
    "messages": [{"role": "user", "content": "Say hello in one word."}],
    "max_tokens": 10
}).encode()
req2 = urllib.request.Request(url2, data=body, headers={
    "Authorization": f"Bearer {api_key}",
    "Content-Type": "application/json"
})
try:
    with urllib.request.urlopen(req2, timeout=30) as resp:
        data = json.loads(resp.read())
        print(f"Chat SUCCESS: {data['choices'][0]['message']['content']}")
except Exception as e:
    print(f"Chat FAILED: {type(e).__name__}: {e}")
    if hasattr(e, 'read'):
        print(f"  Body: {e.read().decode()}")
