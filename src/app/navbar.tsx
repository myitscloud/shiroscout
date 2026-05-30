import {
  type KeyboardEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useNavigate } from "react-router";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import { launchRdp, runPs } from "@/lib/tauri-commands";

// ─── LED colors ───────────────────────────────────────────────
// N/A state is DIM GREY — not red. Red = something is wrong.
const LED = {
  green: { bg: ss.ledGreen, shadow: `0 0 7px ${ss.ledGreenGlow}` },
  yellow: { bg: ss.ledYellow, shadow: `0 0 7px ${ss.ledYellowGlow}` },
  red: { bg: ss.ledRed, shadow: `0 0 7px ${ss.ledRedGlow}` },
  grey: { bg: "#484f58", shadow: "none" },
  na: { bg: "#2d333b", shadow: "none" }, // N/A — darker, clearly inactive
};

// ─── LED component ────────────────────────────────────────────
type LedColor = "green" | "yellow" | "red" | "grey" | "na";

interface LedProps {
  color: LedColor;
  label: string;
  pulse?: boolean;
  tip: string;
}

function Led({ color, pulse, label, tip }: LedProps) {
  const [hovered, setHovered] = useState(false);
  const { bg, shadow } = LED[color];

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 5,
        position: "relative",
        cursor: "default",
      }}
    >
      <div
        style={{
          width: 9,
          height: 9,
          borderRadius: "50%",
          background: bg,
          boxShadow: shadow,
          flexShrink: 0,
          transition: "background .3s, box-shadow .3s",
          animation: pulse ? "ledpulse 1.2s ease-in-out infinite" : "none",
        }}
      />
      <span
        style={{
          fontSize: 10,
          color: ss.textSecondary,
          fontFamily: ss.fontMono,
          letterSpacing: ".02em",
        }}
      >
        {label}
      </span>
      {hovered && (
        <div
          style={{
            position: "absolute",
            bottom: "calc(100% + 10px)",
            left: "50%",
            transform: "translateX(-50%)",
            background: ss.bgBase,
            border: `1px solid ${ss.border}`,
            borderRadius: 5,
            padding: "6px 10px",
            fontSize: 11,
            color: ss.textSecondary,
            whiteSpace: "pre",
            zIndex: 9999,
            pointerEvents: "none",
            lineHeight: 1.6,
            minWidth: 180,
          }}
        >
          {tip}
          <div
            style={{
              position: "absolute",
              top: "100%",
              left: "50%",
              transform: "translateX(-50%)",
              borderWidth: 5,
              borderStyle: "solid",
              borderColor: `${ss.bgBase} transparent transparent transparent`,
            }}
          />
        </div>
      )}
    </div>
  );
}

function LedSep() {
  return <div style={{ width: 1, height: 14, background: ss.border }} />;
}

// ─── Env badge ────────────────────────────────────────────────
function EnvBadge({
  envType,
  domainName,
}: {
  envType: string;
  domainName: string;
}) {
  const cfg = {
    checking: {
      bg: ss.bgRaised,
      color: ss.textMuted,
      border: ss.border,
      label: "Checking…",
    },
    workgroup: {
      bg: ss.badgeWarnBg,
      color: ss.badgeWarn,
      border: "rgba(210,153,34,.25)",
      label: "WORKGROUP",
    },
    domain: {
      bg: ss.badgeOkBg,
      color: ss.badgeOk,
      border: "rgba(63,185,80,.25)",
      label: domainName || "DOMAIN",
    },
    azure: {
      bg: ss.badgePurpleBg,
      color: ss.badgePurple,
      border: "rgba(163,113,247,.25)",
      label: domainName || "AZURE AD",
    },
    na: { bg: ss.bgRaised, color: ss.textMuted, border: ss.border, label: "—" },
  }[envType] ?? {
    bg: ss.bgRaised,
    color: ss.textMuted,
    border: ss.border,
    label: "—",
  };

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 5,
        height: 28,
        padding: "0 10px",
        background: cfg.bg,
        color: cfg.color,
        border: `1px solid ${cfg.border}`,
        borderRadius: 6,
        fontSize: 11,
        fontWeight: 500,
        fontFamily: ss.fontMono,
        flexShrink: 0,
      }}
    >
      {envType === "domain" || envType === "azure" ? (
        <svg
          fill="none"
          height="10"
          stroke="currentColor"
          strokeWidth="2.5"
          viewBox="0 0 24 24"
          width="10"
        >
          <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
        </svg>
      ) : null}
      {cfg.label}
    </div>
  );
}

