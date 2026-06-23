// ─── Template Editor Component ───────────────────────────────
// A reusable modal for editing webhook body templates with:
// - Variable reference panel (grouped by category, click to insert)
// - Live preview pane with resolved values
// - Template library (save/load/delete named templates)
// - Syntax highlighting for {{variables}}

import { useCallback, useMemo, useRef, useState } from "react";
import { ss } from "@/features/shell/theme";
import {
  CATEGORY_ICONS,
  CATEGORY_LABELS,
  extractUsedVariables,
  resolveTemplate,
  validateTemplate,
  TEMPLATE_VARIABLES,
} from "../template-variables";
import type { SavedTemplate } from "../use-template-library";

// ─── Demo context for live preview ────────────────────────────
const DEMO_CONTEXT: Record<string, string> = {
  pcName: "DESKTOP-ABC123",
  ipAddress: "192.168.1.100",
  macAddress: "AA:BB:CC:DD:EE:FF",
  osVersion: "Windows 11 Pro 23H2",
  loggedUser: "DOMAIN\\jdoe",
  domainName: "myitscloud.com",
  environmentType: "Domain",
  ticketId: "SS-20260623-001",
  subject: "[ShiroScout] Support Session — DESKTOP-ABC123",
  body: "ShiroScout Ticket — 6/23/2026, …",
  priority: "P3-Medium",
  technician: "jdoe",
  timestamp: "6/23/2026, 5:30:00 PM",
  isoTimestamp: "2026-06-23T17:30:00.000Z",
  message: "ShiroScout alert from DESKTOP-ABC123",
  fixes:
    "• Flush DNS — Remediated\n• Restart Spooler — Remediated",
  findings: "3 AI findings included",
  cpuModel: "Intel(R) Core(TM) i7-13700K",
  totalRamGb: "32",
  diskFreeGb: "128.5",
  uptime: "5d 12h 34m",
  serialNumber: "ABC123456789",
};

// ─── Props ────────────────────────────────────────────────────
interface TemplateEditorProps {
  /** Initial template body */
  initialBody: string;
  /** Callback when template body is saved */
  onSave: (body: string) => void;
  /** Callback to close the editor */
  onClose: () => void;
  /** Saved templates from the library */
  savedTemplates?: SavedTemplate[];
  /** Callback to save a new template to the library */
  onSaveTemplate?: (name: string, body: string) => void;
  /** Callback to delete a template from the library */
  onDeleteTemplate?: (id: string) => void;
  /** Title for the editor modal */
  title?: string;
}

