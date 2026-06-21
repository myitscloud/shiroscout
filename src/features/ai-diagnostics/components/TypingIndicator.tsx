import { ss } from "@/features/shell/theme";

export function TypingIndicator() {
  return (
    <div
      aria-label="AI is generating a response"
      aria-live="polite"
      role="status"
      style={{
        display: "flex",
        alignItems: "flex-end",
        gap: 8,
        marginBottom: 10,
      }}
    >
      <div
        aria-hidden="true"
        style={{
          width: 28,
          height: 28,
          borderRadius: "50%",
          background: ss.bgRaised,
          border: `1px solid ${ss.border}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        }}
      >
        <svg
          aria-hidden="true"
          fill="none"
          height="14"
          stroke="#a371f7"
          strokeWidth="2"
          viewBox="0 0 24 24"
          width="14"
        >
          <rect height="14" rx="2" width="20" x="2" y="3" />
          <path d="M8 21h8M12 17v4" />
          <path d="M9 8l2 2-2 2M13 10h3" />
        </svg>
      </div>
      <div
        style={{
          background: ss.bgSurface,
          border: `1px solid ${ss.border}`,
          borderRadius: "12px 12px 12px 2px",
          padding: "10px 14px",
          display: "flex",
          gap: 4,
          alignItems: "center",
        }}
      >
        <span
          style={{
            width: 6,
            height: 6,
            borderRadius: "50%",
            background: ss.textMuted,
            animation: "ss-bounce 1.4s infinite ease-in-out both",
          }}
        />
        <span
          style={{
            width: 6,
            height: 6,
            borderRadius: "50%",
            background: ss.textMuted,
            animation: "ss-bounce 1.4s infinite ease-in-out both",
            animationDelay: "0.16s",
          }}
        />
        <span
          style={{
            width: 6,
            height: 6,
            borderRadius: "50%",
            background: ss.textMuted,
            animation: "ss-bounce 1.4s infinite ease-in-out both",
            animationDelay: "0.32s",
          }}
        />
      </div>
    </div>
  );
}
