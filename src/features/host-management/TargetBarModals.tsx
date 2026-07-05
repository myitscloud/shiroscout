import { useState, useCallback } from "react";
import { useSs } from "@/features/shell/theme";
import { BOOTSTRAP_SCRIPT_TEXT } from "./types";
import { formatScanOutput } from "./utils";
import { useTarget } from "./TargetContext";

interface TargetBarModalsProps {
  showCreds: boolean;
  credsUser: string;
  setCredsUser: (user: string) => void;
  credsPass: string;
  setCredsPass: (pass: string) => void;
  showPass: boolean;
  setShowPass: (show: boolean) => void;
  onSaveCreds: () => void;

  showWol: boolean;
  setShowWol: (show: boolean) => void;
  wolMac: string;
  setWolMac: (mac: string) => void;
  wolSending: boolean;
  wolStatus: string;
  onSendWol: () => void;

  bootstrapConfirm: boolean;
  setBootstrapConfirm: (show: boolean) => void;
  bootstrapping: boolean;
  onBootstrap: () => void;

  scanExpanded: boolean;
  setScanExpanded: (expanded: boolean) => void;
}

export function TargetBarModals({
  showCreds,
  credsUser,
  setCredsUser,
  credsPass,
  setCredsPass,
  showPass,
  setShowPass,
  onSaveCreds,

  showWol,
  setShowWol,
  wolMac,
  setWolMac,
  wolSending,
  wolStatus,
  onSendWol,

  bootstrapConfirm,
  setBootstrapConfirm,
  bootstrapping,
  onBootstrap,

  scanExpanded,
  setScanExpanded,
}: TargetBarModalsProps) {
  const { target } = useTarget();
  const [copied, setCopied] = useState(false);

  const ss = useSs();

  const handleCopyBootstrap = useCallback(() => {
    navigator.clipboard
      .writeText(BOOTSTRAP_SCRIPT_TEXT)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      })
      .catch(() => {});
  }, []);

  return (
    <>
      {/* ── Credential prompt ────────────────────────────────────── */}
      {showCreds && target.discovery && (
        <div
          style={{
            display: "flex",
            gap: 6,
            alignItems: "center",
            padding: "6px 12px",
            background: ss.badgeWarnBg,
            borderBottom: `1px solid ${ss.badgeWarn}`,
            fontSize: 11,
            fontFamily: ss.fontUI,
            flexWrap: "wrap",
          }}
        >
          <span style={{ color: ss.badgeWarn, fontSize: 10, fontWeight: 600 }}>
              Credentials required:
          </span>
          <input
            onChange={(e) => setCredsUser(e.target.value)}
            placeholder={
              target.discovery.DomainName
                ? `${target.discovery.DomainName}\\username`
                : `${target.hostname}\\username`
            }
            style={{
              padding: "4px 8px",
              width: 200,
              background: ss.bgRaised,
              color: ss.textPrimary,
              border: `1px solid ${ss.border}`,
              borderRadius: 4,
              fontSize: 11,
              fontFamily: ss.fontMono,
            }}
            type="text"
            value={credsUser}
          />
          <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
            <input
              onChange={(e) => setCredsPass(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && credsUser && credsPass) onSaveCreds(); }}
              placeholder="Password"
              style={{
                padding: "4px 24px 4px 8px",
                width: 140,
                background: ss.bgRaised,
                color: ss.textPrimary,
                border: `1px solid ${ss.border}`,
                borderRadius: 4,
                fontSize: 11,
              }}
              type={showPass ? "text" : "password"}
              value={credsPass}
            />
            <button
              onClick={() => setShowPass(!showPass)}
              type="button"
              style={{
                position: "absolute",
                right: 4,
                background: "none",
                border: "none",
                cursor: "pointer",
                padding: 0,
                color: ss.textMuted,
                fontSize: 12,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
              title={showPass ? "Hide Password" : "Show Password"}
            >
              {showPass ? "🙈" : "👁️"}
            </button>
          </div>
          <button
            onClick={onSaveCreds}
            disabled={!credsUser || !credsPass}
            style={{
              padding: "2px 8px",
              background: !credsUser || !credsPass ? ss.border : ss.badgeWarn,
              color: "#fff",
              border: "none",
              borderRadius: 3,
              cursor: !credsUser || !credsPass ? "not-allowed" : "pointer",
              fontSize: 11,
              fontWeight: 600,
            }}
          >
            Connect
          </button>
          {target.discovery.DomainName && (
            <span style={{ color: ss.textMuted, fontSize: 10 }}>
              Domain: <strong>{target.discovery.DomainName}</strong>
            </span>
          )}
        </div>
      )}

      {/* ── Wake-on-LAN prompt ───────────────────────────────────── */}
      {showWol && (
        <div
          style={{
            display: "flex",
            gap: 6,
            alignItems: "center",
            padding: "6px 12px",
            background: ss.badgeOkBg,
            borderBottom: `1px solid ${ss.badgeOk}`,
            fontSize: 11,
            fontFamily: ss.fontUI,
          }}
        >
          <span style={{ color: ss.badgeOk, fontSize: 10, fontWeight: 600 }}>
            Send Wake-on-LAN Packet:
          </span>
          <input
            onChange={(e) => setWolMac(e.target.value)}
            placeholder="MAC Address (e.g. AA:BB:CC:DD:EE:FF)"
            style={{
              padding: "2px 6px",
              width: 250,
              border: `1px solid ${ss.border}`,
              borderRadius: 3,
              fontSize: 11,
              fontFamily: ss.fontMono,
            }}
            value={wolMac}
          />
          <button
            disabled={wolSending}
            onClick={onSendWol}
            style={{
              padding: "2px 8px",
              background: ss.badgeOk,
              color: "#fff",
              border: "none",
              borderRadius: 3,
              cursor: "pointer",
              fontSize: 11,
              fontWeight: 600,
            }}
          >
            {wolSending ? "Sending..." : "Send Packet"}
          </button>
          <button
            onClick={() => setShowWol(false)}
            style={{
              padding: "2px 8px",
              background: "transparent",
              border: `1px solid ${ss.border}`,
              borderRadius: 3,
              cursor: "pointer",
              fontSize: 11,
              color: ss.textMuted,
            }}
          >
            Cancel
          </button>
          {wolStatus && (
            <span
              style={{ marginLeft: 8, fontSize: 11, color: ss.textSecondary }}
            >
              {wolStatus}
            </span>
          )}
        </div>
      )}

      {/* ── Bootstrap confirmation ────────────────────────────────── */}
      {target.discovery?.Status === "AccessDenied" && !bootstrapConfirm && (
        <div
          style={{
            padding: "6px 12px",
            borderBottom: `1px solid ${ss.border}`,
            background: ss.bgSurface,
          }}
        >
          <button
            onClick={() => setBootstrapConfirm(true)}
            style={{
              padding: "4px 10px",
              background: "transparent",
              border: `1px solid ${ss.accentBlue}`,
              borderRadius: 4,
              cursor: "pointer",
              fontSize: 11,
              color: ss.accentBlue,
              whiteSpace: "nowrap",
            }}
          >
            Setup Remote
          </button>
        </div>
      )}

      {bootstrapConfirm && (
        <div
          style={{
            display: "flex",
            gap: 6,
            alignItems: "center",
            padding: "6px 12px",
            borderBottom: `1px solid ${ss.border}`,
            background: ss.bgSurface,
            fontSize: 11,
            color: ss.textMuted,
          }}
        >
          <span>Enable WinRM on target?</span>
          <button
            disabled={bootstrapping}
            onClick={onBootstrap}
            style={{
              padding: "2px 8px",
              background: ss.accentBlue,
              color: "#fff",
              border: "none",
              borderRadius: 3,
              cursor: "pointer",
              fontSize: 11,
            }}
          >
            {bootstrapping ? "..." : "Yes"}
          </button>
          <button
            onClick={() => setBootstrapConfirm(false)}
            style={{
              padding: "2px 8px",
              background: "transparent",
              border: `1px solid ${ss.border}`,
              borderRadius: 3,
              cursor: "pointer",
              fontSize: 11,
              color: ss.textMuted,
            }}
          >
            No
          </button>
        </div>
      )}

      {/* ── Scan Results / Remediation Panel ──────────────────────── */}
      {(target.scanResult || (target.discovery && scanExpanded)) && (
        <div
          style={{
            background: ss.bgRaised,
            borderBottom: `1px solid ${ss.border}`,
            padding: "0 12px",
            fontFamily: ss.fontMono,
            fontSize: 11,
            color: ss.textSecondary,
            maxHeight: scanExpanded ? 600 : 0,
            overflow: "hidden",
            transition: "max-height .3s ease",
          }}
        >
          {/* Access Denied — Remediation Helper */}
          {target.discovery?.Status === "AccessDenied" && (
            <div
              style={{
                padding: "8px 0",
                borderBottom: `1px solid ${ss.border}`,
              }}
            >
              <div
                style={{
                  color: ss.textSecondary,
                  fontWeight: 600,
                  fontSize: 12,
                  marginBottom: 6,
                }}
              >
                <span aria-label="warning" role="img">
                  ⚠
                </span>{" "}
                Remote Management Not Available
              </div>
              <div style={{ marginBottom: 6, lineHeight: 1.6 }}>
                {target.discovery.Message}
              </div>
              <div style={{ marginBottom: 4, color: ss.textPrimary }}>
                To prepare{" "}
                <strong style={{ color: ss.accentBlue }}>
                  {target.hostname}
                </strong>
                :
              </div>
              <div
                style={{
                  background: "#0d1117",
                  border: "1px solid #30363d",
                  borderRadius: 4,
                  padding: "8px 10px",
                  marginBottom: 6,
                  whiteSpace: "pre-wrap",
                  lineHeight: 1.5,
                  fontSize: 10,
                  color: ss.textSecondary,
                }}
              >
                {BOOTSTRAP_SCRIPT_TEXT}
              </div>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <button
                  onClick={handleCopyBootstrap}
                  style={{
                    padding: "4px 12px",
                    background: copied ? "#22c55e" : ss.accentBlue,
                    color: "#fff",
                    border: "none",
                    borderRadius: 4,
                    cursor: "pointer",
                    fontSize: 11,
                    fontWeight: 600,
                  }}
                >
                  {copied ? "Copied!" : "Copy to Clipboard"}
                </button>
                <span style={{ fontSize: 10, color: ss.textMuted }}>
                  Paste + run as Admin on the target PC ({target.hostname})
                </span>
              </div>
              <div
                style={{
                  marginTop: 8,
                  fontSize: 10,
                  color: ss.textMuted,
                  lineHeight: 1.6,
                }}
              >
                <strong>What this does:</strong> Enables WinRM (
                <code>Enable-PSRemoting</code>), disables UAC remote token
                filtering (<code>LocalAccountTokenFilterPolicy</code>), and sets
                the network to Private so firewall rules apply. Run once per
                target — persistent after reboot.
              </div>
            </div>
          )}

          {/* Scan Result */}
          {target.scanResult && (
            <div style={{ padding: "8px 0" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 6,
                }}
              >
                <span
                  style={{
                    color: ss.textPrimary,
                    fontWeight: 600,
                    fontSize: 12,
                  }}
                >
                  <span aria-label="scan" role="img">
                    📋
                  </span>{" "}
                  Hardware Scan: {target.hostname}
                </span>
                <button
                  onClick={() => setScanExpanded(!scanExpanded)}
                  style={{
                    background: "none",
                    border: "none",
                    color: ss.textMuted,
                    cursor: "pointer",
                    fontSize: 11,
                    fontFamily: ss.fontUI,
                  }}
                >
                  {scanExpanded ? "Collapse ▲" : "Expand ▼"}
                </button>
              </div>
              {target.scanResult.success ? (
                <pre
                  style={{
                    margin: 0,
                    whiteSpace: "pre-wrap",
                    lineHeight: 1.6,
                    fontSize: 10,
                    color: ss.textSecondary,
                  }}
                >
                  {formatScanOutput(target.scanResult)}
                </pre>
              ) : (
                <div style={{ color: "#ef4444" }}>
                  Scan failed: {target.scanResult.error || "Unknown error"}
                </div>
              )}
              {target.scanResult.error && (
                <div style={{ color: ss.badgeWarn, marginTop: 4, fontSize: 10 }}>
                  Stderr: {target.scanResult.error}
                </div>
              )}
            </div>
          )}

          {/* Bootstrap result */}
          {bootstrapping === false &&
            target.scanResult &&
            target.discovery?.Status === "AccessDenied" && (
              <div
                style={{
                  padding: "4px 0 8px",
                  borderTop: `1px solid ${ss.border}`,
                  marginTop: 4,
                }}
              >
                <div
                  style={{
                    color: ss.textPrimary,
                    fontWeight: 600,
                    fontSize: 12,
                    marginBottom: 4,
                  }}
                >
                  <span aria-label="setup" role="img">
                    🔧
                  </span>{" "}
                  Remote Setup Result
                </div>
                <pre
                  style={{
                    margin: 0,
                    whiteSpace: "pre-wrap",
                    lineHeight: 1.5,
                    fontSize: 10,
                    color: ss.textSecondary,
                  }}
                >
                  {target.scanResult.output}
                </pre>
              </div>
            )}
        </div>
      )}
    </>
  );
}
