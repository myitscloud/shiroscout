// src/features/device-manager/device-manager.tsx
//
// Device Manager — Item 4 of Phase 2 roadmap.
// View drives, partitions, SMART data, and BitLocker status.

import { useCallback, useEffect, useMemo, useState } from "react";
import { TableSkeleton } from "@/components/common";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import { exportToCsv } from "@/lib/export-utils";
import {
  type BitlockerVolume,
  type DiskPartition,
  type DriveInfo,
  getBitlockerStatus,
  getDiskPartitions,
  getDrives,
  getSmartData,
} from "@/lib/tauri-commands";
import type { SmartData } from "@/types/tauri-types";

// ─── Types ────────────────────────────────────────────────────

type TabType = "drives" | "partitions" | "smart" | "bitlocker";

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

function HealthBadge({ health }: { health: string }) {
  const isGood = health === "Good" || health === "OK";
  const isWarn = health === "Warning" || health === "Degraded";

  let bg: string;
  let color: string;

  if (isGood) {
    bg = ss.badgeOkBg;
    color = ss.badgeOk;
  } else if (isWarn) {
    bg = ss.badgeWarnBg;
    color = ss.badgeWarn;
  } else {
    bg = ss.badgeErrBg;
    color = ss.badgeErr;
  }

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        padding: "2px 8px",
        borderRadius: 20,
        fontSize: 10,
        fontWeight: 600,
        fontFamily: ss.fontMono,
        background: bg,
        color,
      }}
    >
      <div
        style={{
          width: 5,
          height: 5,
          borderRadius: "50%",
          background: color,
          flexShrink: 0,
        }}
      />
      {health}
    </span>
  );
}

function EncryptionBadge({ pct }: { pct: number }) {
  const isFull = pct >= 99.9;
  const isPartial = pct > 0;
  const bg = isFull ? ss.badgeOkBg : isPartial ? ss.badgeWarnBg : ss.badgeErrBg;
  const color = isFull ? ss.badgeOk : isPartial ? ss.badgeWarn : ss.badgeErr;
  const label = isFull
    ? "Encrypted"
    : isPartial
      ? `${pct.toFixed(0)}%`
      : "None";

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        padding: "2px 8px",
        borderRadius: 20,
        fontSize: 10,
        fontWeight: 600,
        fontFamily: ss.fontMono,
        background: bg,
        color,
      }}
    >
      <div
        style={{
          width: 5,
          height: 5,
          borderRadius: "50%",
          background: color,
          flexShrink: 0,
        }}
      />
      {label}
    </span>
  );
}

// ─── Main Component ───────────────────────────────────────────

