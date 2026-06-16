import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { useEnvironment } from "@/features/environment/use-environment";
import { useSs } from "@/features/shell/theme";
import {
  runPs,
  getAttestationStatus,
  runAttestation,
  getSystemInfo,
  type AttestResult,
} from "@/lib/tauri-commands";

// ─── Types ────────────────────────────────────────────────────
interface MachineStats {
  biosDate: string;
  biosVer: string;
  diskTotalGB: number;
  diskUsedGB: number;
  ipAddress: string;
  lastBoot: string;
  lastLogon: string;
  loggedUser: string;
  manufacturer: string;
  model: string;
  osCaption: string;
  serialNum: string;
  totalRAM: number;
  uptimeDays: number;
  uptimeHours: number;
  usedRAM: number;
}

interface Issue {
  badge: string;
  label: string;
  variant: "ok" | "warn" | "err" | "info" | "purple";
}

interface SysHardware {
  biosDate: string;
  biosVer: string;
  cpuBaseMHz: number;
  cpuCores: number;
  cpuMaxMHz: number;
  cpuName: string;
  cpuThreads: number;
  cpuUsePct: number;
  dns1: string;
  domain: string;
  fqdn: string;
  gateway: string;
  gpuDriver: string;
  gpuName: string;
  gpuVRAMMB: number;
  ipv4: string;
  lastBoot: string;
  license: string;
  mac: string;
  manufacturer: string;
  model: string;
  osArch: string;
  osInstall: string;
  osName: string;
  osVersion: string;
  ramSlots: number;
  ramSpeed: number;
  serial: string;
  totalRAMGB: number;
  uptime: string;
  usedRAMGB: number;
}

// ─── PowerShell scripts ───────────────────────────────────────
const STATS_PS = `
$os  = Get-CimInstance Win32_OperatingSystem
$tR  = [math]::Round($os.TotalVisibleMemorySize / 1MB, 1)
$uR  = [math]::Round(($os.TotalVisibleMemorySize - $os.FreePhysicalMemory) / 1MB, 1)
$d   = Get-PSDrive C -ErrorAction SilentlyContinue
$dT  = if ($d) { [math]::Round(($d.Used + $d.Free) / 1GB) } else { 0 }
$dU  = if ($d) { [math]::Round($d.Used / 1GB) } else { 0 }
$up  = (Get-Date) - $os.LastBootUpTime
$cs  = Get-CimInstance Win32_ComputerSystem
$bio = Get-CimInstance Win32_BIOS
$ip  = (Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -ne '127.0.0.1' -and $_.PrefixOrigin -ne 'WellKnown' } | Select-Object -First 1).IPAddress
$un  = $cs.UserName -replace '.*\\\\',''
$lu  = Get-LocalUser $un -EA 0
$ll  = if ($lu -and $lu.LastLogon) { $lu.LastLogon.ToString('MMM dd HH:mm') } else { '' }
[PSCustomObject]@{
  totalRAM    = $tR
  usedRAM     = $uR
  diskTotalGB = $dT
  diskUsedGB  = $dU
  uptimeDays  = $up.Days
  uptimeHours = $up.Hours
  lastBoot    = $os.LastBootUpTime.ToString('MMM dd HH:mm')
  osCaption   = ($os.Caption -replace 'Microsoft Windows ','Windows ')
  loggedUser  = ($cs.UserName -replace '.*\\\\','')
  lastLogon   = $ll
  ipAddress   = if ($ip) { $ip } else { '' }
  serialNum   = $bio.SerialNumber
  manufacturer = $cs.Manufacturer
  model       = $cs.Model
  biosVer     = $bio.SMBIOSBIOSVersion
  biosDate    = $bio.ReleaseDate.ToString('yyyy-MM-dd')
} | ConvertTo-Json -Compress
`.trim();

