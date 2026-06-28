// src/features/shell/ThemeStudio.tsx
//
// Theme Studio — visual theme customization tool for ShiroScout.
// Color changes apply IMMEDIATELY as CSS custom properties (no "Apply" needed).
// Solid hex colors use <input type="color">; alpha/glow colors use text input.
// Import/export saves/loads theme configuration as JSON.

import { useCallback, useRef, useState } from "react";
import {
  type ThemePresetName,
  useThemeContext,
} from "@/features/shell/ThemeProvider";
import { type ThemeTokens, useSs } from "@/features/shell/theme";

// ─── Preset display metadata ────────────────────────────────────
interface PresetMeta {
  colors: string[];
  label: string;
  name: ThemePresetName;
}

const PRESET_META: PresetMeta[] = [
  {
    name: "shiroscout-dark",
    label: "ShiroScout Dark",
    colors: ["#0d1117", "#161b22", "#1c2128", "#58a6ff"],
  },
  {
    name: "shiroscout-light",
    label: "ShiroScout Light",
    colors: ["#ffffff", "#f6f8fa", "#d0d7de", "#0969da"],
  },
  {
    name: "github-dark",
    label: "GitHub Dark",
    colors: ["#010409", "#0d1117", "#151b23", "#4493f8"],
  },
  {
    name: "nord",
    label: "Nord",
    colors: ["#2e3440", "#3b4252", "#4c566a", "#88c0d0"],
  },
  {
    name: "dracula",
    label: "Dracula",
    colors: ["#282a36", "#343746", "#44475a", "#bd93f9"],
  },
  {
    name: "solarized-dark",
    label: "Solarized Dark",
    colors: ["#002b36", "#073642", "#0a4b56", "#268bd2"],
  },
  {
    name: "tokyo-night",
    label: "Tokyo Night",
    colors: ["#1a1b26", "#24283b", "#2f3347", "#7aa2f7"],
  },
  {
    name: "horizon",
    label: "Shiro Horizon",
    colors: ["#1a1a2e", "#232544", "#659900", "#990066"],
  },
];

// ─── Color section config ───────────────────────────────────────
// "solid" colors get <input type="color"> + hex text
// "alpha" colors get only a text input (rgba() can't go in color picker)
interface ColorItem {
  key: keyof ThemeTokens;
  kind: "solid" | "alpha";
  label: string;
}

interface ColorSection {
  items: ColorItem[];
  title: string;
}

const COLOR_SECTIONS: ColorSection[] = [
  {
    title: "Backgrounds",
    items: [
      { key: "bgBase", label: "bgBase", kind: "solid" },
      { key: "bgSurface", label: "bgSurface", kind: "solid" },
      { key: "bgRaised", label: "bgRaised", kind: "solid" },
      { key: "bgHover", label: "bgHover", kind: "solid" },
      { key: "bgActive", label: "bgActive", kind: "solid" },
    ],
  },
  {
    title: "Text",
    items: [
      { key: "textPrimary", label: "textPrimary", kind: "solid" },
      { key: "textSecondary", label: "textSecondary", kind: "solid" },
      { key: "textMuted", label: "textMuted", kind: "solid" },
    ],
  },
  {
    title: "Borders",
    items: [
      { key: "border", label: "border", kind: "solid" },
      { key: "borderSubtle", label: "borderSubtle", kind: "solid" },
    ],
  },
  {
    title: "Accents",
    items: [
      { key: "accentBlue", label: "accentBlue", kind: "solid" },
      { key: "accentBlueBg", label: "accentBlueBg", kind: "solid" },
      { key: "accentBlueBorder", label: "accentBlueBorder", kind: "solid" },
    ],
  },
  {
    title: "Status LEDs",
    items: [
      { key: "ledGreen", label: "ledGreen", kind: "solid" },
      { key: "ledGreenGlow", label: "ledGreenGlow", kind: "alpha" },
      { key: "ledYellow", label: "ledYellow", kind: "solid" },
      { key: "ledYellowGlow", label: "ledYellowGlow", kind: "alpha" },
      { key: "ledRed", label: "ledRed", kind: "solid" },
      { key: "ledRedGlow", label: "ledRedGlow", kind: "alpha" },
      { key: "ledGrey", label: "ledGrey", kind: "solid" },
    ],
  },
  {
    title: "Badges",
    items: [
      { key: "badgeOk", label: "badgeOk", kind: "solid" },
      { key: "badgeOkBg", label: "badgeOkBg", kind: "solid" },
      { key: "badgeWarn", label: "badgeWarn", kind: "solid" },
      { key: "badgeWarnBg", label: "badgeWarnBg", kind: "solid" },
      { key: "badgeErr", label: "badgeErr", kind: "solid" },
      { key: "badgeErrBg", label: "badgeErrBg", kind: "solid" },
      { key: "badgeInfo", label: "badgeInfo", kind: "solid" },
      { key: "badgeInfoBg", label: "badgeInfoBg", kind: "solid" },
      { key: "badgePurple", label: "badgePurple", kind: "solid" },
      { key: "badgePurpleBg", label: "badgePurpleBg", kind: "solid" },
    ],
  },
];

