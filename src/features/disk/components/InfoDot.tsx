import { useState } from "react";
import { ss } from "@/features/shell/theme";

// ─── InfoDot Component ────────────────────────────────────────
interface InfoDotProps {
  info: string;
}

export function InfoDot({ info }: InfoDotProps) {
  const [show, setShow] = useState(false);
  return (
    <span style={{ position: "relative", flexShrink: 0, marginLeft: 2 }}>
      <button
        aria-label="More info"
        onMouseEnter={() => setShow(true)}
        onMouseLeave={() => setShow(false)}
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          width: 13,
          height: 13,
          borderRadius: "50%",
          background: ss.bgActive,
          border: `1px solid ${ss.border}`,
          color: ss.textMuted,
          fontSize: 8,
          fontWeight: 700,
          cursor: "default",
          userSelect: "none",
          fontFamily: ss.fontMono,
          padding: 0,
        }}
        type="button"
      >
        i
      </button>
      {show && (
        <div
          style={{
            position: "absolute",
            right: 0,
            bottom: "calc(100% + 6px)",
            background: "#1c2128",
            border: `1px solid ${ss.border}`,
            borderRadius: 6,
            padding: "8px 10px",
            fontSize: 10,
            color: ss.textSecondary,
            lineHeight: 1.6,
            width: 220,
            zIndex: 200,
            boxShadow: "0 4px 16px rgba(0,0,0,.5)",
            pointerEvents: "none",
            whiteSpace: "normal",
          }}
        >
          {info}
        </div>
      )}
    </span>
  );
}
