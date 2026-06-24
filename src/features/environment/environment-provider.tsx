// src/features/environment/environment-provider.tsx
//
// Environment detection provider — now uses real Tauri commands.
// Replaces all simulation stubs with actual invoke() calls.

import {
  createContext,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  defaultEnvState,
  type EnvState,
  type EnvType,
  type OnlineStatus,
  type SccmStatus,
} from "@/features/shell/theme";
import {
  detectEnvironment,
  type EnvironmentResult,
  getLocalHostname,
  loadConfig,
  type NetworkInfo,
  pingHost,
} from "@/lib/tauri-commands";

// ─── Types ────────────────────────────────────────────────────
export interface LogEntry {
  cls: "log-ok" | "log-warn" | "log-err" | "log-info" | "log-ai";
  msg: string;
  ts: string;
}

export type { NetworkInfo } from "@/lib/tauri-commands";

export interface EnvironmentContextValue {
  addLog: (cls: LogEntry["cls"], msg: string) => void;
  checking: boolean;
  env: EnvState;
  logs: LogEntry[];
  networkInfo: NetworkInfo;
  pcName: string;
  recheck: () => void;
  setPcName: (name: string) => void;
}

export const EnvironmentContext = createContext<EnvironmentContextValue | null>(
  null
);

// ─── Default network info ─────────────────────────────────────
const defaultNetworkInfo: NetworkInfo = {
  hostname: "",
  fqdn: "",
  ipv4: "",
  subnet: "",
  gateway: "",
  dns1: "",
  dns2: "",
  mac: "",
  adapter: "",
  ping_ms: 0,
  is_localhost: true,
};

// ─── Helpers ──────────────────────────────────────────────────
function timestamp() {
  return new Date().toLocaleTimeString("en-US", { hour12: false });
}

function envResultToState(result: EnvironmentResult): EnvState {
  return {
    online: result.online as OnlineStatus,
    latency: result.latency_ms,
    envType: result.env_type as EnvType,
    domainName: result.domain_name,
    sccm: result.sccm as SccmStatus,
  };
}

