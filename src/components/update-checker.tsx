// src/components/update-checker.tsx
// Tauri v2 updater — checks for updates on startup and periodically.
// Shows a notification badge in the navbar when an update is available.

import { relaunch } from "@tauri-apps/plugin-process";
import { check } from "@tauri-apps/plugin-updater";
import { useCallback, useEffect, useState } from "react";
import { useSs } from "@/features/shell/theme";

// ─── Types ────────────────────────────────────────────────────
interface UpdateInfo {
  available: boolean;
  body?: string;
  date?: string;
  version?: string;
}

// ─── Hook ──────────────────────────────────────────────────────
export function useUpdateChecker() {
  const [update, setUpdate] = useState<UpdateInfo>({ available: false });
  const [checking, setChecking] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState(0);

  const doCheck = useCallback(async () => {
    if (checking) {
      return;
    }
    setChecking(true);
    try {
      const result = await check();
      if (result?.available) {
        setUpdate({
          available: true,
          version: result.version,
          body: result.body,
          date: result.date,
        });
      } else {
        setUpdate({ available: false });
      }
    } catch {
      // Silently fail — no update server configured yet, or offline
      setUpdate({ available: false });
    } finally {
      setChecking(false);
    }
  }, [checking]);

  const doInstall = useCallback(async () => {
    if (downloading || !update.available) {
      return;
    }
    setDownloading(true);
    setProgress(0);
    try {
      const result = await check();
      if (!result?.available) {
        setUpdate({ available: false });
        setDownloading(false);
        return;
      }
      // Track download progress via chunk accumulation
      let downloaded = 0;
      await result.downloadAndInstall((event) => {
        if (event.event === "Progress") {
          downloaded += event.data.chunkLength;
          // Show indeterminate progress (capped at 95% until install completes)
          const pct = Math.min(
            95,
            Math.round((downloaded / (downloaded + 1)) * 100)
          );
          setProgress(pct);
        }
      });
      setProgress(100);
      // Relaunch after install
      await relaunch();
    } catch {
      setDownloading(false);
    }
  }, [downloading, update.available]);

  // Check for updates on mount
  useEffect(() => {
    doCheck();
    // Re-check every 30 minutes
    const interval = setInterval(doCheck, 30 * 60 * 1000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { update, checking, downloading, progress, doCheck, doInstall };
}

// ─── Update notification button ────────────────────────────────
interface UpdateBadgeProps {
  checking: boolean;
  downloading: boolean;
  onDismiss: () => void;
  onInstall: () => void;
  progress: number;
  update: UpdateInfo;
}

export function UpdateBadge({
  update,
  checking,
  downloading,
  progress,
  onInstall,
  onDismiss,
}: UpdateBadgeProps) {
  const ss = useSs();
  const [showPanel, setShowPanel] = useState(false);

  if (!(update.available || checking)) {
    return null;
  }

  return (
    <div style={{ position: "relative", flexShrink: 0 }}>
      {/* Badge button */}
      <button
        onClick={() => setShowPanel((p) => !p)}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 5,
          height: 28,
          padding: "0 10px",
          background: showPanel ? ss.bgActive : ss.bgRaised,
          border: `1px solid ${showPanel ? ss.accentBlueBorder : ss.border}`,
          borderRadius: 6,
          color: ss.accentBlue,
          fontSize: 12,
          cursor: "pointer",
          transition: "all .15s",
          fontFamily: ss.fontUI,
          flexShrink: 0,
          animation: checking
            ? "recheck-pulse 1s ease-in-out infinite"
            : "none",
        }}
        title={
          checking
            ? "Checking for updates…"
            : `Update v${update.version} available`
        }
      >
        {/* Download icon */}
        <svg
          fill="none"
          height="13"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2"
          viewBox="0 0 24 24"
          width="13"
        >
          <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
          <polyline points="7 10 12 15 17 10" />
          <line x1="12" x2="12" y1="15" y2="3" />
        </svg>
        {checking
          ? "Checking…"
          : downloading
            ? `${Math.round(progress)}%`
            : `v${update.version}`}
      </button>

      {/* Dropdown panel */}
      {showPanel && update.available && !downloading && (
        <div
          style={{
            position: "absolute",
            top: "calc(100% + 8px)",
            right: 0,
            background: ss.bgSurface,
            border: `1px solid ${ss.border}`,
            borderRadius: 8,
            padding: "12px 14px",
            width: 320,
            zIndex: 9999,
            boxShadow: "0 8px 24px rgba(0,0,0,.5)",
            fontFamily: ss.fontUI,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: 10,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
              <svg
                fill="none"
                height="14"
                stroke={ss.accentBlue}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                viewBox="0 0 24 24"
                width="14"
              >
                <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" x2="12" y1="15" y2="3" />
              </svg>
              <span
                style={{
                  fontSize: 12,
                  fontWeight: 600,
                  color: ss.textPrimary,
                }}
              >
                Update Available
              </span>
              <span
                style={{
                  fontSize: 9,
                  padding: "1px 6px",
                  borderRadius: 10,
                  fontWeight: 600,
                  background: ss.badgeInfoBg,
                  color: ss.badgeInfo,
                  fontFamily: ss.fontMono,
                }}
              >
                v{update.version}
              </span>
            </div>
            <button
              onClick={() => {
                setShowPanel(false);
                onDismiss();
              }}
              style={{
                background: "none",
                border: "none",
                color: ss.textMuted,
                cursor: "pointer",
                fontSize: 16,
              }}
            >
              ×
            </button>
          </div>

          {update.body && (
            <div
              style={{
                fontSize: 11,
                color: ss.textSecondary,
                lineHeight: 1.5,
                marginBottom: 12,
                maxHeight: 120,
                overflowY: "auto",
                whiteSpace: "pre-wrap",
              }}
            >
              {update.body}
            </div>
          )}

          {update.date && (
            <div
              style={{
                fontSize: 10,
                color: ss.textMuted,
                marginBottom: 10,
                fontFamily: ss.fontMono,
              }}
            >
              Released: {new Date(update.date).toLocaleDateString()}
            </div>
          )}

          <div style={{ display: "flex", gap: 8 }}>
            <button
              onClick={() => {
                onInstall();
                setShowPanel(false);
              }}
              style={{
                flex: 1,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 5,
                height: 30,
                background: ss.accentBlueBg,
                border: `1px solid ${ss.accentBlueBorder}`,
                borderRadius: 6,
                color: ss.accentBlue,
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
                fontFamily: ss.fontUI,
                transition: "all .15s",
              }}
            >
              <svg
                fill="none"
                height="12"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                viewBox="0 0 24 24"
                width="12"
              >
                <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" x2="12" y1="15" y2="3" />
              </svg>
              Download & Install
            </button>
            <button
              onClick={() => setShowPanel(false)}
              style={{
                height: 30,
                padding: "0 12px",
                background: ss.bgRaised,
                border: `1px solid ${ss.border}`,
                borderRadius: 6,
                color: ss.textSecondary,
                fontSize: 12,
                cursor: "pointer",
                fontFamily: ss.fontUI,
              }}
            >
              Later
            </button>
          </div>
        </div>
      )}

      {/* Download progress panel */}
      {showPanel && downloading && (
        <div
          style={{
            position: "absolute",
            top: "calc(100% + 8px)",
            right: 0,
            background: ss.bgSurface,
            border: `1px solid ${ss.border}`,
            borderRadius: 8,
            padding: "12px 14px",
            width: 280,
            zIndex: 9999,
            boxShadow: "0 8px 24px rgba(0,0,0,.5)",
            fontFamily: ss.fontUI,
          }}
        >
          <div
            style={{
              fontSize: 12,
              fontWeight: 600,
              color: ss.textPrimary,
              marginBottom: 10,
            }}
          >
            Downloading Update…
          </div>
          <div
            style={{
              width: "100%",
              height: 6,
              background: ss.bgRaised,
              borderRadius: 3,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: `${Math.round(progress)}%`,
                height: "100%",
                background: ss.accentBlue,
                borderRadius: 3,
                transition: "width .3s ease",
              }}
            />
          </div>
          <div
            style={{
              fontSize: 10,
              color: ss.textMuted,
              marginTop: 6,
              textAlign: "right",
              fontFamily: ss.fontMono,
            }}
          >
            {Math.round(progress)}%
          </div>
        </div>
      )}
    </div>
  );
}
