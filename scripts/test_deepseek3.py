"""Debug the openai SDK connection issue."""
import os
import sys
import httpx

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '.venv', 'Lib', 'site-packages'))

api_key = os.environ.get("DEEPSEEK_API_KEY", "")
print(f"API key: {api_key[:8]}...{api_key[-4:]}")

# Check proxy settings
for var in ["HTTP_PROXY", "HTTPS_PROXY", "http_proxy", "https_proxy", "ALL_PROXY", "all_proxy"]:
    val = os.environ.get(var)
    if val:
        print(f"  {var}={val}")

# Test with httpx directly (what openai SDK uses under the hood)
try:
    with httpx.Client(verify=True, timeout=30) as client:
        resp = client.post(
            "https://api.deepseek.com/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json"
            },
            json={
                "model": "deepseek-chat",
                "messages": [{"role": "user", "content": "Say hello in one word."}],
                "max_tokens": 10
            }
        )
        print(f"httpx status: {resp.status_code}")
        print(f"httpx response: {resp.text[:200]}")
except Exception as e:
    print(f"httpx FAILED: {type(e).__name__}: {e}")

# Now test with openai SDK with more verbose error
from openai import OpenAI
client = OpenAI(api_key=api_key, base_url="https://api.deepseek.com/v1", timeout=30)
try:
    resp = client.chat.completions.create(
        model="deepseek-chat",
        messages=[{"role": "user", "content": "Say hello in one word."}],
        max_tokens=10,
    )
    print(f"openai SDK SUCCESS: {resp.choices[0].message.content}")
except Exception as e:
    print(f"openai SDK FAILED: {type(e).__name__}: {e}")
    # Try to get more details
    if hasattr(e, 'message'):
        print(f"  message: {e.message}")
    if hasattr(e, 'code'):
        print(f"  code: {e.code}")
    if hasattr(e, 'body'):
        print(f"  body: {e.body}")
