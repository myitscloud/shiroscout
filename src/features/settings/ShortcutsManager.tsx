// src/features/settings/ShortcutsManager.tsx
//
// Keyboard Shortcuts Manager — settings panel that lists all shortcuts
// grouped by category, allows editing keybindings inline, validates no
// duplicates, and supports reset-to-defaults.
//
// Follows existing Settings.tsx patterns: Card, CardTitle, SettingRow, SaveBtn.

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSs } from "@/features/shell/theme";
import { type ShortcutDef, useShortcutList } from "@/hooks/shortcutsRegistry";

// ─── Key capture component ─────────────────────────────────────
function KeyCaptureInput({
  currentKeys,
  onSave,
  onCancel,
  existingShortcutIds,
  existingLabels,
}: {
  currentKeys: string[];
  onSave: (keys: string[]) => void;
  onCancel: () => void;
  existingShortcutIds: Set<string>;
  existingLabels: Map<string, string>;
}) {
  const ss = useSs();
  const [captured, setCaptured] = useState<string[]>(currentKeys);
  const [conflict, setConflict] = useState<string | null>(null);
  const [capturing, setCapturing] = useState(false);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const parts: string[] = [];
      if (e.ctrlKey || e.metaKey) {
        parts.push(e.metaKey ? "Cmd" : "Ctrl");
      }
      if (e.shiftKey) {
        parts.push("Shift");
      }
      if (e.altKey) {
        parts.push("Alt");
      }

      const key = e.key;
      // Ignore modifier-only presses
      if (["Control", "Shift", "Alt", "Meta"].includes(key)) {
        setCaptured(parts);
        setCapturing(true);
        return;
      }

      // Normalize key name
      let normalized = key;
      if (key === " ") {
        normalized = "Space";
      } else if (key.length === 1) {
        normalized = key.toUpperCase();
      } else if (key === "Escape") {
        onCancel();
        return;
      }

      parts.push(normalized);
      const combo = parts.join("+");
      const combos = [combo];

      // Check for conflicts
      const comboKey = combos[0].toLowerCase();
      if (existingShortcutIds.has(comboKey)) {
        const conflictLabel =
          existingLabels.get(comboKey) || "another shortcut";
        setConflict(`"${combo}" conflicts with "${conflictLabel}"`);
        return;
      }

      setConflict(null);
      setCaptured(combos);
      setCapturing(false);
      onSave(combos);
    },
    [onSave, onCancel, existingShortcutIds, existingLabels]
  );

  useEffect(() => {
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  // Build a display string from captured keys
  const displayStr = captured[0] || "Press keys...";

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 6,
      }}
    >
      <kbd
        aria-label="Press new shortcut keys"
        onClick={() => setCapturing(true)}
        onKeyDown={() => {}}
        role="button"
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 4,
          padding: "3px 8px",
          borderRadius: 4,
          background: capturing ? ss.accentBlueBg : ss.bgRaised,
          border: `1px solid ${
            conflict ? ss.badgeErr : capturing ? ss.accentBlueBorder : ss.border
          }`,
          color: conflict
            ? ss.badgeErr
            : capturing
              ? ss.accentBlue
              : ss.textPrimary,
          fontSize: 11,
          fontFamily: ss.fontMono,
          minWidth: 60,
          textAlign: "center",
          cursor: "pointer",
        }}
        tabIndex={0}
        title={
          capturing ? "Press the new key combination..." : "Click to change"
        }
      >
        {capturing ? "..." : displayStr}
      </kbd>
      {conflict && (
        <span
          style={{
            fontSize: 10,
            color: ss.badgeErr,
            maxWidth: 180,
          }}
        >
          {conflict}
        </span>
      )}
      <button
        aria-label="Cancel edit"
        onClick={onCancel}
        style={{
          background: "none",
          border: "none",
          color: ss.textMuted,
          cursor: "pointer",
          fontSize: 11,
          padding: "2px 6px",
          fontFamily: ss.fontUI,
        }}
        type="button"
      >
        Cancel
      </button>
    </div>
  );
}

