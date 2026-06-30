// src/features/entra-intune/EntraIntunePanel.tsx

import { useCallback, useEffect, useState } from "react";
import { safeInvoke } from "@/lib/tauri-commands";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import type { EntraIntuneDiagnostics } from "./types";

type ActionStatus = "idle" | "running" | "done" | "error";

export function EntraIntunePanel() {
  const { addLog } = useEnvironment();
  const [data, setData] = useState<EntraIntuneDiagnostics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Action states
  const [syncStatus, setSyncStatus] = useState<ActionStatus>("idle");
  const [syncOutput, setSyncOutput] = useState<string | null>(null);

  const [testStatus, setTestStatus] = useState<ActionStatus>("idle");
  const [testOutput, setTestOutput] = useState<string | null>(null);

  const loadDiagnostics = useCallback(async () => {
    setLoading(true);
    setError(null);
    addLog("log-info", "[Entra] Gathering cloud identity & MDM diagnostics...");
    try {
      const result = await safeInvoke<EntraIntuneDiagnostics>(
        "entra_get_diagnostics",
        undefined,
        { maxRetries: 2 }
      );
      setData(result);
      addLog("log-ok", "[OK] Entra & Intune diagnostics loaded successfully");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
      addLog("log-err", `[ERR] Entra diagnostics failed: ${msg}`);
    } finally {
      setLoading(false);
    }
  }, [addLog]);

  useEffect(() => {
    loadDiagnostics();
  }, [loadDiagnostics]);

  const triggerSync = async () => {
    setSyncStatus("running");
    setSyncOutput(null);
    addLog(
      "log-info",
      "[Intune] Force triggering MDM policy synchronization..."
    );
    try {
      const result = await safeInvoke<string>("intune_sync_policy", undefined, { maxRetries: 2 });
      setSyncStatus("done");
      setSyncOutput(result);
      addLog("log-ok", "[OK] Intune policy sync triggered successfully");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setSyncStatus("error");
      setSyncOutput(`Error: ${msg}`);
      addLog("log-err", `[ERR] Intune policy sync failed: ${msg}`);
    }
    setTimeout(() => setSyncStatus("idle"), 6000);
  };

  const testEndpoints = async () => {
    setTestStatus("running");
    setTestOutput(null);
    addLog(
      "log-info",
      "[Entra] Probing Microsoft cloud authentication and management endpoints..."
    );
    try {
      const result = await safeInvoke<string>("entra_test_endpoints", undefined, { maxRetries: 2 });
      setTestStatus("done");
      setTestOutput(result);
      addLog("log-ok", "[OK] Microsoft cloud endpoints tested successfully");
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setTestStatus("error");
      setTestOutput(`Error: ${msg}`);
      addLog("log-err", `[ERR] Endpoint connection check failed: ${msg}`);
    }
  };

  const renderStatusDot = (active: boolean) => (
    <span
      style={{
        display: "inline-block",
        width: 8,
        height: 8,
        borderRadius: "50%",
        backgroundColor: active ? ss.ledGreen : ss.ledRed,
        boxShadow: active
          ? "0 0 6px rgba(63,185,80,0.6)"
          : "0 0 6px rgba(248,81,73,0.6)",
        marginRight: 6,
      }}
    />
  );

  return (
    <div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>
      {/* Header */}
      <div style={{ marginBottom: 16 }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            fontSize: 16,
            fontWeight: 600,
          }}
        >
          <svg
            fill="none"
            height="18"
            stroke={ss.accentBlue}
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="18"
          >
            <path d="M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z" />
          </svg>
          <span>Microsoft Entra ID & Intune Diagnostics</span>
          <span
            style={{
              fontSize: 10,
              padding: "2px 6px",
              background: ss.accentBlueBg,
              color: ss.accentBlue,
              border: `1px solid ${ss.accentBlueBorder}`,
              borderRadius: 4,
              fontWeight: 500,
            }}
          >
            Cloud Management
          </span>
        </div>
        <p
          style={{ fontSize: 11, color: ss.textSecondary, margin: "4px 0 0 0" }}
        >
          Analyze Azure Active Directory Join State, Primary Refresh Tokens
          (PRT), and Intune MDM configuration.
        </p>
      </div>

      {loading && !data ? (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            height: 200,
            gap: 8,
          }}
        >
          <svg
            fill="none"
            height="24"
            stroke={ss.accentBlue}
            strokeWidth="2.5"
            style={{ animation: "ss-spin .8s linear infinite" }}
            viewBox="0 0 24 24"
            width="24"
          >
            <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
          </svg>
          <span style={{ fontSize: 13, color: ss.textSecondary }}>
            Gathering Cloud status...
          </span>
        </div>
      ) : error ? (
        <div
          style={{
            padding: 16,
            background: ss.badgeErrBg,
            border: `1px solid ${ss.badgeErr}`,
            borderRadius: 6,
            color: ss.badgeErr,
            fontSize: 12,
            marginBottom: 16,
          }}
        >
          <div style={{ fontWeight: 600, marginBottom: 4 }}>
            Failed to load cloud diagnostics
          </div>
          <div>{error}</div>
          <button
            onClick={loadDiagnostics}
            style={{
              marginTop: 10,
              padding: "4px 10px",
              background: "rgba(248,81,73,0.1)",
              border: "1px solid rgba(248,81,73,0.3)",
              borderRadius: 4,
              color: ss.badgeErr,
              cursor: "pointer",
              fontSize: 11,
            }}
          >
            Retry Scan
          </button>
        </div>
      ) : data ? (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 16,
            marginBottom: 16,
          }}
        >
          {/* Column 1 - Join & User States */}
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {/* Device Identity State */}
            <div
              style={{
                background: ss.bgSurface,
                border: `1px solid ${ss.border}`,
                borderRadius: 6,
                padding: 12,
              }}
            >
              <div
                style={{
                  fontSize: 13,
                  fontWeight: 600,
                  borderBottom: `1px solid ${ss.border}`,
                  paddingBottom: 6,
                  marginBottom: 8,
                  color: ss.textPrimary,
                }}
              >
                Device Identity State
              </div>
              <table
                style={{
                  width: "100%",
                  fontSize: 11,
                  borderCollapse: "collapse",
                }}
              >
                <tbody>
                  <tr style={{ height: 26 }}>
                    <td style={{ color: ss.textSecondary, width: "40%" }}>
                      Azure AD Joined
                    </td>
                    <td style={{ fontWeight: 500 }}>
                      {renderStatusDot(data.deviceState.azureAdJoined)}
                      {data.deviceState.azureAdJoined ? "YES" : "NO"}
                    </td>
                  </tr>
                  <tr style={{ height: 26 }}>
                    <td style={{ color: ss.textSecondary }}>Domain Joined</td>
                    <td style={{ fontWeight: 500 }}>
                      {renderStatusDot(data.deviceState.domainJoined)}
                      {data.deviceState.domainJoined ? "YES" : "NO"}
                    </td>
                  </tr>
                  <tr style={{ height: 26 }}>
                    <td style={{ color: ss.textSecondary }}>
                      Enterprise Joined
                    </td>
                    <td style={{ fontWeight: 500 }}>
                      {renderStatusDot(data.deviceState.enterpriseJoined)}
                      {data.deviceState.enterpriseJoined ? "YES" : "NO"}
                    </td>
                  </tr>
                  <tr style={{ height: 26 }}>
                    <td style={{ color: ss.textSecondary }}>Join Type</td>
                    <td style={{ fontWeight: 600, color: ss.accentBlue }}>
                      {data.deviceState.joinType}
                    </td>
                  </tr>
                  <tr style={{ height: 26 }}>
                    <td style={{ color: ss.textSecondary }}>Device ID</td>
                    <td
                      style={{
                        fontFamily: ss.fontMono,
                        fontSize: 10,
                        wordBreak: "break-all",
                      }}
                    >
                      {data.deviceState.deviceId || "—"}
                    </td>
                  </tr>
                  <tr style={{ height: 26 }}>
                    <td style={{ color: ss.textSecondary }}>Tenant ID</td>
                    <td
                      style={{
                        fontFamily: ss.fontMono,
                        fontSize: 10,
                        wordBreak: "break-all",
                      }}
                    >
                      {data.deviceState.tenantId || "—"}
                    </td>
                  </tr>
                  <tr style={{ height: 26 }}>
                    <td style={{ color: ss.textSecondary }}>Tenant Name</td>
                    <td style={{ fontWeight: 500 }}>
                      {data.deviceState.tenantName || "—"}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* User State */}
            <div
              style={{
                background: ss.bgSurface,
                border: `1px solid ${ss.border}`,
                borderRadius: 6,
                padding: 12,
              }}
            >
              <div
                style={{
                  fontSize: 13,
                  fontWeight: 600,
                  borderBottom: `1px solid ${ss.border}`,
                  paddingBottom: 6,
                  marginBottom: 8,
                  color: ss.textPrimary,
                }}
              >
                User Cloud Account State
              </div>
              <table
                style={{
                  width: "100%",
                  fontSize: 11,
                  borderCollapse: "collapse",
                }}
              >
                <tbody>
                  <tr style={{ height: 26 }}>
                    <td style={{ color: ss.textSecondary, width: "40%" }}>
                      User Principal Name
                    </td>
                    <td style={{ fontWeight: 600, color: ss.badgePurple }}>
                      {data.userState.userPrincipalName || "—"}
                    </td>
                  </tr>
                  <tr style={{ height: 26 }}>
                    <td style={{ color: ss.textSecondary }}>
                      Primary Refresh Token (PRT)
                    </td>
                    <td style={{ fontWeight: 500 }}>
                      {renderStatusDot(data.userState.azureAdPrt)}
                      {data.userState.azureAdPrt
                        ? "Valid & Present"
                        : "Missing / Expired"}
                    </td>
                  </tr>
                  <tr style={{ height: 26 }}>
                    <td style={{ color: ss.textSecondary }}>
                      Workplace Joined
                    </td>
                    <td style={{ fontWeight: 500 }}>
                      {renderStatusDot(data.userState.userWorkplaceJoined)}
                      {data.userState.userWorkplaceJoined ? "YES" : "NO"}
                    </td>
                  </tr>
                  {data.userState.userWorkplaceJoined && (
                    <tr style={{ height: 26 }}>
                      <td style={{ color: ss.textSecondary }}>WPJ Account</td>
                      <td style={{ fontWeight: 500 }}>
                        {data.userState.workplaceJoinedAccount}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Column 2 - Intune & Tools */}
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {/* Intune State */}
            <div
              style={{
                background: ss.bgSurface,
                border: `1px solid ${ss.border}`,
                borderRadius: 6,
                padding: 12,
              }}
            >
              <div
                style={{
                  fontSize: 10,
                  fontWeight: 600,
                  color: ss.accentBlue,
                  textTransform: "uppercase",
                  letterSpacing: ".07em",
                  marginBottom: 8,
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <svg
                  fill="none"
                  height="12"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                  width="12"
                >
                  <circle cx="12" cy="12" r="10" />
                  <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
                </svg>
                Intune MDM Management
              </div>
              <table
                style={{
                  width: "100%",
                  fontSize: 11,
                  borderCollapse: "collapse",
                }}
              >
                <tbody>
                  <tr style={{ height: 26 }}>
                    <td style={{ color: ss.textSecondary, width: "40%" }}>
                      MDM Enrolled
                    </td>
                    <td style={{ fontWeight: 500 }}>
                      {renderStatusDot(data.intuneState.enrolled)}
                      {data.intuneState.enrolled ? "YES" : "NO"}
                    </td>
                  </tr>
                  <tr style={{ height: 26 }}>
                    <td style={{ color: ss.textSecondary }}>MDM Authority</td>
                    <td style={{ fontWeight: 500 }}>
                      {data.intuneState.mdmAuthority || "—"}
                    </td>
                  </tr>
                  <tr style={{ height: 26 }}>
                    <td style={{ color: ss.textSecondary }}>
                      Compliance Status
                    </td>
                    <td style={{ fontWeight: 600 }}>
                      <span
                        style={{
                          color:
                            data.intuneState.complianceState === "Compliant"
                              ? ss.ledGreen
                              : ss.ledRed,
                        }}
                      >
                        {data.intuneState.complianceState}
                      </span>
                    </td>
                  </tr>
                  <tr style={{ height: 26 }}>
                    <td style={{ color: ss.textSecondary }}>
                      Last Policy Sync
                    </td>
                    <td style={{ fontWeight: 500 }}>
                      {data.intuneState.lastSyncTime || "—"}
                    </td>
                  </tr>
                  <tr style={{ height: 26 }}>
                    <td style={{ color: ss.textSecondary }}>
                      MDM Certificate Expiry
                    </td>
                    <td style={{ fontWeight: 500 }}>
                      {data.intuneState.certExpiry || "—"}
                    </td>
                  </tr>
                  <tr style={{ height: 26 }}>
                    <td style={{ color: ss.textSecondary }}>
                      MDM Cert Thumbprint
                    </td>
                    <td
                      style={{
                        fontFamily: ss.fontMono,
                        fontSize: 10,
                        wordBreak: "break-all",
                      }}
                    >
                      {data.intuneState.certThumbprint || "—"}
                    </td>
                  </tr>
                </tbody>
              </table>

              {/* Actions list */}
              <div
                style={{
                  marginTop: 12,
                  display: "flex",
                  flexDirection: "column",
                  gap: 6,
                }}
              >
                <button
                  disabled={syncStatus === "running"}
                  onClick={triggerSync}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    padding: "6px 12px",
                    background:
                      syncStatus === "running" ? ss.bgActive : ss.accentBlueBg,
                    border: `1px solid ${ss.accentBlueBorder}`,
                    borderRadius: 6,
                    color: ss.accentBlue,
                    fontSize: 11,
                    fontWeight: 600,
                    cursor: syncStatus === "running" ? "wait" : "pointer",
                    transition: "all .12s",
                  }}
                >
                  {syncStatus === "running" ? (
                    <svg
                      fill="none"
                      height="11"
                      stroke={ss.accentBlue}
                      strokeWidth="2.5"
                      style={{ animation: "ss-spin .8s linear infinite" }}
                      viewBox="0 0 24 24"
                      width="11"
                    >
                      <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
                    </svg>
                  ) : (
                    <svg
                      fill="none"
                      height="11"
                      stroke="currentColor"
                      strokeWidth="2"
                      viewBox="0 0 24 24"
                      width="11"
                    >
                      <polyline points="23 4 23 10 17 10" />
                      <polyline points="1 20 1 14 7 14" />
                      <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
                    </svg>
                  )}
                  {syncStatus === "running"
                    ? "Syncing Intune..."
                    : syncStatus === "done"
                      ? "✓ Policy Sync Triggered"
                      : "Trigger MDM Policy Sync"}
                </button>
                {syncOutput && (
                  <div
                    style={{
                      padding: "6px 8px",
                      background: ss.bgActive,
                      border: `1px solid ${ss.border}`,
                      borderRadius: 4,
                      fontSize: 10,
                      fontFamily: ss.fontMono,
                      color: ss.textSecondary,
                    }}
                  >
                    {syncOutput}
                  </div>
                )}

                <button
                  disabled={testStatus === "running"}
                  onClick={testEndpoints}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                    padding: "6px 12px",
                    background: ss.bgRaised,
                    border: `1px solid ${ss.border}`,
                    borderRadius: 6,
                    color: ss.textPrimary,
                    fontSize: 11,
                    cursor: testStatus === "running" ? "wait" : "pointer",
                    transition: "all .12s",
                  }}
                >
                  {testStatus === "running" ? (
                    <svg
                      fill="none"
                      height="11"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      style={{ animation: "ss-spin .8s linear infinite" }}
                      viewBox="0 0 24 24"
                      width="11"
                    >
                      <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
                    </svg>
                  ) : (
                    <svg
                      fill="none"
                      height="11"
                      stroke="currentColor"
                      strokeWidth="2"
                      viewBox="0 0 24 24"
                      width="11"
                    >
                      <polygon points="12 2 2 22 22 22 12 2" />
                    </svg>
                  )}
                  {testStatus === "running"
                    ? "Probing endpoints..."
                    : "Test Microsoft Cloud Endpoints"}
                </button>
                {testOutput && (
                  <div
                    style={{
                      padding: "6px 8px",
                      background: ss.bgActive,
                      border: `1px solid ${ss.border}`,
                      borderRadius: 4,
                      fontSize: 10,
                      fontFamily: ss.fontMono,
                      color: ss.textSecondary,
                      whiteSpace: "pre-wrap",
                    }}
                  >
                    {testOutput}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Connection and Diagnostic Logs */}
      {data && data.connectionLogs && (
        <div
          style={{
            background: ss.bgSurface,
            border: `1px solid ${ss.border}`,
            borderRadius: 6,
            padding: 12,
          }}
        >
          <div
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: ss.textSecondary,
              marginBottom: 8,
              textTransform: "uppercase",
              letterSpacing: ".05em",
            }}
          >
            Diagnostic Connection Log
          </div>
          <div
            style={{
              background: ss.bgActive,
              border: `1px solid ${ss.border}`,
              borderRadius: 4,
              padding: "8px 10px",
              fontFamily: ss.fontMono,
              fontSize: 10,
              color: ss.textSecondary,
              maxHeight: 150,
              overflowY: "auto",
              display: "flex",
              flexDirection: "column",
              gap: 4,
            }}
          >
            {data.connectionLogs.map((logLine: string, idx: number) => (
              <div
                key={idx}
                style={{
                  color: logLine.includes("SUCCESS")
                    ? ss.ledGreen
                    : logLine.includes("ERROR")
                      ? ss.ledRed
                      : logLine.includes("WARNING")
                        ? ss.badgeWarn
                        : ss.textSecondary,
                }}
              >
                {logLine}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Floating refresh button */}
      <button
        onClick={loadDiagnostics}
        style={{
          position: "fixed",
          bottom: 24,
          right: 24,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: 36,
          height: 36,
          background: ss.accentBlue,
          border: "none",
          borderRadius: "50%",
          color: "#fff",
          cursor: "pointer",
          boxShadow: "0 4px 12px rgba(0,0,0,0.4)",
          transition: "transform .1s",
          zIndex: 9999,
        }}
        title="Refresh Diagnostics"
      >
        <svg
          fill="none"
          height="16"
          stroke="currentColor"
          strokeWidth="2.5"
          viewBox="0 0 24 24"
          width="16"
        >
          <polyline points="23 4 23 10 17 10" />
          <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
        </svg>
      </button>
    </div>
  );
}