const ISSUES_PS = `
$issues = @()
$spl = Get-Service Spooler -EA 0
if ($spl -and $spl.Status -ne 'Running') {
  $issues += [PSCustomObject]@{ label='Print Spooler stopped'; badge='Error'; variant='err' }
}
$d = Get-PSDrive C -EA 0
if ($d) {
  $pct = [math]::Round($d.Used / ($d.Used + $d.Free) * 100)
  if ($pct -gt 90) { $issues += [PSCustomObject]@{ label="High disk usage C: ($pct%)"; badge='Critical'; variant='err' } }
  elseif ($pct -gt 75) { $issues += [PSCustomObject]@{ label="High disk usage C: ($pct%)"; badge='Warning'; variant='warn' } }
}
if (Test-Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\WindowsUpdate\\Auto Update\\RebootRequired') {
  $issues += [PSCustomObject]@{ label='Windows Update: reboot required'; badge='Pending'; variant='warn' }
}
try {
  $fail = (Get-WinEvent -LogName Security -MaxEvents 500 -EA 0 |
    Where-Object { $_.Id -eq 4625 -and $_.TimeCreated -gt (Get-Date).AddHours(-24) } |
    Measure-Object).Count
  if ($fail -ge 3) { $issues += [PSCustomObject]@{ label="Security: $fail failed logons (24h)"; badge='Alert'; variant='err' } }
  elseif ($fail -gt 0) { $issues += [PSCustomObject]@{ label="Security: $fail failed logon(s) (24h)"; badge='Note'; variant='warn' } }
} catch {}
try {
  $def = Get-MpComputerStatus -EA Stop
  $age = [math]::Round(((Get-Date) - $def.AntivirusSignatureLastUpdated).TotalDays)
  if ($age -gt 7) { $issues += [PSCustomObject]@{ label="Defender signatures $age days old"; badge='Outdated'; variant='err' } }
  elseif ($age -gt 3) { $issues += [PSCustomObject]@{ label="Defender signatures $age days old"; badge='Stale'; variant='warn' } }
  else { $issues += [PSCustomObject]@{ label='Defender definitions'; badge='Current'; variant='ok' } }
} catch { $issues += [PSCustomObject]@{ label='Defender status unknown'; badge='Unknown'; variant='info' } }
try {
  $evts = Get-WinEvent -FilterHashtable @{ LogName='Application','System'; Level=1,2; StartTime=(Get-Date).AddHours(-4) } -MaxEvents 100 -EA 0
  if ($evts) {
    $cnt  = ($evts | Measure-Object).Count
    $crit = ($evts | Where-Object { $_.Level -eq 1 } | Measure-Object).Count
    $lbl  = if ($crit -gt 0) { "$cnt events ($crit critical) in last 4h" } else { "$cnt errors in last 4h" }
    $var  = if ($crit -gt 0) { 'err' } else { 'warn' }
    $bdg  = if ($crit -gt 0) { 'Critical' } else { 'Errors' }
    $issues += [PSCustomObject]@{ label=$lbl; badge=$bdg; variant=$var }
  }
} catch {}
if ($issues.Count -eq 0) {
  $issues += [PSCustomObject]@{ label='No active issues detected'; badge='All Clear'; variant='ok' }
}
$issues | ConvertTo-Json -Compress
`.trim();

// ─── Issue → nav path mapping ─────────────────────────────────
function issueNavPath(label: string): string | undefined {
  if (label.includes("Spooler")) {
    return "/fix/services";
  }
  if (label.includes("disk usage")) {
    return "/fix/disk";
  }
  if (label.includes("Windows Update")) {
    return "/logs/windows-update";
  }
  if (label.includes("failed logon")) {
    return "/logs/security";
  }
  if (label.includes("Defender")) {
    return "/fix/quick-fixes";
  }
  if (label.includes("events") || label.includes("errors in last")) {
    return "/logs/event-logs";
  }
  return undefined;
}

// ─── Shared micro-components ──────────────────────────────────
function Badge({
  text,
  variant,
}: {
  text: string;
  variant: "ok" | "warn" | "err" | "info" | "purple";
}) {
  const ss = useSs();
  const map = {
    ok: { bg: ss.badgeOkBg, color: ss.badgeOk },
    warn: { bg: ss.badgeWarnBg, color: ss.badgeWarn },
    err: { bg: ss.badgeErrBg, color: ss.badgeErr },
    info: { bg: ss.badgeInfoBg, color: ss.badgeInfo },
    purple: { bg: ss.badgePurpleBg, color: ss.badgePurple },
  }[variant];

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "2px 8px",
        borderRadius: 20,
        fontSize: 10,
        fontWeight: 600,
        fontFamily: ss.fontMono,
        background: map.bg,
        color: map.color,
        flexShrink: 0,
      }}
    >
      {text}
    </span>
  );
}

