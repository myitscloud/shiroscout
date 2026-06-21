// src/hooks/use-session-recorder.ts
//
// React hook for session recording (Phase 2 — Item 9).
// Provides auto-recording of PS commands, health snapshots, system snapshots,
// and fix applications. Call useSessionRecorder() once at the app root to
// auto-start the session and wire up recording.

import { useCallback, useEffect, useRef, useState } from "react";
import {
  type FixAppliedPayload,
  type HealthSnapshotPayload,
  type PsCommandPayload,
  type SessionEvent,
  type SessionStartPayload,
  type SessionSummary,
  type SystemSnapshotPayload,
  sessionExportHtml,
  sessionExportJson,
  sessionGetSummary,
  sessionQueryEvents,
  sessionRecordFixApplied,
  sessionRecordHealthSnapshot,
  sessionRecordPsCommand,
  sessionRecordSystemSnapshot,
  sessionStart,
} from "@/lib/tauri-commands";

export interface UseSessionRecorderOptions {
  /** Whether to auto-start the session on mount. Default: true. */
  autoStart?: boolean;
  /** Computer name to record. */
  computerName: string;
  /** Domain or workgroup name. */
  domain: string;
  /** Currently logged-in user. */
  loggedUser: string;
  /** PC manufacturer. */
  manufacturer: string;
  /** PC model. */
  model: string;
  /** OS caption (e.g. "Windows 11 Pro"). */
  osCaption: string;
  /** OS version string (e.g. "10.0.19045"). */
  osVersion: string;
  /** Serial number. */
  serial: string;
}

export interface UseSessionRecorderResult {
  /** Error message if something went wrong. */
  error: string | null;
  /** All events in the current session. */
  events: SessionEvent[];
  /** Export the session as HTML. Returns the file path. */
  exportHtml: () => Promise<string>;
  /** Export the session as JSON. Returns the file path. */
  exportJson: () => Promise<string>;
  /** Whether the session is currently loading. */
  loading: boolean;
  /** Record a fix applied. */
  recordFixApplied: (payload: FixAppliedPayload) => Promise<void>;
  /** Record a health snapshot. */
  recordHealthSnapshot: (payload: HealthSnapshotPayload) => Promise<void>;
  /** Record a PS command execution. */
  recordPsCommand: (payload: PsCommandPayload) => Promise<void>;
  /** Record a system snapshot. */
  recordSystemSnapshot: (payload: SystemSnapshotPayload) => Promise<void>;
  /** Refresh the events list from the backend. */
  refreshEvents: () => Promise<void>;
  /** Refresh the session summary from the backend. */
  refreshSummary: () => Promise<void>;
  /** The current session ID, or null if not started. */
  sessionId: string | null;
  /** Start the session manually. */
  start: () => Promise<string>;
  /** Whether the session has been started. */
  started: boolean;
  /** The current session summary. */
  summary: SessionSummary | null;
}

/**
 * Hook for session recording. Call once at the app root to auto-start
 * the session and get recording functions for PS commands, health
 * snapshots, system snapshots, and fix applications.
 */
export function useSessionRecorder(
  options: UseSessionRecorderOptions
): UseSessionRecorderResult {
  const {
    computerName,
    osVersion,
    osCaption,
    loggedUser,
    domain,
    manufacturer,
    model,
    serial,
    autoStart = true,
  } = options;

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [started, setStarted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [events, setEvents] = useState<SessionEvent[]>([]);
  const startedRef = useRef(false);

  const start = useCallback(async (): Promise<string> => {
    if (startedRef.current) {
      return sessionId ?? "";
    }
    setLoading(true);
    setError(null);
    try {
      const payload: SessionStartPayload = {
        osVersion,
        osCaption,
        loggedUser,
        domain,
        manufacturer,
        model,
        serial,
      };
      const id = await sessionStart(computerName, payload);
      setSessionId(id);
      setStarted(true);
      startedRef.current = true;
      return id;
    } catch (err) {
      const msg = String(err);
      setError(msg);
      throw err;
    } finally {
      setLoading(false);
    }
  }, [
    computerName,
    osVersion,
    osCaption,
    loggedUser,
    domain,
    manufacturer,
    model,
    serial,
    sessionId,
  ]);

  const recordPsCommand = useCallback(
    async (payload: PsCommandPayload): Promise<void> => {
      if (!startedRef.current) {
        return;
      }
      try {
        await sessionRecordPsCommand(payload);
      } catch (err) {
        console.warn("[SessionRecorder] Failed to record PS command:", err);
      }
    },
    []
  );

  const recordHealthSnapshot = useCallback(
    async (payload: HealthSnapshotPayload): Promise<void> => {
      if (!startedRef.current) {
        return;
      }
      try {
        await sessionRecordHealthSnapshot(payload);
      } catch (err) {
        console.warn(
          "[SessionRecorder] Failed to record health snapshot:",
          err
        );
      }
    },
    []
  );

  const recordSystemSnapshot = useCallback(
    async (payload: SystemSnapshotPayload): Promise<void> => {
      if (!startedRef.current) {
        return;
      }
      try {
        await sessionRecordSystemSnapshot(payload);
      } catch (err) {
        console.warn(
          "[SessionRecorder] Failed to record system snapshot:",
          err
        );
      }
    },
    []
  );

  const recordFixApplied = useCallback(
    async (payload: FixAppliedPayload): Promise<void> => {
      if (!startedRef.current) {
        return;
      }
      try {
        await sessionRecordFixApplied(payload);
      } catch (err) {
        console.warn("[SessionRecorder] Failed to record fix applied:", err);
      }
    },
    []
  );

  const refreshSummary = useCallback(async (): Promise<void> => {
    if (!startedRef.current) {
      return;
    }
    try {
      const s = await sessionGetSummary();
      setSummary(s);
    } catch (err) {
      console.warn("[SessionRecorder] Failed to refresh summary:", err);
    }
  }, []);

  const refreshEvents = useCallback(async (): Promise<void> => {
    if (!startedRef.current) {
      return;
    }
    try {
      const evts = await sessionQueryEvents();
      setEvents(evts);
    } catch (err) {
      console.warn("[SessionRecorder] Failed to refresh events:", err);
    }
  }, []);

  const exportHtml = useCallback(async (): Promise<string> => {
    return sessionExportHtml();
  }, []);

  const exportJson = useCallback(async (): Promise<string> => {
    return sessionExportJson();
  }, []);

  // Auto-start on mount
  useEffect(() => {
    if (autoStart && !startedRef.current) {
      start().catch((err) => {
        console.warn("[SessionRecorder] Auto-start failed:", err);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart]);

  return {
    sessionId,
    started,
    loading,
    error,
    summary,
    events,
    start,
    recordPsCommand,
    recordHealthSnapshot,
    recordSystemSnapshot,
    recordFixApplied,
    refreshSummary,
    refreshEvents,
    exportHtml,
    exportJson,
  };
}
