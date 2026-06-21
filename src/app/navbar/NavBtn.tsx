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
        background: hov
          ? isBlue
            ? ss.accentBlueBg
            : ss.bgActive
          : ss.bgRaised,
        border: `1px solid ${isBlue ? ss.accentBlueBorder : hov ? "#444c56" : ss.border}`,
        borderRadius: 6,
        color: isBlue ? ss.accentBlue : hov ? ss.textPrimary : ss.textSecondary,
        fontSize: 12,
        cursor: disabled ? "not-allowed" : "pointer",
        transition: "all .15s",
        fontFamily: ss.fontUI,
        flexShrink: 0,
        opacity: disabled ? 0.6 : 1,
      }}
      title={title}
    >
      {children}
    </button>
  );
}