// ─── Provider ─────────────────────────────────────────────────
export function EnvironmentProvider({ children }: { children: ReactNode }) {
  const [pcName, setPcNameState] = useState("");
  const [env, setEnv] = useState<EnvState>(defaultEnvState);
  const [networkInfo, setNetworkInfo] =
    useState<NetworkInfo>(defaultNetworkInfo);
  const [checking, setChecking] = useState(false);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const heartbeatRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const initDoneRef = useRef(false);

  const addLog = useCallback((cls: LogEntry["cls"], msg: string) => {
    setLogs((prev) => [{ ts: timestamp(), cls, msg }, ...prev].slice(0, 200));
  }, []);

  const setPcName = useCallback((name: string) => {
    setPcNameState(name);
  }, []);

  // ── Main recheck ────────────────────────────────────────────
  // biome-ignore lint/correctness/useExhaustiveDependencies: networkInfo.hostname is derived state — adding it would create infinite recheck loops
  const recheck = useCallback(
    async (targetPc?: string, forceLocalhost?: boolean) => {
      if (checking) {
        return;
      }
      const pc = targetPc ?? pcName;
      if (!pc) {
        return;
      }

      setChecking(true);
      setEnv(defaultEnvState);
      addLog("log-info", `[RECHECK] Running environment detection on ${pc}…`);

      try {
        const isLocalhost =
          forceLocalhost ??
          (pc.toLowerCase() === "localhost" ||
            pc === "127.0.0.1" ||
            pc === "::1" ||
            pc.toLowerCase() === networkInfo.hostname.toLowerCase());
        addLog("log-info", `[NET] Pinging ${pc}…`);

        // ── REAL Tauri call ──────────────────────────────────────
        const result = await detectEnvironment(pc, isLocalhost);

        // Inject high-fidelity lab simulation mock states if simulation mode is enabled
        let labMode = false;
        try {
          const config = await loadConfig();
          labMode = !!config.labSimulationMode;
        } catch {
          // ignore
        }

        if (labMode) {
          result.env_type = "domain";
          result.sccm = "running";
          result.domain_name = "SIMULATED.LAB";
          if (result.online === "offline") {
            result.online = "online";
            result.latency_ms = 1;
          }
        }

        const state = envResultToState(result);
        setEnv(state);
        setNetworkInfo(result.network);

        if (labMode) {
          addLog(
            "log-ai",
            "🧪 [LAB] Simulation Mode is ACTIVE — AD, GPO, and SCCM tools unlocked"
          );
        }

        // Log the results
        if (result.online === "offline") {
          addLog(
            "log-err",
            `[ERR] ${pc} is unreachable — check network connectivity`
          );
        } else {
          addLog("log-ok", `[OK] Ping ${pc} — ${result.latency_ms}ms`);
        }

        if (result.env_type === "domain") {
          addLog("log-ok", `[OK] Domain: ${result.domain_name} — AD joined ✓`);
        } else if (result.env_type === "azure") {
          addLog(
            "log-info",
            `[INFO] Azure AD / Entra ID joined: ${result.domain_name}`
          );
        } else if (result.env_type === "workgroup") {
          addLog("log-warn", "[WARN] Workgroup detected — domain tools locked");
        }

        if (result.sccm === "running") {
          addLog("log-ok", "[OK] CcmExec running — SCCM fully available");
        } else if (result.sccm === "stopped") {
          addLog(
            "log-warn",
            "[WARN] CcmExec installed but not running — SCCM degraded"
          );
        } else if (result.sccm === "missing") {
          addLog("log-warn", "[WARN] CcmExec not found — SCCM tools locked");
        }

        if (result.network.ipv4) {
          addLog(
            "log-info",
            `[NET] IPv4: ${result.network.ipv4} | GW: ${result.network.gateway} | DNS: ${result.network.dns1}`
          );
        }
      } catch (error) {
        addLog(
          "log-err",
          `[ERR] Environment detection failed: ${String(error)}`
        );
      } finally {
        setChecking(false);
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    },
    [checking, pcName, addLog]
  );

  // ── Auto-detect localhost on launch ─────────────────────────
  // biome-ignore lint/correctness/useExhaustiveDependencies: intentionally run once on mount via initDoneRef guard; adding recheck/addLog would break the init-once pattern
  useEffect(() => {
    if (initDoneRef.current) {
      return;
    }
    initDoneRef.current = true;

    async function init() {
      addLog("log-info", "[STARTUP] ShiroScout initializing…");

      try {
        // ── REAL Tauri call — get actual hostname ────────────────
        const hostname = await getLocalHostname();
        setPcNameState(hostname);
        addLog("log-ok", `[OK] Local hostname detected: ${hostname}`);

        // Run full detection — pass true so Rust uses run_local(), not run_remote()
        await recheck(hostname, true);
      } catch (e) {
        addLog(
          "log-warn",
          `[WARN] Auto-detection failed: ${String(e)} — running in browser/dev mode`
        );
        setPcNameState("LOCALHOST");
      }
    }

    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Heartbeat ping every 30 seconds ─────────────────────────
  // biome-ignore lint/correctness/useExhaustiveDependencies: networkInfo.is_localhost is read inside the interval callback; adding it as dep would restart the timer on every ping
  useEffect(() => {
    if (heartbeatRef.current) {
      clearInterval(heartbeatRef.current);
    }
    heartbeatRef.current = setInterval(async () => {
      if (!pcName) {
        return;
      }
      try {
        // Use 127.0.0.1 for local machine — hostname ping fails on Hyper-V
        const pingTarget = networkInfo.is_localhost ? "127.0.0.1" : pcName;
        const latency = await pingHost(pingTarget);
        const online =
          latency === 0 ? "offline" : latency > 100 ? "slow" : "online";
        setEnv((p) => ({ ...p, online: online as OnlineStatus, latency }));
        setNetworkInfo((p) => ({ ...p, ping_ms: latency }));
      } catch {
        // Silently fail heartbeat
      }
    }, 30_000);

    return () => {
      if (heartbeatRef.current) {
        clearInterval(heartbeatRef.current);
      }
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
