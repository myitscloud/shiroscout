import type { ADUser } from "./ad-users-types";

export const AD_USERS: ADUser[] = [
  {
    samAccount: "jsmith",
    displayName: "John Smith",
    email: "jsmith@corp.local",
    department: "IT",
    title: "Systems Administrator",
    enabled: true,
    locked: false,
    passwordExpired: false,
    lastLogon: "Today 09:01",
    groups: ["Domain Admins", "IT Staff", "VPN Users"],
    ou: "OU=IT,DC=corp,DC=local",
  },
  {
    samAccount: "jdoe",
    displayName: "Jane Doe",
    email: "jdoe@corp.local",
    department: "HR",
    title: "HR Coordinator",
    enabled: true,
    locked: true,
    passwordExpired: false,
    lastLogon: "Yesterday",
    groups: ["Domain Users", "HR Staff"],
    ou: "OU=HR,DC=corp,DC=local",
  },
  {
    samAccount: "bwilliams",
    displayName: "Bob Williams",
    email: "bwilliams@corp.local",
    department: "Finance",
    title: "Financial Analyst",
    enabled: true,
    locked: false,
    passwordExpired: true,
    lastLogon: "05/24 14:30",
    groups: ["Domain Users", "Finance", "VPN Users"],
    ou: "OU=Finance,DC=corp,DC=local",
  },
  {
    samAccount: "mgarcia",
    displayName: "Maria Garcia",
    email: "mgarcia@corp.local",
    department: "Sales",
    title: "Sales Manager",
    enabled: true,
    locked: false,
    passwordExpired: false,
    lastLogon: "05/25 08:45",
    groups: ["Domain Users", "Sales", "Management"],
    ou: "OU=Sales,DC=corp,DC=local",
  },
  {
    samAccount: "tdavis",
    displayName: "Tom Davis",
    email: "tdavis@corp.local",
    department: "IT",
    title: "Help Desk Analyst",
    enabled: true,
    locked: false,
    passwordExpired: false,
    lastLogon: "Today 08:15",
    groups: ["Domain Users", "IT Staff", "Help Desk"],
    ou: "OU=IT,DC=corp,DC=local",
  },
  {
    samAccount: "sconnor",
    displayName: "Sarah Connor",
    email: "sconnor@corp.local",
    department: "Marketing",
    title: "Marketing Specialist",
    enabled: false,
    locked: false,
    passwordExpired: false,
    lastLogon: "04/01 11:00",
    groups: ["Domain Users", "Marketing"],
    ou: "OU=Marketing,DC=corp,DC=local",
  },
  {
    samAccount: "svc-backup",
    displayName: "Backup Service",
    email: "svc-backup@corp.local",
    department: "IT",
    title: "Service Account",
    enabled: true,
    locked: false,
    passwordExpired: false,
    lastLogon: "Today 02:00",
    groups: ["Service Accounts", "Backup Operators"],
    ou: "OU=ServiceAccounts,DC=corp,DC=local",
  },
];

export function filterUsers(users: ADUser[], search: string): ADUser[] {
  const q = search.toLowerCase();
  return q
    ? users.filter(
        (u) =>
          u.samAccount.toLowerCase().includes(q) ||
          u.displayName.toLowerCase().includes(q) ||
          u.department.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q)
      )
    : users;
}

export function mapADSearchResults(
  results: Array<Record<string, unknown>>
): ADUser[] {
  return results.map((u) => ({
    samAccount: String(u.sam_account ?? ""),
    displayName: String(u.display_name ?? ""),
    email: String(u.email ?? ""),
    department: String(u.department ?? ""),
    title: String(u.title ?? ""),
    enabled: Boolean(u.enabled),
    locked: Boolean(u.locked),
    passwordExpired: Boolean(u.password_expired),
    lastLogon: String(u.last_logon ?? ""),
    groups: Array.isArray(u.groups) ? u.groups.map(String) : [],
    ou: String(u.ou ?? ""),
  }));
}
