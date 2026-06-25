// src/features/notifications/types.ts
//
// Types for the ShiroScout Notification Center.

export type NotificationSeverity = "info" | "success" | "warning" | "error";

export interface Notification {
  /** Unique ID */
  id: string;
  /** Severity level */
  severity: NotificationSeverity;
  /** Title text */
  title: string;
  /** Optional detail message */
  message?: string;
  /** ISO 8601 timestamp */
  timestamp: string;
  /** Optional route to navigate to on click */
  route?: string;
  /** Optional action label (e.g. "View", "Retry") */
  actionLabel?: string;
  /** Whether the notification has been read */
  read: boolean;
  /** Auto-dismiss after this many ms (0 = persist) */
  autoDismissMs?: number;
  /** Optional source page/feature name */
  source?: string;
}

export type NotificationAction =
  | { type: "ADD"; notification: Notification }
  | { type: "DISMISS"; id: string }
  | { type: "MARK_READ"; id: string }
  | { type: "MARK_ALL_READ" }
  | { type: "CLEAR_ALL" };