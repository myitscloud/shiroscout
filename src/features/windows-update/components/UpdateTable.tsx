import { ss } from "@/features/shell/theme";
import type { WindowsUpdate } from "../windows-update-types";
import { SeverityBadge } from "./SeverityBadge";
import { StatusBadge } from "./StatusBadge";

interface UpdateTableProps {
  indicator: (field: string) => string;
  sortBy: string;
  toggleSort: (field: string) => void;
  updates: WindowsUpdate[];
}

export function UpdateTable({
  updates,
  sortBy,
  toggleSort,
  indicator,
}: UpdateTableProps) {
  const columns: [string, string][] = [
    ["KB Article", "kb"],
    ["Title", "title"],
    ["Category", "category"],
    ["Size", "size"],
    ["Severity", "severity"],
    ["Status", "status"],
    ["Date", "installedOn"],
  ];

  return (
    <div
      style={{
        background: ss.bgSurface,
        border: `1px solid ${ss.border}`,
        borderRadius: 8,
        overflow: "hidden",
      }}
    >
      <table style={{ width: "100%", borderCollapse: "collapse" }}>
        <thead>
          <tr style={{ background: ss.bgRaised }}>
            {columns.map(([label, field]) => (
              <th
                key={field}
                onClick={() => toggleSort(field)}
                style={{
                  padding: "7px 10px",
                  textAlign: "left",
                  fontSize: 10,
                  fontWeight: 600,
                  color: sortBy === field ? ss.accentBlue : ss.textMuted,
                  textTransform: "uppercase",
                  letterSpacing: ".06em",
                  borderBottom: `1px solid ${ss.border}`,
                  cursor: "pointer",
                  userSelect: "none",
                  whiteSpace: "nowrap",
                }}
              >
                {label}
                {indicator(field)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {updates.map((u) => (
            <tr key={u.kb}>
              <td
                style={{
                  padding: "6px 10px",
                  borderBottom: `1px solid ${ss.borderSubtle}`,
                }}
              >
                <span
                  style={{
                    fontFamily: ss.fontMono,
                    fontSize: 11,
                    color: ss.accentBlue,
                  }}
                >
                  {u.kb}
                </span>
              </td>
              <td
                style={{
                  padding: "6px 10px",
                  borderBottom: `1px solid ${ss.borderSubtle}`,
                  maxWidth: 260,
                }}
              >
                <span
                  style={{
                    fontSize: 11,
                    color: ss.textPrimary,
                    display: "-webkit-box",
                    WebkitLineClamp: 1,
                    WebkitBoxOrient: "vertical",
                    overflow: "hidden",
                  }}
                >
                  {u.title}
                </span>
              </td>
              <td
                style={{
                  padding: "6px 10px",
                  borderBottom: `1px solid ${ss.borderSubtle}`,
                }}
              >
                <span style={{ fontSize: 10, color: ss.textSecondary }}>
                  {u.category}
                </span>
              </td>
              <td
                style={{
                  padding: "6px 10px",
                  borderBottom: `1px solid ${ss.borderSubtle}`,
                }}
              >
                <span
                  style={{
                    fontFamily: ss.fontMono,
                    fontSize: 10,
                    color: ss.textMuted,
                  }}
                >
                  {u.size}
                </span>
              </td>
              <td
                style={{
                  padding: "6px 10px",
                  borderBottom: `1px solid ${ss.borderSubtle}`,
                }}
              >
                <SeverityBadge severity={u.severity} />
              </td>
              <td
                style={{
                  padding: "6px 10px",
                  borderBottom: `1px solid ${ss.borderSubtle}`,
                }}
              >
                <StatusBadge status={u.status} />
              </td>
              <td
                style={{
                  padding: "6px 10px",
                  borderBottom: `1px solid ${ss.borderSubtle}`,
                }}
              >
                <span
                  style={{
                    fontFamily: ss.fontMono,
                    fontSize: 10,
                    color: ss.textMuted,
                  }}
                >
                  {u.installedOn}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
