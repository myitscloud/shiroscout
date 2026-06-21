import { ss } from "@/features/shell/theme";

export function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        fontSize: 11,
        fontWeight: 600,
        color: ss.textMuted,
        textTransform: "uppercase",
        letterSpacing: ".08em",
        marginBottom: 8,
        fontFamily: ss.fontUI,
      }}
    >
      {children}
    </div>
  );
}
