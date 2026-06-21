import { ss } from "@/features/shell/theme";

interface FilterBtnProps {
  active: boolean;
  color?: string;
  label: string;
  onClick: () => void;
}

export function FilterBtn({ label, active, onClick, color }: FilterBtnProps) {
  return (
    <button
      onClick={onClick}
      style={{
        padding: "4px 10px",
        borderRadius: 5,
        fontSize: 11,
        cursor: "pointer",
        fontFamily: ss.fontUI,
        background: active ? ss.bgActive : "none",
        border: `1px solid ${active ? ss.border : "transparent"}`,
        color: active ? (color ?? ss.textPrimary) : ss.textSecondary,
        transition: "all .12s",
      }}
    >
      {label}
    </button>
  );
}
