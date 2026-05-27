import {
  useRef, useState, useEffect,
  KeyboardEvent, useCallback,
} from "react";
import { useNavigate } from "react-router";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import type { EnvType } from "@/features/shell/theme";

// ─── LED component ────────────────────────────────────────────
interface LedProps {
  status: "green" | "yellow" | "red" | "grey" | "pulse";
  label:  string;
  tip:    string;
}

function Led({ status, label, tip }: LedProps) {
  const [hovered, setHovered] = useState(false);

  const colorMap = {
    green:  { bg: ss.ledGreen,  shadow: `0 0 7px ${ss.ledGreenGlow}`  },
    yellow: { bg: ss.ledYellow, shadow: `0 0 7px ${ss.ledYellowGlow}` },
    red:    { bg: ss.ledRed,    shadow: `0 0 7px ${ss.ledRedGlow}`    },
    grey:   { bg: ss.ledGrey,   shadow: "none"                         },
    pulse:  { bg: ss.ledGrey,   shadow: "none"                         },
  };

  const { bg, shadow } = colorMap[status];

  return (
    <div
      style={{ display: "flex", alignItems: "center", gap: 5, position: "relative", cursor: "default" }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div style={{
        width: 9, height: 9, borderRadius: "50%",
        background: bg, boxShadow: shadow,
        flexShrink: 0,
        transition: "background .3s, box-shadow .3s",
        animation: status === "pulse" ? "ledpulse 1.2s ease-in-out infinite" : "none",
      }} />
      <span style={{
        fontSize: 10, color: ss.textSecondary,
        fontFamily: ss.fontMono, letterSpacing: ".02em",
      }}>
        {label}
      </span>
      {hovered && (
        <div style={{
          position: "absolute", bottom: "calc(100% + 10px)", left: "50%",
          transform: "translateX(-50%)",
          background: ss.bgBase,
          border: `1px solid ${ss.border}`,
          borderRadius: 5, padding: "6px 10px",
          fontSize: 11, color: ss.textSecondary,
          whiteSpace: "pre", zIndex: 9999, pointerEvents: "none",
          lineHeight: 1.6, minWidth: 180,
        }}>
          {tip}
          <div style={{
            position: "absolute", top: "100%", left: "50%",
            transform: "translateX(-50%)",
            borderWidth: 5, borderStyle: "solid",
            borderColor: `${ss.bgBase} transparent transparent transparent`,
          }} />
        </div>
      )}
    </div>
  );
}

// ─── LED separator ────────────────────────────────────────────
function LedSep() {
  return <div style={{ width: 1, height: 14, background: ss.border }} />;
}

// ─── Env Badge ────────────────────────────────────────────────
function EnvBadge({ envType, domainName }: { envType: EnvType; domainName: string }) {
  const cfg = {
    checking:  { bg: ss.bgRaised,      color: ss.textMuted,    border: ss.border,                    label: "Checking…"              },
    workgroup: { bg: ss.badgeErrBg,    color: ss.badgeErr,     border: "rgba(248,81,73,.25)",        label: "WORKGROUP"               },
    domain:    { bg: ss.badgeOkBg,     color: ss.badgeOk,      border: "rgba(63,185,80,.25)",        label: domainName || "DOMAIN"    },
    azure:     { bg: ss.badgePurpleBg, color: ss.badgePurple,  border: "rgba(163,113,247,.25)",      label: domainName || "AZURE AD"  },
  }[envType];

  return (
    <div style={{
      display: "flex", alignItems: "center", gap: 5,
      height: 28, padding: "0 10px",
      background: cfg.bg, color: cfg.color,
      border: `1px solid ${cfg.border}`,
      borderRadius: 6, fontSize: 11, fontWeight: 500,
      fontFamily: ss.fontMono, flexShrink: 0,
    }}>
      {envType !== "checking" && (
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
          <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>
        </svg>
      )}
      {cfg.label}
    </div>
  );
}

// ─── Navbar button ────────────────────────────────────────────
interface NavBtnProps {
  onClick?:  () => void;
  children:  React.ReactNode;
  variant?:  "default" | "blue";
  title?:    string;
  spinning?: boolean;
}

function NavBtn({ onClick, children, variant = "default", title, spinning }: NavBtnProps) {
  const [hovered, setHovered] = useState(false);
  const isBlue = variant === "blue";

  return (
    <button
      onClick={onClick}
      title={title}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: "flex", alignItems: "center", gap: 5,
        height: 28, padding: "0 10px",
        background: hovered
          ? isBlue ? ss.accentBlueBg : ss.bgActive
          : ss.bgRaised,
        border: `1px solid ${isBlue ? ss.accentBlueBorder : hovered ? "#444c56" : ss.border}`,
        borderRadius: 6,
        color: isBlue ? ss.accentBlue : hovered ? ss.textPrimary : ss.textSecondary,
        fontSize: 12, cursor: "pointer",
        transition: "all .15s",
        fontFamily: ss.fontUI, flexShrink: 0,
      }}
    >
      <div style={{ animation: spinning ? "spin .8s linear infinite" : "none", display: "flex" }}>
        {children}
      </div>
    </button>
  );
}

