// src/features/desktop-health/DesktopHealthSimple.tsx
//
// Self-contained Health Test diagnostic page.
// Catches and displays every layer of the PS -> Rust -> React pipeline.
// If results are empty, shows what Tauri actually returned and any errors.

import { useEffect, useState, useCallback } from "react";
import { invoke } from "@tauri-apps/api/core";

// ─── Inline types (self-contained) ────────────────────────────────
interface PsResult {
  success: boolean;
  stdout: string;
  stderr: string;
  command: string;
  duration_ms: number;
  exit_code: number;
}

interface HealthFinding {
  category: string;
  title: string;
  description: string;
  severity: string;
  fixId: string;
  command: string;
  currentValue: string;
  recommendedValue: string;
  passed: boolean;
}

interface DebugEntry {
  label: string;
  value: string;
  ok?: boolean;
}

// ─── Styles (inline, no dependencies) ─────────────────────────────
const styles = {
  page: {
    padding: 24,
    fontFamily: "'Segoe UI', system-ui, sans-serif",
    color: "#e5e5e6",
    background: "#0d1117",
    minHeight: "100vh",
    fontSize: 14,
  },
  header: {
    display: "flex" as const,
    alignItems: "center" as const,
    justifyContent: "space-between" as const,
    marginBottom: 16,
  },
  title: { fontSize: 20, fontWeight: 700, margin: 0 },
  btn: {
    padding: "6px 16px",
    borderRadius: 6,
    border: "1px solid #30363d",
    background: "#1c2128",
    color: "#c9d1d9",
    cursor: "pointer",
    fontSize: 13,
  },
  btnPrimary: {
    padding: "6px 16px",
    borderRadius: 6,
    border: "1px solid #1f6feb",
    background: "#1f6feb",
    color: "#fff",
    cursor: "pointer",
    fontSize: 13,
    fontWeight: 600,
  },
  section: {
    background: "#161b22",
    border: "1px solid #30363d",
    borderRadius: 8,
    padding: 16,
    marginBottom: 12,
  },
  sectionTitle: { fontSize: 13, fontWeight: 600, margin: "0 0 8px", color: "#8b949e" },
  badge: (pass: boolean) => ({
    display: "inline-block",
    padding: "1px 8px",
    borderRadius: 12,
    fontSize: 11,
    fontWeight: 600,
    background: pass ? "rgba(63,185,80,.15)" : "rgba(248,81,73,.15)",
    color: pass ? "#3fb950" : "#f85149",
  }),
  row: (pass: boolean) => ({
    display: "flex" as const,
    alignItems: "center" as const,
    gap: 10,
    padding: "8px 12px",
    borderRadius: 6,
    background: pass ? "rgba(63,185,80,.04)" : "rgba(248,81,73,.04)",
    border: `1px solid ${pass ? "rgba(63,185,80,.15)" : "rgba(248,81,73,.15)"}`,
    marginBottom: 4,
  }),
  pre: {
    fontSize: 10,
    color: "#c9d1d9",
    background: "#0d1117",
    padding: 12,
    borderRadius: 6,
    overflow: "auto" as const,
    maxHeight: 400,
    whiteSpace: "pre-wrap" as const,
    wordBreak: "break-all" as const,
    fontFamily: "'Cascadia Code', 'Fira Code', monospace",
  },
  summary: {
    fontSize: 11,
    color: "#8b949e",
    cursor: "pointer",
    userSelect: "none" as const,
  },
};