// ─── Color edit row ─────────────────────────────────────────────
function ColorRow({
  label,
  value,
  kind,
  onChange,
}: {
  label: string;
  value: string;
  kind: "solid" | "alpha";
  onChange: (v: string) => void;
}) {
  const ss = useSs();

  // For solid colors, show a color swatch + hex text input
  // For alpha colors, show the value text input with an indicator
  const isSolid = kind === "solid";

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "3px 0",
        gap: 8,
      }}
    >
      <span
        style={{
          fontSize: 10,
          color: ss.textSecondary,
          fontFamily: ss.fontMono,
          minWidth: 95,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}
        title={label}
      >
        {label}
      </span>
      <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
        {isSolid ? (
          <input
            aria-label={`${label} color`}
            onChange={(e) => onChange(e.target.value)}
            style={{
              width: 26,
              height: 26,
              padding: 0,
              border: `1px solid ${ss.border}`,
              borderRadius: 4,
              cursor: "pointer",
              background: "none",
              flexShrink: 0,
            }}
            type="color"
            value={value}
          />
        ) : (
          <div
            style={{
              width: 26,
              height: 26,
              borderRadius: 4,
              border: `1px solid ${ss.border}`,
              background: value,
              flexShrink: 0,
            }}
            title={`Actual value: ${value}`}
          />
        )}
        <input
          aria-label={`${label} value`}
          maxLength={isSolid ? 7 : 40}
          onChange={(e) => onChange(e.target.value)}
          placeholder={isSolid ? "#000000" : "rgba(...)"}
          style={{
            background: ss.bgRaised,
            border: `1px solid ${ss.border}`,
            borderRadius: 4,
            padding: "2px 6px",
            color: ss.textPrimary,
            fontSize: 10,
            fontFamily: ss.fontMono,
            outline: "none",
            width: isSolid ? 72 : 120,
          }}
          type="text"
          value={value}
        />
      </div>
    </div>
  );
}

