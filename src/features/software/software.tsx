import { useMemo, useState } from "react";
import { save } from "@tauri-apps/plugin-dialog";
import { ss } from "@/features/shell/theme";
import { useAppData } from "@/features/app-data/app-data-context";
import type { InstalledSoftware } from "@/lib/tauri-commands";
import { writeExportFile, writeExportFileBase64 } from "@/lib/tauri-commands";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

type SortKey = "name" | "publisher";
type SortDir = "asc" | "desc";

const COLUMNS = ["Name", "Version", "Publisher", "Arch"] as const;

function rowData(a: InstalledSoftware): string[] {
  return [a.name, a.version ?? "—", a.publisher ?? "—", a.is64bit ? "x64" : "x86"];
}

export default function Software() {
  const { softwareList, softwareLoading, refreshSoftware } = useAppData();
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [exportOpen, setExportOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(null), 2000);
  }

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    const list = softwareList.filter(
      (s) =>
        !q ||
        s.name.toLowerCase().includes(q) ||
        (s.publisher ?? "").toLowerCase().includes(q) ||
        (s.version ?? "").toLowerCase().includes(q)
    );
    list.sort((a, b) => {
      const lookup = (s: InstalledSoftware, k: SortKey): string => {
        switch (k) {
          case "name":
            return s.name;
          case "publisher":
            return s.publisher ?? "";
        }
      };
      const c = lookup(a, sortKey).localeCompare(lookup(b, sortKey));
      return sortDir === "asc" ? c : -c;
    });
    return list;
  }, [search, sortKey, sortDir, softwareList]);

  function toggleSort(key: SortKey) {
    setSortKey(sortKey === key ? sortKey : key);
    setSortDir(sortKey === key ? ((d) => (d === "asc" ? "desc" : "asc"))(sortDir) : "asc");
  }

  // ── Export helpers ──────────────────────────────────────

  function makeTsv(): string {
    const header = COLUMNS.join("\t");
    const rows = filtered.map((a) => rowData(a).join("\t"));
    return [header, ...rows].join("\n");
  }

  function copyTsv() {
    navigator.clipboard.writeText(makeTsv()).then(
      () => showToast(`${filtered.length} apps copied to clipboard`),
    );
  }

  async function saveTextFile(
    defaultName: string,
    ext: string,
    content: string
  ) {
    const path = await save({
      defaultPath: defaultName,
      filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
    });
    if (!path) return;
    await writeExportFile(content, path);
  }

  async function downloadCsv() {
    const header = COLUMNS.join(",");
    const rows = filtered.map((a) =>
      rowData(a)
        .map((v) => `"${v.replace(/"/g, '""')}"`)
        .join(",")
    );
    await saveTextFile("shiroscout-software.csv", "csv", [header, ...rows].join("\n"));
  }

  async function downloadJson() {
    const data = filtered.map((a) => ({
      name: a.name,
      version: a.version ?? "—",
      publisher: a.publisher ?? "—",
      is64bit: a.is64bit,
      uninstall_string: a.uninstall_string,
    }));
    await saveTextFile("shiroscout-software.json", "json", JSON.stringify(data, null, 2));
  }

  async function downloadPdf() {
    const doc = new jsPDF({ orientation: "landscape" });
    const now = new Date().toISOString().replace("T", " ").slice(0, 19);
    doc.setFontSize(14);
    doc.text("ShiroScout \u2014 Installed Software", 14, 18);
    doc.setFontSize(9);
    doc.setTextColor(0);
    doc.text(`Exported: ${now}  \u2022  ${filtered.length} applications`, 14, 25);

    autoTable(doc, {
      startY: 30,
      head: [COLUMNS as unknown as string[]],
      body: filtered.map((a) => rowData(a)),
      styles: { fontSize: 8, cellPadding: 2, textColor: [0, 0, 0] },
      headStyles: { fillColor: [240, 240, 240], textColor: [0, 0, 0] },
      alternateRowStyles: { fillColor: [245, 245, 245] },
      margin: { top: 30 },
    });

    const dataUri = doc.output("datauristring");
    const base64 = dataUri.split(",")[1];
    const path = await save({
      defaultPath: "shiroscout-software.pdf",
      filters: [{ name: "PDF", extensions: ["pdf"] }],
    });
    if (!path) return;
    await writeExportFileBase64(base64, path);
  }

  // ── Render helpers ──────────────────────────────────────

  function TypeBadge({ is64bit }: { is64bit: boolean }) {
    const type = is64bit ? "x64" : "x86";
    const color = is64bit ? ss.accentBlue : ss.badgePurple;
    return (
      <span
        style={{
          fontSize: 9,
          padding: "1px 5px",
          borderRadius: 8,
          fontFamily: ss.fontMono,
          fontWeight: 600,
          background: ss.bgRaised,
          color,
          border: `1px solid ${ss.border}`,
        }}
      >
        {type}
      </span>
    );
  }

  function SortHeader({ label, k, width }: { label: string; k: SortKey; width?: number }) {
    const active = sortKey === k;
    return (
      <th
        onClick={() => toggleSort(k)}
        style={{
          padding: "7px 10px",
          textAlign: "left",
          fontSize: 10,
          fontWeight: 600,
          color: active ? ss.accentBlue : ss.textMuted,
          textTransform: "uppercase",
          letterSpacing: ".06em",
          borderBottom: `1px solid ${ss.border}`,
          cursor: "pointer",
          userSelect: "none",
          background: ss.bgRaised,
          whiteSpace: "nowrap",
          width,
        }}
      >
        {label} {active ? (sortDir === "asc" ? "\u2191" : "\u2193") : ""}
      </th>
    );
  }

  // ── UI ──────────────────────────────────────────────────

  return (
    <div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>
      <style>{"@keyframes ss-spin { to { transform: rotate(360deg) } }"}</style>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 15, fontWeight: 600 }}>
            <svg fill="none" height="18" stroke={ss.accentBlue} strokeWidth="2" viewBox="0 0 24 24" width="18">
              <rect height="7" rx="1" width="7" x="3" y="3" />
              <rect height="7" rx="1" width="7" x="14" y="3" />
              <rect height="7" rx="1" width="7" x="3" y="14" />
              <path d="M17.5 14.5l3 3-3 3M14 17.5h3" />
            </svg>
            Installed Software
          </div>
          <div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
            {softwareLoading
              ? "Loading installed software\u2026"
              : `${filtered.length} applications \u00b7 click column headers to sort`}
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button
            disabled={softwareLoading}
            onClick={() => refreshSoftware()}
            title="Rescan installed software"
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: 32,
              height: 32,
              borderRadius: 6,
              background: ss.bgRaised,
              border: `1px solid ${ss.border}`,
              color: ss.textMuted,
              cursor: softwareLoading ? "wait" : "pointer",
              opacity: softwareLoading ? 0.5 : 1,
            }}
          >
            <svg
              fill="none"
              height="14"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              style={softwareLoading ? { animation: "ss-spin .8s linear infinite" } : undefined}
              viewBox="0 0 24 24"
              width="14"
            >
              <polyline points="23 4 23 10 17 10" />
              <polyline points="1 20 1 14 7 14" />
              <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
            </svg>
          </button>

          <div style={{ position: "relative" }}>
            <button
              onClick={() => setExportOpen((o) => !o)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
                padding: "5px 12px",
                borderRadius: 6,
                background: ss.bgRaised,
                border: `1px solid ${exportOpen ? ss.accentBlue : ss.border}`,
                color: exportOpen ? ss.accentBlue : ss.textSecondary,
                fontSize: 11,
                cursor: "pointer",
                fontFamily: ss.fontUI,
                whiteSpace: "nowrap",
              }}
            >
              <svg fill="none" height="12" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24" width="12">
                <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" x2="12" y1="15" y2="3" />
              </svg>
              Export
            </button>
            {toast && (
              <div
                style={{
                  position: "absolute",
                  top: "100%",
                  right: 0,
                  marginTop: 4,
                  padding: "5px 12px",
                  background: ss.badgeOkBg,
                  border: `1px solid ${ss.badgeOk}`,
                  borderRadius: 6,
                  color: ss.badgeOk,
                  fontSize: 11,
                  fontFamily: ss.fontUI,
                  whiteSpace: "nowrap",
                  zIndex: 30,
                }}
              >
                {toast}
              </div>
            )}
            {!toast && exportOpen && (
              <div
                style={{
                  position: "absolute",
                  top: "100%",
                  right: 0,
                  marginTop: 4,
                  background: ss.bgSurface,
                  border: `1px solid ${ss.border}`,
                  borderRadius: 6,
                  boxShadow: "0 4px 16px rgba(0,0,0,.45)",
                  zIndex: 20,
                  minWidth: 180,
                  padding: "4px 0",
                }}
              >
                {(
                  [
                    { label: "Copy TSV (Excel)", action: copyTsv },
                    { label: "Download CSV", action: downloadCsv },
                    { label: "Download JSON", action: downloadJson },
                    { label: "Download PDF", action: downloadPdf },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.label}
                    onClick={() => {
                      item.action();
                      setExportOpen(false);
                    }}
                    style={{
                      display: "block",
                      width: "100%",
                      textAlign: "left",
                      padding: "6px 14px",
                      background: "none",
                      border: "none",
                      color: ss.textPrimary,
                      fontSize: 11,
                      cursor: "pointer",
                      fontFamily: ss.fontUI,
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.background = ss.bgRaised;
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.background = "none";
                    }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              background: ss.bgRaised,
              border: `1px solid ${ss.border}`,
              borderRadius: 6,
              padding: "0 10px",
              height: 32,
            }}
          >
            <svg fill="none" height="12" stroke={ss.textMuted} strokeWidth="2" viewBox="0 0 24 24" width="12">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" x2="16.65" y1="21" y2="16.65" />
            </svg>
            <input
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, publisher, version\u2026"
              style={{ background: "none", border: "none", outline: "none", fontFamily: ss.fontUI, fontSize: 11, color: ss.textPrimary, width: 200 }}
              value={search}
            />
            {search && (
              <button
                onClick={() => setSearch("")}
                style={{ background: "none", border: "none", color: ss.textMuted, cursor: "pointer", fontSize: 14 }}
              >
                \u00d7
              </button>
            )}
          </div>
        </div>
      </div>

      <div style={{ background: ss.bgSurface, border: `1px solid ${ss.border}`, borderRadius: 8, overflow: "hidden" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr>
              <SortHeader k="name" label="Name" />
              <th style={{ padding: "7px 10px", textAlign: "left", fontSize: 10, fontWeight: 600, color: ss.textMuted, textTransform: "uppercase", letterSpacing: ".06em", borderBottom: `1px solid ${ss.border}`, background: ss.bgRaised }}>
                Version
              </th>
              <SortHeader k="publisher" label="Publisher" />
              <th style={{ padding: "7px 10px", textAlign: "left", fontSize: 10, fontWeight: 600, color: ss.textMuted, textTransform: "uppercase", letterSpacing: ".06em", borderBottom: `1px solid ${ss.border}`, background: ss.bgRaised }}>
                Arch
              </th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((app) => (
              <tr key={app.name + (app.version ?? "") + (app.publisher ?? "")}>
                <td style={{ padding: "6px 10px", borderBottom: `1px solid ${ss.borderSubtle}` }}>
                  <div style={{ fontSize: 12, color: ss.textPrimary, fontWeight: 500 }}>{app.name}</div>
                </td>
                <td style={{ padding: "6px 10px", borderBottom: `1px solid ${ss.borderSubtle}` }}>
                  <span style={{ fontFamily: ss.fontMono, fontSize: 11, color: ss.textSecondary }}>
                    {app.version ?? "\u2014"}
                  </span>
                </td>
                <td style={{ padding: "6px 10px", borderBottom: `1px solid ${ss.borderSubtle}` }}>
                  <span style={{ fontSize: 11, color: ss.textSecondary }}>{app.publisher ?? "\u2014"}</span>
                </td>
                <td style={{ padding: "6px 10px", borderBottom: `1px solid ${ss.borderSubtle}` }}>
                  <TypeBadge is64bit={app.is64bit} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}