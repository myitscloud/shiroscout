import { ss } from "@/features/shell/theme";

interface LevelMeta {
  autoRun: boolean;
  bg: string;
  border: string;
  color: string;
  desc: string;
  label: string;
}

interface ConfidenceBarProps {
  meta: LevelMeta;
  value: number;
}

export function ConfidenceBar({ meta, value }: ConfidenceBarProps) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <div
        style={{
          flex: 1,
          height: 4,
          background: ss.bgActive,
          borderRadius: 2,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${value}%`,
            background: meta.color,
            borderRadius: 2,
            transition: "width .5s",
          }}
        />
      </div>
      <span
        style={{
          fontFamily: ss.fontMono,
          fontSize: 11,
          fontWeight: 600,
          color: meta.color,
          flexShrink: 0,
        }}
      >
        {value}%
      </span>
    </div>
  );
}