function Card({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: React.CSSProperties;
}) {
  const ss = useSs();
  return (
    <div
      style={{
        background: ss.bgSurface,
        border: `1px solid ${ss.border}`,
        borderRadius: 8,
        padding: 14,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

function CardTitle({
  children,
  color,
}: {
  children: React.ReactNode;
  color?: string;
}) {
  const ss = useSs();
  return (
    <div
      style={{
        fontSize: 12,
        fontWeight: 600,
        color: color ?? ss.textSecondary,
        marginBottom: 10,
        display: "flex",
        alignItems: "center",
        gap: 6,
        textTransform: "uppercase",
        letterSpacing: ".05em",
        fontFamily: ss.fontUI,
      }}
    >
      {children}
    </div>
  );
}

function SectionTitle({
  icon,
  children,
  color,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
  color?: string;
}) {
  const ss = useSs();
  return (
    <div
      style={{
        fontSize: 11,
        fontWeight: 600,
        color: color ?? ss.textSecondary,
        marginBottom: 10,
        textTransform: "uppercase",
        letterSpacing: ".06em",
        display: "flex",
        alignItems: "center",
        gap: 6,
      }}
    >
      {icon}
      {children}
    </div>
  );
}

function InfoRow({
  label,
  value,
  badge,
  onNav,
}: {
  label: string;
  value?: string;
  badge?: { text: string; variant: "ok" | "warn" | "err" | "info" | "purple" };
  onNav?: () => void;
}) {
  const ss = useSs();
  const [hov, setHov] = useState(false);
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        padding: "5px 0",
        borderBottom: `1px solid ${ss.borderSubtle}`,
      }}
    >
      <span
        style={{
          color: ss.textSecondary,
          fontSize: 11,
          flex: 1,
          minWidth: 0,
          marginRight: 8,
        }}
      >
        {label}
      </span>
      <div
        style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}
      >
        {badge ? (
          <Badge text={badge.text} variant={badge.variant} />
        ) : (
          <span
            style={{
              fontFamily: ss.fontMono,
              fontSize: 11,
              color: ss.textPrimary,
            }}
          >
            {value}
          </span>
        )}
        {onNav && (
          <button
            onClick={onNav}
            onMouseEnter={() => setHov(true)}
            onMouseLeave={() => setHov(false)}
            style={{
              background: hov ? ss.bgActive : "none",
              border: `1px solid ${hov ? ss.border : "transparent"}`,
              borderRadius: 4,
              width: 18,
              height: 18,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              color: hov ? ss.accentBlue : ss.textMuted,
              fontSize: 12,
              transition: "all .12s",
              flexShrink: 0,
            }}
            title="Go to related tool"
          >
            →
          </button>
        )}
      </div>
    </div>
  );
}

function HwRow({
  label,
  value,
  mono = true,
  highlight,
}: {
  label: string;
  value: string;
  mono?: boolean;
  highlight?: string;
}) {
  const ss = useSs();
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        padding: "4px 0",
        borderBottom: `1px solid ${ss.borderSubtle}`,
      }}
    >
      <span style={{ fontSize: 11, color: ss.textSecondary, flexShrink: 0 }}>
        {label}
      </span>
      <span
        style={{
          fontFamily: mono ? ss.fontMono : ss.fontUI,
          fontSize: 11,
          color: highlight ?? ss.textPrimary,
          textAlign: "right",
          marginLeft: 12,
        }}
      >
        {value}
      </span>
    </div>
  );
}

function ProgressBar({ value, color }: { value: number; color: string }) {
  const ss = useSs();
  return (
    <div
      style={{
        height: 3,
        background: ss.bgActive,
        borderRadius: 2,
        marginTop: 8,
        overflow: "hidden",
      }}
    >
      <div
        style={{
          height: "100%",
          width: `${Math.min(value, 100)}%`,
          background: color,
          borderRadius: 2,
          transition: "width .4s",
        }}
      />
    </div>
  );
}

