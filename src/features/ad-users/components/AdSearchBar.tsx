import { ss } from "@/features/shell/theme";

interface AdSearchBarProps {
  adSearch: string;
  onAdSearchChange: (value: string) => void;
  onSearch: () => void;
  searching: boolean;
}

export function AdSearchBar({
  adSearch,
  searching,
  onAdSearchChange,
  onSearch,
}: AdSearchBarProps) {
  return (
    <div
      style={{
        display: "flex",
        gap: 8,
        marginBottom: 14,
        background: ss.bgSurface,
        border: `1px solid ${ss.border}`,
        borderRadius: 8,
        padding: 12,
      }}
    >
      <div style={{ flex: 1 }}>
        <div
          style={{
            fontSize: 10,
            color: ss.textMuted,
            marginBottom: 4,
            fontWeight: 600,
            textTransform: "uppercase",
            letterSpacing: ".06em",
          }}
        >
          Search Active Directory
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <div
            style={{
              flex: 1,
              display: "flex",
              alignItems: "center",
              gap: 8,
              background: ss.bgRaised,
              border: `1px solid ${ss.border}`,
              borderRadius: 6,
              padding: "0 10px",
              height: 32,
            }}
          >
            <svg
              fill="none"
              height="12"
              stroke={ss.textMuted}
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="12"
            >
              <circle cx="11" cy="11" r="8" />
              <line x1="21" x2="16.65" y1="21" y2="16.65" />
            </svg>
            <input
              onChange={(e) => onAdSearchChange(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && onSearch()}
              placeholder="Search by name, SAM, email, department..."
              style={{
                flex: 1,
                background: "none",
                border: "none",
                outline: "none",
                fontFamily: ss.fontUI,
                fontSize: 11,
                color: ss.textPrimary,
              }}
              value={adSearch}
            />
          </div>
          <button
            disabled={searching}
            onClick={onSearch}
            style={{
              padding: "0 16px",
              borderRadius: 6,
              background: ss.accentBlueBg,
              border: `1px solid ${ss.accentBlueBorder}`,
              color: ss.accentBlue,
              fontSize: 11,
              cursor: searching ? "wait" : "pointer",
              fontFamily: ss.fontUI,
              display: "flex",
              alignItems: "center",
              gap: 5,
            }}
          >
            {searching && (
              <svg
                fill="none"
                height="11"
                stroke="currentColor"
                strokeWidth="2.5"
                style={{ animation: "ss-spin .8s linear infinite" }}
                viewBox="0 0 24 24"
                width="11"
              >
                <path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
                <polyline points="21 3 21 9 15 9" />
              </svg>
            )}
            Search AD
          </button>
        </div>
      </div>
    </div>
  );
}
