import { ss } from "@/features/shell/theme";
import { useEnvironment } from "@/features/environment/use-environment";

// ─── Shared components ────────────────────────────────────────
function Card({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div style={{
      background: ss.bgSurface, border: `1px solid ${ss.border}`,
      borderRadius: 8, padding: 14, ...style,
    }}>
      {children}
    </div>
  );
}

function SectionTitle({ icon, children, color }: { icon: React.ReactNode; children: React.ReactNode; color?: string }) {
  return (
    <div style={{
      fontSize: 11, fontWeight: 600,
      color: color ?? ss.textSecondary,
      marginBottom: 10, textTransform: "uppercase",
      letterSpacing: ".06em", display: "flex",
      alignItems: "center", gap: 6,
    }}>
      {icon}{children}
    </div>
  );
}

function Row({ label, value, mono = true, highlight }: { label: string; value: string; mono?: boolean; highlight?: string }) {
  return (
    <div style={{
      display: "flex", justifyContent: "space-between",
      alignItems: "center", padding: "4px 0",
      borderBottom: `1px solid ${ss.borderSubtle}`,
    }}>
      <span style={{ fontSize: 11, color: ss.textSecondary, flexShrink: 0 }}>{label}</span>
      <span style={{
        fontFamily: mono ? ss.fontMono : ss.fontUI,
        fontSize: 11,
        color: highlight ?? ss.textPrimary,
        textAlign: "right", marginLeft: 12,
      }}>
        {value}
      </span>
    </div>
  );
}

function ProgressBar({ value, color, label }: { value: number; color: string; label?: string }) {
  return (
    <div style={{ marginTop: 6 }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 3 }}>
        {label && <span style={{ fontSize: 10, color: ss.textMuted }}>{label}</span>}
        <span style={{ fontFamily: ss.fontMono, fontSize: 10, color }}>{value}%</span>
      </div>
      <div style={{ height: 4, background: ss.bgActive, borderRadius: 2, overflow: "hidden" }}>
        <div style={{ height: "100%", width: `${value}%`, background: color, borderRadius: 2, transition: "width .3s" }} />
      </div>
    </div>
  );
}

// ─── PS snippet ───────────────────────────────────────────────
function PsSnippet({ cmd }: { cmd: string }) {
  return (
    <div style={{
      marginTop: 10, padding: "6px 10px",
      background: "#090c10", border: `1px solid #1f2937`,
      borderRadius: 5, fontFamily: ss.fontMono, fontSize: 9.5,
    }}>
      <span style={{ color: ss.accentBlue }}>PS&gt; </span>
      <span style={{ color: ss.badgeOk }}>{cmd}</span>
    </div>
  );
}

