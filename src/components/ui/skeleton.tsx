import type React from "react";

interface SkeletonProps {
  width?: string | number;
  height?: string | number;
  borderRadius?: string | number;
  style?: React.CSSProperties;
}

export function Skeleton({
  width = "100%",
  height = 20,
  borderRadius = 4,
  style,
}: SkeletonProps) {
  return (
    <>
      <style>{`@keyframes ss-skeleton-pulse{0%,100%{opacity:0.4}50%{opacity:1}}`}</style>
      <div
        style={{
          width,
          height,
          borderRadius,
          background: "var(--ss-bgRaised, #1c2128)",
          animation: "ss-skeleton-pulse 1.5s ease-in-out infinite",
          ...style,
        }}
      />
    </>
  );
}