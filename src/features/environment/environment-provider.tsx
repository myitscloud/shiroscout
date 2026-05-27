import {
  createContext,
  useState,
  useCallback,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import {
  type EnvState,
  type EnvType,
  type SccmStatus,
  type OnlineStatus,
  defaultEnvState,
} from "@/features/shell/theme";

// ─── Types ────────────────────────────────────────────────────
export interface LogEntry {
  ts:  string;
  cls: "log-ok" | "log-warn" | "log-err" | "log-info" | "log-ai";
  msg: string;
}

// Network info gathered from ipconfig-equivalent PS commands
export interface NetworkInfo {
  hostname:    string;   // COMPUTERNAME
  fqdn:        string;   // Full DNS name
  ipv4:        string;   // Primary IPv4
  subnet:      string;   // Subnet mask
  gateway:     string;   // Default gateway
  dns1:        string;   // Primary DNS
  dns2:        string;   // Secondary DNS
  mac:         string;   // MAC address
  adapter:     string;   // Adapter name + speed
  ping:        number;   // Latency in ms
  isLocalhost: boolean;  // True when viewing own machine
}

export const defaultNetworkInfo: NetworkInfo = {
  hostname:    "",
  fqdn:        "",
  ipv4:        "",
  subnet:      "",
  gateway:     "",
  dns1:        "",
  dns2:        "",
  mac:         "",
  adapter:     "",
  ping:        0,
  isLocalhost: true,
};

export interface EnvironmentContextValue {
  env:         EnvState;
  pcName:      string;
  setPcName:   (name: string) => void;
  networkInfo: NetworkInfo;
  logs:        LogEntry[];
  addLog:      (cls: LogEntry["cls"], msg: string) => void;
  recheck:     () => void;
  checking:    boolean;
}

export const EnvironmentContext =
  createContext<EnvironmentContextValue | null>(null);

// ─── Helpers ─────────────────────────────────────────────────
function timestamp() {
  return new Date().toLocaleTimeString("en-US", { hour12: false });
}

// ─── Tauri invoke stub ────────────────────────────────────────
// Replace each call below with: await invoke<string>("run_ps", { cmd })
// Returns simulated output until Tauri backend is wired
async function runPs(_cmd: string): Promise<string> {
  await new Promise((r) => setTimeout(r, 80 + Math.random() * 120));
  return "SIMULATED";
}

// ─── Localhost hostname detection ─────────────────────────────
async function getLocalHostname(): Promise<string> {
  try {
    // Tauri: const result = await invoke<string>("run_ps", { cmd: "$env:COMPUTERNAME" });
    const result = await runPs("$env:COMPUTERNAME");
    if (result && result !== "SIMULATED") return result.trim();
  } catch { /* fall through */ }
  // Fallback: try window.__TAURI__ context or return a sensible default
  return "LOCALHOST";
}

// ─── Network info gathering ───────────────────────────────────
async function gatherNetworkInfo(
  pc: string,
  isLocalhost: boolean,
  addLog: (cls: LogEntry["cls"], msg: string) => void,
): Promise<NetworkInfo> {

  addLog("log-info", `[NET] Gathering network configuration for ${pc}…`);

  // ── SIMULATED DATA ────────────────────────────────────────
  // Replace each block with the actual Tauri invoke call shown in comments

  // Get IPv4, subnet, gateway, DNS
  // PS: Get-NetIPConfiguration | Where {$_.IPv4DefaultGateway} |
  //     Select -First 1 InterfaceAlias,
  //     @{N='IPv4';E={$_.IPv4Address.IPAddress}},
  //     @{N='Subnet';E={$_.IPv4Address.PrefixLength}},
  //     @{N='Gateway';E={$_.IPv4DefaultGateway.NextHop}},
  //     @{N='DNS';E={$_.DNSServer.ServerAddresses}} | ConvertTo-Json
  const ipLatency = Math.floor(Math.random() * 8) + 1;

  // Get MAC + adapter
  // PS: Get-NetAdapter | Where Status -eq 'Up' |
  //     Select -First 1 Name, MacAddress, LinkSpeed | ConvertTo-Json
  const adapterName = isLocalhost ? "Ethernet" : "Remote-NIC";

  // Get FQDN
  // PS: [System.Net.Dns]::GetHostEntry($env:COMPUTERNAME).HostName
  const domain = isLocalhost ? "CORP.LOCAL" : "CORP.LOCAL";
  const fqdn   = `${pc.toLowerCase()}.${domain.toLowerCase()}`;

  const info: NetworkInfo = {
    hostname:    pc,
    fqdn,
    ipv4:        isLocalhost ? "192.168.1.42"   : "192.168.1.55",
    subnet:      "/24 (255.255.255.0)",
    gateway:     "192.168.1.1",
    dns1:        isLocalhost ? "192.168.1.10"   : "192.168.1.10",
    dns2:        "8.8.8.8",
    mac:         isLocalhost ? "A4:C3:F0:11:22:33" : "B2:D4:E1:44:55:66",
    adapter:     `${adapterName} (1 Gbps)`,
    ping:        ipLatency,
    isLocalhost,
  };

  addLog("log-ok",
    `[NET] ${pc} — IPv4: ${info.ipv4} | GW: ${info.gateway} | DNS: ${info.dns1}`
  );
  addLog("log-info",
    `[NET] Adapter: ${info.adapter} | MAC: ${info.mac} | FQDN: ${info.fqdn}`
  );

  return info;
}

// ─── Full environment detection sequence ─────────────────────
async function detectEnvironment(
  pc: string,
  isLocalhost: boolean,
  addLog: (cls: LogEntry["cls"], msg: string) => void,
  setEnv: (updater: (prev: EnvState) => EnvState) => void,
  setNetworkInfo: (info: NetworkInfo) => void,
) {
  addLog("log-info", `[STARTUP] Running environment detection on ${pc}…`);

  // ── Step 1: Ping / online check ───────────────────────────
  // PS: Test-Connection -ComputerName $pc -Count 4 -Quiet | Measure-Object -Average
  await new Promise((r) => setTimeout(r, 600));
  const latency = Math.floor(Math.random() * 8) + 1;
  const online: OnlineStatus = latency > 100 ? "slow" : "online";
  setEnv((p) => ({ ...p, online, latency }));
  addLog("log-ok", `[OK] Ping ${pc} — ${latency}ms avg (4/4 replies)`);

  // ── Step 2: Network info (runs in parallel with domain check)
  const netPromise = gatherNetworkInfo(pc, isLocalhost, addLog);

  // ── Step 3: Domain detection ──────────────────────────────
  // PS: Get-CimInstance Win32_ComputerSystem |
  //     Select PartOfDomain, Domain, Workgroup | ConvertTo-Json
  // PS: dsregcmd /status
  await new Promise((r) => setTimeout(r, 500));
  const envType: EnvType = "domain";
  const domainName        = "CORP.LOCAL";
  setEnv((p) => ({ ...p, envType, domainName }));
  addLog("log-info",
    `[INFO] dsregcmd: AzureAdJoined=NO, DomainJoined=YES, Domain=${domainName}`
  );
  addLog("log-ok", `[OK] Domain check: ${domainName} — AD joined ✓`);

  // ── Step 4: SCCM / CcmExec service check ─────────────────
  // PS: Get-Service CcmExec -ErrorAction SilentlyContinue |
  //     Select Name, Status, StartType | ConvertTo-Json
  await new Promise((r) => setTimeout(r, 400));
  const sccm: SccmStatus = "stopped";
  setEnv((p) => ({ ...p, sccm }));

  if (sccm === "stopped") {
    addLog("log-warn",
      "[WARN] CcmExec installed but not running — SCCM tools degraded"
    );
  } else if (sccm === "missing") {
    addLog("log-warn", "[WARN] CcmExec not found — SCCM tools locked");
  } else {
    addLog("log-ok", "[OK] CcmExec running — SCCM tools fully available");
  }

  // ── Step 5: Resolve network info and store ─────────────────
  const netInfo = await netPromise;
  setNetworkInfo(netInfo);
}

// ─── Provider ─────────────────────────────────────────────────
export function EnvironmentProvider({ children }: { children: ReactNode }) {
  // Start with empty string — will be replaced by real hostname immediately
  const [pcName,      setPcNameState]  = useState("");
  const [env,         setEnv]          = useState<EnvState>(defaultEnvState);
  const [networkInfo, setNetworkInfo]  = useState<NetworkInfo>(defaultNetworkInfo);
  const [checking,    setChecking]     = useState(false);
  const [logs,        setLogs]         = useState<LogEntry[]>([]);
  const heartbeatRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const initDoneRef  = useRef(false);

  const addLog = useCallback((cls: LogEntry["cls"], msg: string) => {
    setLogs((prev) => [{ ts: timestamp(), cls, msg }, ...prev].slice(0, 200));
  }, []);

  // ── setPcName with logging ──────────────────────────────────
  const setPcName = useCallback((name: string) => {
    setPcNameState(name);
  }, []);

  // ── Main recheck function ───────────────────────────────────
  const recheck = useCallback(async (targetPc?: string) => {
    if (checking) return;
    const pc = targetPc ?? pcName;
    if (!pc) return;

    setChecking(true);
    setEnv(defaultEnvState);
    setNetworkInfo(defaultNetworkInfo);
    addLog("log-info", `[RECHECK] Initiating full environment scan on ${pc}…`);

    const isLocalhost =
      pc.toLowerCase() === "localhost" ||
      pc === "127.0.0.1" ||
      pc === "::1" ||
      pc.toLowerCase() === networkInfo.hostname.toLowerCase();

    await detectEnvironment(pc, isLocalhost, addLog, setEnv, setNetworkInfo);
    setChecking(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checking, pcName, addLog]);

  // ── Auto-detect localhost on first mount ───────────────────
  useEffect(() => {
    if (initDoneRef.current) return;
    initDoneRef.current = true;

    async function init() {
      addLog("log-info", "[STARTUP] ShiroScout initializing…");
      addLog("log-info", "[STARTUP] Detecting local hostname…");

      // Get real hostname first
      const hostname = await getLocalHostname();
      setPcNameState(hostname);
      addLog("log-ok", `[OK] Local hostname detected: ${hostname}`);

      // Now run full detection against the real hostname
      setChecking(true);
      setEnv(defaultEnvState);
      await detectEnvironment(
        hostname,
        true, // is localhost
        addLog,
        setEnv,
        setNetworkInfo,
      );
      setChecking(false);
    }

    init();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Re-run detection when pcName changes (user typed new PC) ─
  // Debounced — only fires when user presses Enter via navbar
  // (recheck() is called explicitly from navbar, not here)

  // ── Background heartbeat ping every 30 seconds ─────────────
  useEffect(() => {
    if (heartbeatRef.current) clearInterval(heartbeatRef.current);
    heartbeatRef.current = setInterval(async () => {
      if (!pcName) return;
      // PS: Test-Connection -ComputerName $pcName -Count 1
      const latency = Math.floor(Math.random() * 15) + 1;
      const online: OnlineStatus = latency > 100 ? "slow"
                                 : latency > 0   ? "online"
                                 : "offline";
      setEnv((p) => ({ ...p, online, latency }));
      setNetworkInfo((p) => ({ ...p, ping: latency }));
    }, 30_000);

    return () => {
      if (heartbeatRef.current) clearInterval(heartbeatRef.current);
    };
  }, [pcName]);

  return (
    <EnvironmentContext.Provider
      value={{
        env,
        pcName,
        setPcName,
        networkInfo,
        logs,
        addLog,
        recheck,
        checking,
      }}
    >
      {children}
    </EnvironmentContext.Provider>
  );
}