// ─── Full 14-check health snapshot PS script ──────────────────────
const HEALTH_PS_SCRIPT = `$ErrorActionPreference = 'Continue'
$results = [System.Collections.Generic.List[object]]::new()

# ── 1. Firewall ──
try {
    $fwProfiles = Get-NetFirewallProfile -ErrorAction Stop | Select-Object Name, Enabled
    $fwDisabled = ($fwProfiles.Where({ -not $_.Enabled }).ForEach({ $_.Name }) -join ', ')
    if ($fwDisabled) {
        $results.Add(@{ category='SECURITY'; title='Firewall is OFF'; description="Disabled for: $fwDisabled"; severity='L1'; fix_id='enable_firewall'; current_value='Off'; recommended_value='On (all profiles)'; passed=$false })
    } else {
        $results.Add(@{ category='SECURITY'; title='Firewall active'; description='Enabled on all profiles'; severity='L1'; fix_id=''; current_value='On'; recommended_value='On'; passed=$true })
    }
} catch {
    $results.Add(@{ category='SECURITY'; title='Firewall unknown'; description='Could not query firewall profiles'; severity='L2'; fix_id=''; current_value='Unknown'; recommended_value='On (all profiles)'; passed=$false })
}

# ── 2. BitLocker ──
try {
    $bl = (Get-BitLockerVolume -MountPoint C: -ErrorAction Stop).ProtectionStatus
    if ($bl -eq 1) {
        $results.Add(@{ category='SECURITY'; title='BitLocker is ON'; description='System drive encrypted'; severity='L1'; fix_id=''; current_value='Encrypted'; recommended_value='Encrypted'; passed=$true })
    } else {
        $results.Add(@{ category='SECURITY'; title='BitLocker is OFF'; description='System drive not encrypted'; severity='L2'; fix_id='enable_bitlocker'; current_value='Not encrypted'; recommended_value='Encrypted (TPM required)'; passed=$false })
    }
} catch {
    $results.Add(@{ category='SECURITY'; title='BitLocker not available'; description='May lack TPM or Home edition'; severity='L2'; fix_id=''; current_value='N/A'; recommended_value='Encrypted'; passed=$false })
}

# ── 3. Defender ──
try { $mp = Get-MpComputerStatus -ErrorAction Stop; $age = if ($mp.AntivirusSignatureLastUpdated) { [int]((Get-Date) - $mp.AntivirusSignatureLastUpdated).TotalDays } else { -1 }; $running = if ($mp.AntivirusEnabled) { 'ON' } else { 'OFF' }
    if ($running -eq 'OFF') {
        $results.Add(@{ category='SECURITY'; title='Defender is OFF'; description='Real-time protection disabled'; severity='L2'; fix_id='enable_firewall'; current_value='Off'; recommended_value='On'; passed=$false })
    } elseif ($age -gt 7) {
        $results.Add(@{ category='SECURITY'; title='Defender definitions outdated'; description="$age days old"; severity='L1'; fix_id='update_defender'; current_value="$age days old"; recommended_value='< 3 days'; passed=$false })
    } elseif ($age -gt 3) {
        $results.Add(@{ category='SECURITY'; title='Defender definitions stale'; description="$age days old"; severity='L1'; fix_id='update_defender'; current_value="$age days old"; recommended_value='< 3 days'; passed=$true })
    } else {
        $results.Add(@{ category='SECURITY'; title='Defender up to date'; description="$age day(s) old"; severity='L1'; fix_id=''; current_value="$age day(s) old"; recommended_value='< 3 days'; passed=$true })
    }
} catch { $results.Add(@{ category='SECURITY'; title='Defender status unknown'; description='Could not query'; severity='L2'; fix_id=''; current_value='Unknown'; recommended_value='On, < 3 days'; passed=$false }) }

# ── 4. Disk space ──
try { $disk = Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='C:'" | Select-Object FreeSpace, Size
    $pctFree = [math]::Round(($disk.FreeSpace / $disk.Size) * 100, 1)
    $freeGB = [math]::Round($disk.FreeSpace / 1GB, 1)
    $totalGB = [math]::Round($disk.Size / 1GB, 1)
    if ($pctFree -lt 10.0) {
        $results.Add(@{ category='STORAGE'; title='Low disk space — critical'; description="$pctFree% free ($freeGB GB of $totalGB GB)"; severity='L3'; fix_id='disk_cleanup'; current_value="$pctFree% free"; recommended_value='> 15% free'; passed=$false })
    } elseif ($pctFree -lt 15.0) {
        $results.Add(@{ category='STORAGE'; title='Low disk space'; description="$pctFree% free ($freeGB GB of $totalGB GB)"; severity='L1'; fix_id='disk_cleanup'; current_value="$pctFree% free"; recommended_value='> 15% free'; passed=$false })
    } else {
        $results.Add(@{ category='STORAGE'; title='Disk space OK'; description="$pctFree% free ($freeGB GB of $totalGB GB)"; severity='L1'; fix_id=''; current_value="$pctFree% free"; recommended_value='> 15% free'; passed=$true })
    }
} catch { $results.Add(@{ category='STORAGE'; title='Disk space unknown'; description='Could not query'; severity='L2'; fix_id=''; current_value='Unknown'; recommended_value='> 15% free'; passed=$false }) }

# ── 5. SMART ──
try { $sd = Get-Disk | Select-Object -First 1 | Get-StorageReliabilityCounter -ErrorAction Stop
    $wear = [int]$sd.Wear; $rErr = [long]$sd.ReadErrorsTotal; $wErr = [long]$sd.WriteErrorsTotal; $hrs = [long]$sd.PowerOnHours
    if ($wear -gt 50) {
        $results.Add(@{ category='STORAGE'; title='Disk health WARNING'; description="SMART: Wear=$wear%"; severity='L3'; fix_id='chkdsk'; current_value='Warning'; recommended_value='Healthy'; passed=$false })
    } elseif ($rErr -gt 100 -or $wErr -gt 100) {
        $results.Add(@{ category='STORAGE'; title='Disk health WARNING'; description="SMART: Read=$rErr Write=$wErr errors"; severity='L3'; fix_id='chkdsk'; current_value='Warning'; recommended_value='Healthy'; passed=$false })
    } else {
        $results.Add(@{ category='STORAGE'; title='Disk health OK'; description="SMART nominal — $hrs hours"; severity='L1'; fix_id=''; current_value='Healthy'; recommended_value='Healthy'; passed=$true })
    }
} catch { $results.Add(@{ category='STORAGE'; title='Disk health unknown'; description='Could not read SMART'; severity='L2'; fix_id=''; current_value='Unknown'; recommended_value='Healthy'; passed=$false }) }

# ── 6. UAC ──
try { $uac = (Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System' -Name EnableLUA -ErrorAction Stop).EnableLUA
    if ($uac -eq 1) { $results.Add(@{ category='SECURITY'; title='UAC is ON'; description='User Account Control enabled'; severity='L1'; fix_id=''; current_value='On'; recommended_value='On'; passed=$true }) }
    else { $results.Add(@{ category='SECURITY'; title='UAC is OFF'; description='Disabled — reduces protection'; severity='L2'; fix_id='enable_uac'; current_value='Off'; recommended_value='On'; passed=$false }) }
} catch { $results.Add(@{ category='SECURITY'; title='UAC unknown'; description='Could not query'; severity='L2'; fix_id=''; current_value='Unknown'; recommended_value='On'; passed=$false }) }

# ── 7. Windows Update ──
try { $svc = Get-Service wuauserv -ErrorAction Stop; $days = try { $last = (Get-HotFix | Sort-Object InstalledOn -Descending | Select-Object -First 1).InstalledOn; if ($last) { [int]((Get-Date) - $last).TotalDays } else { -1 } } catch { -1 }
    if ($svc.Status -eq 'Running') {
        if ($days -gt 60) { $results.Add(@{ category='MAINTENANCE'; title='Windows Update stale'; description="$days days since last update"; severity='L2'; fix_id='reset_windows_update'; current_value="$days days old"; recommended_value='< 60 days'; passed=$false }) }
        else { $results.Add(@{ category='MAINTENANCE'; title='Windows Update OK'; description="$days days since last update"; severity='L2'; fix_id=''; current_value='Running'; recommended_value='Running'; passed=$true }) }
    } elseif ($svc.Status -eq 'Stopped' -and $svc.StartType -ne 'Disabled') {
        $results.Add(@{ category='MAINTENANCE'; title='Windows Update stopped'; description="Service stopped"; severity='L2'; fix_id='reset_windows_update'; current_value='Stopped'; recommended_value='Running'; passed=$false })
    } else { $results.Add(@{ category='MAINTENANCE'; title='Windows Update disabled'; description="Service disabled"; severity='L2'; fix_id='reset_windows_update'; current_value='Disabled'; recommended_value='Running'; passed=$false }) }
} catch { $results.Add(@{ category='MAINTENANCE'; title='Windows Update unknown'; description='Could not query'; severity='L2'; fix_id='reset_windows_update'; current_value='Unknown'; recommended_value='Running'; passed=$false }) }

# ── 8. System Restore ──
try { $rp = (Get-ComputerRestorePoint -ErrorAction Stop).Count
    if ($rp -lt 0) { $results.Add(@{ category='MAINTENANCE'; title='System Restore disabled'; description='No restore points'; severity='L2'; fix_id=''; current_value='Disabled'; recommended_value='Enabled'; passed=$false }) }
    elseif ($rp -eq 0) { $results.Add(@{ category='MAINTENANCE'; title='No restore points'; description='Enabled but empty'; severity='L2'; fix_id='create_restore_point'; current_value='0 points'; recommended_value='≥ 1 point'; passed=$false }) }
    else { $results.Add(@{ category='MAINTENANCE'; title='System Restore active'; description="$rp point(s)"; severity='L2'; fix_id=''; current_value="$rp point(s)"; recommended_value='≥ 1 point'; passed=$true }) }
} catch { $results.Add(@{ category='MAINTENANCE'; title='System Restore unknown'; description='Could not query'; severity='L2'; fix_id=''; current_value='Unknown'; recommended_value='Enabled'; passed=$false }) }

# ── 9. Secure Boot ──
try { $sb = [bool](Confirm-SecureBootUEFI -ErrorAction Stop).ToString()
    if ($sb) { $results.Add(@{ category='SECURITY'; title='Secure Boot ON'; description='UEFI firmware validation active'; severity='L1'; fix_id=''; current_value='On'; recommended_value='On'; passed=$true }) }
    else { $results.Add(@{ category='SECURITY'; title='Secure Boot OFF'; description='Vulnerable to bootkits'; severity='L2'; fix_id=''; current_value='Off'; recommended_value='On (BIOS)'; passed=$false }) }
} catch { $results.Add(@{ category='SECURITY'; title='Secure Boot N/A'; description='Not supported'; severity='L2'; fix_id=''; current_value='N/A'; recommended_value='On'; passed=$false }) }

# ── 10. TPM ──
try { $tpm = Get-Tpm -ErrorAction Stop
    if ($tpm.TpmPresent -and $tpm.TpmReady) { $results.Add(@{ category='SECURITY'; title='TPM active'; description="TPM $($tpm.ManagedAuthLevel) ready"; severity='L1'; fix_id=''; current_value='Present'; recommended_value='TPM 2.0'; passed=$true }) }
    else { $results.Add(@{ category='SECURITY'; title='TPM issue'; description='Present but not ready'; severity='L2'; fix_id=''; current_value='Not ready'; recommended_value='Ready'; passed=$false }) }
} catch { $results.Add(@{ category='SECURITY'; title='TPM not available'; description='No TPM detected'; severity='L2'; fix_id=''; current_value='Not available'; recommended_value='TPM 2.0'; passed=$false }) }

# ── 11. Network profile ──
try { $np = (Get-NetConnectionProfile | Select-Object -First 1).NetworkCategory
    if ($np -eq 'Private' -or $np -eq 'DomainAuthenticated') { $results.Add(@{ category='SECURITY'; title='Network: Private'; description="Profile: $np"; severity='L1'; fix_id=''; current_value="$($np)"; recommended_value='Private'; passed=$true }) }
    elseif ($np -eq 'Public') { $results.Add(@{ category='SECURITY'; title='Network: Public'; description='Strict firewall'; severity='L1'; fix_id=''; current_value='Public'; recommended_value='Public or Private'; passed=$true }) }
    else { $results.Add(@{ category='SECURITY'; title='Network: Unknown'; description='Could not determine'; severity='L2'; fix_id=''; current_value='Unknown'; recommended_value='Private'; passed=$false }) }
} catch { $results.Add(@{ category='SECURITY'; title='Network unknown'; description='Could not query'; severity='L2'; fix_id=''; current_value='Unknown'; recommended_value='Private'; passed=$false }) }

# ── 12. RDP ──
try { $rdp = (Get-ItemProperty 'HKLM:\SYSTEM\CurrentControlSet\Control\Terminal Server' -Name fDenyTSConnections -ErrorAction Stop).fDenyTSConnections
    if ($rdp -eq 0) { $results.Add(@{ category='SECURITY'; title='RDP is ON'; description='Remote Desktop enabled'; severity='L2'; fix_id=''; current_value='Enabled'; recommended_value='Restricted'; passed=$false }) }
    else { $results.Add(@{ category='SECURITY'; title='RDP disabled'; description='Remote Desktop disabled'; severity='L1'; fix_id=''; current_value='Disabled'; recommended_value='Disabled'; passed=$true }) }
} catch { $results.Add(@{ category='SECURITY'; title='RDP unknown'; description='Could not query'; severity='L2'; fix_id=''; current_value='Unknown'; recommended_value='Restricted'; passed=$false }) }

# ── 13. Pending reboot ──
try {
    $rb = $false; $reason = ''
    if (Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update\RebootRequired') { $rb = $true; $reason += 'WindowsUpdate ' }
    if (Test-Path 'HKLM:\SYSTEM\CurrentControlSet\Control\Session Manager\PendingFileRenameOperations') { $rb = $true; $reason += 'FileRename ' }
    if (Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Component Based Servicing\RebootPending') { $rb = $true; $reason += 'CBS ' }
    if ($rb) { $results.Add(@{ category='MAINTENANCE'; title='Reboot pending'; description="Reasons: $($reason.Trim())"; severity='L2'; fix_id=''; current_value='Pending'; recommended_value='Reboot now'; passed=$false }) }
    else { $results.Add(@{ category='MAINTENANCE'; title='No reboot needed'; description='No pending reboot'; severity='L2'; fix_id=''; current_value='Not pending'; recommended_value='Not pending'; passed=$true }) }
} catch {
    $results.Add(@{ category='MAINTENANCE'; title='Reboot status unknown'; description='Could not check reboot state'; severity='L2'; fix_id=''; current_value='Unknown'; recommended_value='Reboot if pending'; passed=$false })
}

# ── 14. Activation ──
try { $lic = Get-CimInstance SoftwareLicensingProduct -Filter "Name like 'Windows%' and PartialProductKey is not null"
    if ($lic.LicenseStatus -eq 1) { $results.Add(@{ category='SYSTEM'; title='Windows activated'; description="$($lic.Description)"; severity='L1'; fix_id=''; current_value='Activated'; recommended_value='Activated'; passed=$true }) }
    else { $results.Add(@{ category='SYSTEM'; title='Windows activation issue'; description="Status: $($lic.LicenseStatus)"; severity='L2'; fix_id=''; current_value='Not activated'; recommended_value='Activated'; passed=$false }) }
} catch { $results.Add(@{ category='SYSTEM'; title='Activation unknown'; description='Could not query'; severity='L2'; fix_id=''; current_value='Unknown'; recommended_value='Activated'; passed=$false }) }

$results | ConvertTo-Json -Compress -Depth 4`;

