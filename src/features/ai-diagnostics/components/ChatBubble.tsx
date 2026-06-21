import type { ChatMessage } from "@/features/ai-diagnostics/types";
import { ss } from "@/features/shell/theme";

interface ChatBubbleProps {
  message: ChatMessage;
}

export function ChatBubble({ message }: ChatBubbleProps) {
  const isUser = message.role === "user";
  const isSystem = message.role === "system";

  if (isSystem) {
    return (
      <div
        style={{ display: "flex", justifyContent: "center", marginBottom: 8 }}
      >
        <div
          style={{
            background: ss.bgRaised,
            border: `1px solid ${ss.border}`,
            borderRadius: 12,
            padding: "6px 14px",
            fontSize: 10,
            color: ss.textMuted,
            fontFamily: ss.fontUI,
            maxWidth: "80%",
            textAlign: "center",
            lineHeight: 1.5,
          }}
        >
          {message.content}
        </div>
      </div>
    );
  }

  const renderContent = (content: unknown) => {
    const safe = typeof content === "string" ? content : String(content ?? "");
    const parts = safe.split(/(```[\s\S]*?```)/g);
    return parts.map((part, i) => {
      if (part.startsWith("```")) {
        const code = part.replace(/```(\w+)?\n?/, "").replace(/```$/, "");
        return (
          <div
            key={`code-${i}`}
            style={{
              background: ss.bgBase,
              border: `1px solid ${ss.border}`,
              borderRadius: 6,
              padding: "8px 10px",
              marginTop: 6,
              marginBottom: 6,
              fontFamily: ss.fontMono,
              fontSize: 10,
              color: ss.badgeOk,
              whiteSpace: "pre-wrap",
              wordBreak: "break-all",
              lineHeight: 1.6,
            }}
          >
            {code}
          </div>
        );
      }
      const boldParts = part.split(/(\*\*.*?\*\*)/g);
      return (
        <span key={`text-${i}`}>
          {boldParts.map((bp, j) => {
            if (bp.startsWith("**") && bp.endsWith("**")) {
              return (
                <strong key={`bold-${j}`} style={{ color: ss.textPrimary }}>
                  {bp.slice(2, -2)}
                </strong>
              );
            }
            return <span key={`normal-${j}`}>{bp}</span>;
          })}
        </span>
      );
    });
  };

  return (
    <div
      style={{
        display: "flex",
        flexDirection: isUser ? "row-reverse" : "row",
        alignItems: "flex-end",
        gap: 8,
        marginBottom: 10,
        animation: "fadeIn .2s ease-out",
      }}
    >
      <div
        aria-hidden="true"
        style={{
          width: 28,
          height: 28,
          borderRadius: "50%",
          background: isUser ? ss.accentBlueBg : ss.bgRaised,
          border: `1px solid ${isUser ? ss.accentBlueBorder : ss.border}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          fontSize: 12,
        }}
      >
        {isUser ? (
          <svg
            aria-hidden="true"
            fill="none"
            height="14"
            stroke={ss.accentBlue}
            strokeWidth="2"
            viewBox="0 0 24 24"
            width="14"
          >
            <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" />
            <circle cx="12" cy="7" r="4" />
          </svg>
        ) : (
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
        )}
      </div>

      <article
        aria-label={`${message.role} message`}
        style={{
          maxWidth: "75%",
          background: isUser ? ss.accentBlueBg : ss.bgSurface,
          border: `1px solid ${isUser ? ss.accentBlueBorder : ss.border}`,
          borderRadius: isUser ? "12px 12px 2px 12px" : "12px 12px 12px 2px",
          padding: "8px 12px",
          fontSize: 11,
          color: ss.textPrimary,
          fontFamily: ss.fontUI,
          lineHeight: 1.6,
          wordBreak: "break-word",
        }}
      >
        {renderContent(message.content)}
        <time
          dateTime={message.ts}
          style={{
            display: "block",
            fontSize: 8,
            color: ss.textMuted,
            marginTop: 4,
            textAlign: isUser ? "right" : "left",
            fontFamily: ss.fontMono,
          }}
        >
          {message.ts}
        </time>
      </article>
    </div>
  );
}
