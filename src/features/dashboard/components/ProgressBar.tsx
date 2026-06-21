import { useSs } from "@/features/shell/theme";

// ─── ProgressBar Component ────────────────────────────────────
interface ProgressBarProps {
  color: string;
  value: number;
}

export function ProgressBar({ value, color }: ProgressBarProps) {
  const ss = useSs();
  return (
    <div
      style={{
        height: 3,
        background: ss.bgActive,
        borderRadius: 2,
        marginTop: 8,
        overflow: "hidden",
      }}
    >
      <div
        style={{
          height: "100%",
          width: `${Math.min(value, 100)}%`,
          background: color,
          borderRadius: 2,
          transition: "width .4s",
        }}
      />
    </div>
  );
}
