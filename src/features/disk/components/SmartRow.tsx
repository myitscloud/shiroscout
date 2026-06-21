import { ss } from "@/features/shell/theme";

// ─── SmartRow Component ───────────────────────────────────────
interface SmartRowProps {
  label: string;
  status: "OK" | "Warning" | "—";
  value: string;
}

export function SmartRow({ label, value, status }: SmartRowProps) {
  return (
    <tr>
      <td
        style={{
          padding: "5px 8px",
          borderBottom: `1px solid ${ss.borderSubtle}`,
          fontSize: 11,
          color: ss.textSecondary,
        }}
      >
        {label}
      </td>
      <td
        style={{
          padding: "5px 8px",
          borderBottom: `1px solid ${ss.borderSubtle}`,
          fontFamily: ss.fontMono,
          fontSize: 11,
          color: ss.textPrimary,
        }}
      >
        {value}
      </td>
      <td
        style={{
          padding: "5px 8px",
          borderBottom: `1px solid ${ss.borderSubtle}`,
        }}
      >
        {status !== "—" && (
          <span
            style={{
              fontSize: 9,
              padding: "2px 6px",
              borderRadius: 10,
              fontWeight: 600,
              fontFamily: ss.fontMono,
              background: status === "OK" ? ss.badgeOkBg : ss.badgeWarnBg,
              color: status === "OK" ? ss.badgeOk : ss.badgeWarn,
            }}
          >
            {status}
          </span>
        )}
      </td>
    </tr>
  );
}
