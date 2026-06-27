// src/hooks/useFeatureError.ts
// F-11: Universal error feedback hook for feature components.
// Provides a consistent pattern for handling Tauri invocation errors
// with toast notifications and console logging.
import { useCallback } from "react";
import { useToast } from "@/components/notifications/useToast";

export interface FeatureErrorOptions {
  /** Custom error message prefix (default: "Operation failed") */
  prefix?: string;
  /** Whether to also log to console (default: true) */
  logToConsole?: boolean;
}

/**
 * Hook that returns a typed error handler for feature components.
 *
 * @example
 * ```tsx
 * const onError = useFeatureError({ prefix: "Failed to load services" });
 * const data = await getServices().catch(onError);
 * ```
 */
export function useFeatureError(options?: FeatureErrorOptions) {
  const toast = useToast();
  const prefix = options?.prefix ?? "Operation failed";
  const logToConsole = options?.logToConsole ?? true;

  const onError = useCallback(
    (error: unknown): undefined => {
      const message =
        error instanceof Error
          ? error.message
          : typeof error === "string"
            ? error
            : "An unexpected error occurred";

      if (logToConsole) {
        console.error(`[${prefix}]`, error);
      }

      toast.error(`${prefix}: ${message}`);
      return undefined;
    },
    [prefix, logToConsole, toast]
  );

  return onError;
}

export default useFeatureError;
