import { ss } from "@/features/shell/theme";

interface InputFieldProps {
  label: string;
  maxLength?: number;
  onChange: (v: string) => void;
  placeholder?: string;
  style?: React.CSSProperties;
  type?: string;
  value: string;
}

export function InputField({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  style,
  maxLength,
}: InputFieldProps) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 3, ...style }}>
      <label
        style={{
          fontSize: 10,
          color: ss.textMuted,
          fontFamily: ss.fontUI,
          fontWeight: 500,
        }}
      >
        {label}
      </label>
      <input
        maxLength={maxLength}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        style={{
          padding: "5px 8px",
          fontSize: 11,
          fontFamily: ss.fontMono,
          background: ss.bgSurface,
          border: `1px solid ${ss.border}`,
          borderRadius: 5,
          color: ss.textPrimary,
          outline: "none",
          width: "100%",
          boxSizing: "border-box",
        }}
        type={type}
        value={value}
      />
    </div>
  );
}
