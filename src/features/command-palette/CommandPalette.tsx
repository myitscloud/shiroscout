// Command Palette — ⌘+K quick navigation overlay
//
// Opens as a full-screen backdrop with a centered search input.
// Filters all registered routes by label and navigates on selection.
// Fully keyboard-accessible: arrows, Enter, Escape.

import {
  type KeyboardEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useNavigate } from "react-router";
import { useSs } from "@/features/shell/theme";
import { PALETTE_ACTIONS, type PaletteAction } from "./commandPaletteActions";

interface CommandPaletteProps {
  onClose: () => void;
  open: boolean;
}

const MAX_VISIBLE = 12;

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const ss = useSs();
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [selectedIdx, setSelectedIdx] = useState(0);

  // Filter actions by query (fuzzy-like prefix/suffix match on label)
  const results = useMemo(() => {
    if (!query.trim()) {
      return PALETTE_ACTIONS;
    }
    const q = query.toLowerCase().trim();
    return PALETTE_ACTIONS.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.group.toLowerCase().includes(q) ||
        a.path.toLowerCase().includes(q)
    ).slice(0, MAX_VISIBLE);
  }, [query]);

  // Group results
  const grouped = useMemo(() => {
    const map = new Map<string, PaletteAction[]>();
    for (const action of results) {
      const list = map.get(action.group);
      if (list) {
        list.push(action);
      } else {
        map.set(action.group, [action]);
      }
    }
    return Array.from(map.entries());
  }, [results]);

  // Reset state on open
  useEffect(() => {
    if (open) {
      setQuery("");
      setSelectedIdx(0);
      // Focus the input after a tick (after the portal renders)
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  // Scroll selected item into view
  useEffect(() => {
    if (!listRef.current) {
      return;
    }
    const items = listRef.current.querySelectorAll<HTMLDivElement>(
      "[data-palette-item]"
    );
    const el = items[selectedIdx];
    if (el) {
      el.scrollIntoView({ block: "nearest" });
    }
  }, [selectedIdx]);

  const execute = useCallback(
    (action: PaletteAction) => {
      navigate(action.path);
      onClose();
    },
    [navigate, onClose]
  );

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      switch (e.key) {
        case "ArrowDown": {
          e.preventDefault();
          setSelectedIdx((prev) => (prev + 1) % results.length);
          break;
        }
        case "ArrowUp": {
          e.preventDefault();
          setSelectedIdx((prev) => (prev <= 0 ? results.length - 1 : prev - 1));
          break;
        }
        case "Enter": {
          e.preventDefault();
          const action = results[selectedIdx];
          if (action) {
            execute(action);
          }
          break;
        }
        case "Escape": {
          e.preventDefault();
          onClose();
          break;
        }
      }
    },
    [results, selectedIdx, execute, onClose]
  );

  // Don't render if not open
  if (!open) {
    return null;
  }

  const totalActions = PALETTE_ACTIONS.length;

  return (
    <div
      onClick={(e) => {
        // Close if clicking the backdrop (not the palette itself)
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      // Capture global Escape from any focused element
      onKeyDown={handleKeyDown}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "center",
        paddingTop: "12vh",
        background: "rgba(0,0,0,0.55)",
        backdropFilter: "blur(4px)",
      }}
    >
      <div
        style={{
          width: 520,
          maxWidth: "calc(100vw - 32px)",
          maxHeight: "60vh",
          display: "flex",
          flexDirection: "column",
          background: ss.bgRaised,
          border: `1px solid ${ss.border}`,
          borderRadius: 12,
          boxShadow: "0 8px 32px rgba(0,0,0,0.5)",
          overflow: "hidden",
        }}
      >
        {/* ── Search input ─────────────────────────────── */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "10px 14px",
            borderBottom: `1px solid ${ss.border}`,
          }}
        >
          <span style={{ fontSize: 16, lineHeight: 1, color: ss.textMuted }}>
            ⌘
          </span>
          <input
            aria-label="Command palette search"
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIdx(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search pages or actions…"
            ref={inputRef}
            style={{
              flex: 1,
              background: "transparent",
              border: "none",
              outline: "none",
              color: ss.textPrimary,
              fontFamily: ss.fontUI,
              fontSize: 14,
            }}
            type="text"
            value={query}
          />
          <span
            style={{
              fontSize: 11,
              color: ss.textMuted,
              fontFamily: ss.fontMono,
              whiteSpace: "nowrap",
            }}
          >
            {results.length}/{totalActions}
          </span>
        </div>

        {/* ── Results list ─────────────────────────────── */}
        <div
          ref={listRef}
          style={{
            flex: 1,
            overflowY: "auto",
            padding: "4px 0",
          }}
        >
          {results.length === 0 ? (
            <div
              style={{
                padding: "24px 14px",
                textAlign: "center",
                color: ss.textMuted,
                fontSize: 13,
              }}
            >
              No matching pages found for "{query}"
            </div>
          ) : (
            grouped.map(([group, actions]) => (
              <div key={group}>
                <div
                  style={{
                    padding: "6px 14px 4px",
                    fontSize: 11,
                    fontWeight: 600,
                    color: ss.textMuted,
                    textTransform: "uppercase",
                    letterSpacing: "0.5px",
                    fontFamily: ss.fontUI,
                  }}
                >
                  {group}
                </div>
                {actions.map((action) => {
                  const globalIdx = results.indexOf(action);
                  const isSelected = globalIdx === selectedIdx;
                  return (
                    <div
                      aria-selected={isSelected}
                      data-palette-item
                      key={action.id}
                      onClick={() => execute(action)}
                      onMouseEnter={() => setSelectedIdx(globalIdx)}
                      role="option"
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 10,
                        padding: "7px 14px",
                        cursor: "pointer",
                        background: isSelected ? ss.bgHover : "transparent",
                        color: isSelected ? ss.accentBlue : ss.textPrimary,
                        fontSize: 13,
                        fontFamily: ss.fontUI,
                        transition: "background 0.1s",
                      }}
                    >
                      <span
                        style={{
                          fontSize: 15,
                          lineHeight: 1,
                          width: 20,
                          textAlign: "center",
                        }}
                      >
                        {action.icon}
                      </span>
                      <span style={{ flex: 1 }}>{action.label}</span>
                      <span
                        style={{
                          fontSize: 11,
                          color: isSelected ? ss.accentBlue : ss.textMuted,
                          fontFamily: ss.fontMono,
                          opacity: isSelected ? 1 : 0.5,
                        }}
                      >
                        {action.path}
                      </span>
                    </div>
                  );
                })}
              </div>
            ))
          )}
        </div>

        {/* ── Footer hints ────────────────────────────── */}
        <div
          style={{
            display: "flex",
            gap: 16,
            padding: "7px 14px",
            borderTop: `1px solid ${ss.border}`,
            fontSize: 11,
            color: ss.textMuted,
            fontFamily: ss.fontUI,
          }}
        >
          <span>↑↓ Navigate</span>
          <span>↵ Open</span>
          <span>Esc Close</span>
        </div>
      </div>
    </div>
  );
}
