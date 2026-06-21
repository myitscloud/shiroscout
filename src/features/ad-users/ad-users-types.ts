export type ActionState = "idle" | "running" | "done" | "error";

export interface ADUser {
  department: string;
  displayName: string;
  email: string;
  enabled: boolean;
  groups: string[];
  lastLogon: string;
  locked: boolean;
  ou: string;
  passwordExpired: boolean;
  samAccount: string;
  title: string;
}
