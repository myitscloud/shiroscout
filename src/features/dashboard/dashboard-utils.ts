// ─── Dashboard Utilities ───────────────────────────────────────

/**
 * Maps an issue label to its related tool/page path for navigation.
 * Returns undefined if no matching tool exists.
 */
export function issueNavPath(label: string): string | undefined {
  if (label.includes("Spooler")) {
    return "/fix/services";
  }
  if (label.includes("disk usage")) {
    return "/fix/disk";
  }
  if (label.includes("Windows Update")) {
    return "/logs/windows-update";
  }
  if (label.includes("failed logon")) {
    return "/logs/security";
  }
  if (label.includes("Defender")) {
    return "/fix/quick-fixes";
  }
  if (label.includes("events") || label.includes("errors in last")) {
    return "/logs/event-logs";
  }
  return undefined;
}
