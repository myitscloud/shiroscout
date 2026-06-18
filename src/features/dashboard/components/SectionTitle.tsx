import { useSs } from "@/features/shell/theme";

// ─── SectionTitle Component ───────────────────────────────────
interface SectionTitleProps {
  icon: React.ReactNode;
  children: React.ReactNode;
  color?: string;
}

export function SectionTitle({ icon, children, color }: SectionTitleProps) {
  const ss = useSs();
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
      {icon}
      {children}
    </div>
  );
}