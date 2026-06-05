// Maps raw Rust/lettre SMTP error strings to user-friendly messages.

export function friendlySmtpError(raw: string): string {
  const lower = raw.toLowerCase();

  // Rust prefixes from the backend — strip them for cleaner matching
  const inner = lower
    .replace(/^smtp relay error:\s*/i, "")
    .replace(/^smtp starttls error:\s*/i, "")
    .replace(/^smtp send failed:\s*/i, "")
    .replace(/^invalid smtp port:\s*/i, "");

  if (inner.includes("no compatible authentication mechanism"))
    return "Authentication not supported — try switching Encryption to None for local/Docker relays, or provide valid credentials for STARTTLS/SSL-TLS.";
  if (inner.includes("535") || inner.includes("authentication failed") || inner.includes("unauthorized") || inner.includes("credentials"))
    return "Login failed — check your username and password. Gmail requires an App Password, not your regular password.";
  if (inner.includes("connection refused") || inner.includes("10061") || inner.includes("connect error"))
    return "Cannot reach the SMTP server — verify the address and port. Is the service running?";
  if (inner.includes("timed out") || inner.includes("timeout") || inner.includes("deadline"))
    return "Server not responding — check firewall rules and network connectivity.";
  if (inner.includes("starttls is not supported") || inner.includes("starttls not supported") || (inner.includes("starttls") && inner.includes("fail")))
    return "STARTTLS not supported — switch Encryption to None (local/Docker) or SSL/TLS (port 465).";
  if ((inner.includes("tls") || inner.includes("ssl")) && (inner.includes("certificate") || inner.includes("cert") || inner.includes("handshake")))
    return "TLS/SSL error — try switching Encryption to None for testing, or verify the server's certificate.";
  if (inner.includes("invalid from") || inner.includes("invalid to"))
    return "Invalid email address — check the From and To fields.";
  if (inner.includes("dns") || inner.includes("resolve") || inner.includes("not found") || inner.includes("no such host"))
    return "Cannot find the SMTP server — check the hostname and try again.";
  if (inner.includes("port"))
    return "Invalid port number — use 587 (STARTTLS), 465 (SSL/TLS), or 25 (no encryption).";
  if (inner.includes("cannot assign") || inner.includes("unsupported"))
    return "This encryption mode is not supported by the server — try a different Encryption setting.";

  // Fallback: if the raw message still contains a Rust-style prefix, remove it
  const cleaned = raw
    .replace(/^smtp relay error:\s*/i, "Relay error: ")
    .replace(/^smtp starttls error:\s*/i, "STARTTLS error: ")
    .replace(/^smtp send failed:\s*/i, "Send failed: ")
    .replace(/^invalid smtp port:\s*/i, "Port error: ");
  return cleaned;
}