// ─── Network Info Popover ─────────────────────────────────────
function NetworkPopover({ onClose }: { onClose: () => void }) {
  const { networkInfo, env } = useEnvironment();
  const ref = useRef<HTMLDivElement>(null);

  // Close on outside click
  useEffect(() => {
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [onClose]);

  const isChecking = !networkInfo.ipv4;

  function Row({ label, value, mono = true }: { label: string; value: string; mono?: boolean }) {
    return (
      <div style={{
        display: "flex", justifyContent: "space-between",
        alignItems: "center",
        padding: "4px 0",
        borderBottom: `1px solid ${ss.borderSubtle}`,
        gap: 12,
      }}>
        <span style={{ fontSize: 10, color: ss.textSecondary, flexShrink: 0 }}>{label}</span>
        <span style={{
          fontSize: 10,
          fontFamily: mono ? ss.fontMono : ss.fontUI,
          color: ss.textPrimary,
          textAlign: "right",
        }}>
          {value || "—"}
        </span>
      </div>
    );
  }

  function PingDot() {
    const color = env.online === "online"  ? ss.ledGreen
                : env.online === "slow"    ? ss.ledYellow
                : env.online === "offline" ? ss.ledRed
                : ss.ledGrey;
    return (
      <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
        <div style={{
          width: 7, height: 7, borderRadius: "50%",
          background: color,
          boxShadow: env.online === "online" ? `0 0 5px ${ss.ledGreenGlow}` : "none",
        }} />
        <span style={{ fontFamily: ss.fontMono, fontSize: 10, color: ss.textPrimary }}>
          {networkInfo.ping ? `${networkInfo.ping}ms` : "—"}
        </span>
      </div>
    );
  }

  return (
    <div
      ref={ref}
      style={{
        position: "absolute",
        top: "calc(100% + 8px)",
        left: 0,
        background: ss.bgSurface,
        border: `1px solid ${ss.border}`,
        borderRadius: 8,
        padding: "12px 14px",
        width: 300,
        zIndex: 9999,
        boxShadow: "0 8px 24px rgba(0,0,0,.5)",
        fontFamily: ss.fontUI,
      }}
    >
      {/* Header */}
      <div style={{
        display: "flex", alignItems: "center",
        justifyContent: "space-between",
        marginBottom: 10,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={ss.accentBlue} strokeWidth="2">
            <circle cx="12" cy="5" r="3"/>
            <circle cx="5" cy="19" r="3"/>
            <circle cx="19" cy="19" r="3"/>
            <line x1="12" y1="8" x2="12" y2="14"/>
            <line x1="12" y1="14" x2="5" y2="16"/>
            <line x1="12" y1="14" x2="19" y2="16"/>
          </svg>
          <span style={{ fontSize: 12, fontWeight: 600, color: ss.textPrimary }}>
            Network Info
          </span>
          {networkInfo.isLocalhost && (
            <span style={{
              fontSize: 9, padding: "1px 6px",
              borderRadius: 10, fontWeight: 600,
              background: ss.badgeInfoBg, color: ss.badgeInfo,
              fontFamily: ss.fontMono,
            }}>
              LOCALHOST
            </span>
          )}
        </div>
        <button
          onClick={onClose}
          style={{
            background: "none", border: "none",
            color: ss.textMuted, cursor: "pointer",
            fontSize: 16, lineHeight: 1, padding: "0 2px",
          }}
        >×</button>
      </div>

      {isChecking ? (
        <div style={{
          display: "flex", alignItems: "center", gap: 8,
          padding: "12px 0", color: ss.textMuted, fontSize: 11,
        }}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke={ss.accentBlue} strokeWidth="2"
            style={{ animation: "spin .8s linear infinite" }}>
            <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9"/>
            <polyline points="21 3 21 9 15 9"/>
          </svg>
          Gathering network information…
        </div>
      ) : (
        <>
          {/* Identity */}
          <div style={{ fontSize: 9, fontWeight: 600, color: ss.textMuted, textTransform: "uppercase", letterSpacing: ".07em", marginBottom: 4 }}>
            Identity
          </div>
          <Row label="Hostname"  value={networkInfo.hostname} />
          <Row label="FQDN"      value={networkInfo.fqdn} />

          {/* Network */}
          <div style={{ fontSize: 9, fontWeight: 600, color: ss.textMuted, textTransform: "uppercase", letterSpacing: ".07em", margin: "8px 0 4px" }}>
            Network
          </div>
          <Row label="IPv4 Address" value={networkInfo.ipv4} />
          <Row label="Subnet"       value={networkInfo.subnet} />
          <Row label="Gateway"      value={networkInfo.gateway} />
          <Row label="DNS Primary"  value={networkInfo.dns1} />
          <Row label="DNS Secondary" value={networkInfo.dns2} />

          {/* Hardware */}
          <div style={{ fontSize: 9, fontWeight: 600, color: ss.textMuted, textTransform: "uppercase", letterSpacing: ".07em", margin: "8px 0 4px" }}>
            Adapter
          </div>
          <Row label="Adapter"  value={networkInfo.adapter} />
          <Row label="MAC"      value={networkInfo.mac} />

          {/* Ping */}
          <div style={{ fontSize: 9, fontWeight: 600, color: ss.textMuted, textTransform: "uppercase", letterSpacing: ".07em", margin: "8px 0 4px" }}>
            Connectivity
          </div>
          <div style={{
            display: "flex", justifyContent: "space-between", alignItems: "center",
            padding: "4px 0",
          }}>
            <span style={{ fontSize: 10, color: ss.textSecondary }}>Ping</span>
            <PingDot />
          </div>
        </>
      )}

      {/* Footer hint */}
      <div style={{
        marginTop: 10, paddingTop: 8,
        borderTop: `1px solid ${ss.border}`,
        fontSize: 9, color: ss.textMuted, fontFamily: ss.fontMono,
      }}>
        Press Enter in hostname field to check a remote PC
      </div>
    </div>
  );
}

// ─── Main Navbar ──────────────────────────────────────────────
interface ShiroNavbarProps {
  isDark:        boolean;
  onToggleTheme: () => void;
}

export function ShiroNavbar({ onToggleTheme }: ShiroNavbarProps) {
  const { env, pcName, setPcName, recheck, checking, addLog, networkInfo } =
    useEnvironment();
  const navigate  = useNavigate();
  const inputRef  = useRef<HTMLInputElement>(null);
  const [localPcName, setLocalPcName] = useState(pcName);
  const [showNetPopover, setShowNetPopover] = useState(false);

  // Keep local input in sync when pcName resolves from auto-detect
  useEffect(() => {
    setLocalPcName(pcName);
  }, [pcName]);

  // ── LED states ──────────────────────────────────────────────
  const onlineLed = ((): "green" | "yellow" | "red" | "grey" | "pulse" => {
    if (env.online === "checking") return "pulse";
    if (env.online === "offline")  return "red";
    if (env.online === "slow")     return "yellow";
    return "green";
  })();

  const domainLed = ((): "green" | "yellow" | "red" | "grey" | "pulse" => {
    if (env.envType === "checking")  return "pulse";
    if (env.envType === "workgroup") return "red";
    if (env.envType === "azure")     return "yellow";
    return "green";
  })();

  const sccmLed = ((): "green" | "yellow" | "red" | "grey" | "pulse" => {
    if (env.sccm === "checking") return "pulse";
    if (env.sccm === "missing")  return "red";
    if (env.sccm === "stopped")  return "yellow";
    return "green";
  })();

  // ── LED tooltips — show real network data ───────────────────
  const onlineTip = env.online === "checking"
    ? "Checking connection…"
    : env.online === "offline"
    ? `✖ Unreachable\nTarget: ${pcName}`
    : [
        `● ${env.online === "slow" ? "Slow connection" : "Online"}`,
        `Latency: ${networkInfo.ping ? networkInfo.ping + "ms" : env.latency + "ms"}`,
        `Target: ${pcName}`,
        networkInfo.ipv4 ? `IP: ${networkInfo.ipv4}` : "",
      ].filter(Boolean).join("\n");

  const domainTip = env.envType === "checking"
    ? "Detecting environment…"
    : env.envType === "workgroup"
    ? "✖ Workgroup — no domain detected\nAD/SCCM tools locked"
    : env.envType === "azure"
    ? `● Azure AD / Entra ID joined\nTenant: ${env.domainName}`
    : [
        `● AD Domain joined`,
        `Domain: ${env.domainName}`,
        networkInfo.fqdn ? `FQDN: ${networkInfo.fqdn}` : "",
      ].filter(Boolean).join("\n");

  const sccmTip = env.sccm === "checking"
    ? "Checking SCCM client…"
    : env.sccm === "missing"
    ? "✖ CcmExec not installed\nSCCM tools locked"
    : env.sccm === "stopped"
    ? "⚠ CcmExec installed but not running\nSCCM tools unlocked with warning\nStart service to restore full access"
    : "● CcmExec running\nSCCM tools fully available";

  // ── Input handlers ──────────────────────────────────────────
  function handleInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    setLocalPcName(e.target.value);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      const trimmed = localPcName.trim();
      if (!trimmed) return;
      setPcName(trimmed);
      addLog("log-info", `[TARGET] Switching target to: ${trimmed}`);
      recheck();
      setShowNetPopover(false);
    }
    if (e.key === "Escape") {
      setLocalPcName(pcName); // revert
      inputRef.current?.blur();
    }
  }

  function handleRdp() {
    addLog("log-info", `[RDP] Launching remote session to ${pcName}…`);
    // Tauri: await invoke("launch_rdp", { target: pcName })
  }

  // ── Session timer ───────────────────────────────────────────
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, []);
  const mm = String(Math.floor(secs / 60)).padStart(2, "0");
  const ss_ = String(secs % 60).padStart(2, "0");

  const toggleNetPopover = useCallback(() => {
    setShowNetPopover((p) => !p);
  }, []);

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600&display=swap');
        @keyframes ledpulse { 0%,100%{opacity:.25} 50%{opacity:1} }
        @keyframes spin { to { transform: rotate(360deg) } }
      `}</style>

      <header style={{
        height: ss.navbarH,
        background: ss.bgSurface,
        borderBottom: `1px solid ${ss.border}`,
        display: "flex", alignItems: "center", gap: 10,
        padding: "0 14px", flexShrink: 0, zIndex: 100,
        fontFamily: ss.fontUI,
        position: "relative",
      }}>

        {/* Logo */}
        <div style={{
          display: "flex", alignItems: "center", gap: 7,
          fontWeight: 600, fontSize: 14,
          color: ss.textPrimary, flexShrink: 0, letterSpacing: "-.2px",
        }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={ss.accentBlue} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="2" y="3" width="20" height="14" rx="2"/>
            <path d="M8 21h8M12 17v4"/>
            <path d="M9 8l2 2-2 2M13 10h3"/>
          </svg>
          ShiroScout
        </div>

        <div style={{ width: 1, height: 22, background: ss.border, flexShrink: 0, margin: "0 2px" }} />

        {/* PC Name Input + ⓘ popover button */}
        <div style={{ position: "relative", flexShrink: 0 }}>
          <div style={{
            display: "flex", alignItems: "center", gap: 6,
            background: ss.bgRaised,
            border: `1px solid ${ss.border}`,
            borderRadius: 6, padding: "0 6px 0 10px", height: 28,
          }}>
            {/* PC icon */}
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke={ss.textMuted} strokeWidth="2">
              <rect x="2" y="3" width="20" height="14" rx="2"/>
              <path d="M8 21h8M12 17v4"/>
            </svg>

            {/* Hostname input — auto-populated on launch */}
            <input
              ref={inputRef}
              value={localPcName}
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              placeholder={checking ? "Detecting…" : "PC Name or IP"}
              style={{
                background: "none", border: "none", outline: "none",
                fontFamily: ss.fontMono, fontSize: 12,
                color: ss.textPrimary, width: 148,
              }}
            />

            {/* ⓘ network info button */}
            <button
              onClick={toggleNetPopover}
              title="View network info"
              style={{
                background: showNetPopover ? ss.bgActive : "none",
                border: `1px solid ${showNetPopover ? ss.border : "transparent"}`,
                borderRadius: 4,
                width: 20, height: 20,
                display: "flex", alignItems: "center", justifyContent: "center",
                cursor: "pointer", flexShrink: 0,
                color: showNetPopover ? ss.accentBlue : ss.textMuted,
                transition: "all .15s",
              }}
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <circle cx="12" cy="12" r="10"/>
                <line x1="12" y1="8" x2="12" y2="8"/>
                <line x1="12" y1="12" x2="12" y2="16"/>
              </svg>
            </button>
          </div>

          {/* Network info popover */}
          {showNetPopover && (
            <NetworkPopover onClose={() => setShowNetPopover(false)} />
          )}
        </div>

        <div style={{ width: 1, height: 22, background: ss.border, flexShrink: 0, margin: "0 2px" }} />

        {/* LED Cluster */}
        <div style={{
          display: "flex", alignItems: "center", gap: 10,
          background: ss.bgRaised, border: `1px solid ${ss.border}`,
          borderRadius: 6, padding: "0 10px", height: 28, flexShrink: 0,
        }}>
          <Led status={onlineLed} label="ONLINE" tip={onlineTip} />
          <LedSep />
          <Led status={domainLed} label="DOMAIN" tip={domainTip} />
          <LedSep />
          <Led status={sccmLed}   label="SCCM"   tip={sccmTip}   />
        </div>

        {/* Env Badge */}
        <EnvBadge envType={env.envType} domainName={env.domainName} />

        {/* Re-check button */}
        <NavBtn
          onClick={() => recheck()}
          title="Re-check environment"
          spinning={checking}
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9"/>
            <polyline points="21 3 21 9 15 9"/>
            <polyline points="3 21 3 15 9 15"/>
          </svg>
          Re-check
        </NavBtn>

        <div style={{ width: 1, height: 22, background: ss.border, flexShrink: 0, margin: "0 2px" }} />

        {/* RDP */}
        <NavBtn onClick={handleRdp} variant="blue">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="2" y="3" width="20" height="14" rx="2"/>
            <path d="M8 21h8M12 17v4"/>
            <path d="M15 8l-3 3 3 3M9 11h6"/>
          </svg>
          RDP
        </NavBtn>

        {/* Settings */}
        <NavBtn onClick={() => navigate("/settings")} title="Settings">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="3"/>
            <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z"/>
          </svg>
        </NavBtn>

        {/* Session timer */}
        <div style={{
          marginLeft: "auto",
          fontFamily: ss.fontMono, fontSize: 10, color: ss.textMuted,
        }}>
          Session: {mm}:{ss_}
        </div>

      </header>
    </>
  );
}
