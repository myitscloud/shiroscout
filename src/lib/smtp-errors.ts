// Maps raw Rust/lettre SMTP error strings to user-friendly messages.

export function friendlySmtpError(raw: string): string {
  const lower = raw.toLowerCase();
  if (lower.includes("no compatible authentication mechanism")) {
    return "Authentication not supported — try switching Encryption to None for local/Docker relays, or provide valid credentials for STARTTLS/SSL-TLS.";
  }
  if (lower.includes("535") || lower.includes("authentication failed")) {
    return "Login failed — check your username and password. Gmail requires an App Password, not your regular password.";
  }
  if (lower.includes("connection refused") || lower.includes("10061")) {
    return "Cannot reach the SMTP server — verify the address and port. Is the service running?";
  }
  if (lower.includes("timed out") || lower.includes("timeout")) {
    return "Server not responding — check firewall rules and network connectivity.";
  }
  if (
    lower.includes("starttls is not supported") ||
    lower.includes("starttls not supported")
  ) {
    return "STARTTLS not supported — switch Encryption to None (local/Docker) or SSL/TLS (port 465).";
  }
  if (
    lower.includes("tls") &&
    (lower.includes("certificate") || lower.includes("cert"))
  ) {
    return "TLS certificate error — try switching Encryption to None for testing.";
  }
  if (lower.includes("invalid from") || lower.includes("invalid to")) {
    return "Invalid email address — check the From and To fields.";
  }
  return raw;
}