// ─── Shortcut row component ────────────────────────────────────
function ShortcutRow({
  shortcut,
  onSave,
  onReset,
  duplicates,
}: {
  shortcut: ShortcutDef;
  onSave: (keys: string[]) => void;
  onReset: () => void;
  duplicates: Map<string, string[]>;
}) {
  const ss = useSs();
  const [editing, setEditing] = useState(false);

  const hasDuplicate = Array.from(duplicates.entries()).some(
    ([key, ids]) =>
      ids.includes(shortcut.id) && shortcut.currentKeys.includes(key)
  );

  const displayKeys = shortcut.currentKeys.join(", ");

  if (editing) {
    return (
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <KeyCaptureInput
          currentKeys={shortcut.currentKeys}
          existingLabels={new Map()}
          existingShortcutIds={new Set()}
          onCancel={() => setEditing(false)}
          onSave={(keys) => {
            onSave(keys);
            setEditing(false);
          }}
        />
      </div>
    );
  }

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "8px 12px",
        borderBottom: `1px solid ${ss.borderSubtle}`,
        gap: 12,
      }}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            fontSize: 12,
            color: ss.textPrimary,
            fontWeight: 500,
          }}
        >
          {shortcut.label}
        </div>
        <div
          style={{
            fontSize: 10,
            color: ss.textMuted,
            marginTop: 1,
          }}
        >
          {shortcut.description}
        </div>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <kbd
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 4,
            padding: "3px 8px",
            borderRadius: 4,
            background: hasDuplicate ? ss.badgeErrBg : ss.bgRaised,
            border: `1px solid ${
              hasDuplicate ? "rgba(248,81,73,0.35)" : ss.border
            }`,
            color: hasDuplicate ? ss.badgeErr : ss.textSecondary,
            fontSize: 11,
            fontFamily: ss.fontMono,
          }}
        >
          {displayKeys}
        </kbd>
        <button
          aria-label={`Edit shortcut for ${shortcut.label}`}
          onClick={() => setEditing(true)}
          style={{
            background: "none",
            border: "none",
            color: ss.accentBlue,
            cursor: "pointer",
            fontSize: 11,
            padding: "2px 6px",
            fontFamily: ss.fontUI,
            whiteSpace: "nowrap",
          }}
          type="button"
        >
          Edit
        </button>
        <button
          aria-label={`Reset ${shortcut.label} to default`}
          onClick={onReset}
          style={{
            background: "none",
            border: "none",
            color: ss.textMuted,
            cursor: "pointer",
            fontSize: 11,
            padding: "2px 4px",
            fontFamily: ss.fontUI,
          }}
          title="Reset to default"
          type="button"
        >
          ↺
        </button>
      </div>
    </div>
  );
}

// ─── Main ShortcutsManager component ────────────────────────────
export function ShortcutsManager() {
  const ss = useSs();
  const { shortcuts, duplicates, saveOverride, resetOverride, resetAll } =
    useShortcutList();

  // Group by category
  const grouped = useMemo(() => {
    const groups: { category: string; items: ShortcutDef[] }[] = [];
    const order = ["Navigation", "Actions", "Global"];
    for (const cat of order) {
      const items = shortcuts.filter((s) => s.category === cat);
      if (items.length > 0) {
        groups.push({ category: cat, items });
      }
    }
    return groups;
  }, [shortcuts]);

  const hasDuplicates = duplicates.size > 0;

  return (
    <div>
      {/* ── Header ──────────────────────────────────────────── */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 12,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <svg
            fill="none"
            height="14"
            stroke={ss.accentBlue}
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="14"
          >
            <title>Keyboard Shortcuts</title>
            <rect height="14" rx="2" width="20" x="2" y="3" />
            <path d="M8 21h8M12 17v4" />
            <path d="M9 8l2 2-2 2M13 10h3" />
          </svg>
          <span
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: ss.textPrimary,
            }}
          >
            Keyboard Shortcuts
          </span>
        </div>
        <button
          onClick={resetAll}
          onMouseEnter={(e) => {
            e.currentTarget.style.color = ss.accentBlue;
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.color = ss.textMuted;
          }}
          style={{
            background: ss.bgRaised,
            border: `1px solid ${ss.border}`,
            borderRadius: 6,
            padding: "5px 12px",
            color: ss.textMuted,
            fontSize: 11,
            cursor: "pointer",
            fontFamily: ss.fontUI,
            transition: "color 0.15s",
          }}
          type="button"
        >
          Reset All to Defaults
        </button>
      </div>

      {/* ── Duplicate warning ──────────────────────────────── */}
      {hasDuplicates && (
        <div
          style={{
            padding: "6px 10px",
            marginBottom: 8,
            background: ss.badgeErrBg,
            border: "1px solid rgba(248,81,73,0.35)",
            borderRadius: 6,
            fontSize: 11,
            color: ss.badgeErr,
          }}
        >
          Warning: Some shortcuts have conflicting keybindings. Edit them to
          resolve conflicts.
        </div>
      )}

      {/* ── Grouped list ────────────────────────────────────── */}
      <div
        style={{
          background: ss.bgSurface,
          border: `1px solid ${ss.border}`,
          borderRadius: 8,
          overflow: "hidden",
        }}
      >
        {grouped.map((group) => (
          <div key={group.category}>
            {/* Category header */}
            <div
              style={{
                padding: "6px 12px",
                fontSize: 10,
                fontWeight: 600,
                color: ss.textMuted,
                textTransform: "uppercase",
                letterSpacing: "0.06em",
                background: ss.bgRaised,
                borderBottom: `1px solid ${ss.borderSubtle}`,
              }}
            >
              {group.category}
            </div>
            {/* Shortcut rows */}
            {group.items.map((shortcut) => (
              <ShortcutRow
                duplicates={duplicates}
                key={shortcut.id}
                onReset={() => resetOverride(shortcut.id)}
                onSave={(keys) => saveOverride(shortcut.id, keys)}
                shortcut={shortcut}
              />
            ))}
          </div>
        ))}
      </div>

      {/* ── Hint ────────────────────────────────────────────── */}
      <div
        style={{
          marginTop: 8,
          padding: "6px 10px",
          fontSize: 10,
          color: ss.textMuted,
          lineHeight: 1.5,
        }}
      >
        Click <kbd style={{ fontFamily: ss.fontMono, fontSize: 10 }}>Edit</kbd>{" "}
        on any shortcut, then press the desired key combination to change it.
        Changes are saved automatically to browser storage.
      </div>
    </div>
  );
}
