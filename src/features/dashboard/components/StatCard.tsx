import { useSs } from "@/features/shell/theme";
import { ProgressBar } from "./ProgressBar";

// ─── StatCard Component ───────────────────────────────────────
interface StatCardProps {
  alert?: boolean;
  color: string;
  label: string;
  progress: number;
  sub: string;
  value: string;
}

export function StatCard({
  label,
  value,
  sub,
  color,
  progress,
  alert,
}: StatCardProps) {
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
