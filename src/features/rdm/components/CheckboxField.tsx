import { ss } from "@/features/shell/theme";

interface CheckboxFieldProps {
  checked: boolean;
  label: string;
  onChange: (v: boolean) => void;
}

export function CheckboxField({
  label,
  checked,
  onChange,
}: CheckboxFieldProps) {
  return (
    <label
      style={{
        display: "flex",
        alignItems: "center",
        gap: 6,
        fontSize: 11,
        color: ss.textSecondary,
        fontFamily: ss.fontUI,
        cursor: "pointer",
        userSelect: "none",
      }}
    >
      <input
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        style={{ accentColor: ss.accentBlue }}
        type="checkbox"
      />
      {label}
    </label>
  );
}
