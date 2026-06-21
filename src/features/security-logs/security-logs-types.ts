export type EventCategory =
  | "Logon"
  | "Logoff"
  | "AccountLockout"
  | "PrivilegeUse"
  | "PolicyChange"
  | "ObjectAccess";

export interface SecurityEvent {
  account: string;
  category: EventCategory;
  computer: string;
  details: string;
  eventId: number;
  id: number;
  ip: string;
  outcome: "Success" | "Failure" | "Audit";
  time: string;
}

export type AccessState = "ok" | "denied" | "loading" | "empty";