export default function DeviceManagerPage() {
  const { addLog } = useEnvironment();

  const [tab, setTab] = useState<TabType>("drives");
  const [drives, setDrives] = useState<DriveInfo[]>([]);
  const [partitions, setPartitions] = useState<DiskPartition[]>([]);
  const [smartData, setSmartData] = useState<SmartData | null>(null);
  const [bitlocker, setBitlocker] = useState<BitlockerVolume[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [d, p, s, b] = await Promise.all([
        getDrives(),
        getDiskPartitions(),
        getSmartData(),
        getBitlockerStatus(),
      ]);
      setDrives(d);
      setPartitions(p);
      setSmartData(s as unknown as SmartData);
      setBitlocker(b);
      addLog(
        "log-info",
        `Device Manager loaded: ${d.length} drives, ${p.length} partitions, ${b.length} BitLocker volumes`
      );
    } catch (err) {
      const msg = String(err);
      setError(msg);
      addLog("log-err", `Device Manager failed: ${msg}`);
    } finally {
      setLoading(false);
    }
  }, [addLog]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // ── Stats ──────────────────────────────────────────────────

  const stats = useMemo(() => {
    const totalGB = drives.reduce((s, d) => s + d.totalGB, 0);
    const usedGB = drives.reduce((s, d) => s + d.usedGB, 0);
    const healthy = drives.filter(
      (d) => d.health === "Good" || d.health === "OK"
    ).length;
    const encrypted = bitlocker.filter(
      (b) => b.EncryptionPercentage >= 99.9
    ).length;
    return { totalGB, usedGB, healthy, encrypted, total: drives.length };
  }, [drives, bitlocker]);

  // ── Tabs ───────────────────────────────────────────────────

  const tabs: { key: TabType; label: string }[] = [
    { key: "drives", label: "Drives" },
    { key: "partitions", label: "Partitions" },
    { key: "smart", label: "SMART" },
    { key: "bitlocker", label: "BitLocker" },
  ];

  // ── Search filtering ──────────────────────────────────────

  const filteredDrives = useMemo(() => {
    const q = search.toLowerCase();
    return q
      ? drives.filter(
          (d) =>
            d.letter.toLowerCase().includes(q) ||
            d.label.toLowerCase().includes(q) ||
            d.type.toLowerCase().includes(q) ||
            d.filesystem.toLowerCase().includes(q) ||
            d.health.toLowerCase().includes(q)
        )
      : drives;
  }, [drives, search]);

  const filteredPartitions = useMemo(() => {
    const q = search.toLowerCase();
    return q
      ? partitions.filter(
          (p) =>
            (p.DriveLetter || "").toLowerCase().includes(q) ||
            p.Type.toLowerCase().includes(q)
        )
      : partitions;
  }, [partitions, search]);

  const filteredBitlocker = useMemo(() => {
    const q = search.toLowerCase();
    return q
      ? bitlocker.filter(
          (v) =>
            v.MountPoint.toLowerCase().includes(q) ||
            (v.EncryptionMethod || "").toLowerCase().includes(q)
        )
      : bitlocker;
  }, [bitlocker, search]);

  // ── Export ─────────────────────────────────────────────────

  const handleExport = useCallback(() => {
    switch (tab) {
      case "drives":
        exportToCsv(
          drives.map((d) => ({
            Letter: d.letter,
            Label: d.label,
            Type: d.type,
            "Total (GB)": d.totalGB.toFixed(1),
            "Used (GB)": d.usedGB.toFixed(1),
            Filesystem: d.filesystem,
            Health: d.health,
          })),
          "drives.csv"
        );
        break;
      case "partitions":
        exportToCsv(
          partitions.map((p) => ({
            Drive: p.DriveLetter || "(no letter)",
            Type: p.Type,
            "Size (GB)": p.SizeGB.toFixed(1),
            Boot: p.IsBoot ? "Yes" : "No",
            System: p.IsSystem ? "Yes" : "No",
            Hidden: p.IsHidden ? "Yes" : "No",
          })),
          "partitions.csv"
        );
        break;
      case "smart":
        exportToCsv(
          Object.entries(smartData ?? {}).map(([key, val]) => ({
            Attribute: key,
            Value: String(val),
          })),
          "smart-data.csv"
        );
        break;
      case "bitlocker":
        exportToCsv(
          bitlocker.map((v) => ({
            "Mount Point": v.MountPoint,
            "Encryption (%)": v.EncryptionPercentage.toFixed(1),
            "Encryption Method": v.EncryptionMethod || "Unknown",
            "Protection Status": v.ProtectionStatus === 1 ? "On" : "Off",
          })),
          "bitlocker.csv"
        );
        break;
    }
  }, [tab, drives, partitions, smartData, bitlocker]);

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
          Device Manager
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
        <StatBox color={ss.textPrimary} label="Drives" value={stats.total} />
        <StatBox
          color={ss.textPrimary}
          label="Total Capacity"
          value={`${stats.totalGB.toFixed(0)} GB`}
        />
        <StatBox
          color={ss.badgeWarn}
          label="Used"
          value={`${stats.usedGB.toFixed(0)} GB`}
        />
        <StatBox color={ss.badgeOk} label="Healthy" value={stats.healthy} />
        <StatBox
          color={ss.badgeInfo}
          label="Encrypted"
          value={stats.encrypted}
        />
      </div>

      {/* Tab bar */}
      <div
        style={{
          display: "flex",
          gap: 4,
          marginBottom: 12,
          borderBottom: `1px solid ${ss.border}`,
          paddingBottom: 0,
        }}
      >
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            style={{
              padding: "6px 14px",
              fontSize: 11,
              fontFamily: ss.fontUI,
              fontWeight: tab === t.key ? 600 : 400,
              background: "transparent",
              border: "none",
              borderBottom:
                tab === t.key
                  ? `2px solid ${ss.accentBlue}`
                  : "2px solid transparent",
              color: tab === t.key ? ss.accentBlue : ss.textSecondary,
              cursor: "pointer",
              transition: "all .12s",
              marginBottom: -1,
            }}
          >
            {t.label}
          </button>
        ))}
        <div style={{ flex: 1 }} />
        <button
          onClick={handleExport}
          style={{
            padding: "4px 10px",
            fontSize: 10,
            fontFamily: ss.fontUI,
            background: ss.bgRaised,
            border: `1px solid ${ss.border}`,
            borderRadius: 5,
            color: ss.textSecondary,
            cursor: "pointer",
            marginBottom: 4,
            marginRight: 4,
          }}
        >
          Export CSV
        </button>
        <button
          onClick={loadAll}
          style={{
            padding: "4px 10px",
            fontSize: 10,
            fontFamily: ss.fontUI,
            background: ss.bgRaised,
            border: `1px solid ${ss.border}`,
            borderRadius: 5,
            color: ss.textSecondary,
            cursor: "pointer",
            marginBottom: 4,
          }}
        >
          Refresh
        </button>
      </div>

      {/* Search */}
      <div style={{ position: "relative", marginBottom: 12, maxWidth: 320 }}>
        <svg
          fill="none"
          height="12"
          stroke={ss.textMuted}
          strokeWidth="2"
          style={{
            position: "absolute",
            left: 8,
            top: "50%",
            transform: "translateY(-50%)",
            pointerEvents: "none",
          }}
          viewBox="0 0 24 24"
          width="12"
        >
          <circle cx="11" cy="11" r="8" />
          <line x1="21" x2="16.65" y1="21" y2="16.65" />
        </svg>
        <input
          onChange={(e) => setSearch(e.target.value)}
          placeholder={`Search ${tab}…`}
          style={{
            width: "100%",
            padding: "6px 10px 6px 26px",
            fontSize: 11,
            fontFamily: ss.fontUI,
            background: ss.bgSurface,
            border: `1px solid ${ss.border}`,
            borderRadius: 5,
            color: ss.textPrimary,
            outline: "none",
            boxSizing: "border-box",
          }}
          value={search}
        />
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
        <div style={{ padding: "20px 0" }}>
          <TableSkeleton columns={5} rows={6} />
        </div>
      )}

      {/* ── Drives Tab ──────────────────────────────────────── */}
      {!loading && tab === "drives" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {filteredDrives.length === 0 ? (
            <Card>
              <div
                style={{
                  fontSize: 11,
                  color: ss.textMuted,
                  textAlign: "center",
                  padding: "20px 0",
                }}
              >
                {search ? "No drives match your search." : "No drives found."}
              </div>
            </Card>
          ) : (
            filteredDrives.map((drive, i) => {
              const usedPct =
                drive.totalGB > 0 ? (drive.usedGB / drive.totalGB) * 100 : 0;
              const barColor =
                usedPct > 90
                  ? ss.badgeErr
                  : usedPct > 75
                    ? ss.badgeWarn
                    : ss.badgeOk;

              return (
                <Card key={i} style={{ padding: 12 }}>
                  <div
                    style={{ display: "flex", alignItems: "center", gap: 12 }}
                  >
                    {/* Drive letter */}
                    <div
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: 6,
                        background: ss.bgActive,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: 14,
                        fontWeight: 700,
                        fontFamily: ss.fontMono,
                        color: ss.accentBlue,
                        flexShrink: 0,
                      }}
                    >
                      {drive.letter}
                    </div>

                    {/* Details */}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                          marginBottom: 4,
                        }}
                      >
                        <span
                          style={{
                            fontSize: 12,
                            fontWeight: 600,
                            color: ss.textPrimary,
                            fontFamily: ss.fontMono,
                          }}
                        >
                          {drive.label || drive.letter}
                        </span>
                        <HealthBadge health={drive.health} />
                      </div>
                      <div
                        style={{
                          fontSize: 10,
                          color: ss.textMuted,
                          marginBottom: 6,
                        }}
                      >
                        {drive.type} &middot; {drive.filesystem} &middot;{" "}
                        {drive.totalGB.toFixed(1)} GB total
                      </div>

                      {/* Usage bar */}
                      <div
                        style={{
                          height: 6,
                          background: ss.bgActive,
                          borderRadius: 3,
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            height: "100%",
                            width: `${Math.min(usedPct, 100)}%`,
                            background: barColor,
                            borderRadius: 3,
                            transition: "width .3s",
                          }}
                        />
                      </div>
                      <div
                        style={{
                          fontSize: 9,
                          color: ss.textMuted,
                          marginTop: 2,
                        }}
                      >
                        {drive.usedGB.toFixed(1)} GB used ({usedPct.toFixed(0)}
                        %)
                      </div>
                    </div>
                  </div>
                </Card>
              );
            })
          )}
        </div>
      )}

      {/* ── Partitions Tab ──────────────────────────────────── */}
      {!loading && tab === "partitions" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {filteredPartitions.length === 0 ? (
            <Card>
              <div
                style={{
                  fontSize: 11,
                  color: ss.textMuted,
                  textAlign: "center",
                  padding: "20px 0",
                }}
              >
                {search
                  ? "No partitions match your search."
                  : "No partition data available."}
              </div>
            </Card>
          ) : (
            <Card style={{ padding: 0, overflow: "hidden" }}>
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  fontSize: 11,
                }}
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
                      style={{
                        padding: "8px 12px",
                        textAlign: "left",
                        fontWeight: 600,
                      }}
                    >
                      Drive
                    </th>
                    <th
                      style={{
                        padding: "8px 12px",
                        textAlign: "left",
                        fontWeight: 600,
                      }}
                    >
                      Type
                    </th>
                    <th
                      style={{
                        padding: "8px 12px",
                        textAlign: "right",
                        fontWeight: 600,
                      }}
                    >
                      Size (GB)
                    </th>
                    <th
                      style={{
                        padding: "8px 12px",
                        textAlign: "center",
                        fontWeight: 600,
                      }}
                    >
                      Boot
                    </th>
                    <th
                      style={{
                        padding: "8px 12px",
                        textAlign: "center",
                        fontWeight: 600,
                      }}
                    >
                      System
                    </th>
                    <th
                      style={{
                        padding: "8px 12px",
                        textAlign: "center",
                        fontWeight: 600,
                      }}
                    >
                      Hidden
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPartitions.map((p, i) => (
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
                        }}
                      >
                        {p.DriveLetter || "(no letter)"}
                      </td>
                      <td
                        style={{ padding: "6px 12px", color: ss.textSecondary }}
                      >
                        {p.Type}
                      </td>
                      <td
                        style={{
                          padding: "6px 12px",
                          textAlign: "right",
                          fontFamily: ss.fontMono,
                          color: ss.textPrimary,
                        }}
                      >
                        {p.SizeGB.toFixed(1)}
                      </td>
                      <td style={{ padding: "6px 12px", textAlign: "center" }}>
                        {p.IsBoot ? (
                          <span style={{ color: ss.badgeOk }}>Yes</span>
                        ) : (
                          <span style={{ color: ss.textMuted }}>No</span>
                        )}
                      </td>
                      <td style={{ padding: "6px 12px", textAlign: "center" }}>
                        {p.IsSystem ? (
                          <span style={{ color: ss.badgeInfo }}>Yes</span>
                        ) : (
                          <span style={{ color: ss.textMuted }}>No</span>
                        )}
                      </td>
                      <td style={{ padding: "6px 12px", textAlign: "center" }}>
                        {p.IsHidden ? (
                          <span style={{ color: ss.badgeWarn }}>Yes</span>
                        ) : (
                          <span style={{ color: ss.textMuted }}>No</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      )}

      {/* ── SMART Tab ────────────────────────────────────────── */}
      {!loading && tab === "smart" && (
        <div>
          {Object.keys(smartData ?? {}).length === 0 ? (
            <Card>
              <div
                style={{
                  fontSize: 11,
                  color: ss.textMuted,
                  textAlign: "center",
                  padding: "20px 0",
                }}
              >
                No SMART data available. This may require administrative
                privileges or a compatible drive.
              </div>
            </Card>
          ) : (
            <Card style={{ padding: 0, overflow: "hidden" }}>
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  fontSize: 11,
                }}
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
                      style={{
                        padding: "8px 12px",
                        textAlign: "left",
                        fontWeight: 600,
                      }}
                    >
                      Attribute
                    </th>
                    <th
                      style={{
                        padding: "8px 12px",
                        textAlign: "left",
                        fontWeight: 600,
                      }}
                    >
                      Value
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(smartData ?? {}).map(([key, val], i) => (
                    <tr
                      key={key}
                      style={{
                        borderTop: `1px solid ${ss.border}`,
                        background: i % 2 === 0 ? "transparent" : ss.bgRaised,
                      }}
                    >
                      <td
                        style={{
                          padding: "6px 12px",
                          fontFamily: ss.fontMono,
                          color: ss.textSecondary,
                        }}
                      >
                        {key}
                      </td>
                      <td
                        style={{
                          padding: "6px 12px",
                          fontFamily: ss.fontMono,
                          color: ss.textPrimary,
                        }}
                      >
                        {String(val)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      )}

      {/* ── BitLocker Tab ────────────────────────────────────── */}
      {!loading && tab === "bitlocker" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {filteredBitlocker.length === 0 ? (
            <Card>
              <div
                style={{
                  fontSize: 11,
                  color: ss.textMuted,
                  textAlign: "center",
                  padding: "20px 0",
                }}
              >
                {search
                  ? "No BitLocker volumes match your search."
                  : "No BitLocker volumes found. BitLocker may not be enabled on this system."}
              </div>
            </Card>
          ) : (
            filteredBitlocker.map((vol, i) => (
              <Card key={i} style={{ padding: 12 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <div
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 6,
                      background: ss.bgActive,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 14,
                      fontWeight: 700,
                      fontFamily: ss.fontMono,
                      color:
                        vol.EncryptionPercentage >= 99.9
                          ? ss.badgeOk
                          : ss.badgeWarn,
                      flexShrink: 0,
                    }}
                  >
                    {vol.MountPoint.replace(":", "")}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                        marginBottom: 2,
                      }}
                    >
                      <span
                        style={{
                          fontSize: 12,
                          fontWeight: 600,
                          color: ss.textPrimary,
                          fontFamily: ss.fontMono,
                        }}
                      >
                        {vol.MountPoint}
                      </span>
                      <EncryptionBadge pct={vol.EncryptionPercentage} />
                    </div>
                    <div style={{ fontSize: 10, color: ss.textMuted }}>
                      {vol.EncryptionMethod || "Unknown method"} &middot;
                      Protection: {vol.ProtectionStatus === 1 ? "On" : "Off"}
                    </div>
                    {vol.EncryptionPercentage < 99.9 && (
                      <div
                        style={{
                          height: 4,
                          background: ss.bgActive,
                          borderRadius: 2,
                          overflow: "hidden",
                          marginTop: 6,
                        }}
                      >
                        <div
                          style={{
                            height: "100%",
                            width: `${vol.EncryptionPercentage}%`,
                            background: ss.badgeWarn,
                            borderRadius: 2,
                          }}
                        />
                      </div>
                    )}
                  </div>
                </div>
              </Card>
            ))
          )}
        </div>
      )}
    </div>
  );
}
