# Mailpit SMTP Testing Guide for ShiroScout

Mailpit is a lightweight, self-hosted email testing tool that runs in Docker. It provides an SMTP server (for sending) and a web UI (for viewing captured emails) — no real email delivery involved. This makes it the ideal companion for testing ShiroScout's AI-powered ticket and notification pipeline without spamming real inboxes.

---

## Quick Start (Docker One-Liner)

```powershell
docker run -d --name mailpit -p 1025:1025 -p 8025:8025 --restart unless-stopped axllent/mailpit
```

**What this does:**

| Port | Purpose |
|------|---------|
| `1025` | SMTP server (where ShiroScout sends test emails) |
| `8025` | Web UI (view captured emails in your browser) |

---

## ShiroScout SMTP Settings

Open ShiroScout → **Settings → SMTP** → enter these values:

| Setting | Value | Source Field in `AppConfig` |
|---|---|---|
| **SMTP Server** | `127.0.0.1` | `smtp_server` |
| **Port** | `1025` | `smtp_port` |
| **Encryption** | `none` | `smtp_use_tls` = `false` |
| **From Address** | `shiroscout@localhost` | `smtp_from` |
| **To Address** | `test@localhost` | `smtp_to_addr` |
| **Username** | *(leave blank)* | `smtp_username` |
| **Password** | *(leave blank)* | Stored in OS keyring (`shiroscout/smtp_password`) |
| **Provider** | `custom` | `smtp_provider` |

### Encryption modes in ShiroScout

ShiroScout's SMTP test command (`test_smtp_connection`) supports three encryption modes via `lettre`:

| Mode | Port | TLS Behavior | Use Case |
|---|---|---|---|
| `none` | 1025 | Plaintext, no TLS | **Mailpit**, Docker, internal relays |
| `starttls` | 587 | STARTTLS upgrade | Gmail, Outlook, Office365 |
| `ssl_tls` | 465 | Implicit TLS on connect | Legacy SMTP services |

For Mailpit, choose **`none`** — Mailpit does not require TLS and using STARTTLS/SSL will fail with handshake errors.

### Authentication note

When encryption is set to `none`, ShiroScout explicitly skips SMTP authentication (`lettre::builder_dangerous()`). Mailpit accepts all incoming SMTP connections without authentication by default. Leaving username and password blank is correct and intentional.

---

## Verification

### 1. Send a test email from ShiroScout

Navigate to **Settings → SMTP** and click **Test Connection**. You should see:

```
OK
```

If you get `SMTP send failed: ...`, check that:
- Docker is running (`docker ps` should show the `mailpit` container)
- Port `1025` is not in use by another service
- You used encryption mode `none`

### 2. Check the Mailpit web UI

Open your browser to **http://127.0.0.1:8025**

You'll see a list of all captured emails, including the test message ShiroScout just sent. Click any email to view its full content, headers, MIME structure, and attachments — this is invaluable for verifying ticket formatting before going to production.

---

## Container Lifecycle

### Start Mailpit (if stopped)

```powershell
docker start mailpit
```

### Stop Mailpit

```powershell
docker stop mailpit
```

### Remove Mailpit (deletes all captured emails)

```powershell
docker stop mailpit && docker rm mailpit
```

### Re-run fresh (remove + recreate)

```powershell
docker stop mailpit 2>$null; docker rm mailpit 2>$null
docker run -d --name mailpit -p 1025:1025 -p 8025:8025 --restart unless-stopped axllent/mailpit
```

### Persist emails across container restarts

By default, Mailpit stores emails in memory — they are lost when the container is removed. To persist emails, mount a volume:

```powershell
docker run -d --name mailpit `
  -p 1025:1025 -p 8025:8025 `
  -v mailpit_data:/data `
  --restart unless-stopped `
  axllent/mailpit
```

---

## Troubleshooting

### "SMTP send failed: connection refused"

- Verify Docker Desktop is running: `docker ps`
- Check the Mailpit container is running: `docker ps | findstr mailpit`
- If the container exists but is stopped: `docker start mailpit`
- If it doesn't exist, run the quick-start command above

### Port 1025 already in use

Check what's using port 1025:

```powershell
netstat -ano | findstr :1025
```

If another service occupies the port, use a different host port:

```powershell
docker run -d --name mailpit -p 2025:1025 -p 8025:8025 axllent/mailpit
```

Then set ShiroScout's SMTP port to `2025` instead of `1025`.

### Docker Desktop for Windows notes

- **WSL2 backend**: Mailpit runs inside WSL2. `127.0.0.1` works because Docker Desktop forwards ports automatically.
- **Hyper-V backend**: Same behavior — `127.0.0.1` port forwarding is automatic.
- **Firewall**: Windows Firewall should not block `127.0.0.1` traffic, but if you're using a custom network adapter, ensure port 1025 is not blocked.

### "lettre error: No compatible authentication mechanism"

This error means ShiroScout is negotiating SMTP AUTH but Mailpit doesn't expect it. Solution: verify that **Encryption** is set to **`none`** and both **Username** and **Password** are empty. When encryption is `none`, ShiroScout skips authentication entirely.

### Mailpit web UI not loading

- Confirm the container is running: `docker ps | findstr mailpit`
- Open **http://127.0.0.1:8025** (not `localhost:8025` — some Docker Desktop versions have DNS quirks)
- Try a different browser or incognito window

---

## Using with ShiroScout's AI Ticket Workflow

When ShiroScout's AI generates a remediation report and you click "Send to Ticket," the email is captured by Mailpit. This lets you:

1. **Verify formatting** — check the email body renders correctly the email content
2. **Validate recipients** — confirm the To/CC fields are correct
3. **Check attachments** — Mailpit shows all MIME parts including attached log exports
4. **Iterate quickly** — no real mail delivery delay, no spam folder issues

Once the ticket format looks correct in Mailpit, switch ShiroScout to your real SMTP server (Gmail, Outlook, or on-premise Exchange).