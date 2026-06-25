// ─── __TemplateEditor.tsx ─────────────────────────────────────
// JSON template editor with variable insertion buttons.
// Reusable component used by WebhookConfigPanel and TicketEditor.

import { useCallback, useRef } from "react";
import { ss } from "@/features/shell/theme";
import type { TemplateVariable } from "./types";

interface TemplateEditorProps {
  /** Optional hint text shown next to the label */
  hint?: string;
  /** Optional label above the editor */
  label?: string;
  /** Called when the template value changes */
  onChange: (template: string) => void;
  /** Placeholder text for the textarea */
  placeholder?: string;
  /** Number of rows for the textarea */
  rows?: number;
  /** The current template textarea value */
  template: string;
  /** Available variables to show as insertion buttons */
  variables: TemplateVariable[];
}

export function TemplateEditor({
  template,
  onChange,
  variables,
  label = "Body Template",
  placeholder = '{"event": "alert", "machine": "{{pcName}}"}',
  rows = 10,
  hint,
}: TemplateEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  /** Insert a variable at the current cursor position or replace selection */
  const insertVariable = useCallback(
    (variable: string) => {
      const ta = textareaRef.current;
      if (!ta) {
        return;
      }
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const before = template.slice(0, start);
      const after = template.slice(end);
      const newValue = `${before}${variable}${after}`;
      onChange(newValue);

      // Restore cursor position after the inserted variable
      requestAnimationFrame(() => {
        if (ta) {
          const pos = start + variable.length;
          ta.setSelectionRange(pos, pos);
          ta.focus();
        }
      });
    },
    [template, onChange]
  );

  return (
    <div>
      {/* Label row */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 6,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ fontSize: 11, color: ss.textSecondary }}>{label}</span>
          {hint && (
            <span
              style={{
                fontSize: 9,
                color: ss.textMuted,
                fontFamily: ss.fontMono,
              }}
            >
              {hint}
            </span>
          )}
        </div>
      </div>

      {/* Variable insertion buttons */}
      {variables.length > 0 && (
        <div
          aria-label="Template variable insertion buttons"
          role="toolbar"
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 4,
            marginBottom: 6,
            padding: "6px 8px",
            background: ss.bgRaised,
            borderRadius: 6,
            border: `1px solid ${ss.border}`,
          }}
        >
          {variables.map((v) => (
            <button
              aria-label={`Insert ${v.label}: ${v.value}`}
              key={v.value}
              onClick={() => insertVariable(v.value)}
              style={{
                padding: "3px 8px",
                borderRadius: 4,
                background: ss.accentBlueBg,
                border: `1px solid ${ss.accentBlueBorder}`,
                color: ss.accentBlue,
                fontSize: 10,
                cursor: "pointer",
                fontFamily: ss.fontMono,
                fontWeight: 600,
                whiteSpace: "nowrap",
              }}
              title={v.description ?? v.value}
            >
              {v.label}
            </button>
          ))}
        </div>
      )}

      {/* Textarea */}
      <textarea
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        ref={textareaRef}
        rows={rows}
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
        }}
        value={template}
      />
    </div>
  );
}
