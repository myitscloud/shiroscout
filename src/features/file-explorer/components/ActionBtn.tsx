import { ss } from "@/features/shell/theme";

interface ActionBtnProps {
  disabled?: boolean;
  label: string;
  onClick: () => void;
  title?: string;
  variant?: "default" | "danger" | "primary";
}

export function ActionBtn({
  label,
  onClick,
  variant = "default",
  disabled,
  title,
}: ActionBtnProps) {
  const bgMap: Record<string, string> = {
    default: ss.bgHover,
    danger: "rgba(248,81,73,.12)",
    primary: ss.accentBlueBg,
  };
  const colorMap: Record<string, string> = {
    default: ss.textPrimary,
    danger: "#f85149",
    primary: ss.accentBlue,
  };
  const borderMap: Record<string, string> = {
    default: ss.border,
    danger: "rgba(248,81,73,.3)",
    primary: `1px solid ${ss.accentBlue}`,
  };
  return (
    <button
      disabled={disabled}
      onClick={onClick}
      style={{
        padding: "5px 12px",
        borderRadius: 5,
        background: bgMap[variant],
        border: borderMap[variant],
        color: colorMap[variant],
        fontSize: 11,
        cursor: disabled ? "not-allowed" : "pointer",
        fontFamily: ss.fontUI,
        opacity: disabled ? 0.5 : 1,
        whiteSpace: "nowrap",
      }}
      title={title}
    >
      {label}
    </button>
  );
}
