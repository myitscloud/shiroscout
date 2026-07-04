// src/app/navbar/ConnectionInput.tsx
//
// Phase 17 — Unified Connection Input with Credential Modal
// Replaces the old single input field in the navbar with a smart input that:
//   1. Calls resolve_input on Enter (Rust regex parser)
//   2. For Local targets → executes directly (no modal)
//   3. For Workgroup targets → shows credential modal (Username + Password)
//   4. For Domain targets → shows credential modal (Domain + Username + Password)
//

import { useEffect, useRef, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { useSs } from "@/features/shell/theme";
import {
  resolveTargetInput,
  storeTargetCreds,
  type TargetResolution,
} from "@/lib/tauri-commands";

interface ConnectionInputProps {
  onResolve?: (resolution: TargetResolution) => void;
}

export function ConnectionInput({ onResolve }: ConnectionInputProps) {
  const ss = useSs();
  const { pcName, setPcName, recheck, checking, addLog } = useEnvironment();
  const inputRef = useRef<HTMLInputElement>(null);
  const [localPcName, setLocalPcName] = useState(pcName);

  // ── Credential modal state ──
  const [showModal, setShowModal] = useState(false);
  const [resolution, setResolution] = useState<TargetResolution | null>(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [domain, setDomain] = useState("");

  useEffect(() => {
    setLocalPcName(pcName);
  }, [pcName]);

  // ── Handle Enter on the input field ──
  async function handleEnter(trimmed: string) {
    setPcName(trimmed);
    addLog("log-info", `[TARGET] Resolving: ${trimmed}`);
    recheck();

    try {
      const res = await resolveTargetInput(trimmed);
      setResolution(res);
      onResolve?.(res);

      switch (res.case) {
        case "local":
          // Local → no credentials needed, proceed directly
          addLog("log-ok", `[TARGET] Local host: ${res.hostname} — no credentials needed`);
          // Continue with existing discover_target flow
          break;

        case "needsWorkgroupCreds":
          // Workgroup → show credential modal for Username + Password
          addLog("log-info", `[TARGET] Workgroup host: ${res.host} — credentials required`);
          setDomain("");
          setUsername("");
          setPassword("");
          setShowModal(true);
          break;

        case "needsDomainCreds":
          // Domain → show credential modal pre-filled with domain
          addLog("log-info", `[TARGET] Domain host: ${res.host} (${res.domain}) — domain credentials required`);
          setDomain(res.domain);
          setUsername("");
          setPassword("");
          setShowModal(true);
          break;

        case "unresolvable":
          addLog("log-warn", `[TARGET] Unresolvable input: ${res.reason}`);
          break;
      }
    } catch (err) {
      addLog("log-err", `[TARGET] Resolution failed: ${String(err).substring(0, 120)}`);
    }
  }

  // ── Handle credential modal submit ──
  async function handleCredentialSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!resolution) return;

    setShowModal(false);

    try {
      // Store credentials and execute remote session
      const resolutionJson = JSON.stringify(resolution);
      if (resolution.case === "needsDomainCreds") {
        await storeTargetCreds(resolutionJson, username, password, domain || resolution.domain);
      } else if (resolution.case === "needsWorkgroupCreds") {
        await storeTargetCreds(resolutionJson, username, password);
      }
      addLog("log-ok", `[TARGET] Credentials stored — connecting to remote target`);
    } catch (err) {
      addLog("log-err", `[TARGET] Credential storage failed: ${String(err).substring(0, 120)}`);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      const trimmed = localPcName.trim();
      if (!trimmed) return;
      handleEnter(trimmed);
    }
    if (e.key === "Escape") {
      setLocalPcName(pcName);
      inputRef.current?.blur();
    }
  }

  return (
    <>
      {/* PC Name input */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 6,
          background: ss.bgRaised,
          border: `1px solid ${ss.border}`,
          borderRadius: 6,
          padding: "0 6px 0 10px",
          height: 28,
        }}
      >
        <svg
          fill="none"
          height="13"
          stroke={ss.textMuted}
          strokeWidth="2"
          viewBox="0 0 24 24"
          width="13"
        >
          <rect height="14" rx="2" width="20" x="2" y="3" />
          <path d="M8 21h8M12 17v4" />
        </svg>
        <input
          onChange={(e) => setLocalPcName(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={checking ? "Detecting..." : "PC Name, IP, or DOMAIN\\Host"}
          ref={inputRef}
          style={{
            background: "none",
            border: "none",
            outline: "none",
            fontFamily: ss.fontMono,
            fontSize: 12,
            color: ss.textPrimary,
            width: 148,
          }}
          value={localPcName}
        />
      </div>

      {/* Credential Modal */}
      {showModal && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            width: "100%",
            height: "100%",
            backgroundColor: "rgba(0,0,0,0.6)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 99999,
          }}
          onClick={() => setShowModal(false)}
        >
          <form
            onSubmit={handleCredentialSubmit}
            onClick={(e) => e.stopPropagation()}
            style={{
              background: ss.bgSurface,
              border: `1px solid ${ss.border}`,
              borderRadius: 10,
              padding: "24px",
              width: 340,
              boxShadow: "0 16px 48px rgba(0,0,0,0.5)",
              fontFamily: ss.fontUI,
            }}
          >
            <h4 style={{ margin: "0 0 6px", fontSize: 14, fontWeight: 600, color: ss.textPrimary }}>
              {resolution?.case === "needsDomainCreds"
                ? "Domain Authentication Required"
                : "Workgroup Authentication Required"}
            </h4>
            <p style={{ fontSize: 11, color: ss.textMuted, marginBottom: 16 }}>
              Target: <strong style={{ color: ss.textPrimary }}>
                {resolution?.case === "needsDomainCreds"
                  ? `${resolution.domain}\\${resolution.host}`
                  : resolution?.case === "needsWorkgroupCreds"
                    ? resolution.host
                    : ""}
              </strong>
            </p>

            {/* Domain field (domain targets only) */}
            {resolution?.case === "needsDomainCreds" && (
              <div style={{ marginBottom: 12 }}>
                <label style={{ display: "block", fontSize: 11, color: ss.textMuted, marginBottom: 4 }}>
                  Domain
                </label>
                <input
                  type="text"
                  value={domain}
                  onChange={(e) => setDomain(e.target.value)}
                  placeholder="e.g. CONTOSO"
                  required
                  style={{
                    width: "100%",
                    boxSizing: "border-box",
                    padding: "6px 8px",
                    fontSize: 12,
                    fontFamily: ss.fontMono,
                    background: ss.bgRaised,
                    border: `1px solid ${ss.border}`,
                    borderRadius: 5,
                    color: ss.textPrimary,
                    outline: "none",
                  }}
                />
              </div>
            )}

            {/* Username field */}
            <div style={{ marginBottom: 12 }}>
              <label style={{ display: "block", fontSize: 11, color: ss.textMuted, marginBottom: 4 }}>
                Username
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. administrator"
                required
                style={{
                  width: "100%",
                  boxSizing: "border-box",
                  padding: "6px 8px",
                  fontSize: 12,
                  fontFamily: ss.fontMono,
                  background: ss.bgRaised,
                  border: `1px solid ${ss.border}`,
                  borderRadius: 5,
                  color: ss.textPrimary,
                  outline: "none",
                }}
              />
            </div>

            {/* Password field */}
            <div style={{ marginBottom: 16 }}>
              <label style={{ display: "block", fontSize: 11, color: ss.textMuted, marginBottom: 4 }}>
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                required
                style={{
                  width: "100%",
                  boxSizing: "border-box",
                  padding: "6px 8px",
                  fontSize: 12,
                  fontFamily: ss.fontMono,
                  background: ss.bgRaised,
                  border: `1px solid ${ss.border}`,
                  borderRadius: 5,
                  color: ss.textPrimary,
                  outline: "none",
                }}
              />
            </div>

            {/* Action buttons */}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                style={{
                  padding: "6px 14px",
                  fontSize: 12,
                  fontFamily: ss.fontUI,
                  background: ss.bgRaised,
                  border: `1px solid ${ss.border}`,
                  borderRadius: 5,
                  color: ss.textSecondary,
                  cursor: "pointer",
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                style={{
                  padding: "6px 14px",
                  fontSize: 12,
                  fontFamily: ss.fontUI,
                  fontWeight: 600,
                  background: ss.accentBlue,
                  border: "none",
                  borderRadius: 5,
                  color: "#fff",
                  cursor: "pointer",
                }}
              >
                Connect
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}