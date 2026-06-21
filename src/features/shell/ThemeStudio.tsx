// src/features/shell/ThemeStudio.tsx
//
// Theme Studio — visual theme customization tool for ShiroScout.
// Provides preset picker, color editors, live preview, and import/export.
//
// Embedded in the Settings page.

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSs } from "@/features/shell/theme";
import {
  type ThemePresetName,
  useThemeContext,
} from "@/features/shell/ThemeProvider";
import type { ShimeTokens } from "@/features/shell/ThemeContext_shim";

// ─── Preset display metadata ────────────────────────────────────
interface PresetMeta {
  name: ThemePresetName;
  label: string;
  colors: string[]; // Swatch colors to display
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
];

// ─── Color editor sections ─────────────────────────────────────-
interface ColorSection {
  title: string;
  keys: (keyof ShimeTokens)[];
}

const COLOR_SECTIONS: ColorSection[] = [
  {
    title: "Backgrounds",
    keys: ["bgBase", "bgSurface", "bgRaised", "bgHover", "bgActive"],
  },
  {
    title: "Text",
    keys: ["textPrimary", "textSecondary", "textMuted"],
  },
  {
    title: "Borders",
    keys: ["border", "borderSubtle"],
  },
  {
    title: "Accents",
    keys: ["accentBlue", "accentBlueBg", "accentBlueBorder"],
  },
  {
    title: "Status LEDs",
    keys: [
      "ledGreen",
      "ledGreenGlow",
      "ledYellow",
      "ledYellowGlow",
      "ledRed",
      "ledRedGlow",
    ],
  },
];

// ─── Color edit row ─────────────────────────────────────────────
function ColorRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const ss = useSs();
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "4px 0",
        gap: 8,
      }}
    >
      <span
        style={{
          fontSize: 10,
          color: ss.textSecondary,
          fontFamily: ss.fontMono,
          minWidth: 100,
        }}
      >
        {label}
      </span>
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <input
          aria-label={`${label} color`}
          onChange={(e) => onChange(e.target.value)}
          type="color"
          value={value}
          style={{
            width: 28,
            height: 28,
            padding: 0,
            border: `1px solid ${ss.border}`,
            borderRadius: 4,
            cursor: "pointer",
            background: "none",
          }}
        />
        <input
          aria-label={`${label} hex value`}
          maxLength={7}
          onChange={(e) => onChange(e.target.value)}
          placeholder="#000000"
          style={{
            background: ss.bgRaised,
            border: `1px solid ${ss.border}`,
            borderRadius: 4,
            padding: "2px 6px",
            color: ss.textPrimary,
            fontSize: 10,
            fontFamily: ss.fontMono,
            outline: "none",
            width: 72,
          }}
          type="text"
          value={value}
        />
      </div>
    </div>
  );
}

// ─── Live Preview Panel ─────────────────────────────────────────
function PreviewPanel({ tokens }: { tokens: ShimeTokens }) {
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
        <span style={{ fontSize: 11, color: tokens.textPrimary, fontWeight: 600 }}>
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
        <div style={{ fontSize: 13, color: tokens.textPrimary, marginBottom: 2 }}>
          Primary text — System diagnostics
        </div>
        <div style={{ fontSize: 11, color: tokens.textSecondary, marginBottom: 2 }}>
          Secondary text — 4 services running
        </div>
        <div style={{ fontSize: 10, color: tokens.textMuted }}>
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
          <div key={led.label} style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <div
              style={{
                width: 8,
                height: 8,
                borderRadius: "50%",
                background: led.color,
                boxShadow: `0 0 6px ${led.color}40`,
              }}
            />
            <span style={{ fontSize: 9, color: tokens.textMuted }}>{led.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Main ThemeStudio component ─────────────────────────────────
export function ThemeStudio() {
  const ss = useSs();
  const {
    tokens,
    preset,
    applyPreset,
    applyOverrides,
    resetToDefaults,
    exportTheme,
    importTheme,
    isCustomized,
  } = useThemeContext();

  // Holds local overrides before applying
  const [localOverrides, setLocalOverrides] = useState<Partial<ShimeTokens>>({});
  const [importError, setImportError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Reset local overrides when preset changes
  useEffect(() => {
    setLocalOverrides({});
  }, [tokens]);

  // Build the effective preview tokens
  const previewTokens: ShimeTokens = useMemo(() => {
    return { ...tokens, ...localOverrides };
  }, [tokens, localOverrides]);

  const updateColor = useCallback(
    (key: keyof ShimeTokens, value: string) => {
      setLocalOverrides((prev) => ({ ...prev, [key]: value }));
    },
    [],
  );

  const handleApply = useCallback(() => {
    applyOverrides(localOverrides);
    setLocalOverrides({});
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  }, [localOverrides, applyOverrides]);

  const handleExport = useCallback(() => {
    const json = exportTheme();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `shiroduck-theme-${preset}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [exportTheme, preset]);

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
          setSaved(true);
          setTimeout(() => setSaved(false), 2500);
        } else {
          setImportError("Invalid theme file format");
          setTimeout(() => setImportError(null), 4000);
        }
      };
      reader.readAsText(file);
      // Reset input for re-import
      e.target.value = "";
    },
    [importTheme],
  );

  return (
    <div style={{ fontFamily: ss.fontUI }}>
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
                onClick={() => applyPreset(p.name)}
                type="button"
                style={{
                  padding: "8px 10px",
                  borderRadius: 8,
                  background: isActive ? ss.bgActive : ss.bgRaised,
                  border: `1px solid ${
                    isActive ? ss.accentBlue : ss.border
                  }`,
                  cursor: "pointer",
                  textAlign: "left",
                  transition: "all 0.15s",
                  boxShadow: isActive
                    ? `0 0 0 1px ${ss.accentBlue}40`
                    : "none",
                }}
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
              >
                {/* Color swatches */}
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
              {section.keys.map((key) => (
                <ColorRow
                  key={key}
                  label={key}
                  value={(localOverrides[key] ?? previewTokens[key]) as string}
                  onChange={(v) => updateColor(key, v)}
                />
              ))}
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
            <PreviewPanel tokens={previewTokens} />

            {/* Actions */}
            <div
              style={{
                marginTop: 10,
                display: "flex",
                flexDirection: "column",
                gap: 6,
              }}
            >
              <button
                onClick={handleApply}
                style={{
                  padding: "8px 14px",
                  borderRadius: 6,
                  background: Object.keys(localOverrides).length > 0
                    ? ss.accentBlueBg
                    : ss.bgRaised,
                  border: `1px solid ${
                    Object.keys(localOverrides).length > 0
                      ? ss.accentBlueBorder
                      : ss.border
                  }`,
                  color: Object.keys(localOverrides).length > 0
                    ? ss.accentBlue
                    : ss.textMuted,
                  fontSize: 11,
                  fontWeight: 600,
                  cursor: Object.keys(localOverrides).length > 0
                    ? "pointer"
                    : "default",
                  fontFamily: ss.fontUI,
                  transition: "all 0.15s",
                }}
                type="button"
                disabled={Object.keys(localOverrides).length === 0}
              >
                {saved ? "✓ Applied!" : "Apply Changes"}
              </button>

              <div style={{ display: "flex", gap: 6 }}>
                <button
                  onClick={handleExport}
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
                  }}
                  type="button"
                >
                  Export Theme
                </button>
                <button
                  onClick={handleImport}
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
                  }}
                  type="button"
                >
                  Import Theme
                </button>
                <button
                  onClick={resetToDefaults}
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