import { useCallback, useEffect, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import { runPs } from "@/lib/tauri-commands";

// ─── Hardware data types ──────────────────────────────────────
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

const SYSINFO_PS = `
$os  = Get-CimInstance Win32_OperatingSystem
$cs  = Get-CimInstance Win32_ComputerSystem
$cpu = Get-CimInstance Win32_Processor | Select-Object -First 1
$bio = Get-CimInstance Win32_BIOS
$ram = Get-CimInstance Win32_PhysicalMemory
$gpu = Get-CimInstance Win32_VideoController | Select-Object -First 1
$mb  = Get-CimInstance Win32_BaseBoard
$net = Get-NetIPConfiguration | Where-Object {$_.IPv4DefaultGateway} | Select-Object -First 1
$up  = (Get-Date) - $os.LastBootUpTime
$tR  = [math]::Round($os.TotalVisibleMemorySize/1MB,1)
$uR  = [math]::Round(($os.TotalVisibleMemorySize - $os.FreePhysicalMemory)/1MB,1)
$ramSpd = ($ram | Select-Object -First 1).Speed
$ramSlots = @($ram | Where-Object {$_.Capacity -gt 0}).Count
[PSCustomObject]@{
  osName="$($os.Caption -replace 'Microsoft Windows ','Windows ')"; osVersion="$($os.Version)"; osArch="$($os.OSArchitecture)"
  osInstall=$os.InstallDate.ToString('yyyy-MM-dd'); lastBoot=$os.LastBootUpTime.ToString('yyyy-MM-dd HH:mm:ss')
  uptime="$($up.Days) days $($up.Hours) hours $($up.Minutes) minutes"; license="Activated"
  fqdn="$($cs.DNSHostName).$($cs.Domain)"; domain="$($cs.Domain)"; manufacturer="$($cs.Manufacturer)"; model="$($cs.Model)"
  serial="$($bio.SerialNumber)"; biosVer="$($bio.SMBIOSBIOSVersion)"; biosDate=$bio.ReleaseDate.ToString('yyyy-MM-dd')
  cpuName="$($cpu.Name -replace 's+',' ')"; cpuCores=[int]$cpu.NumberOfCores; cpuThreads=[int]$cpu.NumberOfLogicalProcessors
  cpuBaseMHz=[int]$cpu.CurrentClockSpeed; cpuMaxMHz=[int]$cpu.MaxClockSpeed; cpuUsePct=[int]$cpu.LoadPercentage
  totalRAMGB=$tR; usedRAMGB=$uR; ramSpeed=if($ramSpd){[int]$ramSpd}else{0}; ramSlots=[int]$ramSlots
  gpuName="$($gpu.Name)"; gpuVRAMMB=if($gpu.AdapterRAM){[int]($gpu.AdapterRAM/1MB)}else{0}; gpuDriver="$($gpu.DriverVersion)"
  ipv4=($net.IPv4Address.IPAddress -join ''); gateway=($net.IPv4DefaultGateway.NextHop -join '')
  dns1=(($net.DNSServer | Where-Object {$_.AddressFamily -eq 2} | Select-Object -ExpandProperty ServerAddresses -First 1) -join '')
  mac=(Get-NetAdapter -InterfaceIndex $net.InterfaceIndex -ErrorAction SilentlyContinue).MacAddress
} | ConvertTo-Json -Compress
`.trim();

// ─── Shared components ────────────────────────────────────────
function Card({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: React.CSSProperties;
}) {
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

function SectionTitle({
  icon,
  children,
  color,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
  color?: string;
}) {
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

function Row({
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

function ProgressBar({
  value,
  color,
  label,
}: {
  value: number;
  color: string;
  label?: string;
}) {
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

// ─── PS snippet ───────────────────────────────────────────────
function PsSnippet({ cmd }: { cmd: string }) {
  return (
    <div
      style={{
        marginTop: 10,
        padding: "6px 10px",
        background: "#090c10",
        border: "1px solid #1f2937",
        borderRadius: 5,
        fontFamily: ss.fontMono,
        fontSize: 9.5,
      }}
    >
      <span style={{ color: ss.accentBlue }}>PS&gt; </span>
      <span style={{ color: ss.badgeOk }}>{cmd}</span>
    </div>
  );
}

// ─── Main System Info page ────────────────────────────────────
export default function SystemInfo() {
  const { pcName, networkInfo } = useEnvironment();
  const [hw, setHw] = useState<SysHardware | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!pcName) {
      return;
    }
    runPs(SYSINFO_PS, undefined, 30)
      .then((r) => {
        if (r.success && r.stdout) {
          try {
            setHw(JSON.parse(r.stdout.trim()));
          } catch {
            /* keep null */
          }
        }
      })
      .catch(() => {
        /* silently ignore PS errors — hw stays null */
      });
  }, [pcName]);

  const copyToClipboard = useCallback(() => {
    if (!hw) {
      return;
    }
    const text = [
      `=== System Information: ${pcName} ===`,
      "",
      "-- Operating System --",
      `OS Name:       ${hw.osName}`,
      `Version:       ${hw.osVersion}`,
      `Architecture:  ${hw.osArch}`,
      `Install Date:  ${hw.osInstall}`,
      `Last Boot:     ${hw.lastBoot}`,
      `Uptime:        ${hw.uptime}`,
      `License:       ${hw.license}`,
      "",
      "-- Machine Identity --",
      `Hostname:      ${pcName}`,
      `FQDN:          ${hw.fqdn}`,
      `Domain:        ${hw.domain}`,
      `Manufacturer:  ${hw.manufacturer}`,
      `Model:         ${hw.model}`,
      `Serial Number: ${hw.serial}`,
      `BIOS Version:  ${hw.biosVer}`,
      `BIOS Date:     ${hw.biosDate}`,
      "",
      "-- Processor (CPU) --",
      `Model:         ${hw.cpuName}`,
      `Cores:         ${hw.cpuCores}`,
      `Threads:       ${hw.cpuThreads}`,
      `Base Speed:    ${(hw.cpuBaseMHz / 1000).toFixed(2)} GHz`,
      `Max Speed:     ${(hw.cpuMaxMHz / 1000).toFixed(2)} GHz`,
      `Current Usage: ${hw.cpuUsePct}%`,
      "",
      "-- Memory (RAM) --",
      `Total RAM:     ${hw.totalRAMGB} GB`,
      `In Use:        ${hw.usedRAMGB} GB`,
      `Available:     ${(hw.totalRAMGB - hw.usedRAMGB).toFixed(1)} GB`,
      `Speed:         ${hw.ramSpeed} MHz DDR`,
      `Slots Used:    ${hw.ramSlots}`,
      "",
      "-- Graphics (GPU) --",
      `GPU Model:     ${hw.gpuName}`,
      `VRAM:          ${hw.gpuVRAMMB >= 1024 ? `${(hw.gpuVRAMMB / 1024).toFixed(1)} GB` : `${hw.gpuVRAMMB} MB`}`,
      `Driver:        ${hw.gpuDriver}`,
      "",
      "-- Network Summary --",
      `IPv4:          ${hw.ipv4 || networkInfo.ipv4}`,
      `Gateway:       ${hw.gateway || networkInfo.gateway}`,
      `DNS:           ${hw.dns1 || networkInfo.dns1}`,
      `MAC:           ${hw.mac || networkInfo.mac}`,
      "",
      `Generated: ${new Date().toLocaleString()}`,
    ].join("\n");
    navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      })
      .catch(() => {
        /* clipboard API silently fails if permission denied */
      });
  }, [hw, pcName, networkInfo]);

  return (
    <div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "flex-start",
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
              <rect height="16" rx="2" width="16" x="4" y="4" />
              <rect height="6" width="6" x="9" y="9" />
              <line x1="9" x2="9" y1="1" y2="4" />
              <line x1="15" x2="15" y1="1" y2="4" />
              <line x1="9" x2="9" y1="20" y2="23" />
              <line x1="15" x2="15" y1="20" y2="23" />
              <line x1="20" x2="23" y1="9" y2="9" />
              <line x1="20" x2="23" y1="14" y2="14" />
              <line x1="1" x2="4" y1="9" y2="9" />
              <line x1="1" x2="4" y1="14" y2="14" />
            </svg>
            System Information
          </div>
          <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
            Full hardware and OS inventory for {pcName}
          </div>
        </div>
        <button
          disabled={!hw}
          onClick={copyToClipboard}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            padding: "6px 12px",
            borderRadius: 6,
            background: copied ? ss.badgeOkBg : ss.bgRaised,
            border: `1px solid ${copied ? "rgba(63,185,80,.4)" : ss.border}`,
            color: copied ? ss.badgeOk : ss.textSecondary,
            fontSize: 11,
            cursor: hw ? "pointer" : "default",
            fontFamily: ss.fontUI,
            transition: "all .15s",
            opacity: hw ? 1 : 0.4,
          }}
          type="button"
        >
          {copied ? (
            <svg
              fill="none"
              height="12"
              stroke="currentColor"
              strokeWidth="2.5"
              viewBox="0 0 24 24"
              width="12"
            >
              <polyline points="20 6 9 17 4 12" />
            </svg>
          ) : (
            <svg
              fill="none"
              height="12"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="12"
            >
              <rect height="13" rx="2" width="13" x="9" y="9" />
              <path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1" />
            </svg>
          )}
          {copied ? "Copied!" : "Copy to Clipboard"}
        </button>
      </div>

      {/* Top grid — OS + Identity */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 12,
          marginBottom: 12,
        }}
      >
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
          <Row label="OS Name" value={hw?.osName || "…"} />
          <Row label="Version" value={hw?.osVersion || "…"} />
          <Row label="Architecture" value={hw?.osArch || "…"} />
          <Row label="Install Date" value={hw?.osInstall || "…"} />
          <Row label="Last Boot" value={hw?.lastBoot || "…"} />
          <Row label="Uptime" value={hw?.uptime || "…"} />
          <Row label="License" value={hw?.license || "…"} />
          <PsSnippet cmd="Get-ComputerInfo | Select OsName,OsVersion,OsArchitecture,OsLastBootUpTime" />
        </Card>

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
                <rect height="11" rx="2" width="18" x="3" y="11" />
                <path d="M7 11V7a5 5 0 0110 0v4" />
              </svg>
            }
          >
            Machine Identity
          </SectionTitle>
          <Row label="Hostname" value={pcName || "…"} />
          <Row label="FQDN" value={hw?.fqdn || networkInfo.fqdn || "…"} />
          <Row label="Domain" value={hw?.domain || "…"} />
          <Row label="Manufacturer" value={hw?.manufacturer || "…"} />
          <Row label="Model" value={hw?.model || "…"} />
          <Row label="Serial Number" value={hw?.serial || "…"} />
          <Row label="BIOS Version" value={hw?.biosVer || "…"} />
          <PsSnippet cmd="Get-CimInstance Win32_ComputerSystem | Select Name,Manufacturer,Model,Domain" />
        </Card>
      </div>

      {/* CPU + RAM */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 12,
          marginBottom: 12,
        }}
      >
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
          <Row label="Model" value={hw?.cpuName || "…"} />
          <Row label="Cores" value={hw ? String(hw.cpuCores) : "…"} />
          <Row label="Threads" value={hw ? String(hw.cpuThreads) : "…"} />
          <Row
            label="Base Speed"
            value={hw ? `${(hw.cpuBaseMHz / 1000).toFixed(2)} GHz` : "…"}
          />
          <Row
            label="Max Speed"
            value={hw ? `${(hw.cpuMaxMHz / 1000).toFixed(2)} GHz` : "…"}
          />
          <ProgressBar
            color={ss.accentBlue}
            label="Current Usage"
            value={hw?.cpuUsePct ?? 0}
          />
          <PsSnippet cmd="Get-CimInstance Win32_Processor | Select Name,NumberOfCores,NumberOfLogicalProcessors,MaxClockSpeed" />
        </Card>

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
          <Row label="Total RAM" value={hw ? `${hw.totalRAMGB} GB` : "…"} />
          <Row label="In Use" value={hw ? `${hw.usedRAMGB} GB` : "…"} />
          <Row
            label="Available"
            value={hw ? `${(hw.totalRAMGB - hw.usedRAMGB).toFixed(1)} GB` : "…"}
          />
          <Row label="Speed" value={hw ? `${hw.ramSpeed} MHz DDR` : "…"} />
          <Row label="Slots Used" value={hw ? String(hw.ramSlots) : "…"} />
          <ProgressBar
            color={ss.ledGreen}
            label="Memory Usage"
            value={hw ? Math.round((hw.usedRAMGB / hw.totalRAMGB) * 100) : 0}
          />
          <PsSnippet cmd="Get-CimInstance Win32_PhysicalMemory | Select Manufacturer,Capacity,Speed,DeviceLocator" />
        </Card>
      </div>

      {/* GPU + Motherboard */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 12,
          marginBottom: 12,
        }}
      >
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
          <Row label="GPU Model" value={hw?.gpuName || "…"} />
          <Row
            label="VRAM"
            value={
              hw
                ? hw.gpuVRAMMB >= 1024
                  ? `${(hw.gpuVRAMMB / 1024).toFixed(1)} GB`
                  : `${hw.gpuVRAMMB} MB`
                : "…"
            }
          />
          <Row label="Driver" value={hw?.gpuDriver || "…"} />
          <PsSnippet cmd="Get-CimInstance Win32_VideoController | Select Name,AdapterRAM,DriverVersion,CurrentHorizontalResolution" />
        </Card>

        <Card>
          <SectionTitle
            color={ss.badgeWarn}
            icon={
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
            }
          >
            Motherboard / BIOS
          </SectionTitle>
          <Row label="Manufacturer" value={hw?.manufacturer || "…"} />
          <Row label="Model" value={hw?.model || "…"} />
          <Row label="BIOS Version" value={hw?.biosVer || "…"} />
          <Row label="BIOS Date" value={hw?.biosDate || "…"} />
          <Row label="Serial" value={hw?.serial || "…"} />
          <PsSnippet cmd="Get-CimInstance Win32_BaseBoard | Select Manufacturer,Product,SerialNumber" />
        </Card>
      </div>

      {/* Network summary */}
      <Card>
        <SectionTitle
          color={ss.badgeInfo}
          icon={
            <svg
              fill="none"
              height="12"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="12"
            >
              <circle cx="12" cy="5" r="3" />
              <circle cx="5" cy="19" r="3" />
              <circle cx="19" cy="19" r="3" />
              <line x1="12" x2="12" y1="8" y2="14" />
              <line x1="12" x2="5" y1="14" y2="16" />
              <line x1="12" x2="19" y1="14" y2="16" />
            </svg>
          }
        >
          Network Summary
        </SectionTitle>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr 1fr 1fr",
            gap: 8,
          }}
        >
          <Row label="IPv4" value={hw?.ipv4 || networkInfo.ipv4 || "…"} />
          <Row
            label="Gateway"
            value={hw?.gateway || networkInfo.gateway || "…"}
          />
          <Row label="DNS" value={hw?.dns1 || networkInfo.dns1 || "…"} />
          <Row label="MAC" value={hw?.mac || networkInfo.mac || "…"} />
        </div>
        <PsSnippet cmd="Get-NetIPConfiguration | Select InterfaceAlias,IPv4Address,IPv4DefaultGateway,DNSServer" />
      </Card>
    </div>
  );
}
