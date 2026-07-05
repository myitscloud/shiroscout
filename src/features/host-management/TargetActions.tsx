import { useSs } from "@/features/shell/theme";
import { useTarget } from "./TargetContext";

interface TargetActionsProps {
  scanning: boolean;
  onScan: () => void;
  showWol: boolean;
  onWakeClick: () => void;
  onClear: () => void;
}

export function TargetActions({
  scanning,
  onScan,
  showWol,
  onWakeClick,
  onClear,
}: TargetActionsProps) {
  const ss = useSs();
  const { target } = useTarget();

  if (!target.hostname) {
    return null;
  }

  return (
    <>
      <button
        disabled={scanning}
        onClick={onScan}
        style={{
          padding: "4px 10px",
          background: ss.bgRaised,
          border: `1px solid ${ss.border}`,
          borderRadius: 4,
          cursor: "pointer",
          fontSize: 11,
          color: ss.textPrimary,
          whiteSpace: "nowrap",
        }}
      >
        {scanning ? "Scanning..." : "Scan"}
      </button>

      <button
        onClick={onWakeClick}
        style={{
          padding: "4px 10px",
          background: showWol ? ss.accentBlue : ss.bgRaised,
          border: `1px solid ${showWol ? ss.accentBlue : ss.border}`,
          borderRadius: 4,
          cursor: "pointer",
          fontSize: 11,
          color: showWol ? "#fff" : ss.textPrimary,
          whiteSpace: "nowrap",
        }}
      >
        Wake
      </button>

      <button
        onClick={onClear}
        style={{
          padding: "4px 10px",
          background: "transparent",
          border: `1px solid ${ss.border}`,
          borderRadius: 4,
          cursor: "pointer",
          fontSize: 11,
          color: ss.textMuted,
          whiteSpace: "nowrap",
        }}
      >
        Clear
      </button>
    </>
  );
}
