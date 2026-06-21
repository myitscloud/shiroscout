// src/features/installed-software/installed-software.tsx
//
// Installed Software Manager — Item 5 of Phase 2 roadmap.
// View installed applications, search, filter by publisher.

import { useCallback, useEffect, useMemo, useState } from "react";
import { TableSkeleton } from "@/components/common";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import { exportToCsv } from "@/lib/export-utils";
import {
  getInstalledSoftware,
  type InstalledSoftware,
} from "@/lib/tauri-commands";

// ─── Micro-components ─────────────────────────────────────────

function Card({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: React.CSSProperties;
}) {
  return (
    <div
      style={{
        background: ss.bgRaised,
        border: `1px solid ${ss.border}`,
        borderRadius: 8,
        padding: 16,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

function StatBox({
  label,
  value,
  color,
}: {
  label: string;
  value: string | number;
  color: string;
}) {
  return (
    <div
      style={{
        background: ss.bgRaised,
        border: `1px solid ${ss.border}`,
        borderRadius: 6,
        padding: "6px 14px",
        display: "flex",
        alignItems: "center",
        gap: 8,
      }}
    >
      <span
        style={{
          fontSize: 16,
          fontWeight: 700,
          fontFamily: ss.fontMono,
          color,
        }}
      >
        {value}
      </span>
      <span
        style={{
          fontSize: 10,
          color: ss.textMuted,
          fontFamily: ss.fontUI,
        }}
      >
        {label}
      </span>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────

export default function InstalledSoftwarePage() {
  const { addLog } = useEnvironment();

  const [software, setSoftware] = useState<InstalledSoftware[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [publisherFilter, setPublisherFilter] = useState<string>("All");
  const [sortBy, setSortBy] = useState<"name" | "size" | "date">("name");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const loadSoftware = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await getInstalledSoftware();
      setSoftware(result);
      addLog(
        "log-info",
        `Installed software loaded: ${result.length} applications`
      );
    } catch (err) {
      const msg = String(err);
      setError(msg);
      addLog("log-err", `Failed to load installed software: ${msg}`);
    } finally {
      setLoading(false);
    }
  }, [addLog]);

  useEffect(() => {
    loadSoftware();
  }, [loadSoftware]);

  // ── Publishers list for filter ─────────────────────────────

  const publishers = useMemo(() => {
    const set = new Set<string>();
    software.forEach((s) => {
      if (s.publisher) {
        set.add(s.publisher);
      }
    });
    return ["All", ...Array.from(set).sort()];
  }, [software]);

  // ── Stats ──────────────────────────────────────────────────

  const stats = useMemo(() => {
    const total = software.length;
    const totalSizeMB = software.reduce((s, app) => s + (app.size_mb || 0), 0);
    const uniquePublishers = publishers.length - 1; // exclude "All"
    return { total, totalSizeMB, uniquePublishers };
  }, [software, publishers]);

  // ── Filtered & sorted list ─────────────────────────────────

  const filteredSoftware = useMemo(() => {
    let list = software;

    // Publisher filter
    if (publisherFilter !== "All") {
      list = list.filter((s) => s.publisher === publisherFilter);
    }

    // Search
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          (s.publisher && s.publisher.toLowerCase().includes(q)) ||
          (s.version && s.version.toLowerCase().includes(q))
      );
    }

    // Sort
    list = [...list].sort((a, b) => {
      let cmp = 0;
      if (sortBy === "name") {
        cmp = a.name.localeCompare(b.name);
      } else if (sortBy === "size") {
        cmp = (a.size_mb || 0) - (b.size_mb || 0);
      } else if (sortBy === "date") {
        cmp = (a.install_date || "").localeCompare(b.install_date || "");
      }
      return sortDir === "asc" ? cmp : -cmp;
    });

    return list;
  }, [software, publisherFilter, search, sortBy, sortDir]);

  // ── Toggle sort ────────────────────────────────────────────

  const toggleSort = useCallback((field: "name" | "size" | "date") => {
    setSortBy((prev) => {
      if (prev === field) {
        setSortDir((d) => (d === "asc" ? "desc" : "asc"));
        return prev;
      }
      setSortDir("asc");
      return field;
    });
  }, []);

  // ── Render ─────────────────────────────────────────────────

  return (
    <div
      style={{
        padding: 20,
        fontFamily: ss.fontUI,
        color: ss.textPrimary,
        maxWidth: 1200,
        margin: "0 auto",
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          marginBottom: 20,
        }}
      >
        <svg
          fill="none"
          height="20"
          stroke={ss.accentBlue}
          strokeWidth="2"
          viewBox="0 0 24 24"
          width="20"
        >
          <rect height="14" rx="2" width="20" x="2" y="5" />
          <line x1="2" x2="22" y1="10" y2="10" />
          <line x1="8" x2="16" y1="2" y2="2" />
          <line x1="12" x2="12" y1="2" y2="5" />
        </svg>
        <span style={{ fontSize: 15, fontWeight: 600, color: ss.textPrimary }}>
          Installed Software
        </span>
      </div>

      {/* Stats bar */}
      <div
        style={{
          display: "flex",
          gap: 12,
          marginBottom: 12,
          flexWrap: "wrap",
        }}
      >
        <StatBox
          color={ss.textPrimary}
          label="Applications"
          value={stats.total}
        />
        <StatBox
          color={ss.textPrimary}
          label="Total Size"
          value={`${(stats.totalSizeMB / 1024).toFixed(1)} GB`}
        />
        <StatBox
          color={ss.badgeInfo}
          label="Publishers"
          value={stats.uniquePublishers}
        />
      </div>

      {/* Search + filter bar */}
      <div
        style={{
          display: "flex",
          gap: 8,
          marginBottom: 12,
          alignItems: "center",
          flexWrap: "wrap",
        }}
      >
        <div style={{ flex: 1, minWidth: 180 }}>
          <input
            maxLength={200}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, publisher, or version..."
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
            value={search}
          />
        </div>
        <select
          onChange={(e) => setPublisherFilter(e.target.value)}
          style={{
            padding: "5px 8px",
            fontSize: 11,
            fontFamily: ss.fontUI,
            background: ss.bgSurface,
            border: `1px solid ${ss.border}`,
            borderRadius: 5,
            color: ss.textPrimary,
            outline: "none",
          }}
          value={publisherFilter}
        >
          {publishers.map((p) => (
            <option key={p} value={p}>
              {p === "All" ? "All Publishers" : p}
            </option>
          ))}
        </select>
        <button
          onClick={loadSoftware}
          style={{
            padding: "5px 10px",
            fontSize: 10,
            fontFamily: ss.fontUI,
            background: ss.bgRaised,
            border: `1px solid ${ss.border}`,
            borderRadius: 5,
            color: ss.textSecondary,
            cursor: "pointer",
          }}
        >
          Refresh
        </button>
        <button
          onClick={() =>
            exportToCsv(
              filteredSoftware.map((s) => ({
                Name: s.name,
                Publisher: s.publisher || "",
                Version: s.version || "",
                "Install Date": s.install_date || "",
                "Size (MB)": s.size_mb || 0,
              })),
              "installed-software.csv"
            )
          }
          style={{
            padding: "5px 10px",
            fontSize: 10,
            fontFamily: ss.fontUI,
            background: ss.bgRaised,
            border: `1px solid ${ss.border}`,
            borderRadius: 5,
            color: ss.textSecondary,
            cursor: "pointer",
          }}
          title="Export as CSV"
        >
          Export CSV
        </button>
      </div>

      {/* Error state */}
      {error && (
        <div
          style={{
            padding: "10px 14px",
            background: ss.badgeErrBg,
            border: `1px solid ${ss.badgeErr}`,
            borderRadius: 6,
            fontSize: 11,
            color: ss.badgeErr,
            fontFamily: ss.fontMono,
            marginBottom: 12,
          }}
        >
          {error}
        </div>
      )}

      {/* Loading state */}
      {loading && (
        <div style={{ marginTop: 12 }}>
          <TableSkeleton columns={5} rows={8} />
        </div>
      )}

      {/* Empty state */}
      {!(loading || error) && filteredSoftware.length === 0 && (
        <Card>
          <div
            style={{
              fontSize: 11,
              color: ss.textMuted,
              textAlign: "center",
              padding: "20px 0",
            }}
          >
            {software.length === 0
              ? "No installed software found."
              : "No applications match the current filter or search."}
          </div>
        </Card>
      )}

      {/* Software table */}
      {!loading && filteredSoftware.length > 0 && (
        <Card style={{ padding: 0, overflow: "hidden" }}>
          <table
            style={{ width: "100%", borderCollapse: "collapse", fontSize: 11 }}
          >
            <thead>
              <tr
                style={{
                  background: ss.bgActive,
                  fontSize: 10,
                  color: ss.textMuted,
                }}
              >
                <th
                  onClick={() => toggleSort("name")}
                  style={{
                    padding: "8px 12px",
                    textAlign: "left",
                    fontWeight: 600,
                    cursor: "pointer",
                    userSelect: "none",
                  }}
                >
                  Name{" "}
                  {sortBy === "name" ? (sortDir === "asc" ? "▲" : "▼") : ""}
                </th>
                <th
                  style={{
                    padding: "8px 12px",
                    textAlign: "left",
                    fontWeight: 600,
                  }}
                >
                  Publisher
                </th>
                <th
                  style={{
                    padding: "8px 12px",
                    textAlign: "left",
                    fontWeight: 600,
                  }}
                >
                  Version
                </th>
                <th
                  onClick={() => toggleSort("date")}
                  style={{
                    padding: "8px 12px",
                    textAlign: "right",
                    fontWeight: 600,
                    cursor: "pointer",
                    userSelect: "none",
                  }}
                >
                  Install Date{" "}
                  {sortBy === "date" ? (sortDir === "asc" ? "▲" : "▼") : ""}
                </th>
                <th
                  onClick={() => toggleSort("size")}
                  style={{
                    padding: "8px 12px",
                    textAlign: "right",
                    fontWeight: 600,
                    cursor: "pointer",
                    userSelect: "none",
                  }}
                >
                  Size{" "}
                  {sortBy === "size" ? (sortDir === "asc" ? "▲" : "▼") : ""}
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredSoftware.map((app, i) => (
                <tr
                  key={i}
                  style={{
                    borderTop: `1px solid ${ss.border}`,
                    background: i % 2 === 0 ? "transparent" : ss.bgRaised,
                  }}
                >
                  <td
                    style={{
                      padding: "6px 12px",
                      fontFamily: ss.fontMono,
                      color: ss.textPrimary,
                      fontWeight: 500,
                    }}
                  >
                    {app.name}
                  </td>
                  <td style={{ padding: "6px 12px", color: ss.textSecondary }}>
                    {app.publisher || "—"}
                  </td>
                  <td
                    style={{
                      padding: "6px 12px",
                      color: ss.textSecondary,
                      fontFamily: ss.fontMono,
                    }}
                  >
                    {app.version || "—"}
                  </td>
                  <td
                    style={{
                      padding: "6px 12px",
                      textAlign: "right",
                      color: ss.textSecondary,
                      fontFamily: ss.fontMono,
                    }}
                  >
                    {app.install_date
                      ? new Date(app.install_date).toLocaleDateString()
                      : "—"}
                  </td>
                  <td
                    style={{
                      padding: "6px 12px",
                      textAlign: "right",
                      fontFamily: ss.fontMono,
                      color: ss.textSecondary,
                    }}
                  >
                    {app.size_mb ? `${app.size_mb.toFixed(0)} MB` : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
