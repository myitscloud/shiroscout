import { ss } from "@/features/shell/theme";

interface DetailFieldProps {
  label: string;
  value: string;
}

export function DetailField({ label, value }: DetailFieldProps) {
  return (
    <div>
      <div
        style={{
          fontSize: 9,
          color: ss.textMuted,
          fontFamily: ss.fontUI,
          textTransform: "uppercase",
          letterSpacing: ".05em",
          marginBottom: 1,
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontSize: 11,
          color: ss.textPrimary,
          fontFamily: ss.fontMono,
        }}
      >
        {value}
      </div>
    </div>
  );
}
