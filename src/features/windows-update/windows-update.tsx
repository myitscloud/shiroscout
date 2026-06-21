import { useCallback, useEffect, useMemo, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import { useSortable } from "@/hooks/useSortable";
import { exportToCsv } from "@/lib/export-utils";
import { getUpdateHistory, getWuStatus, runPs } from "@/lib/tauri-commands";
import { ModuleMissingBanner } from "./components/ModuleMissingBanner";
import { PendingAlert } from "./components/PendingAlert";
import { ToolBtn } from "./components/ToolBtn";
import { UpdateTable } from "./components/UpdateTable";
import type { ToolStatus, WindowsUpdate } from "./windows-update-types";
import {
  filterUpdates,
  INITIAL_WU_SETTINGS,
  UPDATES,
} from "./windows-update-utils";

export default function WindowsUpdate() {
  const { addLog } = useEnvironment();
  const [tools, setTools] = useState<Record<string, ToolStatus>>({});
  const [updates, setUpdates] = useState<WindowsUpdate[]>(UPDATES);
  const [wuSettings, setWuSettings] = useState(INITIAL_WU_SETTINGS);
  const [moduleMissing, setModuleMissing] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const history = await getUpdateHistory();
        const arr: WindowsUpdate[] = history.map((u) => ({
          kb: u.kb,
          title: u.title,
          category: u.category,
          size: "—",
          status: u.installed ? ("Installed" as const) : ("Pending" as const),
          installedOn: u.date || "—",
          severity: "Important" as const,
        }));
        setUpdates(arr);
      } catch {
        /* keep mock */
      }
    }
    load();
  }, []);

  useEffect(() => {
    async function loadSettings() {
      try {
        const s = await getWuStatus();
        setWuSettings({
          autoUpdate: "Automatic (Default)",
          lastCheck: s.LastChecked || "…",
          lastInstall: s.LastInstalled || "…",
          activeHours: "…",
          deliveryOpt: "Enabled (Default)",
        });
      } catch {
        /* keep defaults */
      }
    }
    loadSettings();
  }, []);

  const [search, setSearch] = useState("");

  const filtered = useMemo(
    () => filterUpdates(updates, search),
    [updates, search]
  );

  const { sorted, sortBy, toggleSort, indicator } = useSortable(
    filtered,
    "installedOn",
    "desc"
  );

  const pendingCount = filtered.filter((u) => u.status === "Pending").length;
  const failedCount = filtered.filter((u) => u.status === "Failed").length;
  const installedCount = filtered.filter(
    (u) => u.status === "Installed"
  ).length;

  const setStatus = useCallback((name: string, status: ToolStatus) => {
    setTools((prev) => ({ ...prev, [name]: status }));
  }, []);

  const runTool = useCallback(
    async (label: string, cmd: string) => {
      setStatus(label, "running");
      addLog("log-info", `[WU] ${label}: ${cmd.slice(0, 55)}…`);
      try {
        const result = await runPs(cmd, undefined, 180);
        if (!result.success) {
          throw new Error(result.stderr?.split("\n")[0] || "Command failed");
        }

        if (result.stdout) {
          try {
            const parsed = JSON.parse(result.stdout.trim()) as {
              error?: string;
            };
            if (parsed.error === "PSWindowsUpdate module not installed") {
              setModuleMissing(true);
              setStatus(label, "idle");
              addLog(
                "log-warn",
                "[WindowsUpdate] PSWindowsUpdate module not installed"
              );
              return;
            }
          } catch {
            // stdout was not JSON — that's fine, not every command returns JSON
          }
        }

        setStatus(label, "done");
        addLog("log-ok", `[OK] ${label} completed (${result.duration_ms}ms)`);
        setTimeout(() => setStatus(label, "idle"), 5000);
      } catch (err) {
        setStatus(label, "error");
        addLog(
          "log-err",
          `[ERR] ${label}: ${err instanceof Error ? err.message : String(err)}`
        );
        setTimeout(() => setStatus(label, "idle"), 6000);
      }
    },
    [addLog, setStatus]
  );

  return (
    <div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>
      <style>{"@keyframes ss-spin { to { transform: rotate(360deg) } }"}</style>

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
              <polyline points="23 4 23 10 17 10" />
              <polyline points="1 20 1 14 7 14" />
              <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
            </svg>
            Windows Update
          </div>
          <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
            Update history, pending patches, and Windows Update repair tools
          </div>
        </div>
        <button
          onClick={() =>
            exportToCsv(
              updates.map((u) => ({
                KB: u.kb,
                Title: u.title,
                Category: u.category,
                Size: u.size,
                Severity: u.severity,
                Status: u.status,
                "Installed On": u.installedOn,
              })),
              "windows-updates.csv"
            )
          }
          style={{
            padding: "5px 10px",
            fontSize: 10,
            fontFamily: ss.fontUI,
            background: ss.bgRaised,
            border: `1px solid ${ss.border}`,
            borderRadius: 5,
            color: ss.textSecondary,
            cursor: "pointer",
          }}
          title="Export as CSV"
        >
          Export CSV
        </button>
      </div>

      {pendingCount > 0 && (
        <PendingAlert pendingCount={pendingCount} updates={updates} />
      )}

      <ModuleMissingBanner moduleMissing={moduleMissing} />

      <div
        style={{ display: "grid", gridTemplateColumns: "1fr 280px", gap: 12 }}
      >
        <div>
          <div
            style={{ position: "relative", marginBottom: 10, maxWidth: 320 }}
          >
            <svg
              fill="none"
              height="12"
              stroke={ss.textMuted}
              strokeWidth="2"
              style={{
                position: "absolute",
                left: 8,
                top: "50%",
                transform: "translateY(-50%)",
                pointerEvents: "none",
              }}
              viewBox="0 0 24 24"
              width="12"
            >
              <circle cx="11" cy="11" r="8" />
              <line x1="21" x2="16.65" y1="21" y2="16.65" />
            </svg>
            <input
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search updates…"
              style={{
                width: "100%",
                padding: "6px 10px 6px 26px",
                fontSize: 11,
                fontFamily: ss.fontUI,
                background: ss.bgSurface,
                border: `1px solid ${ss.border}`,
                borderRadius: 5,
                color: ss.textPrimary,
                outline: "none",
                boxSizing: "border-box",
              }}
              value={search}
            />
          </div>

          <div style={{ display: "flex", gap: 10, marginBottom: 12 }}>
            {[
              {
                label: "Pending",
                count: pendingCount,
                color: ss.badgeWarn,
                bg: ss.badgeWarnBg,
              },
              {
                label: "Failed",
                count: failedCount,
                color: ss.badgeErr,
                bg: ss.badgeErrBg,
              },
              {
                label: "Installed",
                count: installedCount,
                color: ss.badgeOk,
                bg: ss.badgeOkBg,
              },
            ].map(({ label, count, color, bg }) => (
              <div
                key={label}
                style={{
                  background: ss.bgSurface,
                  border: `1px solid ${ss.border}`,
                  borderRadius: 7,
                  padding: "7px 12px",
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <div
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: "50%",
                    background: color,
                    flexShrink: 0,
                  }}
                />
                <span style={{ fontSize: 11, color: ss.textSecondary }}>
                  {label}
                </span>
                <span
                  style={{
                    fontFamily: ss.fontMono,
                    fontSize: 13,
                    fontWeight: 600,
                    color,
                    background: bg,
                    padding: "0 7px",
                    borderRadius: 10,
                  }}
                >
                  {count}
                </span>
              </div>
            ))}
          </div>

          <UpdateTable
            indicator={indicator}
            sortBy={sortBy}
            toggleSort={toggleSort}
            updates={sorted}
          />
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div
            style={{
              background: ss.bgSurface,
              border: `1px solid ${ss.border}`,
              borderRadius: 8,
              padding: 12,
            }}
          >
            <div
              style={{
                fontSize: 10,
                fontWeight: 600,
                color: ss.textMuted,
                textTransform: "uppercase",
                letterSpacing: ".07em",
                marginBottom: 8,
              }}
            >
              Update Tools
            </div>
            <ToolBtn
              cmd="Get-WindowsUpdate -AcceptAll"
              label="Check for Updates"
              onRun={runTool}
              status={tools["Check for Updates"] ?? "idle"}
              variant="success"
            />
            <ToolBtn
              cmd="Install-WindowsUpdate -AcceptAll -AutoReboot"
              label="Install Pending"
              onRun={runTool}
              status={tools["Install Pending"] ?? "idle"}
              variant="warning"
            />
            <ToolBtn
              cmd="Get-HotFix | Sort InstalledOn -Desc | Select HotFixID,Description,InstalledOn"
              label="List Installed KBs"
              onRun={runTool}
              status={tools["List Installed KBs"] ?? "idle"}
            />
            <ToolBtn
              cmd="Stop-Service wuauserv,bits -Force; Remove-Item $env:WINDIR\\SoftwareDistribution\\* -Recurse -Force -EA 0; Start-Service wuauserv,bits"
              label="Clear WU Cache"
              onRun={runTool}
              status={tools["Clear WU Cache"] ?? "idle"}
              variant="warning"
            />
            <ToolBtn
              cmd="net stop wuauserv; net stop cryptsvc; net stop bits; net stop msiserver; net start wuauserv; net start cryptsvc; net start bits"
              label="Reset WU Components"
              onRun={runTool}
              status={tools["Reset WU Components"] ?? "idle"}
              variant="warning"
            />
            <ToolBtn
              cmd="Get-WindowsUpdateLog -LogPath C:\\WULog.txt"
              label="WU Diagnostics"
              onRun={runTool}
              status={tools["WU Diagnostics"] ?? "idle"}
            />
            <ToolBtn
              cmd="wusa /uninstall /kb:5028997 /quiet /norestart"
              label="Rollback KB5028997"
              onRun={runTool}
              status={tools["Rollback KB5028997"] ?? "idle"}
              variant="danger"
            />
          </div>

          <div
            style={{
              background: ss.bgSurface,
              border: `1px solid ${ss.border}`,
              borderRadius: 8,
              padding: 12,
            }}
          >
            <div
              style={{
                fontSize: 10,
                fontWeight: 600,
                color: ss.textMuted,
                textTransform: "uppercase",
                letterSpacing: ".07em",
                marginBottom: 8,
              }}
            >
              Update Settings
            </div>
            {[
              { label: "Auto Update", value: wuSettings.autoUpdate },
              { label: "Last Check", value: wuSettings.lastCheck },
              { label: "Last Installed", value: wuSettings.lastInstall },
              { label: "Active Hours", value: wuSettings.activeHours },
              { label: "Delivery Opt.", value: wuSettings.deliveryOpt },
            ].map(({ label, value }) => (
              <div
                key={label}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "4px 0",
                  borderBottom: `1px solid ${ss.borderSubtle}`,
                }}
              >
                <span style={{ fontSize: 11, color: ss.textSecondary }}>
                  {label}
                </span>
                <span
                  style={{
                    fontFamily: ss.fontMono,
                    fontSize: 10,
                    color: ss.textPrimary,
                  }}
                >
                  {value}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
