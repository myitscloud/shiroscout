import {
  type KeyboardEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useNavigate } from "react-router";
import { SessionExportButton } from "@/components/session";
import { useSessionContext } from "@/components/session/SessionContext";
import { UpdateBadge, useUpdateChecker } from "@/components/update-checker";
import { useEnvironment } from "@/features/environment/use-environment";
import { useSs } from "@/features/shell/theme";
import {
  checkWorkstationFeatures,
  launchRdp,
  loadConfig,
  saveScreenshot,
  type WorkstationFeatures,
} from "@/lib/tauri-commands";
import { Led, LedSep } from "./navbar/Led";
import { NavBtn } from "./navbar/NavBtn";
import { NetworkPopover } from "./navbar/NetworkPopover";
import type { LedColor } from "./navbar-types";

// ─── Main navbar ──────────────────────────────────────────────
export function ShiroNavbar() {
  const ss = useSs();
  const { env, pcName, setPcName, recheck, checking, addLog, networkInfo } =
    useEnvironment();
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [localPcName, setLocalPcName] = useState(pcName);
  const [showNetPopover, setShowNetPopover] = useState(false);
  const [labSimulationMode, setLabSimulationMode] = useState(false);
  const [wsFeatures, setWsFeatures] = useState<WorkstationFeatures | null>(
    null
  );

  useEffect(() => {
    setLocalPcName(pcName);
  }, [pcName]);

  useEffect(() => {
    loadConfig()
      .then((cfg) => {
        setLabSimulationMode(!!cfg.labSimulationMode);
      })
      .catch(() => {});
  }, [checking]);

  // Load workstation features on mount and on re-check
  useEffect(() => {
    if (checking) {
      return;
    }
    checkWorkstationFeatures()
      .then(setWsFeatures)
      .catch(() => {});
  }, [checking]);

  // ── LED states — GREEN = ON/ENABLED, YELLOW = OFF/DISABLED, GREY = checking ─

  const onlineColor: LedColor =
    env.online === "checking"
      ? "grey"
      : env.online === "offline"
        ? "red"
        : env.online === "slow"
          ? "yellow"
          : "green";
  const onlinePulse = env.online === "checking";

  const domainColor: LedColor =
    env.envType === "checking"
      ? "grey"
      : env.envType === "workgroup"
        ? "yellow"
        : "green";
  const domainPulse = env.envType === "checking";

  const sccmColor: LedColor =
    checking || !wsFeatures
      ? "grey"
      : wsFeatures.sccmInstalled
        ? "green"
        : "yellow";

  const wsColor: LedColor = wsFeatures
    ? wsFeatures.workstation === "workgroup"
      ? "green"
      : "yellow"
    : "grey";

  const rdpLedColor: LedColor = wsFeatures
    ? wsFeatures.rdpEnabled
      ? "green"
      : "yellow"
    : "grey";

  const psRemColor: LedColor = wsFeatures
    ? wsFeatures.psRemotingEnabled
      ? "green"
      : "yellow"
    : "grey";

  // ── LED tooltips ────────────────────────────────────────────
  const onlineTip =
    env.online === "checking"
      ? "Checking connection..."
      : env.online === "offline"
        ? `X Unreachable\nTarget: ${pcName}`
        : `O ${env.online === "slow" ? "Slow" : "Online"} \u2014 ${networkInfo.ping_ms || env.latency}ms\nTarget: ${pcName}${networkInfo.ipv4 ? `\nIP: ${networkInfo.ipv4}` : ""}`;

  const domainTip =
    env.envType === "checking"
      ? "Detecting environment..."
      : env.envType === "workgroup"
        ? "O Not domain joined (workgroup)\nAD/SCCM tools locked"
        : env.envType === "azure"
          ? `O Azure AD / Entra ID\nTenant: ${env.domainName}`
          : `O AD Domain joined\nDomain: ${env.domainName}${networkInfo.fqdn ? `\nFQDN: ${networkInfo.fqdn}` : ""}`;

  const sccmTip = wsFeatures
    ? wsFeatures.sccmInstalled
      ? "O SCCM/ConfigMgr client detected\nCcmExec directory or service found"
      : "O SCCM client not installed\nCcmExec not found"
    : "Checking SCCM status...";

  const wsTip = wsFeatures
    ? wsFeatures.workstation === "workgroup"
      ? "O Workgroup PC \u2014 standalone machine"
      : "O Domain-joined workstation"
    : "Checking workstation...";

  const rdpTip = wsFeatures
    ? wsFeatures.rdpEnabled
      ? "O Remote Desktop enabled\nPort 3389 accessible"
      : "O Remote Desktop disabled\nEnable via System Properties -> Remote"
    : "Checking RDP status...";

  const psRemTip = wsFeatures
    ? wsFeatures.psRemotingEnabled
      ? "O PowerShell Remoting enabled\nWinRM running"
      : "O PSRemoting disabled\nRun: Enable-PSRemoting -Force"
    : "Checking PSRemoting status...";

  // ── Input handlers ──────────────────────────────────────────
  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      const trimmed = localPcName.trim();
      if (!trimmed) {
        return;
      }
      setPcName(trimmed);
      addLog("log-info", `[TARGET] Switching to: ${trimmed}`);
      recheck();
      setShowNetPopover(false);
    }
    if (e.key === "Escape") {
      setLocalPcName(pcName);
      inputRef.current?.blur();
    }
  }

  // ── Session timer ────────────────────────────────────────────
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const mm = String(Math.floor(secs / 60)).padStart(2, "0");
  const ss_ = String(secs % 60).padStart(2, "0");

  const toggleNetPopover = useCallback(() => setShowNetPopover((p) => !p), []);

  // ── Session recorder context ──────────────────────────────────
  let sessionCtx: {
    exportHtml: () => Promise<string>;
    exportJson: () => Promise<string>;
    started: boolean;
  } | null = null;
  try {
    sessionCtx = useSessionContext();
  } catch {
    // SessionProvider not mounted \u2014 export button will be disabled
  }

  const updater = useUpdateChecker();

  const recheckStyle: React.CSSProperties = checking
    ? {
        animation: "recheck-pulse 1s ease-in-out infinite",
        borderColor: ss.accentBlue,
        color: ss.accentBlue,
      }
    : {};

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600&display=swap');
        @keyframes ledpulse   { 0%,100%{opacity:.25} 50%{opacity:1} }
        @keyframes ss-spin    { to { transform: rotate(360deg) } }
        @keyframes recheck-pulse {
          0%,100% { box-shadow: 0 0 0 0 rgba(88,166,255,0); border-color: rgba(88,166,255,.4); }
          50%     { box-shadow: 0 0 0 3px rgba(88,166,255,.2); border-color: rgba(88,166,255,.9); }
        }
      `}</style>

      <header
        style={{
          height: ss.navbarH,
          background: "rgba(22, 27, 34, 0.8)",
          backdropFilter: "blur(12px)",
          WebkitBackdropFilter: "blur(12px)",
          borderBottom: "1px solid rgba(255,255,255,0.06)",
          boxShadow: "0 1px 12px rgba(0,0,0,0.25)",
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "0 14px",
          flexShrink: 0,
          zIndex: 100,
          fontFamily: ss.fontUI,
          position: "relative",
        }}
      >
        {/* Logo */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 7,
            fontWeight: 600,
            fontSize: 14,
            color: ss.textPrimary,
            flexShrink: 0,
            letterSpacing: "-.2px",
          }}
        >
          <style>{`
            @keyframes pulse-lab {
              0%, 100% { opacity: 0.85; transform: scale(1); }
              50% { opacity: 1; transform: scale(1.02); }
            }
          `}</style>
          <svg
            fill="none"
            height="20"
            stroke={ss.accentBlue}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="20"
          >
            <rect height="14" rx="2" width="20" x="2" y="3" />
            <path d="M8 21h8M12 17v4" />
            <path d="M9 8l2 2-2 2M13 10h3" />
          </svg>
          ShiroScout
          {labSimulationMode && (
            <span
              style={{
                fontSize: 8,
                fontWeight: 800,
                color: ss.accentBlue,
                background: ss.accentBlueBg,
                border: `1px solid ${ss.accentBlueBorder}`,
                padding: "1px 6px",
                borderRadius: 4,
                letterSpacing: ".04em",
                marginLeft: 4,
                fontFamily: ss.fontUI,
                animation: "pulse-lab 2s infinite ease-in-out",
              }}
              title="Lab Simulation Mode is active. Standalone locks bypassed."
            >
              🧪 LAB
            </span>
          )}
        </div>

        <div
          style={{ width: 1, height: 22, background: ss.border, flexShrink: 0 }}
        />

        {/* PC Name input */}
        <div style={{ position: "relative", flexShrink: 0 }}>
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
              placeholder={checking ? "Detecting..." : "PC Name or IP"}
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
            <button
              onClick={toggleNetPopover}
              style={{
                background: showNetPopover ? ss.bgActive : "none",
                border: `1px solid ${showNetPopover ? ss.border : "transparent"}`,
                borderRadius: 4,
                width: 20,
                height: 20,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                flexShrink: 0,
                color: showNetPopover ? ss.accentBlue : ss.textMuted,
                transition: "all .15s",
              }}
              title="View network info"
            >
              <svg
                fill="none"
                height="12"
                stroke="currentColor"
                strokeWidth="2.5"
                viewBox="0 0 24 24"
                width="12"
              >
                <circle cx="12" cy="12" r="10" />
                <line x1="12" x2="12" y1="8" y2="8" />
                <line x1="12" x2="12" y1="12" y2="16" />
              </svg>
            </button>
          </div>
          {showNetPopover && (
            <NetworkPopover onClose={() => setShowNetPopover(false)} />
          )}
        </div>

        <div
          style={{ width: 1, height: 22, background: ss.border, flexShrink: 0 }}
        />

        {/* LED Cluster */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            background: ss.bgRaised,
            border: `1px solid ${ss.border}`,
            borderRadius: 6,
            padding: "0 10px",
            height: 28,
            flexShrink: 0,
          }}
        >
          <Led
            color={onlineColor}
            label="ONLINE"
            pulse={onlinePulse}
            tip={onlineTip}
          />
          <LedSep />
          <Led
            color={domainColor}
            label="DOMAIN"
            pulse={domainPulse}
            tip={domainTip}
          />
          <LedSep />
          <Led color={sccmColor} label="SCCM" tip={sccmTip} />
          <LedSep />
          <Led color={wsColor} label="WKSTA" tip={wsTip} />
          <LedSep />
          <Led color={rdpLedColor} label="RDP" tip={rdpTip} />
          <LedSep />
          <Led color={psRemColor} label="PSREM" tip={psRemTip} />
        </div>

        {/* Re-check button */}
        <button
          onClick={() => recheck()}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 5,
            height: 28,
            padding: "0 10px",
            background: ss.bgRaised,
            border: `1px solid ${ss.border}`,
            borderRadius: 6,
            color: checking ? ss.accentBlue : ss.textSecondary,
            fontSize: 12,
            cursor: checking ? "default" : "pointer",
            transition: "color .2s",
            fontFamily: ss.fontUI,
            flexShrink: 0,
            ...recheckStyle,
          }}
          title="Re-check environment"
        >
          <svg
            fill="none"
            height="13"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="2"
            style={{
              animation: checking ? "ss-spin .8s linear infinite" : "none",
            }}
            viewBox="0 0 24 24"
            width="13"
          >
            <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
            <polyline points="21 3 21 9 15 9" />
            <polyline points="3 21 3 15 9 15" />
          </svg>
          {checking ? "Checking..." : "Re-check"}
        </button>

        <div
          style={{ width: 1, height: 22, background: ss.border, flexShrink: 0 }}
        />

        {/* Command Palette (⌘+K) */}
        <NavBtn
          onClick={() => {
            document.dispatchEvent(new CustomEvent("ss:toggle-palette"));
          }}
          title="Search pages (Ctrl+K)"
        >
          <svg
            fill="none"
            height="13"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="13"
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" x2="16.65" y1="21" y2="16.65" />
          </svg>
          ⌘K
        </NavBtn>

        <div
          style={{ width: 1, height: 22, background: ss.border, flexShrink: 0 }}
        />

        {/* RDP Launch */}
        <NavBtn
          onClick={() => {
            addLog("log-info", "[RDP] Launching Remote Desktop client...");
            launchRdp().catch((err) =>
              addLog("log-err", `[RDP] Failed to launch: ${err}`)
            );
          }}
          variant="blue"
        >
          <svg
            fill="none"
            height="13"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="13"
          >
            <rect height="14" rx="2" width="20" x="2" y="3" />
            <path d="M8 21h8M12 17v4" />
            <path d="M15 8l-3 3 3 3M9 11h6" />
          </svg>
          RDP
        </NavBtn>

        {/* Screenshot */}
        <NavBtn
          onClick={() => {
            const main = document.getElementById("shiroscout-main");
            if (!main) {
              addLog("log-err", "[Screenshot] Main content area not found");
              return;
            }
            addLog("log-info", "[Screenshot] Capturing full page...");
            import("html2canvas").then(({ default: html2canvas }) => {
              html2canvas(main, {
                scrollY: 0,
                windowWidth: main.scrollWidth,
                windowHeight: main.scrollHeight,
                useCORS: true,
                allowTaint: true,
                backgroundColor: "#0d1117",
                onclone: (clonedDoc) => {
                  const clonedMain =
                    clonedDoc.getElementById("shiroscout-main");
                  if (clonedMain) {
                    clonedMain.style.overflow = "visible";
                    clonedMain.style.maxHeight = "none";
                    clonedMain.style.height = "auto";
                  }
                  const flexParent = clonedMain?.parentElement;
                  if (
                    flexParent &&
                    flexParent.className.includes("overflow-hidden")
                  ) {
                    flexParent.style.overflow = "visible";
                    flexParent.style.height = "auto";
                  }
                  clonedDoc.querySelectorAll("style").forEach((el) => {
                    if (el.textContent?.includes("oklch(")) {
                      el.textContent = el.textContent.replace(
                        /oklch\([^)]+\)/g,
                        "#4a5568"
                      );
                    }
                  });
                  clonedDoc.querySelectorAll("[style]").forEach((el) => {
                    const s = (el as HTMLElement).style.cssText;
                    if (s.includes("oklch(")) {
                      (el as HTMLElement).style.cssText = s.replace(
                        /oklch\([^)]+\)/g,
                        "#4a5568"
                      );
                    }
                  });
                },
              })
                .then((canvas) => {
                  const dataUrl = canvas.toDataURL("image/png");
                  canvas.toBlob((blob) => {
                    if (blob) {
                      navigator.clipboard
                        .write([new ClipboardItem({ "image/png": blob })])
                        .then(() =>
                          addLog("log-info", "[Screenshot] Copied to clipboard")
                        )
                        .catch(() =>
                          addLog(
                            "log-warn",
                            "[Screenshot] Clipboard copy failed (saved to disk)"
                          )
                        );
                    }
                  }, "image/png");
                  saveScreenshot(dataUrl)
                    .then((path) =>
                      addLog("log-ok", `[Screenshot] Saved: ${path}`)
                    )
                    .catch((err) =>
                      addLog("log-err", `[Screenshot] Save failed: ${err}`)
                    );
                })
                .catch((err) =>
                  addLog("log-err", `[Screenshot] Capture failed: ${err}`)
                );
            });
          }}
          title="Screenshot full scroll area"
        >
          <svg
            fill="none"
            height="13"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="13"
          >
            <rect height="14" rx="2" width="20" x="2" y="3" />
            <circle cx="8.5" cy="8.5" r="1.5" />
            <path d="M21 15l-5-5L5 21" />
          </svg>
          Snap
        </NavBtn>

        {/* Export Report */}
        <SessionExportButton
          disabled={!sessionCtx?.started}
          onExportHtml={() =>
            sessionCtx?.exportHtml() ?? Promise.reject("Session not started")
          }
          onExportJson={() =>
            sessionCtx?.exportJson() ?? Promise.reject("Session not started")
          }
        />

        {/* Settings */}
        <NavBtn onClick={() => navigate("/settings")} title="Settings">
          <svg
            fill="none"
            height="13"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="13"
          >
            <circle cx="12" cy="12" r="3" />
            <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" />
          </svg>
        </NavBtn>

        {/* Update badge */}
        <UpdateBadge
          checking={updater.checking}
          downloading={updater.downloading}
          onDismiss={() => {}}
          onInstall={updater.doInstall}
          progress={updater.progress}
          update={updater.update}
        />

        {/* Session timer */}
        <div
          style={{
            marginLeft: "auto",
            fontFamily: ss.fontMono,
            fontSize: 10,
            color: ss.textMuted,
          }}
        >
          Session: {mm}:{ss_}
        </div>
      </header>
    </>
  );
}