// ─── Component ────────────────────────────────────────────────
export function TemplateEditor({
  initialBody,
  onSave,
  onClose,
  savedTemplates = [],
  onSaveTemplate,
  onDeleteTemplate,
  title = "Template Editor",
}: TemplateEditorProps) {
  const [body, setBody] = useState(initialBody);
  const [showPreview, setShowPreview] = useState(false);
  const [showLibrary, setShowLibrary] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [copied, setCopied] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // ── Resolved preview ──────────────────────────────────────
  const resolved = useMemo(
    () => resolveTemplate(body, DEMO_CONTEXT),
    [body]
  );

  // ── Variable validation ───────────────────────────────────
  const validation = useMemo(() => validateTemplate(body), [body]);
  const usedVars = useMemo(() => extractUsedVariables(body), [body]);

  // ── Insert variable at cursor ─────────────────────────────
  const insertVariable = useCallback((varName: string) => {
    const tag = `{{${varName}}}`;
    const ta = textareaRef.current;
    if (ta) {
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const before = ta.value.substring(0, start);
      const after = ta.value.substring(end);
      const newVal = before + tag + after;
      setBody(newVal);
      // Restore cursor position after the inserted tag
      requestAnimationFrame(() => {
        ta.focus();
        const pos = start + tag.length;
        ta.setSelectionRange(pos, pos);
      });
    } else {
      setBody((p) => p + tag);
    }
  }, []);

  // ── Load saved template ───────────────────────────────────
  const loadTemplate = useCallback((tpl: SavedTemplate) => {
    setBody(tpl.body);
    setShowLibrary(false);
  }, []);

  // ── Reset to initial ──────────────────────────────────────
  const resetBody = useCallback(() => {
    setBody(initialBody);
  }, [initialBody]);

  // ── Copy resolved to clipboard ────────────────────────────
  const copyResolved = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(resolved);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
      const el = document.createElement("textarea");
      el.value = resolved;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }, [resolved]);

  // ── Filter variables by category ──────────────────────────
  const filteredVars = useMemo(() => {
    if (activeCategory === "all") return TEMPLATE_VARIABLES;
    return TEMPLATE_VARIABLES.filter((v) => v.category === activeCategory);
  }, [activeCategory]);

  // ── Categories for filter tabs ────────────────────────────
  const categories = useMemo(() => {
    const cats = new Set(TEMPLATE_VARIABLES.map((v) => v.category));
    return ["all" as const, ...cats];
  }, []);

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,.7)",
        backdropFilter: "blur(2px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 9999,
      }}
    >
      <div
        style={{
          background: ss.bgSurface,
          border: `1px solid ${ss.border}`,
          borderRadius: 10,
          width: 760,
          maxHeight: "90vh",
          display: "flex",
          flexDirection: "column",
          boxShadow: "0 20px 60px rgba(0,0,0,.6)",
          overflow: "hidden",
        }}
      >
        {/* ── Header ──────────────────────────────────── */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "14px 20px",
            borderBottom: `1px solid ${ss.border}`,
            flexShrink: 0,
          }}
        >
          <div>
            <div
              style={{
                fontSize: 14,
                fontWeight: 600,
                color: ss.textPrimary,
              }}
            >
              {title}
            </div>
            <div
              style={{ fontSize: 11, color: ss.textMuted, marginTop: 2 }}
            >
              Insert{" "}
              <code
                style={{
                  background: ss.bgRaised,
                  padding: "1px 4px",
                  borderRadius: 3,
                  fontFamily: ss.fontMono,
                  fontSize: 10,
                }}
              >
                {"{{"}
                variable{"}}"}
              </code>
              {" "}tokens into your template — they resolve at runtime
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              background: "none",
              border: "none",
              color: ss.textMuted,
              cursor: "pointer",
              fontSize: 20,
              lineHeight: 1,
            }}
          >
            ×
          </button>
        </div>

        {/* ── Body ────────────────────────────────────── */}
        <div
          style={{
            display: "flex",
            flex: 1,
            overflow: "hidden",
          }}
        >
          {/* ── LEFT: Variable reference panel ─────────── */}
          <div
            style={{
              width: 240,
              flexShrink: 0,
              borderRight: `1px solid ${ss.border}`,
              overflowY: "auto",
              padding: "12px 10px",
            }}
          >
            {/* Category filter tabs */}
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: 4,
                marginBottom: 10,
              }}
            >
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setActiveCategory(cat)}
                  style={{
                    padding: "3px 8px",
                    borderRadius: 4,
                    background:
                      activeCategory === cat ? ss.accentBlueBg : ss.bgRaised,
                    border: `1px solid ${
                      activeCategory === cat
                        ? ss.accentBlueBorder
                        : ss.border
                    }`,
                    color:
                      activeCategory === cat
                        ? ss.accentBlue
                        : ss.textSecondary,
                    fontSize: 9,
                    cursor: "pointer",
                    fontFamily: ss.fontUI,
                    fontWeight: activeCategory === cat ? 600 : 400,
                  }}
                >
                  {cat === "all"
                    ? "All"
                    : `${CATEGORY_ICONS[cat]} ${CATEGORY_LABELS[cat]}`}
                </button>
              ))}
            </div>

            {/* Variable list */}
            <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
              {filteredVars.map((v) => (
                <button
                  key={v.name}
                  onClick={() => insertVariable(v.name)}
                  title={`${v.description}\nExample: ${v.example}`}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "5px 8px",
                    borderRadius: 5,
                    background: "none",
                    border: "none",
                    cursor: "pointer",
                    textAlign: "left",
                    fontSize: 11,
                    color: ss.textSecondary,
                    fontFamily: ss.fontMono,
                    transition: "background .1s",
                    width: "100%",
                  }}
                  onMouseEnter={(e) => {
                    (e.currentTarget as HTMLElement).style.background =
                      ss.bgRaised;
                  }}
                  onMouseLeave={(e) => {
                    (e.currentTarget as HTMLElement).style.background =
                      "transparent";
                  }}
                >
                  <span
                    style={{
                      fontFamily: ss.fontUI,
                      fontSize: 9,
                      color: ss.textMuted,
                      flexShrink: 0,
                    }}
                  >
                    {"{{"}
                  </span>
                  <span style={{ flex: 1 }}>{v.name}</span>
                  <span
                    style={{
                      fontFamily: ss.fontUI,
                      fontSize: 9,
                      color: ss.textMuted,
                      flexShrink: 0,
                    }}
                  >
                    {"}}"}
                  </span>
                </button>
              ))}
              {filteredVars.length === 0 && (
                <div
                  style={{
                    fontSize: 10,
                    color: ss.textMuted,
                    padding: 12,
                    textAlign: "center",
                  }}
                >
                  No variables in this category.
                </div>
              )}
            </div>
          </div>

          {/* ── RIGHT: Editor + Preview ──────────────────── */}
          <div
            style={{
              flex: 1,
              display: "flex",
              flexDirection: "column",
              overflow: "hidden",
            }}
          >
            {/* Toolbar */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 6,
                padding: "8px 14px",
                borderBottom: `1px solid ${ss.border}`,
                flexShrink: 0,
                flexWrap: "wrap",
              }}
            >
              {/* Template library */}
              <button
                onClick={() => setShowLibrary((p) => !p)}
                style={{
                  padding: "3px 8px",
                  borderRadius: 4,
                  background: showLibrary ? ss.accentBlueBg : ss.bgRaised,
                  border: `1px solid ${ss.border}`,
                  color: showLibrary ? ss.accentBlue : ss.textMuted,
                  fontSize: 10,
                  cursor: "pointer",
                  fontFamily: ss.fontUI,
                }}
              >
                📚 Templates
                {savedTemplates.length > 0 && ` (${savedTemplates.length})`}
              </button>

              {/* Preview toggle */}
              <button
                onClick={() => setShowPreview((p) => !p)}
                style={{
                  padding: "3px 8px",
                  borderRadius: 4,
                  background: showPreview ? ss.accentBlueBg : ss.bgRaised,
                  border: `1px solid ${ss.border}`,
                  color: showPreview ? ss.accentBlue : ss.textMuted,
                  fontSize: 10,
                  cursor: "pointer",
                  fontFamily: ss.fontUI,
                }}
              >
                {showPreview ? "✏️ Edit" : "👁 Preview"}
              </button>

              {/* Reset */}
              <button
                onClick={resetBody}
                style={{
                  padding: "3px 8px",
                  borderRadius: 4,
                  background: ss.bgRaised,
                  border: `1px solid ${ss.border}`,
                  color: ss.textMuted,
                  fontSize: 10,
                  cursor: "pointer",
                  fontFamily: ss.fontUI,
                }}
              >
                ↩ Reset
              </button>

              {/* Copy resolved */}
              <button
                onClick={copyResolved}
                style={{
                  padding: "3px 8px",
                  borderRadius: 4,
                  background: ss.bgRaised,
                  border: `1px solid ${ss.border}`,
                  color: copied ? ss.badgeOk : ss.textMuted,
                  fontSize: 10,
                  cursor: "pointer",
                  fontFamily: ss.fontUI,
                }}
              >
                {copied ? "✓ Copied!" : "📋 Copy Preview"}
              </button>

              {/* Variable count */}
              <span
                style={{
                  marginLeft: "auto",
                  fontSize: 9,
                  color: ss.textMuted,
                  fontFamily: ss.fontMono,
                }}
              >
                {usedVars.length} variable{usedVars.length !== 1 ? "s" : ""}{" "}
                used
                {validation.unknownVariables.length > 0 && (
                  <span
                    style={{ color: ss.badgeErr, marginLeft: 4 }}
                    title={`Unknown: ${validation.unknownVariables.join(", ")}`}
                  >
                    ⚠ {validation.unknownVariables.length}
                  </span>
                )}
              </span>
            </div>

            {/* Template library drawer */}
            {showLibrary && (
              <div
                style={{
                  borderBottom: `1px solid ${ss.border}`,
                  maxHeight: 160,
                  overflowY: "auto",
                  padding: "8px 14px",
                  background: ss.bgRaised,
                }}
              >
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    color: ss.textPrimary,
                    marginBottom: 8,
                  }}
                >
                  Saved Templates
                </div>

                {/* Save current as template */}
                <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
                  <input
                    onChange={(e) => setTemplateName(e.target.value)}
                    placeholder="Template name…"
                    style={{
                      flex: 1,
                      background: ss.bgSurface,
                      border: `1px solid ${ss.border}`,
                      borderRadius: 5,
                      padding: "5px 8px",
                      color: ss.textPrimary,
                      fontSize: 11,
                      fontFamily: ss.fontUI,
                      outline: "none",
                    }}
                    value={templateName}
                  />
                  <button
                    disabled={!templateName.trim() || !body.trim()}
                    onClick={() => {
                      if (templateName.trim() && body.trim()) {
                        onSaveTemplate?.(templateName.trim(), body);
                        setTemplateName("");
                      }
                    }}
                    style={{
                      padding: "5px 10px",
                      borderRadius: 5,
                      background: ss.accentBlueBg,
                      border: `1px solid ${ss.accentBlueBorder}`,
                      color: ss.accentBlue,
                      fontSize: 10,
                      cursor: "pointer",
                      fontFamily: ss.fontUI,
                      fontWeight: 600,
                      opacity:
                        templateName.trim() && body.trim() ? 1 : 0.5,
                    }}
                  >
                    + Save
                  </button>
                </div>

                {/* Template list */}
                {savedTemplates.length === 0 && (
                  <div
                    style={{
                      fontSize: 10,
                      color: ss.textMuted,
                      padding: 8,
                      textAlign: "center",
                    }}
                  >
                    No saved templates yet. Create one above.
                  </div>
                )}
                {savedTemplates.map((tpl) => (
                  <div
                    key={tpl.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      padding: "5px 8px",
                      borderRadius: 5,
                      marginBottom: 3,
                      background: ss.bgSurface,
                      border: `1px solid ${ss.borderSubtle}`,
                    }}
                  >
                    <button
                      onClick={() => loadTemplate(tpl)}
                      style={{
                        flex: 1,
                        textAlign: "left",
                        background: "none",
                        border: "none",
                        color: ss.textPrimary,
                        fontSize: 11,
                        cursor: "pointer",
                        fontFamily: ss.fontUI,
                        padding: 0,
                      }}
                    >
                      <span style={{ fontWeight: 500 }}>{tpl.name}</span>
                      <span
                        style={{
                          fontSize: 9,
                          color: ss.textMuted,
                          marginLeft: 8,
                          fontFamily: ss.fontMono,
                        }}
                      >
                        {new Date(tpl.updatedAt).toLocaleDateString()}
                      </span>
                    </button>
                    <button
                      onClick={() => onDeleteTemplate?.(tpl.id)}
                      title="Delete template"
                      style={{
                        background: "none",
                        border: "none",
                        color: ss.textMuted,
                        cursor: "pointer",
                        fontSize: 12,
                        padding: "1px 4px",
                        lineHeight: 1,
                      }}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Editor / Preview area */}
            <div style={{ flex: 1, padding: "10px 14px", overflow: "auto" }}>
              {showPreview ? (
                <div>
                  <div
                    style={{
                      fontSize: 10,
                      color: ss.textMuted,
                      marginBottom: 6,
                      fontFamily: ss.fontMono,
                      textTransform: "uppercase",
                      letterSpacing: ".05em",
                    }}
                  >
                    Resolved Output (demo values)
                  </div>
                  <pre
                    style={{
                      margin: 0,
                      padding: "10px 12px",
                      background: ss.bgRaised,
                      border: `1px solid ${ss.border}`,
                      borderRadius: 6,
                      fontSize: 11,
                      fontFamily: ss.fontMono,
                      color: ss.textPrimary,
                      lineHeight: 1.5,
                      whiteSpace: "pre-wrap",
                      wordBreak: "break-word",
                      maxHeight: 320,
                      overflow: "auto",
                    }}
                  >
                    {resolved}
                  </pre>
                  <div
                    style={{
                      fontSize: 9,
                      color: ss.textMuted,
                      marginTop: 6,
                      fontStyle: "italic",
                    }}
                  >
                    Preview uses demo values — actual values are resolved at
                    runtime based on session context.
                  </div>
                </div>
              ) : (
                <div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      marginBottom: 6,
                    }}
                  >
                    <span
                      style={{
                        fontSize: 10,
                        color: ss.textMuted,
                        fontFamily: ss.fontMono,
                        textTransform: "uppercase",
                        letterSpacing: ".05em",
                      }}
                    >
                      Body Template
                    </span>
                    {validation.unknownVariables.length > 0 && (
                      <span
                        style={{
                          fontSize: 9,
                          color: ss.badgeErr,
                          fontFamily: ss.fontMono,
                        }}
                      >
                        ⚠ Unknown variables:{" "}
                        {validation.unknownVariables.join(", ")}
                      </span>
                    )}
                  </div>
                  <textarea
                    ref={textareaRef}
                    onChange={(e) => setBody(e.target.value)}
                    placeholder='{
  "event": "alert",
  "machine": "{{pcName}}",
  "timestamp": "{{isoTimestamp}}",
  "message": "{{message}}"
}'
                    rows={14}
                    style={{
                      width: "100%",
                      background: ss.bgRaised,
                      border: `1px solid ${ss.border}`,
                      borderRadius: 6,
                      padding: "10px",
                      color: ss.textPrimary,
                      fontSize: 11,
                      fontFamily: ss.fontMono,
                      outline: "none",
                      resize: "vertical",
                      boxSizing: "border-box",
                      lineHeight: 1.5,
                      tabSize: 2,
                    }}
                    value={body}
                  />
                  <div
                    style={{
                      fontSize: 9,
                      color: ss.textMuted,
                      marginTop: 4,
                      fontFamily: ss.fontMono,
                    }}
                  >
                    Tip: Click a variable on the left to insert it at cursor
                    position.
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ── Footer ────────────────────────────────────── */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "10px 20px",
            borderTop: `1px solid ${ss.border}`,
            flexShrink: 0,
          }}
        >
          <div style={{ fontSize: 10, color: ss.textMuted, fontFamily: ss.fontMono }}>
            {body.length.toLocaleString()} chars ·{" "}
            {usedVars.length} variable{usedVars.length !== 1 ? "s" : ""}
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              onClick={onClose}
              style={{
                padding: "6px 14px",
                borderRadius: 6,
                background: "none",
                border: `1px solid ${ss.border}`,
                color: ss.textSecondary,
                fontSize: 11,
                cursor: "pointer",
                fontFamily: ss.fontUI,
              }}
            >
              Cancel
            </button>
            <button
              onClick={() => onSave(body)}
              style={{
                padding: "6px 20px",
                borderRadius: 6,
                background: ss.accentBlueBg,
                border: `1px solid ${ss.accentBlueBorder}`,
                color: ss.accentBlue,
                fontSize: 11,
                cursor: "pointer",
                fontFamily: ss.fontUI,
                fontWeight: 600,
              }}
            >
              Apply Template
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
