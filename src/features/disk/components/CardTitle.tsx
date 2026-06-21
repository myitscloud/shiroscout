import { ss } from "@/features/shell/theme";

// ─── CardTitle Component ──────────────────────────────────────
interface CardTitleProps {
  children: React.ReactNode;
  color?: string;
}

export function CardTitle({ children, color }: CardTitleProps) {
  return (
    <div
      style={{
        fontSize: 11,
        fontWeight: 600,
        color: color ?? ss.textSecondary,
        marginBottom: 10,
        textTransform: "uppercase",
        letterSpacing: ".06em",
        display: "flex",
        alignItems: "center",
        gap: 6,
      }}
    >
      {children}
    </div>
  );
}
