// src/features/shell/ThemeStudio.tsx
//
// SIMPLIFIED THEME STUDIO
// Just a theme picker — select from available preset themes.
// No more per-color editing, import/export, or live preview panels.
import { useCallback, useState } from "react";
import { useThemeContext } from "@/features/shell/ThemeProvider";
import type { ThemeName } from "@/features/shell/theme";
// ─── Preset display metadata ────────────────────────────────────
interface PresetMeta {
  colors: string[];
  label: string;
  name: ThemeName;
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
    name: "horizon",
    label: "Shiro Horizon",
    colors: ["#1a1a2e", "#232544", "#659900", "#990066"],
  },
  {
    name: "tokyo-night",
    label: "Tokyo Night",
    colors: ["#1a1b26", "#24283b", "#2f3347", "#7aa2f7"],
  },
];

// ─── Main ThemeStudio component ─────────────────────────────────
export function ThemeStudio() {
  const { theme, setTheme } = useThemeContext();
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const flash = useCallback((msg: string) => {
    setActionMsg(msg);
    setTimeout(() => setActionMsg(null), 2000);
  }, []);

  const handlePreset = useCallback(
    (name: ThemeName) => {
      setTheme(name);
      flash(`Applied "${name}" theme`);
    },
    [setTheme, flash]
  );

  return (
    <div style={{ fontFamily: "var(--ss-font-ui)" }}>
      {actionMsg && (
        <div
          style={{
            padding: "6px 10px",
            marginBottom: 8,
            background: "var(--ss-badge-ok-bg)",
            border: "1px solid rgba(63,185,80,0.35)",
            borderRadius: 6,
            fontSize: 11,
            color: "var(--ss-badge-ok)",
          }}
        >
          {actionMsg}
        </div>
      )}

      <div style={{ marginBottom: 14 }}>
        <div
          style={{
            fontSize: 11,
            fontWeight: 600,
            color: "var(--ss-text-secondary)",
            marginBottom: 8,
            textTransform: "uppercase",
            letterSpacing: "0.06em",
          }}
        >
          Select Theme
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {PRESET_META.map((p) => {
            const isActive = theme === p.name;
            return (
              <button
                aria-label={`Apply ${p.label} theme`}
                key={p.name}
                onClick={() => handlePreset(p.name)}
                onMouseEnter={(e) => {
                  if (!isActive) {
                    e.currentTarget.style.borderColor = "var(--ss-accent-border)";
                  }
                }}
                onMouseLeave={(e) => {
                  if (!isActive) {
                    e.currentTarget.style.borderColor = "var(--ss-border)";
                  }
                }}
                style={{
                  padding: "8px 10px",
                  borderRadius: 8,
                  background: isActive ? "var(--ss-active)" : "var(--ss-raised)",
                  border: `1px solid ${isActive ? "var(--ss-accent)" : "var(--ss-border)"}`,
                  cursor: "pointer",
                  textAlign: "left",
                  transition: "all 0.15s",
                  color: isActive ? "var(--ss-accent)" : "var(--ss-text-primary)",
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
    </div>
  );
}

