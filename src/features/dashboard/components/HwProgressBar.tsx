import { useSs } from "@/features/shell/theme";

// ─── HwProgressBar Component ──────────────────────────────────
interface HwProgressBarProps {
  color: string;
  label?: string;
  value: number;
}

export function HwProgressBar({ value, color, label }: HwProgressBarProps) {
  const ss = useSs();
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
