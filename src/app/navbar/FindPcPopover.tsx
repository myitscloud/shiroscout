import { useEffect, useRef, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { ss } from "@/features/shell/theme";
import { runPs } from "@/lib/tauri-commands";

// ─── FindPcPopover Component ──────────────────────────────────
interface FindPcPopoverProps {
  envType: string;
  onClose: () => void;
  onSelect: (name: string) => void;
}

export function FindPcPopover({
  onClose,
  onSelect,
  envType,
}: FindPcPopoverProps) {
  const { addLog } = useEnvironment();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isDomain = envType === "domain" || envType === "azure";

  useEffect(() => {
    inputRef.current?.focus();
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [onClose]);

  async function search(q: string) {
    const clean = q.replace(/'/g, "").replace(/"/g, "").trim();
    if (!clean) {
      setResults([]);
      setSearched(false);
      return;
    }
    setLoading(true);
    setSearched(true);
    try {
      const ps = isDomain
        ? `try { $r = Get-ADComputer -Filter "Name -like '${clean}*'" -Properties Name | Select-Object -First 12 -ExpandProperty Name; if ($r) { $r | ConvertTo-Json -Compress } else { '[]' } } catch { '[]' }`
        : `$r=@()
           try { nbtstat -c 2>$null | Where-Object { $_ -match '<00>' } | ForEach-Object { if ($_ -match '^s+(S+)s+<00>') { if ($Matches[1] -like '*${clean}*') { $r += $Matches[1] } } } } catch {}
           try { arp -a 2>$null | Where-Object { $_ -match '^s+d' } | ForEach-Object { $ip=($_ -split 's+' | Where-Object { $_ })[0]; if ($ip -like '*${clean}*') { $r += $ip } } } catch {}
           ($r | Select-Object -Unique -First 15) | ConvertTo-Json -Compress`;

      addLog(
        "log-info",
        `[FIND] Searching for "${clean}" via ${isDomain ? "AD" : "local network"}…`
      );
      const res = await runPs(ps);
      const raw = res.stdout?.trim();
      if (!raw || raw === "null") {
        setResults([]);
        addLog("log-warn", `[FIND] No results for "${clean}"`);
        return;
      }
      const parsed = JSON.parse(raw);
      setResults(
        Array.isArray(parsed)
          ? parsed
          : typeof parsed === "string"
            ? [parsed]
            : []
      );
      addLog(
        "log-ok",
        `[FIND] ${(Array.isArray(parsed) ? parsed : [parsed]).length} result(s) for "${clean}"`
      );
    } catch {
      addLog("log-err", `[FIND] Search failed for "${clean}"`);
      setResults([]);
    } finally {
      setLoading(false);
    }
  }

  function handleChange(val: string) {
    setQuery(val);
    if (timer.current) {
      clearTimeout(timer.current);
    }
    if (val.length >= 2) {
      timer.current = setTimeout(() => search(val), 350);
    } else {
      setResults([]);
      setSearched(false);
    }
  }

  return (
    <div
      ref={ref}
      style={{
        position: "absolute",
        top: "calc(100% + 8px)",
        left: 0,
        background: ss.bgSurface,
        border: `1px solid ${ss.border}`,
        borderRadius: 8,
        padding: "12px 14px",
        width: 280,
        zIndex: 9999,
        boxShadow: "0 8px 24px rgba(0,0,0,.5)",
        fontFamily: ss.fontUI,
      }}
    >
      {/* Header */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 10,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
          <svg
            fill="none"
            height="13"
            role="img"
            stroke={ss.accentBlue}
            strokeWidth="2.5"
            viewBox="0 0 24 24"
            width="13"
          >
            <title>Search</title>
            <circle cx="11" cy="11" r="8" />
            <line x1="21" x2="16.65" y1="21" y2="16.65" />
          </svg>
          <span
            style={{ fontSize: 12, fontWeight: 600, color: ss.textPrimary }}
          >
            Find PC
          </span>
          <span
            style={{
              fontSize: 9,
              padding: "1px 5px",
              borderRadius: 10,
              fontWeight: 600,
              fontFamily: ss.fontMono,
              background: isDomain ? ss.badgeOkBg : ss.badgeWarnBg,
              color: isDomain ? ss.badgeOk : ss.badgeWarn,
            }}
          >
            {isDomain ? "AD SEARCH" : "LOCAL NET"}
          </span>
        </div>
        <button
          onClick={onClose}
          style={{
            background: "none",
            border: "none",
            color: ss.textMuted,
            cursor: "pointer",
            fontSize: 16,
          }}
        >
          ×
        </button>
      </div>

      {/* Search input */}
      <input
        onChange={(e) => handleChange(e.target.value)}
        placeholder={
          isDomain ? "Type PC name to search AD…" : "Type hostname or IP…"
        }
        ref={inputRef}
        style={{
          width: "100%",
          boxSizing: "border-box",
          background: ss.bgRaised,
          border: `1px solid ${ss.border}`,
          borderRadius: 5,
          padding: "5px 8px",
          fontFamily: ss.fontMono,
          fontSize: 12,
          color: ss.textPrimary,
          outline: "none",
        }}
        value={query}
      />

      {!isDomain && (
        <div
          style={{
            fontSize: 10,
            color: ss.textMuted,
            marginTop: 6,
            lineHeight: 1.5,
          }}
        >
          Workgroup: searches NetBIOS cache + ARP table. Limited to
          recently-seen devices.
        </div>
      )}

      {/* Results */}
      <div style={{ marginTop: 8 }}>
        {loading && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              color: ss.textMuted,
              fontSize: 11,
              padding: "4px 0",
            }}
          >
            <svg
              fill="none"
              height="11"
              role="img"
              stroke={ss.accentBlue}
              strokeWidth="2"
              style={{ animation: "ss-spin .8s linear infinite" }}
              viewBox="0 0 24 24"
              width="11"
            >
              <title>Loading</title>
              <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
              <polyline points="21 3 21 9 15 9" />
            </svg>
            Searching…
          </div>
        )}
        {!loading && searched && results.length === 0 && (
          <div style={{ fontSize: 11, color: ss.textMuted, padding: "4px 0" }}>
            No results found.
          </div>
        )}
        {!loading &&
          results.map((r) => (
            <div
              key={r}
              onClick={() => {
                onSelect(r);
                onClose();
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect(r);
                  onClose();
                }
              }}
              onMouseEnter={(e) =>
                (e.currentTarget.style.background = ss.bgHover)
              }
              onMouseLeave={(e) =>
                (e.currentTarget.style.background = "transparent")
              }
              role="option"
              style={{
                padding: "5px 8px",
                borderRadius: 4,
                cursor: "pointer",
                fontSize: 12,
                fontFamily: ss.fontMono,
                color: ss.textPrimary,
                transition: "background .1s",
              }}
              tabIndex={0}
            >
              {r}
            </div>
          ))}
        {!(searched || loading) && (
          <div style={{ fontSize: 10, color: ss.textMuted, padding: "4px 0" }}>
            {isDomain
              ? "Type 2+ characters to search Active Directory"
              : "Type 2+ characters to search local network"}
          </div>
        )}
      </div>
    </div>
  );
}
