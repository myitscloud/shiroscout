import type { SecurityEvent, EventCategory } from "./security-logs-types";

export const CATEGORY_LABELS: Record<EventCategory, string> = {
  Logon: "Logon",
  Logoff: "Logoff",
  AccountLockout: "Lockout",
  PrivilegeUse: "Privilege",
  PolicyChange: "Policy",
  ObjectAccess: "Object",
};

export function filterEvents(
  events: SecurityEvent[],
  outcomeFilter: "All" | "Success" | "Failure" | "Audit",
  categoryFilter: EventCategory | "All",
  search: string,
): SecurityEvent[] {
  return events.filter((e) => {
    const matchOutcome =
      outcomeFilter === "All" || e.outcome === outcomeFilter;
    const matchCategory =
      categoryFilter === "All" || e.category === categoryFilter;
    const q = search.toLowerCase();
    const matchSearch =
      !q ||
      e.account.toLowerCase().includes(q) ||
      e.ip.includes(q) ||
      String(e.eventId).includes(q);
    return matchOutcome && matchCategory && matchSearch;
  });
}