// ─── Simple PS command test ──────────────────────────────────────
const SIMPLE_PS_SCRIPT = `$ErrorActionPreference = 'Stop'
$tests = @(
  @{ Name = 'OS'; Value = (Get-CimInstance Win32_OperatingSystem).Caption }
  @{ Name = 'Uptime'; Value = "$((Get-Date) - (Get-CimInstance Win32_OperatingSystem).LastBootUpTime) days" }
  @{ Name = 'RAM_GB'; Value = "{0:N0}" -f ((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1GB) }
  @{ Name = 'CPU_Load'; Value = (Get-CimInstance Win32_Processor).LoadPercentage }
)
$tests | ConvertTo-Json -Compress`;

// ─── Component ────────────────────────────────────────────────────
export default function DesktopHealthSimple() {
  // State
  const [findings, setFindings] = useState<HealthFinding[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rawTauriResponse, setRawTauriResponse] = useState<string>("");
  const [simplePsResult, setSimplePsResult] = useState<string>("");
  const [simplePsError, setSimplePsError] = useState<string | null>(null);
  const [simplePsLoading, setSimplePsLoading] = useState(false);
  const [healthPsResult, setHealthPsResult] = useState<string>("");
  const [healthPsError, setHealthPsError] = useState<string | null>(null);
  const [healthPsLoading, setHealthPsLoading] = useState(false);
  const [debugLog, setDebugLog] = useState<DebugEntry[]>([]);

  const addDebug = useCallback((label: string, value: string, ok?: boolean) => {
    setDebugLog((prev) => [...prev, { label, value, ok }]);
  }, []);

  // Load health snapshot
  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setDebugLog([]);
    addDebug("invoke", 'Calling invoke("run_health_snapshot")...', true);

    try {
      const response = await invoke<HealthFinding[]>("run_health_snapshot");
      const jsonStr = JSON.stringify(response, null, 2);
      setRawTauriResponse(jsonStr);

      if (!Array.isArray(response)) {
        const msg = `Expected array, got ${typeof response}`;
        addDebug("type", msg, false);
        setError(msg);
        setFindings([]);
      } else {
        addDebug("count", `Got ${response.length} findings`, response.length > 0);
        addDebug("type", `Array(${response.length})`, true);
        if (response.length > 0) {
          addDebug("first", response[0].title || "(no title)", true);
          addDebug("keys", Object.keys(response[0]).join(", "), true);
        }
        setFindings(response);
      }
    } catch (e) {
      const msg = String(e);
      addDebug("error", msg, false);
      setError(msg);
      setFindings([]);
    } finally {
      setLoading(false);
    }
  }, [addDebug]);

  // Run the EXACT health snapshot PS script via run_ps
  const testHealthPs = useCallback(async () => {
    setHealthPsLoading(true);
    setHealthPsError(null);
    setHealthPsResult("");

    try {
      addDebug("health-ps", `Running health snapshot PS script directly (${HEALTH_PS_SCRIPT.length} chars)...`, true);
      const result = await invoke<PsResult>(
        "run_ps",
        {
          cmd: HEALTH_PS_SCRIPT,
          target: null,
          timeoutSecs: 60,
        },
      );
      setHealthPsResult(JSON.stringify(result, null, 2));
      addDebug("health-ps", `success=${result.success}, stdout=${result.stdout.length} chars, stderr=${result.stderr.length} chars`, result.success);

      if (result.success && result.stdout.trim()) {
        try {
          const parsed = JSON.parse(result.stdout.trim());
          addDebug("health-json", `Parsed as ${Array.isArray(parsed) ? `Array(${parsed.length})` : typeof parsed}`, Array.isArray(parsed) && parsed.length > 0);
          if (Array.isArray(parsed) && parsed.length > 0) {
            addDebug("health-first", parsed[0].title || "(no title)", true);
            addDebug("health-keys", Object.keys(parsed[0]).join(", "), true);
            // Check each finding's value types
            const typeIssues: string[] = [];
            for (const f of parsed) {
              if (typeof f.current_value !== "string") typeIssues.push(`${f.title}: current_value is ${typeof f.current_value}`);
              if (typeof f.recommended_value !== "string") typeIssues.push(`${f.title}: recommended_value is ${typeof f.recommended_value}`);
            }
            if (typeIssues.length > 0) {
              addDebug("health-type-issues", typeIssues.join("; "), false);
            } else {
              addDebug("health-type-issues", "All value fields are strings ✓", true);
            }
          }
        } catch (parseErr) {
          addDebug("health-json", `Parse error: ${String(parseErr)}`, false);
        }
      } else if (result.success && !result.stdout.trim()) {
        addDebug("health-json", "Empty stdout — PS produced no output", false);
      }
      if (result.stderr.trim()) {
        addDebug("health-stderr", result.stderr.trim().slice(0, 200), false);
      }
    } catch (e) {
      const msg = String(e);
      setHealthPsError(msg);
      addDebug("health-ps-error", msg, false);
    } finally {
      setHealthPsLoading(false);
    }
  }, [addDebug]);

  // Test simple PS command
  const testSimplePs = useCallback(async () => {
    setSimplePsLoading(true);
    setSimplePsError(null);
    setSimplePsResult("");

    try {
      addDebug("ps-test", "Running simple PS script...", true);
      const result = await invoke<PsResult>(
        "run_ps",
        {
          cmd: SIMPLE_PS_SCRIPT,
          target: null,
          timeoutSecs: 10,
        },
      );
      setSimplePsResult(JSON.stringify(result, null, 2));
      addDebug("ps-test", `success=${result.success}, stdout=${result.stdout.length} chars`, result.success);
    } catch (e) {
      const msg = String(e);
      setSimplePsError(msg);
      addDebug("ps-test-error", msg, false);
    } finally {
      setSimplePsLoading(false);
    }
  }, [addDebug]);

  // Run on mount
  useEffect(() => {
    load();
  }, [load]);

  // ─── Render ──────────────────────────────────────────────────
  const total = findings.length;
  const passed = findings.filter((f) => f.passed).length;
  const failed = total - passed;

  return (
    <div style={styles.page}>
      {/* Header */}
      <div style={styles.header}>
        <h1 style={styles.title}>🩺 Desktop Health — Diagnostic Test</h1>
        <div style={{ display: "flex", gap: 8 }}>
          <button style={styles.btnPrimary} onClick={load} disabled={loading}>
            {loading ? "⏳ Scanning..." : "🔄 Scan"}
          </button>
          <button style={styles.btn} onClick={testSimplePs} disabled={simplePsLoading}>
            {simplePsLoading ? "⏳ Testing..." : "🧪 Simple PS"}
          </button>
          <button style={{ ...styles.btn, borderColor: "#d29922" }} onClick={testHealthPs} disabled={healthPsLoading}>
            {healthPsLoading ? "⏳ Running..." : "🩺 Health PS Script"}
          </button>
        </div>
      </div>

      {/* Summary banner */}
      {!loading && !error && (
        <div style={styles.section}>
          <div style={{ display: "flex", gap: 24, alignItems: "center" }}>
            <span>
              <strong style={{ color: "#c9d1d9" }}>{total}</strong>{" "}
              <span style={{ color: "#8b949e" }}>findings</span>
            </span>
            <span style={styles.badge(true)}>{passed} passed</span>
            {failed > 0 && <span style={styles.badge(false)}>{failed} failing</span>}
          </div>
        </div>
      )}

      {/* Error state */}
      {error && (
        <div style={{ ...styles.section, borderColor: "rgba(248,81,73,.4)" }}>
          <div style={{ color: "#f85149", fontWeight: 600, fontSize: 13, marginBottom: 4 }}>
            ❌ Error
          </div>
          <pre style={{ ...styles.pre, maxHeight: 200, color: "#f85149", background: "#0d1117" }}>
            {error}
          </pre>
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div style={{ ...styles.section, textAlign: "center", color: "#58a6ff" }}>
          ⏳ Running health checks via Tauri...
        </div>
      )}

      {/* Findings list — two-column grid */}
      {!loading && findings.length > 0 && (
        <div style={styles.section}>
          <div style={styles.sectionTitle}>HEALTH FINDINGS</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
            {findings.map((f, i) => (
              <div key={i} style={styles.row(f.passed)}>
                <span style={{ fontSize: 16 }}>{f.passed ? "✅" : "❌"}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: f.passed ? "#3fb950" : "#f85149" }}>
                    {f.title}
                  </div>
                  <div style={{ fontSize: 10, color: "#8b949e" }}>
                    {f.category} · {f.severity}
                    {f.currentValue && <span> · curr: <strong>{f.currentValue}</strong></span>}
                    {f.recommendedValue && <span> → rec: <strong>{f.recommendedValue}</strong></span>}
                    {f.fixId && <span style={{ color: "#58a6ff", marginLeft: 6 }}>[fix: {f.fixId}]</span>}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Empty results */}
      {!loading && !error && findings.length === 0 && (
        <div style={styles.section}>
          <div style={styles.sectionTitle}>⚠️ EMPTY RESULTS</div>
          <p style={{ color: "#f0883e", margin: 0, fontSize: 13 }}>
            <strong>run_health_snapshot returned an empty array.</strong>
          </p>
          <p style={{ color: "#8b949e", fontSize: 12, margin: "8px 0 0" }}>
            This means the Rust command executed successfully but produced zero findings.
            Click "🩺 Health PS Script" to compare — if that returns 14 findings, the bug is
            in <code style={{ color: "#58a6ff" }}>health_snapshot.rs</code> Rust JSON parsing.
            Likely cause: <code>serde_json::from_str</code> fails silently on a type mismatch
            (e.g. number where a string is expected) and <code>unwrap_or_default()</code>
            returns empty <code>vec![]</code>.
          </p>
        </div>
      )}

      {/* Debug log */}
      <div style={styles.section}>
        <div style={styles.sectionTitle}>DIAGNOSTIC LOG</div>
        {debugLog.length === 0 && <span style={{ color: "#8b949e", fontSize: 11 }}>No entries yet.</span>}
        {debugLog.map((d, i) => (
          <div key={i} style={{ display: "flex", gap: 8, fontSize: 11, marginBottom: 2 }}>
            <span style={{ color: d.ok === false ? "#f85149" : d.ok ? "#3fb950" : "#8b949e", width: 16 }}>
              {d.ok === false ? "✗" : d.ok ? "✓" : "•"}
            </span>
            <span style={{ color: "#58a6ff", minWidth: 80, fontWeight: 600 }}>{d.label}</span>
            <span style={{ color: "#c9d1d9", wordBreak: "break-all" }}>{d.value}</span>
          </div>
        ))}
      </div>

      {/* Simple PS test results */}
      {(simplePsResult || simplePsError) && (
        <div style={styles.section}>
          <div style={styles.sectionTitle}>🧪 SIMPLE PS BRIDGE TEST</div>
          {simplePsError && (
            <pre style={{ ...styles.pre, color: "#f85149" }}>{simplePsError}</pre>
          )}
          {simplePsResult && (
            <pre style={styles.pre}>{simplePsResult}</pre>
          )}
        </div>
      )}

      {/* Health PS script results */}
      {(healthPsResult || healthPsError) && (
        <div style={styles.section}>
          <div style={styles.sectionTitle}>🩺 HEALTH PS SCRIPT (DIRECT) — {HEALTH_PS_SCRIPT.length} chars</div>
          {healthPsError && (
            <pre style={{ ...styles.pre, color: "#f85149" }}>{healthPsError}</pre>
          )}
          {healthPsResult && (
            <pre style={styles.pre}>{healthPsResult}</pre>
          )}
        </div>
      )}

      {/* Raw Tauri response */}
      {rawTauriResponse && (
        <details>
          <summary style={styles.summary}>📄 Raw Tauri Response ({rawTauriResponse.length} chars)</summary>
          <pre style={styles.pre}>{rawTauriResponse}</pre>
        </details>
      )}
    </div>
  );
}