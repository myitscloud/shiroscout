import { ss } from "@/features/shell/theme";

interface InputFieldProps {
  label?: string;
  maxLength?: number;
  onChange: (v: string) => void;
  placeholder?: string;
  style?: React.CSSProperties;
  value: string;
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
        maxLength={maxLength}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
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
        value={value}
      />
    </div>
  );
}
