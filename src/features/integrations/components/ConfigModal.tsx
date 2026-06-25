import { useEffect, useState } from "react";
import { ss } from "@/features/shell/theme";
import { useVault } from "@/features/vault/VaultContext";
import { VaultLockedBadge } from "@/features/vault/VaultLockedBadge";
import { VaultSetupDialog } from "@/features/vault/VaultSetupDialog";
import { VaultUnlockScreen } from "@/features/vault/VaultUnlockScreen";
import { friendlySmtpError } from "@/lib/smtp-errors";
import {
  deleteSmtpPassword,
  saveSmtpPassword,
  smtpPasswordExists,
} from "@/lib/tauri-commands";
import type { IntegrationConfig, IntegrationId } from "../integrations-types";
import { WORKING_IDS } from "../integrations-utils";

interface ConfigModalProps {
  integration: IntegrationConfig;
  onClose: () => void;
  onSave: (id: IntegrationId, values: Record<string, string>) => void;
  onTest: (id: IntegrationId) => Promise<boolean>;
}

export function ConfigModal({
  integration,
  onClose,
  onSave,
  onTest,
}: ConfigModalProps) {
  const [values, setValues] = useState<Record<string, string>>(
    integration.values
  );
  const [testing, setTesting] = useState(false);
  const [testOk, setTestOk] = useState<boolean | null>(null);
  const [testErr, setTestErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const vault = useVault();
  const [keyringHasPassword, setKeyringHasPassword] = useState(false);
  const [keyringLoading, setKeyringLoading] = useState(false);
  const [showSetupDialog, setShowSetupDialog] = useState(false);
  const [showUnlockOverlay, setShowUnlockOverlay] = useState(false);

  const isLlmRedirect = integration.id === "llm";

  // When vault is unlocked, try to decrypt passwords into the form
  useEffect(() => {
    if (!vault.isUnlocked || integration.id === "llm") {
      return;
    }
    const decryptFields = async () => {
      const secretMap: Record<string, string[]> = {
        smtp: ["smtp_password"],
        servicenow: ["snow_password"],
        jira: ["jira_token"],
      };
      const keys = secretMap[integration.id] || [];
      for (const key of keys) {
        try {
          const { vaultGetSecret: getSecret } = await import(
            "@/lib/tauri-commands"
          );
          const val = await getSecret(key);
          if (val && !values.password && !values.token) {
            // Only fill if the form field is empty
            const fieldKey = key === "jira_token" ? "token" : "password";
            setValues((prev) => ({ ...prev, [fieldKey]: val }));
          }
        } catch {
          /* ignore */
        }
      }
    };
    decryptFields();
  }, [vault.isUnlocked, integration.id]);

  useEffect(() => {
    if (integration.id !== "smtp") {
      return;
    }
    let cancelled = false;
    setKeyringLoading(true);
    smtpPasswordExists()
      .then((exists) => {
        if (!cancelled) {
          setKeyringHasPassword(exists);
        }
      })
      .catch(() => {
        /* keyring not available, ignore */
      })
      .finally(() => {
        if (!cancelled) {
          setKeyringLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [integration.id]);

  async function handleTest() {
    setTesting(true);
    setTestOk(null);
    setTestErr(null);
    try {
      const ok = await onTest(integration.id);
      setTestOk(ok);
      if (ok && integration.id === "smtp") {
        const pw = values.password?.trim();
        if (pw) {
          try {
            await saveSmtpPassword(pw);
            setKeyringHasPassword(true);
          } catch {
            /* Non-fatal */
          }
        }
      }
    } catch (e) {
      setTestOk(false);
      setTestErr(friendlySmtpError(String(e)));
    } finally {
      setTesting(false);
    }
  }

  async function handleClearKeyring() {
    try {
      await deleteSmtpPassword();
      setKeyringHasPassword(false);
    } catch {
      /* Ignore */
    }
  }

  async function handleSave() {
    setSaving(true);
    await new Promise((r) => setTimeout(r, 300));
    onSave(integration.id, values);
    setSaving(false);
    setSaved(true);
    setTimeout(() => {
      setSaved(false);
      onClose();
    }, 1000);
  }

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,.7)",
        backdropFilter: "blur(2px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 9999,
      }}
    >
      <div
        style={{
          background: ss.bgSurface,
          border: `1px solid ${ss.border}`,
          borderRadius: 10,
          padding: 0,
          width: 520,
          maxHeight: "85vh",
          overflowY: "auto",
          boxShadow: "0 20px 60px rgba(0,0,0,.6)",
        }}
      >
        {/* Modal header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "16px 20px",
            borderBottom: `1px solid ${ss.border}`,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ fontSize: 22 }}>{integration.icon}</div>
            <div>
              <div
                style={{ fontSize: 14, fontWeight: 600, color: ss.textPrimary }}
              >
                {integration.name}
              </div>
              <div style={{ fontSize: 11, color: ss.textMuted }}>
                {integration.description}
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              background: "none",
              border: "none",
              color: ss.textMuted,
              cursor: "pointer",
              fontSize: 20,
              lineHeight: 1,
            }}
          >
            ×
          </button>
        </div>

        {/* Modal body */}
        <div style={{ padding: "16px 20px" }}>
          {isLlmRedirect ? (
            <div
              style={{
                padding: "20px",
                textAlign: "center",
                background: ss.bgRaised,
                borderRadius: 8,
                border: `1px solid ${ss.border}`,
              }}
            >
              <div style={{ fontSize: 32, marginBottom: 10 }}>⚙️</div>
              <div
                style={{
                  fontSize: 13,
                  fontWeight: 600,
                  color: ss.textPrimary,
                  marginBottom: 6,
                }}
              >
                AI Provider configured in Settings
              </div>
              <div
                style={{ fontSize: 12, color: ss.textMuted, lineHeight: 1.6 }}
              >
                Go to{" "}
                <strong style={{ color: ss.accentBlue }}>
                  Settings → AI / LLM Provider
                </strong>{" "}
                to configure Anthropic, OpenAI, Ollama, and other providers.
              </div>
            </div>
          ) : WORKING_IDS.has(integration.id) ? (
            <>
              <div
                style={{ display: "flex", flexDirection: "column", gap: 12 }}
              >
                {integration.fields.map((field) => (
                  <div key={field.key}>
                    <div
                      style={{
                        fontSize: 11,
                        color: ss.textSecondary,
                        marginBottom: 5,
                        display: "flex",
                        alignItems: "center",
                        gap: 4,
                      }}
                    >
                      {field.label}
                      {field.required && (
                        <span style={{ color: ss.badgeErr, fontSize: 9 }}>
                          *
                        </span>
                      )}
                    </div>
                    {field.type === "select" ? (
                      <select
                        onChange={(e) =>
                          setValues((p) => ({
                            ...p,
                            [field.key]: e.target.value,
                          }))
                        }
                        style={{
                          width: "100%",
                          background: ss.bgRaised,
                          border: `1px solid ${ss.border}`,
                          borderRadius: 6,
                          padding: "7px 10px",
                          color: ss.textPrimary,
                          fontSize: 12,
                          fontFamily: ss.fontUI,
                          outline: "none",
                        }}
                        value={values[field.key] ?? ""}
                      >
                        <option value="">Select…</option>
                        {field.options?.map((o) => (
                          <option key={o} value={o}>
                            {o}
                          </option>
                        ))}
                      </select>
                    ) : field.type === "password" && vault.isLocked ? (
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                        }}
                      >
                        <input
                          disabled
                          onChange={(e) =>
                            setValues((p) => ({
                              ...p,
                              [field.key]: e.target.value,
                            }))
                          }
                          placeholder={field.placeholder}
                          style={{
                            width: "100%",
                            background: ss.bgRaised,
                            border: `1px solid ${ss.border}`,
                            borderRadius: 6,
                            padding: "7px 10px",
                            color: ss.textMuted,
                            fontSize: 12,
                            fontFamily: ss.fontMono,
                            outline: "none",
                            boxSizing: "border-box",
                            opacity: 0.5,
                          }}
                          type="password"
                          value={values[field.key] ?? ""}
                        />
                        <VaultLockedBadge
                          onClick={() => setShowUnlockOverlay(true)}
                        />
                      </div>
                    ) : (
                      <input
                        onChange={(e) =>
                          setValues((p) => ({
                            ...p,
                            [field.key]: e.target.value,
                          }))
                        }
                        placeholder={field.placeholder}
                        style={{
                          width: "100%",
                          background: ss.bgRaised,
                          border: `1px solid ${ss.border}`,
                          borderRadius: 6,
                          padding: "7px 10px",
                          color: ss.textPrimary,
                          fontSize: 12,
                          fontFamily:
                            field.type === "password" ? ss.fontMono : ss.fontUI,
                          outline: "none",
                          boxSizing: "border-box",
                        }}
                        type={field.type}
                        value={values[field.key] ?? ""}
                      />
                    )}
                  </div>
                ))}
              </div>

              {integration.id === "smtp" && (
                <div
                  style={{
                    marginTop: 12,
                    padding: "8px 12px",
                    borderRadius: 6,
                    fontSize: 11,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    background: keyringHasPassword ? ss.badgeOkBg : ss.bgRaised,
                    border: `1px solid ${keyringHasPassword ? "rgba(63,185,80,.25)" : ss.border}`,
                    color: keyringHasPassword ? ss.badgeOk : ss.textMuted,
                  }}
                >
                  <span
                    style={{ display: "flex", alignItems: "center", gap: 5 }}
                  >
                    {keyringLoading ? (
                      <span style={{ fontSize: 9, color: ss.textMuted }}>
                        Checking keyring…
                      </span>
                    ) : keyringHasPassword ? (
                      <>
                        <svg
                          fill="none"
                          height="10"
                          stroke="currentColor"
                          strokeWidth="2.5"
                          viewBox="0 0 24 24"
                          width="10"
                        >
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                        Password saved to Windows Credential Manager
                      </>
                    ) : (
                      <>
                        <svg
                          fill="none"
                          height="10"
                          stroke="currentColor"
                          strokeWidth="2"
                          viewBox="0 0 24 24"
                          width="10"
                        >
                          <rect height="14" rx="2" width="14" x="5" y="7" />
                          <path d="M12 12v3" />
                          <path d="M9 7V5a3 3 0 016 0v2" />
                        </svg>
                        No password stored — enter password and test to save
                        securely
                      </>
                    )}
                  </span>
                  {keyringHasPassword && !keyringLoading && (
                    <button
                      onClick={handleClearKeyring}
                      style={{
                        background: "none",
                        border: `1px solid ${ss.border}`,
                        borderRadius: 4,
                        padding: "2px 6px",
                        fontSize: 10,
                        color: ss.textMuted,
                        cursor: "pointer",
                        fontFamily: ss.fontMono,
                      }}
                    >
                      Clear
                    </button>
                  )}
                </div>
              )}

              {testOk !== null && (
                <div
                  style={{
                    marginTop: 12,
                    padding: "8px 12px",
                    background: testOk ? ss.badgeOkBg : ss.badgeErrBg,
                    border: `1px solid ${testOk ? "rgba(63,185,80,.3)" : "rgba(248,81,73,.3)"}`,
                    borderRadius: 6,
                    fontSize: 11,
                    color: testOk ? ss.badgeOk : ss.badgeErr,
                    display: "flex",
                    flexDirection: "column",
                    gap: 4,
                  }}
                >
                  {testOk ? (
                    <span>
                      ✓ Connection test successful —{" "}
                      {integration.id === "smtp"
                        ? "SMTP server reachable, test email sent"
                        : integration.id === "servicenow"
                          ? "ServiceNow instance reachable, authentication verified"
                          : "Jira instance reachable, authentication verified"}
                    </span>
                  ) : (
                    <>
                      <span>✖ Connection test failed</span>
                      {testErr && (
                        <span
                          style={{
                            fontFamily: ss.fontMono,
                            fontSize: 10,
                            wordBreak: "break-word",
                          }}
                        >
                          {testErr}
                        </span>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* Vault setup dialog for uninitialized vault */}
              {vault.isUninitialized && (
                <div style={{ marginTop: 12 }}>
                  <VaultSetupDialog
                    onClose={() => setShowSetupDialog(false)}
                    open={showSetupDialog}
                  />
                  <button
                    onClick={() => setShowSetupDialog(true)}
                    style={{
                      padding: "7px 14px",
                      borderRadius: 6,
                      background: ss.bgRaised,
                      border: `1px solid ${ss.border}`,
                      color: ss.accentBlue,
                      fontSize: 11,
                      cursor: "pointer",
                      fontFamily: ss.fontUI,
                      display: "flex",
                      alignItems: "center",
                      gap: 5,
                      width: "100%",
                      justifyContent: "center",
                    }}
                  >
                    🔒 Set Up Credential Vault (encrypt passwords at rest)
                  </button>
                </div>
              )}

              {/* Unlock overlay */}
              {vault.isLocked && showUnlockOverlay && (
                <div style={{ position: "fixed", inset: 0, zIndex: 99_999 }}>
                  <VaultUnlockScreen
                    description="Unlock the credential vault to access saved passwords."
                    onUnlocked={() => setShowUnlockOverlay(false)}
                  />
                </div>
              )}
            </>
          ) : (
            <div
              style={{
                padding: "20px",
                textAlign: "center",
                background: ss.bgRaised,
                borderRadius: 8,
                border: `1px solid ${ss.border}`,
              }}
            >
              <div style={{ fontSize: 32, marginBottom: 10 }}>🔧</div>
              <div
                style={{
                  fontSize: 13,
                  fontWeight: 600,
                  color: ss.textPrimary,
                  marginBottom: 6,
                }}
              >
                Coming Soon
              </div>
              <div
                style={{ fontSize: 12, color: ss.textMuted, lineHeight: 1.6 }}
              >
                {integration.name} integration is planned for a future release.
                Currently Email/SMTP, ServiceNow, and Jira are fully functional
                for ticket creation.
              </div>
            </div>
          )}
        </div>

        {/* Modal footer */}
        {!isLlmRedirect && WORKING_IDS.has(integration.id) && (
          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              gap: 8,
              padding: "12px 20px",
              borderTop: `1px solid ${ss.border}`,
            }}
          >
            <button
              disabled={testing}
              onClick={handleTest}
              style={{
                padding: "7px 14px",
                borderRadius: 6,
                background: ss.bgRaised,
                border: `1px solid ${ss.border}`,
                color: ss.textSecondary,
                fontSize: 11,
                cursor: testing ? "wait" : "pointer",
                fontFamily: ss.fontUI,
                display: "flex",
                alignItems: "center",
                gap: 5,
              }}
            >
              {testing && (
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
                  <polyline points="21 3 21 9 15 9" />
                </svg>
              )}
              Test Connection
            </button>
            <button
              onClick={onClose}
              style={{
                padding: "7px 14px",
                borderRadius: 6,
                background: "none",
                border: `1px solid ${ss.border}`,
                color: ss.textSecondary,
                fontSize: 11,
                cursor: "pointer",
                fontFamily: ss.fontUI,
              }}
            >
              Cancel
            </button>
            <button
              disabled={saving}
              onClick={handleSave}
              style={{
                padding: "7px 16px",
                borderRadius: 6,
                background: saved ? ss.badgeOkBg : ss.accentBlueBg,
                border: `1px solid ${saved ? "rgba(63,185,80,.35)" : ss.accentBlueBorder}`,
                color: saved ? ss.badgeOk : ss.accentBlue,
                fontSize: 11,
                cursor: saving ? "wait" : "pointer",
                fontFamily: ss.fontUI,
                fontWeight: 600,
                display: "flex",
                alignItems: "center",
                gap: 5,
              }}
            >
              {saved ? "✓ Saved!" : saving ? "Saving…" : "Save"}
            </button>
          </div>
        )}
        {(isLlmRedirect || !WORKING_IDS.has(integration.id)) && (
          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              padding: "12px 20px",
              borderTop: `1px solid ${ss.border}`,
            }}
          >
            <button
              onClick={onClose}
              style={{
                padding: "7px 16px",
                borderRadius: 6,
                background: ss.bgRaised,
                border: `1px solid ${ss.border}`,
                color: ss.textSecondary,
                fontSize: 11,
                cursor: "pointer",
                fontFamily: ss.fontUI,
              }}
            >
              Close
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