// ─── Main System Info page ────────────────────────────────────
export default function SystemInfo() {
  const { pcName, networkInfo } = useEnvironment();

  return (
    <div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>

      {/* Header */}
      <div style={{ marginBottom: 14 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 15, fontWeight: 600 }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={ss.accentBlue} strokeWidth="2">
            <rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/>
            <line x1="9" y1="1" x2="9" y2="4"/><line x1="15" y1="1" x2="15" y2="4"/>
            <line x1="9" y1="20" x2="9" y2="23"/><line x1="15" y1="20" x2="15" y2="23"/>
            <line x1="20" y1="9" x2="23" y2="9"/><line x1="20" y1="14" x2="23" y2="14"/>
            <line x1="1" y1="9" x2="4" y2="9"/><line x1="1" y1="14" x2="4" y2="14"/>
          </svg>
          System Information
        </div>
        <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
          Full hardware and OS inventory for {pcName}
        </div>
      </div>

      {/* Top grid — OS + Identity */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 12 }}>
        <Card>
          <SectionTitle color={ss.accentBlue}
            icon={<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/></svg>}>
            Operating System
          </SectionTitle>
          <Row label="OS Name"       value="Microsoft Windows 11 Pro" />
          <Row label="Version"       value="10.0.22631 (23H2)" />
          <Row label="Architecture"  value="64-bit (x86_64)" />
          <Row label="Install Date"  value="2023-08-14" />
          <Row label="Last Boot"     value="2024-05-21 08:01:33" />
          <Row label="Uptime"        value="4 days 12 hours 22 minutes" />
          <Row label="License"       value="Activated — Retail" />
          <PsSnippet cmd="Get-ComputerInfo | Select OsName,OsVersion,OsArchitecture,OsLastBootUpTime" />
        </Card>

        <Card>
          <SectionTitle color={ss.badgePurple}
            icon={<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0110 0v4"/></svg>}>
            Machine Identity
          </SectionTitle>
          <Row label="Hostname"      value={pcName || "DESKTOP-CORP01"} />
          <Row label="FQDN"          value={networkInfo.fqdn || "desktop-corp01.corp.local"} />
          <Row label="Domain"        value="CORP.LOCAL" />
          <Row label="Manufacturer"  value="HP" />
          <Row label="Model"         value="HP ProDesk 600 G6" />
          <Row label="Serial Number" value="5CG2241KXP" />
          <Row label="BIOS Version"  value="Q22 Ver. 02.35.00" />
          <PsSnippet cmd="Get-CimInstance Win32_ComputerSystem | Select Name,Manufacturer,Model,Domain" />
        </Card>
      </div>

      {/* CPU + RAM */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 12 }}>
        <Card>
          <SectionTitle color={ss.accentBlue}
            icon={<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/></svg>}>
            Processor (CPU)
          </SectionTitle>
          <Row label="Model"         value="Intel Core i7-12700" />
          <Row label="Cores"         value="12 (8P + 4E)" />
          <Row label="Threads"       value="20" />
          <Row label="Base Speed"    value="2.10 GHz" />
          <Row label="Max Speed"     value="4.90 GHz (Boost)" />
          <Row label="L2 Cache"      value="12 MB" />
          <Row label="L3 Cache"      value="25 MB" />
          <Row label="Socket"        value="LGA1700" />
          <ProgressBar value={34} color={ss.accentBlue} label="Current Usage" />
          <PsSnippet cmd="Get-CimInstance Win32_Processor | Select Name,NumberOfCores,NumberOfLogicalProcessors,MaxClockSpeed" />
        </Card>

        <Card>
          <SectionTitle color={ss.ledGreen}
            icon={<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 19v-3M10 19v-3M14 19v-3M18 19v-3M8 11V9M16 11V9M12 11V9M20 21H4a2 2 0 01-2-2V5a2 2 0 012-2h3.9a1 1 0 01.7.3l2.71 2.7a1 1 0 00.7.3H20a2 2 0 012 2v9a2 2 0 01-2 2z"/></svg>}>
            Memory (RAM)
          </SectionTitle>
          <Row label="Total RAM"     value="16.0 GB" />
          <Row label="In Use"        value="11.2 GB" />
          <Row label="Available"     value="4.8 GB" />
          <Row label="Speed"         value="3200 MHz DDR4" />
          <Row label="Slots Used"    value="2 of 4" />
          <Row label="Form Factor"   value="DIMM" />
          <Row label="Manufacturer"  value="Samsung" />
          <Row label="Part Number"   value="M378A2K43CB1-CTD" />
          <ProgressBar value={70} color={ss.ledGreen} label="Memory Usage" />
          <PsSnippet cmd="Get-CimInstance Win32_PhysicalMemory | Select Manufacturer,Capacity,Speed,DeviceLocator" />
        </Card>
      </div>

      {/* GPU + Motherboard */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 12 }}>
        <Card>
          <SectionTitle color={ss.badgePurple}
            icon={<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="7" width="20" height="15" rx="2"/><path d="M16 2v5M8 2v5M2 12h20"/></svg>}>
            Graphics (GPU)
          </SectionTitle>
          <Row label="GPU Model"     value="Intel UHD Graphics 770" />
          <Row label="VRAM"          value="1.0 GB (Shared)" />
          <Row label="Driver"        value="31.0.101.4575" />
          <Row label="Driver Date"   value="2024-03-15" />
          <Row label="Resolution"    value="1920 × 1080 @ 60Hz" />
          <Row label="Displays"      value="1 Connected" />
          <PsSnippet cmd="Get-CimInstance Win32_VideoController | Select Name,AdapterRAM,DriverVersion,CurrentHorizontalResolution" />
        </Card>

        <Card>
          <SectionTitle color={ss.badgeWarn}
            icon={<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="3" width="20" height="18" rx="2"/><path d="M8 3v18M16 3v18M2 12h20"/></svg>}>
            Motherboard
          </SectionTitle>
          <Row label="Manufacturer"  value="HP" />
          <Row label="Product"       value="8906 (ProDesk 600 G6)" />
          <Row label="BIOS Vendor"   value="HP" />
          <Row label="BIOS Version"  value="Q22 Ver. 02.35.00" />
          <Row label="BIOS Date"     value="2023-11-15" />
          <Row label="Chassis"       value="Desktop" />
          <Row label="Serial"        value="5CG2241KXP" />
          <PsSnippet cmd="Get-CimInstance Win32_BaseBoard | Select Manufacturer,Product,SerialNumber" />
        </Card>
      </div>

      {/* Network summary */}
      <Card>
        <SectionTitle color={ss.badgeInfo}
          icon={<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="5" r="3"/><circle cx="5" cy="19" r="3"/><circle cx="19" cy="19" r="3"/><line x1="12" y1="8" x2="12" y2="14"/><line x1="12" y1="14" x2="5" y2="16"/><line x1="12" y1="14" x2="19" y2="16"/></svg>}>
          Network Summary
        </SectionTitle>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 8 }}>
          <Row label="IPv4"     value={networkInfo.ipv4    || "192.168.1.42"} />
          <Row label="Gateway"  value={networkInfo.gateway || "192.168.1.1"}  />
          <Row label="DNS"      value={networkInfo.dns1    || "192.168.1.10"} />
          <Row label="MAC"      value={networkInfo.mac     || "A4:C3:F0:11:22:33"} />
        </div>
        <PsSnippet cmd="Get-NetIPConfiguration | Select InterfaceAlias,IPv4Address,IPv4DefaultGateway,DNSServer" />
      </Card>
    </div>
  );
}
