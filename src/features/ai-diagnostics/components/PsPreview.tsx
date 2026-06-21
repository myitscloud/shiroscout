import { useState } from "react";
import { ss } from "@/features/shell/theme";

interface PsPreviewProps {
  cmd: string;
}

export function PsPreview({ cmd }: PsPreviewProps) {
  const [copied, setCopied] = useState(false);

  return (
    <div
      style={{
        background: ss.bgBase,
        border: `1px solid ${ss.border}`,
        borderRadius: 6,
        padding: "8px 10px",
        marginTop: 8,
        position: "relative",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 4,
        }}
      >
        <span
          style={{
            fontSize: 9,
            color: ss.textMuted,
            fontFamily: ss.fontMono,
            textTransform: "uppercase",
            letterSpacing: ".06em",
          }}
        >
          PowerShell Command
        </span>
        <button
          aria-label="Copy PowerShell command to clipboard"
          onClick={() => {
            navigator.clipboard.writeText(cmd);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
          style={{
            background: "none",
            border: "none",
            cursor: "pointer",
            fontSize: 9,
            color: copied ? ss.ledGreen : ss.textMuted,
            fontFamily: ss.fontUI,
          }}
        >
          {copied ? "✓ Copied" : "Copy"}
        </button>
      </div>
      <div
        style={{
          fontFamily: ss.fontMono,
          fontSize: 10,
          color: ss.badgeOk,
          wordBreak: "break-all",
          lineHeight: 1.6,
        }}
      >
        <span style={{ color: ss.accentBlue }}>{"PS> "}</span>
        {cmd}
      </div>
    </div>
  );
}