// ─── Live Preview Panel ─────────────────────────────────────────
function PreviewPanel() {
  const tokens = useSs();
  return (
    <div
      style={{
        padding: 14,
        background: tokens.bgSurface,
        border: `1px solid ${tokens.border}`,
        borderRadius: 8,
        fontFamily: tokens.fontUI,
      }}
    >
      {/* Toolbar simulation */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "6px 10px",
          background: tokens.bgRaised,
          border: `1px solid ${tokens.border}`,
          borderRadius: 6,
          marginBottom: 12,
        }}
      >
        <div
          style={{
            width: 10,
            height: 10,
            borderRadius: "50%",
            background: tokens.accentBlue,
          }}
        />
        <span
          style={{
            fontSize: 11,
            color: tokens.textPrimary,
            fontWeight: 600,
          }}
        >
          ShiroScout
        </span>
        <div style={{ flex: 1 }} />
        <div
          style={{
            width: 12,
            height: 12,
            borderRadius: 4,
            border: `1px solid ${tokens.border}`,
            background: tokens.bgHover,
          }}
        />
      </div>

      {/* Sample text */}
      <div style={{ marginBottom: 10 }}>
        <div
          style={{
            fontSize: 13,
            color: tokens.textPrimary,
            marginBottom: 2,
          }}
        >
          Primary text — System diagnostics
        </div>
        <div
          style={{
            fontSize: 11,
            color: tokens.textSecondary,
            marginBottom: 2,
          }}
        >
          Secondary text — 4 services running
        </div>
        <div
          style={{
            fontSize: 10,
            color: tokens.textMuted,
          }}
        >
          Muted text — Last updated 2m ago
        </div>
      </div>

      {/* Sample card */}
      <div
        style={{
          padding: 10,
          background: tokens.bgRaised,
          border: `1px solid ${tokens.borderSubtle}`,
          borderRadius: 6,
          marginBottom: 10,
        }}
      >
        <div style={{ fontSize: 11, color: tokens.textPrimary }}>
          Sample Card with border
        </div>
      </div>

      {/* Fake LEDs */}
      <div style={{ display: "flex", gap: 12 }}>
        {[
          { color: tokens.ledGreen, label: "OK" },
          { color: tokens.ledYellow, label: "WARN" },
          { color: tokens.ledRed, label: "ERR" },
          { color: tokens.ledGrey, label: "OFF" },
        ].map((led) => (
          <div
            key={led.label}
            style={{ display: "flex", alignItems: "center", gap: 4 }}
          >
            <div
              style={{
                width: 8,
                height: 8,
                borderRadius: "50%",
                background: led.color,
                boxShadow: `0 0 6px ${led.color}40`,
              }}
            />
            <span style={{ fontSize: 9, color: tokens.textMuted }}>
              {led.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Main ThemeStudio component ─────────────────────────────────
export function ThemeStudio() {
  const ss = useSs();
  const tokens = useSs(); // For reading current values from CSS vars
  const {
    preset,
    applyPreset,
    applyOverrides,
    resetToDefaults,
    exportTheme,
    importTheme,
    isCustomized,
  } = useThemeContext();

  const [importError, setImportError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Flash action message for 2s
  const flash = useCallback((msg: string) => {
    setActionMsg(msg);
    setTimeout(() => setActionMsg(null), 2000);
  }, []);

  // ── Color changes apply immediately via onBlur ─────────────
  // Debounced apply: user types, then on blur we apply
  const commitColor = useCallback(
    (key: keyof ThemeTokens, value: string) => {
      applyOverrides({ [key]: value });
    },
    [applyOverrides]
  );

  // Preset picker
  const handlePreset = useCallback(
    (name: ThemePresetName) => {
      applyPreset(name);
      flash(`Applied "${name}" theme`);
    },
    [applyPreset, flash]
  );

  // Export
  const handleExport = useCallback(() => {
    const json = exportTheme();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `shiroduck-theme-${preset}.json`;
    a.click();
    URL.revokeObjectURL(url);
    flash("Theme exported");
  }, [exportTheme, preset, flash]);

  // Import
  const handleImport = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) {
        return;
      }
      const reader = new FileReader();
      reader.onload = (ev) => {
        const text = ev.target?.result as string;
        const ok = importTheme(text);
        if (ok) {
          setImportError(null);
          flash("Theme imported");
        } else {
          setImportError("Invalid theme file format");
          setTimeout(() => setImportError(null), 4000);
        }
      };
      reader.readAsText(file);
      e.target.value = "";
    },
    [importTheme, flash]
  );

  return (
    <div style={{ fontFamily: ss.fontUI }}>
      {/* ── Action feedback ────────────────────────────────── */}
      {actionMsg && (
        <div
          style={{
            padding: "6px 10px",
            marginBottom: 8,
            background: ss.badgeOkBg,
            border: "1px solid rgba(63,185,80,0.35)",
            borderRadius: 6,
            fontSize: 11,
            color: ss.badgeOk,
          }}
        >
          {actionMsg}
        </div>
      )}

      {/* ── Preset Picker ────────────────────────────────────── */}
      <div style={{ marginBottom: 14 }}>
        <div
          style={{
            fontSize: 11,
            fontWeight: 600,
            color: ss.textSecondary,
            marginBottom: 8,
            textTransform: "uppercase",
            letterSpacing: "0.06em",
          }}
        >
          Theme Presets
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {PRESET_META.map((p) => {
            const isActive = preset === p.name && !isCustomized;
            return (
              <button
                aria-label={`Apply ${p.label} theme`}
                key={p.name}
                onClick={() => handlePreset(p.name)}
                onMouseEnter={(e) => {
                  if (!isActive) {
                    e.currentTarget.style.borderColor = ss.accentBlueBorder;
                  }
                }}
                onMouseLeave={(e) => {
                  if (!isActive) {
                    e.currentTarget.style.borderColor = ss.border;
                  }
                }}
                style={{
                  padding: "8px 10px",
                  borderRadius: 8,
                  background: isActive ? ss.bgActive : ss.bgRaised,
                  border: `1px solid ${isActive ? ss.accentBlue : ss.border}`,
                  cursor: "pointer",
                  textAlign: "left",
                  transition: "all 0.15s",
                  boxShadow: isActive ? `0 0 0 1px ${ss.accentBlue}40` : "none",
                }}
                type="button"
              >
                <div style={{ display: "flex", gap: 3, marginBottom: 4 }}>
                  {p.colors.map((c, i) => (
                    <div
                      key={`${c}-${i}`}
                      style={{
                        width: 16,
                        height: 16,
                        borderRadius: 4,
                        background: c,
                        border: "1px solid rgba(255,255,255,0.1)",
                      }}
                    />
                  ))}
                </div>
                <div
                  style={{
                    fontSize: 10,
                    color: isActive ? ss.accentBlue : ss.textPrimary,
                    fontWeight: isActive ? 600 : 400,
                  }}
                >
                  {p.label}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Dark/Light Quick Toggle ───────────────────────────── */}
      <div style={{ marginBottom: 14 }}>
        <div
          style={{
            fontSize: 11,
            fontWeight: 600,
            color: ss.textSecondary,
            marginBottom: 8,
            textTransform: "uppercase",
            letterSpacing: "0.06em",
          }}
        >
          Quick Toggle
        </div>
        <button
          aria-label={preset === "shiroscout-light" ? "Switch to dark mode" : "Switch to light mode"}
          aria-pressed={preset === "shiroscout-dark" || preset === "shiroscout-light"}
          onClick={() =>
            handlePreset(
              preset === "shiroscout-light" ? "shiroscout-dark" : "shiroscout-light"
            )
          }
          onMouseEnter={(e) => {
            e.currentTarget.style.borderColor = ss.accentBlueBorder;
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.borderColor = ss.border;
          }}
          style={{
            width: "100%",
            padding: "10px 14px",
            borderRadius: 8,
            background: ss.bgRaised,
            border: `1px solid ${ss.border}`,
            cursor: "pointer",
            textAlign: "center",
            transition: "all 0.15s",
            fontFamily: ss.fontUI,
            fontSize: 13,
            color: ss.textPrimary,
            fontWeight: 500,
          }}
          type="button"
        >
          {preset === "shiroscout-light" ? "🌙 Dark Mode" : "☀️ Light Mode"}
        </button>
      </div>

      {/* ── Main editor area ─────────────────────────────────── */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 280px",
          gap: 14,
        }}
      >
        {/* Color editors */}
        <div>
          <p
            style={{
              fontSize: 10,
              color: ss.textMuted,
              marginBottom: 8,
              lineHeight: 1.5,
            }}
          >
            Changes apply immediately. Solid colors use the native color picker;
            alpha/glow values are editable as text.
          </p>
          {COLOR_SECTIONS.map((section) => (
            <div
              key={section.title}
              style={{
                background: ss.bgSurface,
                border: `1px solid ${ss.border}`,
                borderRadius: 8,
                padding: 12,
                marginBottom: 10,
              }}
            >
              <div
                style={{
                  fontSize: 10,
                  fontWeight: 600,
                  color: ss.textMuted,
                  textTransform: "uppercase",
                  letterSpacing: "0.06em",
                  marginBottom: 6,
                  paddingBottom: 6,
                  borderBottom: `1px solid ${ss.borderSubtle}`,
                }}
              >
                {section.title}
              </div>
              {section.items.map((item) => {
                const currentValue = tokens[item.key] as string;
                return (
                  <ColorRow
                    key={item.key}
                    kind={item.kind}
                    label={item.label}
                    onChange={(v) => commitColor(item.key, v)}
                    value={currentValue}
                  />
                );
              })}
            </div>
          ))}
        </div>

        {/* Live preview + actions */}
        <div>
          <div
            style={{
              position: "sticky",
              top: 0,
            }}
          >
            <PreviewPanel />

            {/* Actions */}
            <div
              style={{
                marginTop: 10,
                display: "flex",
                flexDirection: "column",
                gap: 6,
              }}
            >
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  onClick={handleExport}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = ss.accentBlueBorder;
                    e.currentTarget.style.color = ss.accentBlue;
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = ss.border;
                    e.currentTarget.style.color = ss.textSecondary;
                  }}
                  style={{
                    flex: 1,
                    padding: "6px 10px",
                    borderRadius: 6,
                    background: ss.bgRaised,
                    border: `1px solid ${ss.border}`,
                    color: ss.textSecondary,
                    fontSize: 10,
                    cursor: "pointer",
                    fontFamily: ss.fontUI,
                    transition: "all 0.15s",
                  }}
                  type="button"
                >
                  Export Theme
                </button>
                <button
                  onClick={handleImport}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = ss.accentBlueBorder;
                    e.currentTarget.style.color = ss.accentBlue;
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = ss.border;
                    e.currentTarget.style.color = ss.textSecondary;
                  }}
                  style={{
                    flex: 1,
                    padding: "6px 10px",
                    borderRadius: 6,
                    background: ss.bgRaised,
                    border: `1px solid ${ss.border}`,
                    color: ss.textSecondary,
                    fontSize: 10,
                    cursor: "pointer",
                    fontFamily: ss.fontUI,
                    transition: "all 0.15s",
                  }}
                  type="button"
                >
                  Import Theme
                </button>
                <button
                  onClick={resetToDefaults}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.color = ss.badgeErr;
                    e.currentTarget.style.borderColor = "rgba(248,81,73,0.35)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.color = ss.textMuted;
                    e.currentTarget.style.borderColor = ss.border;
                  }}
                  style={{
                    flex: 1,
                    padding: "6px 10px",
                    borderRadius: 6,
                    background: ss.bgRaised,
                    border: `1px solid ${ss.border}`,
                    color: ss.textMuted,
                    fontSize: 10,
                    cursor: "pointer",
                    fontFamily: ss.fontUI,
                    transition: "all 0.15s",
                  }}
                  type="button"
                >
                  Reset
                </button>
              </div>

              {importError && (
                <div
                  style={{
                    padding: "4px 8px",
                    background: ss.badgeErrBg,
                    borderRadius: 4,
                    fontSize: 10,
                    color: ss.badgeErr,
                  }}
                >
                  {importError}
                </div>
              )}

              <input
                accept=".json"
                onChange={handleFileChange}
                ref={fileInputRef}
                style={{ display: "none" }}
                type="file"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
