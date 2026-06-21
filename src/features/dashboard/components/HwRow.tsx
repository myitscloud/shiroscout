import { useSs } from "@/features/shell/theme";

// ─── HwRow Component ──────────────────────────────────────────
interface HwRowProps {
  highlight?: string;
  label: string;
  mono?: boolean;
  value: string;
}

export function HwRow({ label, value, mono = true, highlight }: HwRowProps) {
  const ss = useSs();
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        padding: "4px 0",
        borderBottom: `1px solid ${ss.borderSubtle}`,
      }}
    >
      <span style={{ fontSize: 11, color: ss.textSecondary, flexShrink: 0 }}>
        {label}
      </span>
      <span
        style={{
          fontFamily: mono ? ss.fontMono : ss.fontUI,
          fontSize: 11,
          color: highlight ?? ss.textPrimary,
          textAlign: "right",
          marginLeft: 12,
        }}
      >
        {value}
      </span>
    </div>
  );
}
