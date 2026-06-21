import { useState } from "react";
import { useSs } from "@/features/shell/theme";

// ─── ActionBtn Component ──────────────────────────────────────
interface ActionBtnProps {
  children: React.ReactNode;
  onClick?: () => void;
  title?: string;
  variant?: "primary" | "ghost" | "checking";
}

export function ActionBtn({
  children,
  onClick,
  title,
  variant = "ghost",
}: ActionBtnProps) {
  const ss = useSs();
  const [hov, setHov] = useState(false);
  const isPrimary = variant === "primary";
  const isChecking = variant === "checking";

  return (
    <button
      disabled={isChecking}
      onClick={onClick}
      onMouseEnter={() => setHov(true)}
      onMouseLeave={() => setHov(false)}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 5,
        padding: "6px 12px",
        borderRadius: 6,
        fontSize: 11,
        cursor: isChecking ? "default" : "pointer",
        fontFamily: ss.fontUI,
        transition: "all .12s",
        border: `1px solid ${isPrimary ? ss.accentBlueBorder : isChecking ? ss.accentBlueBorder : ss.border}`,
        background: isPrimary
          ? hov
            ? "#1f4a75"
            : "#1a3a5c"
          : isChecking
            ? ss.accentBlueBg
            : hov
              ? ss.bgActive
              : ss.bgRaised,
        color: isPrimary
          ? ss.accentBlue
          : isChecking
            ? ss.accentBlue
            : hov
              ? ss.textPrimary
              : ss.textSecondary,
        animation: isChecking
          ? "recheck-pulse 1s ease-in-out infinite"
          : "none",
      }}
      title={title}
    >
      {children}
    </button>
  );
}
