// src/features/processes/components/ProcessRow.tsx
// F-15+F-16: Memoized process table row for virtualized rendering
import { memo, type CSSProperties } from "react";
import { ss } from "@/features/shell/theme";
import { CpuBar } from "./CpuBar";
import { RamBar } from "./RamBar";

export interface ProcessEntry {
  cpu: number;
  name: string;
  path?: string;
  pid: number;
  ramMB: number;
  status: string;
  user: string;
}

interface ProcessRowProps {
  data: ProcessEntry[];
  index: number;
  style: CSSProperties;
  /** Callback when kill button is clicked */
  onKill?: (proc: ProcessEntry) => void;
  /** PID of process currently being killed (for dimming) */
  killingPid?: number | null;
  /** Theme border color */
  borderColor?: string;
}

/**
 * Memoized process row — only re-renders when its specific data or kill state changes.
 * Designed for use with react-window FixedSizeList.
 */
export const ProcessRow = memo(function ProcessRow({
  data,
  index,
  style,
  onKill,
  killingPid,
  borderColor,
}: ProcessRowProps) {
  const proc = data[index];
  const isKilling = killingPid === proc.pid;
  const border = borderColor ?? ss.borderSubtle;

  return (
    <div
      style={{
        ...style,
        display: "flex",
        alignItems: "center",
        borderBottom: `1px solid ${border}`,
        opacity: isKilling ? 0.5 : 1,
        transition: "opacity .2s",
        fontSize: 11,
      }}
    >
      {/* Name */}
      <div style={{ flex: 2, padding: "6px 10px", overflow: "hidden" }}>
        <div
          style={{
            fontFamily: ss.fontMono,
            fontSize: 11,
            color: ss.textPrimary,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
          }}
        >
          {proc.name}
        </div>
        {proc.path && (
          <div
            style={{
              fontSize: 9,
              color: ss.textMuted,
              marginTop: 1,
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              maxWidth: 200,
            }}
          >
            {proc.path}
          </div>
        )}
      </div>

      {/* PID */}
      <div
        style={{
          flex: 1,
          padding: "6px 10px",
          fontFamily: ss.fontMono,
          fontSize: 11,
          color: ss.textMuted,
        }}
      >
        {proc.pid}
      </div>

      {/* CPU */}
      <div style={{ flex: 1.5, padding: "6px 10px" }}>
        <CpuBar value={proc.cpu} />
      </div>

      {/* RAM */}
      <div style={{ flex: 1, padding: "6px 10px" }}>
        <RamBar value={proc.ramMB} />
      </div>

      {/* Status */}
      <div
        style={{
          flex: 1,
          padding: "6px 10px",
          color: ss.textMuted,
          fontSize: 11,
        }}
      >
        {proc.status}
      </div>

      {/* User */}
      <div
        style={{
          flex: 1.5,
          padding: "6px 10px",
          color: ss.textMuted,
          fontSize: 11,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}
      >
        {proc.user}
      </div>

      {/* Kill button */}
      <div
        style={{
          flex: "0 0 50px",
          padding: "6px 10px",
          textAlign: "center",
        }}
      >
        {onKill && (
          <button
            disabled={isKilling}
            onClick={() => onKill(proc)}
            style={{
              background: "none",
              border: "none",
              color: isKilling ? ss.textMuted : "#ef4444",
              cursor: isKilling ? "wait" : "pointer",
              fontSize: 13,
              fontFamily: ss.fontUI,
              padding: "2px 6px",
              borderRadius: 4,
            }}
            title={`Terminate ${proc.name} (PID ${proc.pid})`}
            type="button"
          >
            ✕
          </button>
        )}
      </div>
    </div>
  );
});

export default ProcessRow;
