import { useContext } from "react";
import { EnvironmentContext } from "./environment-provider";

// ─── Re-export everything so other files import from one place ─
export type {
  EnvironmentContextValue,
  LogEntry,
  NetworkInfo,
} from "./environment-provider";

// ─── Hook ─────────────────────────────────────────────────────
export function useEnvironment() {
  const ctx = useContext(EnvironmentContext);
  if (!ctx) {
    throw new Error("useEnvironment must be used within EnvironmentProvider");
  }
  return ctx;
}
