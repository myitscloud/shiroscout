import { ss } from "@/features/shell/theme";
import { fmt, smartErrStatus, smartStatus } from "../disk-utils";
import type { SmartData } from "../types";
import { SmartRow } from "./SmartRow";

// ─── SmartPanel Component ─────────────────────────────────────
interface SmartPanelProps {
  smartData: SmartData | null;
  smartLoading: boolean;
}

export function SmartPanel({ smartData, smartLoading }: SmartPanelProps) {
  const isSmartUnsupported =
    smartData !== null &&
    smartData.readErrorsTotal === null &&
    smartData.writeErrorsTotal === null &&
    smartData.temperature === null &&
    smartData.powerOnHours === null;

  const hasPendingSectors =
    smartData !== null &&
    !isSmartUnsupported &&
    ((smartData.readErrorsTotal !== null && smartData.readErrorsTotal > 0) ||
      (smartData.writeErrorsTotal !== null && smartData.writeErrorsTotal > 0));

  return (
    <>
      {hasPendingSectors && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "7px 10px",
            marginBottom: 10,
            background: ss.badgeWarnBg,
            border: "1px solid rgba(210,153,34,.25)",
            borderRadius: 5,
            fontSize: 11,
            color: ss.badgeWarn,
          }}
        >
          <svg
            fill="none"
            height="12"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="12"
          >
            <title>Warning</title>
            <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
            <line x1="12" x2="12" y1="9" y2="13" />
            <line x1="12" x2="12.01" y1="17" y2="17" />
          </svg>
          Read/write errors detected — consider backup and replacement
        </div>
      )}

      {!smartLoading && smartData === null && (
        <div
          style={{
            padding: "8px 10px",
            marginBottom: 10,
            background: ss.bgRaised,
            border: `1px solid ${ss.borderSubtle}`,
            borderRadius: 5,
            fontSize: 11,
            color: ss.textMuted,
          }}
        >
          Click "SMART Status Check" to load live disk health data
        </div>
      )}

      {isSmartUnsupported && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            padding: "10px 12px",
            marginBottom: 10,
            background: ss.badgeWarnBg,
            border: "1px solid rgba(210,153,34,.25)",
            borderRadius: 5,
            fontSize: 11,
            color: ss.badgeWarn,
          }}
        >
          <svg
            fill="none"
            height="13"
            stroke="currentColor"
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="13"
          >
            <title>Warning</title>
            <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
            <line x1="12" x2="12" y1="9" y2="13" />
            <line x1="12" x2="12.01" y1="17" y2="17" />
          </svg>
          SMART counters are not supported on this storage controller
        </div>
      )}

      {!isSmartUnsupported && smartData !== null && (
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr>
              {["Attribute", "Value", "Status"].map((h) => (
                <th
                  key={h}
                  style={{
                    padding: "5px 8px",
                    textAlign: "left",
                    fontSize: 9,
                    fontWeight: 600,
                    color: ss.textMuted,
                    textTransform: "uppercase",
                    letterSpacing: ".06em",
                    borderBottom: `1px solid ${ss.border}`,
                    background: ss.bgRaised,
                  }}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <SmartRow
              label="Temperature (°C)"
              status={smartStatus(smartData, "temperature", 55)}
              value={fmt(smartData?.temperature ?? null)}
            />
            <SmartRow
              label="Wear Level (%)"
              status={smartStatus(smartData, "wear", 80)}
              value={fmt(smartData?.wear ?? null)}
            />
            <SmartRow
              label="Read Errors Total"
              status={smartErrStatus(smartData, "readErrorsTotal")}
              value={fmt(smartData?.readErrorsTotal ?? null)}
            />
            <SmartRow
              label="Write Errors Total"
              status={smartErrStatus(smartData, "writeErrorsTotal")}
              value={fmt(smartData?.writeErrorsTotal ?? null)}
            />
            <SmartRow
              label="Power On Hours"
              status={smartStatus(smartData, "powerOnHours")}
              value={fmt(smartData?.powerOnHours ?? null, " h")}
            />
            <SmartRow
              label="Start/Stop Cycles"
              status={smartStatus(smartData, "startStopCycleCount")}
              value={fmt(smartData?.startStopCycleCount ?? null)}
            />
            <SmartRow
              label="Read Latency Max (ms)"
              status={smartStatus(smartData, "readLatencyMax")}
              value={fmt(smartData?.readLatencyMax ?? null)}
            />
            <SmartRow
              label="Write Latency Max (ms)"
              status={smartStatus(smartData, "writeLatencyMax")}
              value={fmt(smartData?.writeLatencyMax ?? null)}
            />
          </tbody>
        </table>
      )}
    </>
  );
}
