import { ss } from "@/features/shell/theme";

interface StatBoxProps {
  color: string;
  label: string;
  value: number;
}

export function StatBox({ label, value, color }: StatBoxProps) {
  return (
    <div
      style={{
        background: ss.bgRaised,
        border: `1px solid ${ss.border}`,
        borderRadius: 6,
        padding: "6px 14px",
        display: "flex",
        alignItems: "center",
        gap: 8,
      }}
    >
      <span
        style={{
          fontSize: 16,
          fontWeight: 700,
          fontFamily: ss.fontMono,
          color,
        }}
      >
        {value}
      </span>
      <span
        style={{
          fontSize: 10,
          color: ss.textMuted,
          fontFamily: ss.fontUI,
        }}
      >
        {label}
      </span>
    </div>
  );
}
