import { ss } from "@/features/shell/theme";

interface SectionTitleProps {
  children: React.ReactNode;
}

export function SectionTitle({ children }: SectionTitleProps) {
  return (
    <div
      style={{
        fontSize: 13,
        fontWeight: 600,
        color: ss.textPrimary,
        marginBottom: 12,
        fontFamily: ss.fontUI,
      }}
    >
      {children}
    </div>
  );
}
