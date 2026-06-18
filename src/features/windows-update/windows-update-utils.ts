import type { WindowsUpdate, WuSettings } from "./windows-update-types";

export const UPDATES: WindowsUpdate[] = [
  {
    kb: "KB5036980",
    title: "2024-05 Cumulative Update for Windows 11 Version 23H2",
    category: "Security",
    size: "312 MB",
    status: "Pending",
    installedOn: "—",
    severity: "Critical",
  },
  {
    kb: "KB5035537",
    title: "2024-05 Defender Platform Update",
    category: "Defender",
    size: "48 MB",
    status: "Pending",
    installedOn: "—",
    severity: "Important",
  },
  {
    kb: "KB5035942",
    title: "2024-04 Cumulative Update for Windows 11 Version 23H2",
    category: "Security",
    size: "298 MB",
    status: "Installed",
    installedOn: "04/09/2024",
    severity: "Critical",
  },
  {
    kb: "KB5034441",
    title: "2024-03 Cumulative Update for Windows 11 Version 23H2",
    category: "Security",
    size: "287 MB",
    status: "Installed",
    installedOn: "03/12/2024",
    severity: "Critical",
  },
  {
    kb: "KB5033375",
    title: "2024-02 Cumulative Update for Windows 11 Version 23H2",
    category: "Security",
    size: "275 MB",
    status: "Installed",
    installedOn: "02/13/2024",
    severity: "Critical",
  },
  {
    kb: "KB5032288",
    title: "2024-01 Cumulative Update for Windows 11 Version 23H2",
    category: "Security",
    size: "268 MB",
    status: "Installed",
    installedOn: "01/09/2024",
    severity: "Critical",
  },
  {
    kb: "KB5031455",
    title: ".NET Framework 3.5 and 4.8.1 Update",
    category: ".NET Framework",
    size: "22 MB",
    status: "Installed",
    installedOn: "11/14/2023",
    severity: "Important",
  },
  {
    kb: "KB5028997",
    title: "Windows Recovery Environment Update",
    category: "Update",
    size: "14 MB",
    status: "Failed",
    installedOn: "—",
    severity: "Important",
  },
  {
    kb: "KB5029263",
    title: "2024-01 Optional Quality Update",
    category: "Optional",
    size: "156 MB",
    status: "Installed",
    installedOn: "01/23/2024",
    severity: "Optional",
  },
];

export const INITIAL_WU_SETTINGS: WuSettings = {
  autoUpdate: "…",
  lastCheck: "…",
  lastInstall: "…",
  activeHours: "…",
  deliveryOpt: "…",
};

export function filterUpdates(
  updates: WindowsUpdate[],
  search: string,
): WindowsUpdate[] {
  const q = search.toLowerCase();
  return q
    ? updates.filter(
        (u) =>
          u.kb.toLowerCase().includes(q) ||
          u.title.toLowerCase().includes(q) ||
          u.category.toLowerCase().includes(q) ||
          u.severity.toLowerCase().includes(q) ||
          u.status.toLowerCase().includes(q),
      )
    : updates;
}