import { ss } from "@/features/shell/theme";

interface StatusChipProps {
  bg: string;
  color: string;
  label: string;
}

export function StatusChip({ label, color, bg }: StatusChipProps) {
  return (
    <span
      style={{
        fontSize: 9,
        padding: "1px 6px",
        borderRadius: 8,
        fontWeight: 600,
        fontFamily: ss.fontMono,
        background: bg,
        color,
        marginRight: 4,
      }}
    >
      {label}
    </span>
  );
}
