import { useState } from "react";
import { ss } from "@/features/shell/theme";

// ─── NavBtn Component ─────────────────────────────────────────
interface NavBtnProps {
  children: React.ReactNode;
  disabled?: boolean;
  onClick?: () => void;
  title?: string;
  variant?: "default" | "blue";
}

export function NavBtn({
  onClick,
  children,
  variant = "default",
  title,
  disabled,
}: NavBtnProps) {
  const [hov, setHov] = useState(false);
  const isBlue = variant === "blue";

  let bgColor: string;
  if (hov) {
    bgColor = isBlue ? ss.accentBlueBg : ss.bgActive;
  } else {
    bgColor = ss.bgRaised;
  }

  const borderColor = isBlue ? ss.accentBlueBorder : ss.border;

  let textColor: string;
  if (isBlue) {
    textColor = ss.accentBlue;
  } else if (hov) {
    textColor = ss.textPrimary;
  } else {
    textColor = ss.textSecondary;
  }

  return (
    <button
      disabled={disabled}
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 5,
        height: 28,
        padding: "0 10px",
        background: bgColor,
        border: `1px solid ${borderColor}`,
        borderRadius: 6,
        color: textColor,
        fontSize: 12,
        cursor: disabled ? "not-allowed" : "pointer",
        transition: "all .15s",
        fontFamily: ss.fontUI,
        flexShrink: 0,
        opacity: disabled ? 0.6 : 1,
      }}
      title={title}
      type="button"
    >
      {children}
    </button>
  );
}