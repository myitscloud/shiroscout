import { useSs } from "@/features/shell/theme";

// ─── CardTitle Component ──────────────────────────────────────
interface CardTitleProps {
  children: React.ReactNode;
  color?: string;
}

export function CardTitle({ children, color }: CardTitleProps) {
  const ss = useSs();
  return (
    <div
      style={{
        fontSize: 12,
        fontWeight: 600,
        color: color ?? ss.textSecondary,
        marginBottom: 10,
        display: "flex",
        alignItems: "center",
        gap: 6,
        textTransform: "uppercase",
        letterSpacing: ".05em",
        fontFamily: ss.fontUI,
      }}
    >
      {children}
    </div>
  );
}