// ─── Navbar button ────────────────────────────────────────────
function NavBtn({
  onClick,
  children,
  variant = "default",
  title,
  disabled,
}: {
  onClick?: () => void;
  children: React.ReactNode;
  variant?: "default" | "blue";
  title?: string;
  disabled?: boolean;
}) {
  const [hov, setHov] = useState(false);
  const isBlue = variant === "blue";
  return (
    <button
      disabled={disabled}
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 5,
        height: 28,
        padding: "0 10px",
        background: hov
          ? isBlue
            ? ss.accentBlueBg
            : ss.bgActive
          : ss.bgRaised,
        border: `1px solid ${isBlue ? ss.accentBlueBorder : hov ? "#444c56" : ss.border}`,
        borderRadius: 6,
        color: isBlue ? ss.accentBlue : hov ? ss.textPrimary : ss.textSecondary,
        fontSize: 12,
        cursor: disabled ? "not-allowed" : "pointer",
        transition: "all .15s",
        fontFamily: ss.fontUI,
        flexShrink: 0,
        opacity: disabled ? 0.6 : 1,
      }}
      title={title}
    >
      {children}
    </button>
  );
}

// ─── Network info popover ─────────────────────────────────────
function NetworkPopover({ onClose }: { onClose: () => void }) {
  const { networkInfo, env, checking } = useEnvironment();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [onClose]);

  const isLoading = checking || (!networkInfo.ipv4 && !networkInfo.hostname);

  function Row({ label, value }: { label: string; value: string }) {
    return (
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "4px 0",
          borderBottom: `1px solid ${ss.borderSubtle}`,
          gap: 12,
        }}
      >
        <span style={{ fontSize: 10, color: ss.textSecondary, flexShrink: 0 }}>
          {label}
        </span>
        <span
          style={{
            fontSize: 10,
            fontFamily: ss.fontMono,
            color: ss.textPrimary,
            textAlign: "right",
          }}
        >
          {value || "—"}
        </span>
      </div>
    );
  }

  const pingColor =
    env.online === "online"
      ? ss.ledGreen
      : env.online === "slow"
        ? ss.ledYellow
        : env.online === "offline"
          ? ss.ledRed
          : ss.textMuted;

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
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 10,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
          <svg
            fill="none"
            height="14"
            stroke={ss.accentBlue}
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="14"
          >
            <circle cx="12" cy="5" r="3" />
            <circle cx="5" cy="19" r="3" />
            <circle cx="19" cy="19" r="3" />
            <line x1="12" x2="12" y1="8" y2="14" />
            <line x1="12" x2="5" y1="14" y2="16" />
            <line x1="12" x2="19" y1="14" y2="16" />
          </svg>
          <span
            style={{ fontSize: 12, fontWeight: 600, color: ss.textPrimary }}
          >
            Network Info
          </span>
          {networkInfo.is_localhost && (
            <span
              style={{
                fontSize: 9,
                padding: "1px 6px",
                borderRadius: 10,
                fontWeight: 600,
                background: ss.badgeInfoBg,
                color: ss.badgeInfo,
                fontFamily: ss.fontMono,
              }}
            >
              LOCALHOST
            </span>
          )}
        </div>
        <button
          onClick={onClose}
          style={{
            background: "none",
            border: "none",
            color: ss.textMuted,
            cursor: "pointer",
            fontSize: 16,
          }}
        >
          ×
        </button>
      </div>

      {isLoading ? (
        <div
          style={{
            padding: "12px 0",
            color: ss.textMuted,
            fontSize: 11,
            display: "flex",
            alignItems: "center",
            gap: 8,
          }}
        >
          <svg
            fill="none"
            height="12"
            stroke={ss.accentBlue}
            strokeWidth="2"
            style={{ animation: "ss-spin .8s linear infinite" }}
            viewBox="0 0 24 24"
            width="12"
          >
            <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
            <polyline points="21 3 21 9 15 9" />
          </svg>
          Gathering network information…
        </div>
      ) : (
        <>
          <div
            style={{
              fontSize: 9,
              fontWeight: 600,
              color: ss.textMuted,
              textTransform: "uppercase",
              letterSpacing: ".07em",
              marginBottom: 4,
            }}
          >
            Identity
          </div>
          <Row label="Hostname" value={networkInfo.hostname} />
          <Row label="FQDN" value={networkInfo.fqdn} />
          <div
            style={{
              fontSize: 9,
              fontWeight: 600,
              color: ss.textMuted,
              textTransform: "uppercase",
              letterSpacing: ".07em",
              margin: "8px 0 4px",
            }}
          >
            Network
          </div>
          <Row label="IPv4" value={networkInfo.ipv4} />
          <Row label="Subnet" value={networkInfo.subnet} />
          <Row label="Gateway" value={networkInfo.gateway} />
          <Row label="DNS 1" value={networkInfo.dns1} />
          <Row label="DNS 2" value={networkInfo.dns2} />
          <div
            style={{
              fontSize: 9,
              fontWeight: 600,
              color: ss.textMuted,
              textTransform: "uppercase",
              letterSpacing: ".07em",
              margin: "8px 0 4px",
            }}
          >
            Adapter
          </div>
          <Row label="Adapter" value={networkInfo.adapter} />
          <Row label="MAC" value={networkInfo.mac} />
          <div
            style={{
              fontSize: 9,
              fontWeight: 600,
              color: ss.textMuted,
              textTransform: "uppercase",
              letterSpacing: ".07em",
              margin: "8px 0 4px",
            }}
          >
            Connectivity
          </div>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: "4px 0",
            }}
          >
            <span style={{ fontSize: 10, color: ss.textSecondary }}>Ping</span>
            <span style={{ display: "flex", alignItems: "center", gap: 5 }}>
              <div
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: "50%",
                  background: pingColor,
                  boxShadow:
                    env.online === "online"
                      ? `0 0 5px ${ss.ledGreenGlow}`
                      : "none",
                }}
              />
              <span
                style={{
                  fontFamily: ss.fontMono,
                  fontSize: 10,
                  color: ss.textPrimary,
                }}
              >
                {networkInfo.ping_ms ? `${networkInfo.ping_ms}ms` : "—"}
              </span>
            </span>
          </div>
        </>
      )}

      <div
        style={{
          marginTop: 10,
          paddingTop: 8,
          borderTop: `1px solid ${ss.border}`,
          fontSize: 9,
          color: ss.textMuted,
          fontFamily: ss.fontMono,
        }}
      >
        Press Enter in hostname field to check a remote PC
      </div>
    </div>
  );
}

