import { ss } from "@/features/shell/theme";

interface DetailRowProps {
  label: string;
  value: string;
}

export function DetailRow({ label, value }: DetailRowProps) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 1 }}>
      <span
        style={{
          fontSize: 9,
          color: ss.textMuted,
          fontWeight: 600,
          textTransform: "uppercase",
        }}
      >
        {label}
      </span>
      <span
        style={{
          fontSize: 11,
          color: ss.textPrimary,
          fontFamily: ss.fontMono,
          wordBreak: "break-all",
          lineHeight: 1.4,
        }}
      >
        {value}
      </span>
    </div>
  );
}
