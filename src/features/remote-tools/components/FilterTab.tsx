import { ss } from "@/features/shell/theme";
import type { FilterType } from "../remote-service-manager-types";

// ─── FilterTab Component ─────────────────────────────────────
interface FilterTabProps {
  active: boolean;
  label: string;
  onClick: () => void;
  value: FilterType;
}

export function FilterTab({ label, active, onClick }: FilterTabProps) {
  return (
    <button
      onClick={onClick}
      style={{
        padding: "5px 12px",
        borderRadius: 6,
        fontSize: 11,
        cursor: "pointer",
        fontFamily: ss.fontUI,
        background: active ? ss.bgActive : "none",
        border: `1px solid ${active ? ss.border : "transparent"}`,
        color: active ? ss.textPrimary : ss.textSecondary,
        transition: "all .12s",
      }}
    >
      {label}
    </button>
  );
}
