import { ss } from "@/features/shell/theme";

interface InputFieldProps {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  label?: string;
  style?: React.CSSProperties;
  maxLength?: number;
}

export function InputField({
  value,
  onChange,
  placeholder,
  label,
  style,
  maxLength,
}: InputFieldProps) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4, ...style }}>
      {label && (
        <span style={{ fontSize: 10, color: ss.textMuted, fontWeight: 600 }}>
          {label}
        </span>
      )}
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={maxLength}
        style={{
          padding: "6px 10px",
          borderRadius: 5,
          background: ss.bgSurface,
          border: `1px solid ${ss.border}`,
          color: ss.textPrimary,
          fontSize: 12,
          fontFamily: ss.fontMono,
          outline: "none",
          width: "100%",
          boxSizing: "border-box",
        }}
      />
    </div>
  );
}