function HwProgressBar({
  value,
  color,
  label,
}: {
  value: number;
  color: string;
  label?: string;
}) {
  const ss = useSs();
  return (
    <div style={{ marginTop: 6 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          marginBottom: 3,
        }}
      >
        {label && (
          <span style={{ fontSize: 10, color: ss.textMuted }}>{label}</span>
        )}
        <span style={{ fontFamily: ss.fontMono, fontSize: 10, color }}>
          {value}%
        </span>
      </div>
      <div
        style={{
          height: 4,
          background: ss.bgActive,
          borderRadius: 2,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${value}%`,
            background: color,
            borderRadius: 2,
            transition: "width .3s",
          }}
        />
      </div>
    </div>
  );
}

function ActionBtn({
  children,
  onClick,
  variant = "ghost",
}: {
  children: React.ReactNode;
  onClick?: () => void;
  variant?: "primary" | "ghost" | "checking";
}) {
  const ss = useSs();
  const [hov, setHov] = useState(false);
  const isPrimary = variant === "primary";
  const isChecking = variant === "checking";

  return (
    <button
      disabled={isChecking}
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 5,
        padding: "6px 12px",
        borderRadius: 6,
        fontSize: 11,
        cursor: isChecking ? "default" : "pointer",
        fontFamily: ss.fontUI,
        transition: "all .12s",
        border: `1px solid ${isPrimary ? ss.accentBlueBorder : isChecking ? ss.accentBlueBorder : ss.border}`,
        background: isPrimary
          ? hov
            ? "#1f4a75"
            : "#1a3a5c"
          : isChecking
            ? ss.accentBlueBg
            : hov
              ? ss.bgActive
              : ss.bgRaised,
        color: isPrimary
          ? ss.accentBlue
          : isChecking
            ? ss.accentBlue
            : hov
              ? ss.textPrimary
              : ss.textSecondary,
        animation: isChecking
          ? "recheck-pulse 1s ease-in-out infinite"
          : "none",
      }}
    >
      {children}
    </button>
  );
}

// ─── Stat card ────────────────────────────────────────────────
function StatCard({
  label,
  value,
  sub,
  color,
  progress,
  alert,
}: {
  label: string;
  value: string;
  sub: string;
  color: string;
  progress: number;
  alert?: boolean;
}) {
  const ss = useSs();
  return (
    <div
      style={{
        background: ss.bgSurface,
        border: `1px solid ${alert ? color : ss.border}`,
        borderRadius: 8,
        padding: "12px 14px",
        transition: "border-color .3s",
        boxShadow: alert ? `0 0 0 3px ${color}18` : "none",
      }}
    >
      <div
        style={{
          fontSize: 10,
          color: ss.textMuted,
          textTransform: "uppercase",
          letterSpacing: ".07em",
          marginBottom: 6,
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontSize: 22,
          fontWeight: 600,
          fontFamily: ss.fontMono,
          color,
        }}
      >
        {value}
      </div>
      <ProgressBar color={color} value={progress} />
      <div style={{ fontSize: 10, color: ss.textMuted, marginTop: 3 }}>
        {sub}
      </div>
    </div>
  );
}

// ─── Main Dashboard ───────────────────────────────────────────
export default function Dashboard() {
  const ss = useSs();
  const { env, pcName, recheck, checking, addLog, networkInfo } =
    useEnvironment();
  const navigate = useNavigate();
  const [stats, setStats] = useState<MachineStats | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null);
  const [issues, setIssues] = useState<Issue[]>([]);
  const [issuesLoading, setIssuesLoading] = useState(true);
  const [attest, setAttest] = useState<AttestResult | null>(null);
  const [hw, setHw] = useState<SysHardware | null>(null);

  // Load + poll stats every 30s
  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const r = await runPs(STATS_PS, undefined, 25);
        if (r.success && r.stdout && !cancelled) {
          setStats(JSON.parse(r.stdout.trim()));
          setLastRefreshed(new Date());
        }
      } catch {
        /* keep null */
      }
    }
    load();
    const t = setInterval(load, 30_000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [pcName]);

  // Load full system info (hardware details)
  useEffect(() => {
    if (!pcName) return;
    getSystemInfo()
      .then((r) => setHw(r as unknown as SysHardware))
      .catch(() => {});
  }, [pcName]);

  // Load issues on PC change
  useEffect(() => {
    setIssuesLoading(true);
    async function loadIssues() {
      try {
        const r = await runPs(ISSUES_PS, undefined, 20);
        if (r.success && r.stdout) {
          const raw = JSON.parse(r.stdout.trim());
          setIssues((Array.isArray(raw) ? raw : [raw]) as Issue[]);
        }
      } catch {
        /* keep empty */
      }
      setIssuesLoading(false);
    }
    loadIssues();
    // Load attestation status on mount
    getAttestationStatus()
      .then(setAttest)
      .catch(() => setAttest(null));
  }, [pcName]);

  function handleAnalyzeAI() {
    addLog("log-ai", "[AI] Initiating log collection and analysis…");
    navigate("/ai/diagnostics");
  }

  const ramPct = stats ? Math.round((stats.usedRAM / stats.totalRAM) * 100) : 0;
  const diskPct = stats
    ? Math.round((stats.diskUsedGB / stats.diskTotalGB) * 100)
    : 0;
  const diskColor =
    diskPct > 90 ? ss.ledRed : diskPct > 75 ? ss.ledYellow : ss.ledGreen;
  const ramColor =
    ramPct > 90 ? ss.ledRed : ramPct > 80 ? ss.ledYellow : ss.ledGreen;

  const hardware = stats ? `${stats.manufacturer} ${stats.model}`.trim() : "—";

  const envLabel = {
    checking: "Checking…",
    workgroup: "Workgroup",
    domain: `AD Domain — ${env.domainName}`,
    azure: `Azure AD — ${env.domainName}`,
  }[env.envType];

  const envBadgeVariant: "ok" | "warn" | "err" | "info" = {
    checking: "info",
    workgroup: "warn",
    domain: "ok",
    azure: "ok",
  }[env.envType] as "ok" | "warn" | "err" | "info";

  return (
    <div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>
      <style>{`
        @keyframes ss-spin { to { transform: rotate(360deg) } }
        @keyframes recheck-pulse {
          0%,100% { box-shadow: 0 0 0 0 rgba(88,166,255,0); border-color: rgba(88,166,255,.4); }
          50%     { box-shadow: 0 0 0 3px rgba(88,166,255,.2); border-color: rgba(88,166,255,.9); }
        }
      `}</style>

      {/* Page header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 14,
        }}
      >
        <div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontSize: 15,
              fontWeight: 600,
              color: ss.textPrimary,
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
              <rect height="7" width="7" x="3" y="3" />
              <rect height="7" width="7" x="14" y="3" />
              <rect height="7" width="7" x="14" y="14" />
              <rect height="7" width="7" x="3" y="14" />
            </svg>
            Dashboard
          </div>
          <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
            {pcName} —{" "}
            {lastRefreshed
              ? `Refreshed ${lastRefreshed.toLocaleTimeString("en-US", { hour12: false })} · auto-updates every 30s`
              : "Loading…"}
          </div>
        </div>
        <ActionBtn
          onClick={checking ? undefined : () => recheck()}
          variant={checking ? "checking" : "ghost"}
        >
          <svg
            fill="none"
            height="12"
            stroke="currentColor"
            strokeWidth="2"
            style={{
              animation: checking ? "ss-spin .8s linear infinite" : "none",
            }}
            viewBox="0 0 24 24"
            width="12"
          >
            <polyline points="23 4 23 10 17 10" />
            <polyline points="1 20 1 14 7 14" />
            <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
          </svg>
          {checking ? "Checking…" : "Refresh"}
        </ActionBtn>
      </div>

      {/* Stat cards — Memory, Disk, Uptime */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(3,1fr)",
          gap: 12,
          marginBottom: 14,
        }}
      >
        <StatCard
          alert={ramPct > 80}
          color={ramColor}
          label="Memory"
          progress={ramPct}
          sub={
            stats ? `${ramPct}% used of ${stats.totalRAM} GB total` : "Loading…"
          }
          value={stats ? `${stats.usedRAM} GB` : "…"}
        />
        <StatCard
          alert={diskPct > 75}
          color={diskColor}
          label="Disk C:"
          progress={diskPct}
          sub={
            stats
              ? `${stats.diskUsedGB} GB / ${stats.diskTotalGB} GB used`
              : "Loading…"
          }
          value={stats ? `${diskPct}%` : "…"}
        />
        <StatCard
          color={ss.textSecondary}
          label="Uptime"
          progress={0}
          sub={stats ? `Last boot: ${stats.lastBoot}` : "Loading…"}
          value={stats ? `${stats.uptimeDays}d ${stats.uptimeHours}h` : "…"}
        />
      </div>

      {/* Motherboard / BIOS + Machine Info + Active Issues */}
      <div style={{ display: "grid", gridTemplateColumns: "2fr 2fr 2.5fr", gap: 12 }}>
        {/* Motherboard / BIOS */}
        <Card>
          <CardTitle color={ss.badgeWarn}>
            <svg
              fill="none"
              height="12"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="12"
            >
              <rect height="18" rx="2" width="20" x="2" y="3" />
              <path d="M8 3v18M16 3v18M2 12h20" />
            </svg>
            Motherboard / BIOS
          </CardTitle>
          <InfoRow label="Manufacturer" value={stats?.manufacturer || "—"} />
          <InfoRow label="Model" value={stats?.model || "—"} />
          <InfoRow label="BIOS Version" value={stats?.biosVer || "—"} />
          <InfoRow label="BIOS Date" value={stats?.biosDate || "—"} />
          <InfoRow label="Serial" value={stats?.serialNum || "—"} />
        </Card>

        {/* Machine Info */}
        <Card>
          <CardTitle>
            <svg
              fill="none"
              height="12"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="12"
            >
              <rect height="14" rx="2" width="20" x="2" y="3" />
              <path d="M8 21h8M12 17v4" />
            </svg>
            Machine Info
          </CardTitle>
          <InfoRow label="Hostname" value={pcName || "—"} />
          <InfoRow label="Hardware" value={hardware} />
          <InfoRow label="Serial No." value={stats?.serialNum || "—"} />
          <InfoRow label="OS" value={stats?.osCaption || "—"} />
          <InfoRow label="Logged-in user" value={stats?.loggedUser || "—"} />
          <InfoRow label="Last logon" value={stats?.lastLogon || "—"} />
          <InfoRow
            label="IP Address"
            value={stats?.ipAddress || networkInfo.ipv4 || "—"}
          />
          <InfoRow label="Domain" value={env.domainName || "—"} />
          <div
            style={{
              padding: "5px 0",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <span style={{ color: ss.textSecondary, fontSize: 11 }}>
              Environment
            </span>
            <Badge text={envLabel} variant={envBadgeVariant} />
          </div>
        </Card>

        {/* Active Issues */}
        <Card>
          <CardTitle color={ss.ledRed}>
            <svg
              fill="none"
              height="13"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="13"
            >
              <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
              <line x1="12" x2="12" y1="9" y2="13" />
              <line x1="12" x2="12.01" y1="17" y2="17" />
            </svg>
            Active Issues
          </CardTitle>

          {issuesLoading ? (
            <div
              style={{
                color: ss.textMuted,
                fontSize: 11,
                padding: "8px 0",
                display: "flex",
                alignItems: "center",
                gap: 6,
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
              Checking system…
            </div>
          ) : (
            issues.map((issue) => {
              const path = issueNavPath(issue.label);
              return (
                <InfoRow
                  badge={{ text: issue.badge, variant: issue.variant }}
                  key={issue.label}
                  label={issue.label}
                  onNav={path ? () => navigate(path) : undefined}
                />
              );
            })
          )}

          <div style={{ marginTop: 12, display: "flex", gap: 8 }}>
            <ActionBtn onClick={handleAnalyzeAI} variant="primary">
              <svg
                fill="none"
                height="12"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
                width="12"
              >
                <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
              </svg>
              Analyze with AI
            </ActionBtn>
            <ActionBtn
              onClick={() => navigate("/fix/quick-fixes")}
              variant="ghost"
            >
              Quick Fix
            </ActionBtn>
          </div>
        </Card>
      </div>

      {/* Hardware Details — OS, CPU, RAM, GPU */}
      <div
        style={{
          marginTop: 14,
        }}
      >
        <div
          style={{
            fontSize: 12,
            fontWeight: 600,
            color: ss.textSecondary,
            textTransform: "uppercase",
            letterSpacing: ".05em",
            marginBottom: 10,
            fontFamily: ss.fontUI,
          }}
        >
          Hardware Details
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(4,1fr)",
            gap: 12,
          }}
        >
          {/* Operating System */}
          <Card>
            <SectionTitle
              color={ss.accentBlue}
              icon={
                <svg
                  fill="none"
                  height="12"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                  width="12"
                >
                  <rect height="14" rx="2" width="20" x="2" y="3" />
                  <path d="M8 21h8M12 17v4" />
                </svg>
              }
            >
              Operating System
            </SectionTitle>
            <HwRow label="OS Name" value={hw?.osName || "…"} />
            <HwRow label="Version" value={hw?.osVersion || "…"} />
            <HwRow label="Architecture" value={hw?.osArch || "…"} />
            <HwRow label="Install Date" value={hw?.osInstall || "…"} />
            <HwRow label="Last Boot" value={hw?.lastBoot || "…"} />
            <HwRow label="Uptime" value={hw?.uptime || "…"} />
            <HwRow label="License" value={hw?.license || "…"} />
          </Card>

          {/* Processor (CPU) */}
          <Card>
            <SectionTitle
              color={ss.accentBlue}
              icon={
                <svg
                  fill="none"
                  height="12"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                  width="12"
                >
                  <rect height="16" rx="2" width="16" x="4" y="4" />
                  <rect height="6" width="6" x="9" y="9" />
                </svg>
              }
            >
              Processor (CPU)
            </SectionTitle>
            <HwRow label="Model" value={hw?.cpuName || "…"} />
            <HwRow label="Cores" value={hw ? String(hw.cpuCores) : "…"} />
            <HwRow label="Threads" value={hw ? String(hw.cpuThreads) : "…"} />
            <HwRow
              label="Base Speed"
              value={hw ? `${(hw.cpuBaseMHz / 1000).toFixed(2)} GHz` : "…"}
            />
            <HwRow
              label="Max Speed"
              value={hw ? `${(hw.cpuMaxMHz / 1000).toFixed(2)} GHz` : "…"}
            />
            <HwProgressBar
              color={ss.accentBlue}
              label="Current Usage"
              value={hw?.cpuUsePct ?? 0}
            />
          </Card>

          {/* Memory (RAM) */}
          <Card>
            <SectionTitle
              color={ss.ledGreen}
              icon={
                <svg
                  fill="none"
                  height="12"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                  width="12"
                >
                  <path d="M6 19v-3M10 19v-3M14 19v-3M18 19v-3M8 11V9M16 11V9M12 11V9M20 21H4a2 2 0 01-2-2V5a2 2 0 012-2h3.9a1 1 0 01.7.3l2.71 2.7a1 1 0 00.7.3H20a2 2 0 012 2v9a2 2 0 01-2 2z" />
                </svg>
              }
            >
              Memory (RAM)
            </SectionTitle>
            <HwRow label="Total RAM" value={hw ? `${hw.totalRAMGB} GB` : "…"} />
            <HwRow label="In Use" value={hw ? `${hw.usedRAMGB} GB` : "…"} />
            <HwRow
              label="Available"
              value={hw ? `${(hw.totalRAMGB - hw.usedRAMGB).toFixed(1)} GB` : "…"}
            />
            <HwRow
              label="Speed"
              value={hw ? `${hw.ramSpeed} MHz DDR` : "…"}
            />
            <HwRow label="Slots Used" value={hw ? String(hw.ramSlots) : "…"} />
            <HwProgressBar
              color={ss.ledGreen}
              label="Memory Usage"
              value={hw ? Math.round((hw.usedRAMGB / hw.totalRAMGB) * 100) : 0}
            />
          </Card>

          {/* Graphics (GPU) */}
          <Card>
            <SectionTitle
              color={ss.badgePurple}
              icon={
                <svg
                  fill="none"
                  height="12"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                  width="12"
                >
                  <rect height="15" rx="2" width="20" x="2" y="7" />
                  <path d="M16 2v5M8 2v5M2 12h20" />
                </svg>
              }
            >
              Graphics (GPU)
            </SectionTitle>
            <HwRow label="GPU Model" value={hw?.gpuName || "…"} />
            <HwRow
              label="VRAM"
              value={
                hw
                  ? hw.gpuVRAMMB >= 1024
                    ? `${(hw.gpuVRAMMB / 1024).toFixed(1)} GB`
                    : `${hw.gpuVRAMMB} MB`
                  : "…"
              }
            />
            <HwRow label="Driver" value={hw?.gpuDriver || "…"} />
          </Card>
        </div>
      </div>

      {/* Attestation status card */}
      {attest && (
        <div
          style={{
            marginTop: 14,
            background: attest.authorized
              ? "rgba(40,167,69,.12)"
              : ss.badgeWarnBg,
            border: attest.authorized
              ? "1px solid rgba(40,167,69,.25)"
              : "1px solid rgba(210,153,34,.25)",
            borderRadius: 8,
            padding: "12px 14px",
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          <div
            style={{
              width: 10,
              height: 10,
              borderRadius: "50%",
              background: attest.authorized ? ss.ledGreen : ss.ledYellow,
              boxShadow: attest.authorized
                ? `0 0 6px ${ss.ledGreen}`
                : `0 0 6px ${ss.ledYellowGlow}`,
              flexShrink: 0,
            }}
          />
          <div style={{ flex: 1 }}>
            <div
              style={{
                fontSize: 12,
                fontWeight: 600,
                color: attest.authorized ? ss.ledGreen : ss.ledYellow,
              }}
            >
              {attest.authorized
                ? "Machine Authenticated ✅"
                : "Machine Not Authenticated ⚠️"}
            </div>
            <div style={{ fontSize: 11, color: ss.textMuted, marginTop: 2 }}>
              {attest.reason}
              {attest.fingerprint &&
                ` · Fingerprint: ${attest.fingerprint}`}
            </div>
          </div>
          {!attest.authorized && (
            <ActionBtn
              onClick={async () => {
                try {
                  const r = await runAttestation();
                  setAttest(r);
                } catch {
                  /* keep current */
                }
              }}
              variant="ghost"
            >
              Re-check
            </ActionBtn>
          )}
        </div>
      )}

      {/* Workgroup warning banner */}
      {env.envType === "workgroup" && (
        <div
          style={{
            marginTop: 14,
            background: ss.badgeWarnBg,
            border: "1px solid rgba(210,153,34,.25)",
            borderRadius: 8,
            padding: "12px 14px",
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          <div
            style={{
              width: 10,
              height: 10,
              borderRadius: "50%",
              background: ss.ledYellow,
              boxShadow: `0 0 6px ${ss.ledYellowGlow}`,
              flexShrink: 0,
            }}
          />
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: ss.ledYellow }}>
              Workgroup detected — domain-only tools are locked
            </div>
            <div style={{ fontSize: 11, color: ss.textMuted, marginTop: 2 }}>
              Group Policy, AD Users, and SCCM features require an Active
              Directory or Azure AD environment.
            </div>
          </div>
        </div>
      )}

      {/* SCCM degraded banner */}
      {env.sccm === "stopped" && env.envType !== "workgroup" && (
        <div
          style={{
            marginTop: 14,
            background: ss.badgeWarnBg,
            border: "1px solid rgba(210,153,34,.3)",
            borderRadius: 8,
            padding: "12px 14px",
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
          <div
            style={{
              width: 10,
              height: 10,
              borderRadius: "50%",
              background: ss.ledYellow,
              boxShadow: `0 0 6px ${ss.ledYellowGlow}`,
              flexShrink: 0,
            }}
          />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: ss.ledYellow }}>
              CcmExec service installed but not running — SCCM tools degraded
            </div>
            <div style={{ fontSize: 11, color: ss.textMuted, marginTop: 2 }}>
              Start the service to restore full ConfigMgr access.
            </div>
          </div>
          <ActionBtn onClick={() => navigate("/fix/services")} variant="ghost">
            Fix Now
          </ActionBtn>
        </div>
      )}
    </div>
  );
}