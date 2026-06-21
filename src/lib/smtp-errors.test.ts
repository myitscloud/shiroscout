import { describe, expect, it } from "vitest";
import { friendlySmtpError } from "./smtp-errors";

describe("friendlySmtpError()", () => {
  it("returns friendly message for no compatible authentication mechanism", () => {
    const result = friendlySmtpError(
      "no compatible authentication mechanism error"
    );
    expect(result).toBe(
      "Authentication not supported — try switching Encryption to None for local/Docker relays, or provide valid credentials for STARTTLS/SSL-TLS."
    );
  });

  it("returns friendly message for 535 authentication failed", () => {
    const result = friendlySmtpError("535 5.7.8 authentication failed");
    expect(result).toBe(
      "Login failed — check your username and password. Gmail requires an App Password, not your regular password."
    );
  });

  it("returns friendly message for 'authentication failed' text", () => {
    const result = friendlySmtpError(
      "Authentication failed: invalid credentials"
    );
    expect(result).toBe(
      "Login failed — check your username and password. Gmail requires an App Password, not your regular password."
    );
  });

  it("returns friendly message for connection refused", () => {
    const result = friendlySmtpError("connection refused (os error 10061)");
    expect(result).toBe(
      "Cannot reach the SMTP server — verify the address and port. Is the service running?"
    );
  });

  it("returns friendly message for error 10061", () => {
    const result = friendlySmtpError("error: 10061");
    expect(result).toBe(
      "Cannot reach the SMTP server — verify the address and port. Is the service running?"
    );
  });

  it("returns friendly message for timed out", () => {
    const result = friendlySmtpError("connection timed out");
    expect(result).toBe(
      "Server not responding — check firewall rules and network connectivity."
    );
  });

  it("returns friendly message for STARTTLS not supported", () => {
    const result = friendlySmtpError("starttls is not supported");
    expect(result).toBe(
      "STARTTLS not supported — switch Encryption to None (local/Docker) or SSL/TLS (port 465)."
    );
  });

  it("returns friendly message for TLS certificate error", () => {
    const result = friendlySmtpError("tls certificate verification failed");
    expect(result).toBe(
      "TLS certificate error — try switching Encryption to None for testing."
    );
  });

  it("returns friendly message for invalid from address", () => {
    const result = friendlySmtpError("invalid from address");
    expect(result).toBe(
      "Invalid email address — check the From and To fields."
    );
  });

  it("returns friendly message for invalid to address", () => {
    const result = friendlySmtpError("invalid to address");
    expect(result).toBe(
      "Invalid email address — check the From and To fields."
    );
  });

  it("returns raw error when no pattern matches", () => {
    const raw = "some unknown SMTP error occurred";
    expect(friendlySmtpError(raw)).toBe(raw);
  });

  it("is case-insensitive", () => {
    const result = friendlySmtpError("TIMEOUT");
    expect(result).toBe(
      "Server not responding — check firewall rules and network connectivity."
    );
  });
});
