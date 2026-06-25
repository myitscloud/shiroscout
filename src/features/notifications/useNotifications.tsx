// src/features/notifications/useNotifications.ts
//
// React context + hook for the ShiroScout Notification Center.
// Provides global notification state and actions (add, dismiss, mark read, clear).

import { createContext, useContext, useReducer, useCallback } from "react";
import type { Notification, NotificationAction, NotificationSeverity } from "./types";

// ─── Reducer ──────────────────────────────────────────────────

function notificationReducer(
  state: Notification[],
  action: NotificationAction
): Notification[] {
  switch (action.type) {
    case "ADD":
      return [action.notification, ...state];
    case "DISMISS":
      return state.filter((n) => n.id !== action.id);
    case "MARK_READ":
      return state.map((n) =>
        n.id === action.id ? { ...n, read: true } : n
      );
    case "MARK_ALL_READ":
      return state.map((n) => ({ ...n, read: true }));
    case "CLEAR_ALL":
      return [];
    default:
      return state;
  }
}

// ─── Auto-dismiss handler ─────────────────────────────────────

let _idCounter = 0;
function nextId(): string {
  _idCounter += 1;
  return `notif-${Date.now()}-${_idCounter}`;
}

// ─── Context ──────────────────────────────────────────────────

export interface NotificationContextValue {
  notifications: Notification[];
  addNotification: (
    severity: NotificationSeverity,
    title: string,
    opts?: {
      message?: string;
      route?: string;
      actionLabel?: string;
      autoDismissMs?: number;
      source?: string;
    }
  ) => string;
  dismissNotification: (id: string) => void;
  markRead: (id: string) => void;
  markAllRead: () => void;
  clearAll: () => void;
  unreadCount: number;
}

const NotificationContext = createContext<NotificationContextValue | null>(null);

// ─── Provider ─────────────────────────────────────────────────

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const [notifications, dispatch] = useReducer(notificationReducer, []);

  const addNotification = useCallback(
    (
      severity: NotificationSeverity,
      title: string,
      opts?: {
        message?: string;
        route?: string;
        actionLabel?: string;
        autoDismissMs?: number;
        source?: string;
      }
    ): string => {
      const id = nextId();
      const notification: Notification = {
        id,
        severity,
        title,
        message: opts?.message,
        timestamp: new Date().toISOString(),
        route: opts?.route,
        actionLabel: opts?.actionLabel,
        read: false,
        autoDismissMs: opts?.autoDismissMs ?? 0,
        source: opts?.source,
      };
      dispatch({ type: "ADD", notification });

      // Auto-dismiss if configured
      if (notification.autoDismissMs && notification.autoDismissMs > 0) {
        setTimeout(() => {
          dispatch({ type: "DISMISS", id });
        }, notification.autoDismissMs);
      }

      return id;
    },
    []
  );

  const dismissNotification = useCallback((id: string) => {
    dispatch({ type: "DISMISS", id });
  }, []);

  const markRead = useCallback((id: string) => {
    dispatch({ type: "MARK_READ", id });
  }, []);

  const markAllRead = useCallback(() => {
    dispatch({ type: "MARK_ALL_READ" });
  }, []);

  const clearAll = useCallback(() => {
    dispatch({ type: "CLEAR_ALL" });
  }, []);

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        addNotification,
        dismissNotification,
        markRead,
        markAllRead,
        clearAll,
        unreadCount,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

// ─── Hook ─────────────────────────────────────────────────────

export function useNotifications(): NotificationContextValue {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error("useNotifications must be used within a NotificationProvider");
  }
  return ctx;
}