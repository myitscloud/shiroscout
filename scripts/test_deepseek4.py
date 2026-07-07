"""Check for trailing whitespace in API key."""
import os

api_key = os.environ.get("DEEPSEEK_API_KEY", "")
print(f"API key length: {len(api_key)}")
print(f"API key repr: {api_key!r}")
print(f"API key ends with space: {api_key.endswith(' ')}")
print(f"API key ends with newline: {api_key.endswith(chr(10))}")
print(f"API key ends with CR: {api_key.endswith(chr(13))}")

# Strip and test
stripped = api_key.strip()
print(f"Stripped length: {len(stripped)}")
print(f"Stripped repr: {stripped!r}")

# Test with stripped key
import httpx
try:
    with httpx.Client(verify=True, timeout=30) as client:
        resp = client.post(
            "https://api.deepseek.com/v1/chat/completions",
            headers={
                "Authorization": f"Bearer {stripped}",
                "Content-Type": "application/json"
            },
            json={
                "model": "deepseek-chat",
                "messages": [{"role": "user", "content": "Say hello in one word."}],
                "max_tokens": 10
            }
        )
        print(f"httpx with stripped key status: {resp.status_code}")
        print(f"httpx response: {resp.text[:200]}")
except Exception as e:
    print(f"httpx with stripped key FAILED: {type(e).__name__}: {e}")
