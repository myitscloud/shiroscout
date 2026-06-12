"""Test DeepSeek API connection directly."""
import os
import sys

# Add the venv site-packages to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '.venv', 'Lib', 'site-packages'))

try:
    from openai import OpenAI
    import openai as oa
    print(f"openai version: {oa.__version__}")
except ImportError as e:
    print(f"openai import error: {e}")
    sys.exit(1)

api_key = os.environ.get("DEEPSEEK_API_KEY", "")
if not api_key:
    print("DEEPSEEK_API_KEY not set!")
    sys.exit(1)

print(f"API key set: {api_key[:8]}...{api_key[-4:]}")

# Test with /v1
client = OpenAI(api_key=api_key, base_url="https://api.deepseek.com/v1", timeout=30)
try:
    resp = client.chat.completions.create(
        model="deepseek-v4-flash",
        messages=[{"role": "user", "content": "Say hello in one word."}],
        max_tokens=10,
    )
    print(f"SUCCESS with /v1: {resp.choices[0].message.content}")
except Exception as e:
    print(f"FAILED with /v1: {type(e).__name__}: {e}")

# Test without /v1
client2 = OpenAI(api_key=api_key, base_url="https://api.deepseek.com", timeout=30)
try:
    resp2 = client2.chat.completions.create(
        model="deepseek-v4-flash",
        messages=[{"role": "user", "content": "Say hello in one word."}],
        max_tokens=10,
    )
    print(f"SUCCESS without /v1: {resp2.choices[0].message.content}")
except Exception as e:
    print(f"FAILED without /v1: {type(e).__name__}: {e}")