// ─── Find PC popover ──────────────────────────────────────────
function FindPcPopover({
  onClose,
  onSelect,
  envType,
}: {
  onClose: () => void;
  onSelect: (name: string) => void;
  envType: string;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isDomain = envType === "domain" || envType === "azure";

  useEffect(() => {
    inputRef.current?.focus();
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [onClose]);

  async function search(q: string) {
    const clean = q.replace(/'/g, "").replace(/"/g, "").trim();
    if (!clean) {
      setResults([]);
      setSearched(false);
      return;
    }
    setLoading(true);
    setSearched(true);
    try {
      const ps = isDomain
        ? `try { $r = Get-ADComputer -Filter "Name -like '${clean}*'" -Properties Name | Select-Object -First 12 -ExpandProperty Name; if ($r) { $r | ConvertTo-Json -Compress } else { '[]' } } catch { '[]' }`
        : `$r=@()
           try { nbtstat -c 2>$null | Where-Object { $_ -match '<00>' } | ForEach-Object { if ($_ -match '^s+(S+)s+<00>') { if ($Matches[1] -like '*${clean}*') { $r += $Matches[1] } } } } catch {}
           try { arp -a 2>$null | Where-Object { $_ -match '^s+d' } | ForEach-Object { $ip=($_ -split 's+' | Where-Object { $_ })[0]; if ($ip -like '*${clean}*') { $r += $ip } } } catch {}
           ($r | Select-Object -Unique -First 15) | ConvertTo-Json -Compress`;

      const res = await runPs(ps);
      const raw = res.stdout?.trim();
      if (!raw || raw === "null") {
        setResults([]);
        return;
      }
      const parsed = JSON.parse(raw);
      setResults(
        Array.isArray(parsed)
          ? parsed
          : typeof parsed === "string"
            ? [parsed]
            : []
      );
    } catch {
      setResults([]);
    } finally {
      setLoading(false);
    }
  }

  function handleChange(val: string) {
    setQuery(val);
    if (timer.current) {
      clearTimeout(timer.current);
    }
    if (val.length >= 2) {
      timer.current = setTimeout(() => search(val), 350);
    } else {
      setResults([]);
      setSearched(false);
    }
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
        width: 280,
        zIndex: 9999,
        boxShadow: "0 8px 24px rgba(0,0,0,.5)",
        fontFamily: ss.fontUI,
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 10,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
          <svg
            fill="none"
            height="13"
            stroke={ss.accentBlue}
            strokeWidth="2.5"
            viewBox="0 0 24 24"
            width="13"
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" x2="16.65" y1="21" y2="16.65" />
          </svg>
          <span
            style={{ fontSize: 12, fontWeight: 600, color: ss.textPrimary }}
          >
            Find PC
          </span>
          <span
            style={{
              fontSize: 9,
              padding: "1px 5px",
              borderRadius: 10,
              fontWeight: 600,
              fontFamily: ss.fontMono,
              background: isDomain ? ss.badgeOkBg : ss.badgeWarnBg,
              color: isDomain ? ss.badgeOk : ss.badgeWarn,
            }}
          >
            {isDomain ? "AD SEARCH" : "LOCAL NET"}
          </span>
        </div>
        <button
          onClick={onClose}
          style={{
            background: "none",
            border: "none",
            color: ss.textMuted,
            cursor: "pointer",
            fontSize: 16,
          }}
        >
          ×
        </button>
      </div>

      {/* Search input */}
      <input
        onChange={(e) => handleChange(e.target.value)}
        placeholder={
          isDomain ? "Type PC name to search AD…" : "Type hostname or IP…"
        }
        ref={inputRef}
        style={{
          width: "100%",
          boxSizing: "border-box",
          background: ss.bgRaised,
          border: `1px solid ${ss.border}`,
          borderRadius: 5,
          padding: "5px 8px",
          fontFamily: ss.fontMono,
          fontSize: 12,
          color: ss.textPrimary,
          outline: "none",
        }}
        value={query}
      />

      {!isDomain && (
        <div
          style={{
            fontSize: 10,
            color: ss.textMuted,
            marginTop: 6,
            lineHeight: 1.5,
          }}
        >
          Workgroup: searches NetBIOS cache + ARP table. Limited to
          recently-seen devices.
        </div>
      )}

      {/* Results */}
      <div style={{ marginTop: 8 }}>
        {loading && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              color: ss.textMuted,
              fontSize: 11,
              padding: "4px 0",
            }}
          >
            <svg
              fill="none"
              height="11"
              stroke={ss.accentBlue}
              strokeWidth="2"
              style={{ animation: "ss-spin .8s linear infinite" }}
              viewBox="0 0 24 24"
              width="11"
            >
              <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
              <polyline points="21 3 21 9 15 9" />
            </svg>
            Searching…
          </div>
        )}
        {!loading && searched && results.length === 0 && (
          <div style={{ fontSize: 11, color: ss.textMuted, padding: "4px 0" }}>
            No results found.
          </div>
        )}
        {!loading &&
          results.map((r) => (
            <div
              key={r}
              onClick={() => {
                onSelect(r);
                onClose();
              }}
              onMouseEnter={(e) =>
                (e.currentTarget.style.background = ss.bgHover)
              }
              onMouseLeave={(e) =>
                (e.currentTarget.style.background = "transparent")
              }
              style={{
                padding: "5px 8px",
                borderRadius: 4,
                cursor: "pointer",
                fontSize: 12,
                fontFamily: ss.fontMono,
                color: ss.textPrimary,
                transition: "background .1s",
              }}
            >
              {r}
            </div>
          ))}
        {!(searched || loading) && (
          <div style={{ fontSize: 10, color: ss.textMuted, padding: "4px 0" }}>
            {isDomain
              ? "Type 2+ characters to search Active Directory"
              : "Type 2+ characters to search local network"}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Main navbar ──────────────────────────────────────────────
export function ShiroNavbar() {
  const { env, pcName, setPcName, recheck, checking, addLog, networkInfo } =
    useEnvironment();
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [localPcName, setLocalPcName] = useState(pcName);
  const [showNetPopover, setShowNetPopover] = useState(false);
  const [showFindPc, setShowFindPc] = useState(false);

  useEffect(() => {
    setLocalPcName(pcName);
  }, [pcName]);

  // ── LED states ─────────────────────────────────────────────
  // Online LED
  const onlineColor: LedColor =
    env.online === "checking"
      ? "grey"
      : env.online === "offline"
        ? "red"
        : env.online === "slow"
          ? "yellow"
          : "green";
  const onlinePulse = env.online === "checking";

  // Domain LED — use "na" (dark grey) for workgroup, not red
  const domainColor: LedColor =
    env.envType === "checking"
      ? "grey"
      : env.envType === "workgroup"
        ? "na"
        : // N/A — not wrong, just not domain
          env.envType === "azure"
          ? "yellow"
          : "green";
  const domainPulse = env.envType === "checking";

  // SCCM LED — use "na" for missing, yellow for stopped
  const sccmColor: LedColor =
    env.sccm === "checking"
      ? "grey"
      : env.sccm === "missing"
        ? "na"
        : // N/A — not installed
          env.sccm === "stopped"
          ? "yellow"
          : "green";
  const sccmPulse = env.sccm === "checking";

  // ── LED tooltips ────────────────────────────────────────────
  const onlineTip =
    env.online === "checking"
      ? "Checking connection…"
      : env.online === "offline"
        ? `✖ Unreachable\nTarget: ${pcName}`
        : `● ${env.online === "slow" ? "Slow" : "Online"} — ${networkInfo.ping_ms || env.latency}ms\nTarget: ${pcName}${networkInfo.ipv4 ? `\nIP: ${networkInfo.ipv4}` : ""}`;

  const domainTip =
    env.envType === "checking"
      ? "Detecting environment…"
      : env.envType === "workgroup"
        ? "— Not domain joined\nAD/SCCM tools locked\n(not an error — workgroup PC)"
        : env.envType === "azure"
          ? `● Azure AD / Entra ID\nTenant: ${env.domainName}`
          : `● AD Domain joined\nDomain: ${env.domainName}${networkInfo.fqdn ? `\nFQDN: ${networkInfo.fqdn}` : ""}`;

  const sccmTip =
    env.sccm === "checking"
      ? "Checking SCCM client…"
      : env.sccm === "missing"
        ? "— CcmExec not installed\n(not an error — SCCM not deployed)"
        : env.sccm === "stopped"
          ? "⚠ CcmExec installed but not running\nStart service to restore full access"
          : "● CcmExec running — SCCM tools available";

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
  const toggleFindPc = useCallback(() => setShowFindPc((p) => !p), []);

  function handleFindPcSelect(name: string) {
    setLocalPcName(name);
    setPcName(name);
    addLog("log-info", `[TARGET] Switching to: ${name}`);
    recheck();
    setShowFindPc(false);
  }

  // ── Re-check button: pulsing border animation when checking ──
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
          background: ss.bgSurface,
          borderBottom: `1px solid ${ss.border}`,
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
        </div>

        <div
          style={{ width: 1, height: 22, background: ss.border, flexShrink: 0 }}
        />

        {/* PC Name input + ⓘ button */}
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
              placeholder={checking ? "Detecting…" : "PC Name or IP"}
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
              onClick={toggleFindPc}
              style={{
                background: showFindPc ? ss.bgActive : "none",
                border: `1px solid ${showFindPc ? ss.border : "transparent"}`,
                borderRadius: 4,
                width: 20,
                height: 20,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                flexShrink: 0,
                color: showFindPc ? ss.accentBlue : ss.textMuted,
                transition: "all .15s",
              }}
              title="Find PC on network"
            >
              <svg
                fill="none"
                height="11"
                stroke="currentColor"
                strokeWidth="2.5"
                viewBox="0 0 24 24"
                width="11"
              >
                <circle cx="11" cy="11" r="8" />
                <line x1="21" x2="16.65" y1="21" y2="16.65" />
              </svg>
            </button>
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
          {showFindPc && (
            <FindPcPopover
              envType={env.envType}
              onClose={() => setShowFindPc(false)}
              onSelect={handleFindPcSelect}
            />
          )}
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
          <Led color={sccmColor} label="SCCM" pulse={sccmPulse} tip={sccmTip} />
        </div>

        {/* Env Badge */}
        <EnvBadge domainName={env.domainName} envType={env.envType} />

        {/* Re-check button — pulsing border when checking, no spinner */}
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
          {checking ? "Checking…" : "Re-check"}
        </button>

        <div
          style={{ width: 1, height: 22, background: ss.border, flexShrink: 0 }}
        />

        {/* RDP */}
        <NavBtn
          onClick={() => {
            addLog("log-info", "[RDP] Launching Remote Desktop client…");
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
