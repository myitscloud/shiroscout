export const statusColors: Record<string, string> = {
  Ready: "#22c55e",
  AccessDenied: "#f59e0b",
  Offline: "#ef4444",
  Error: "#ef4444",
};

export const BOOTSTRAP_SCRIPT_TEXT = `# Run these commands as Administrator on the TARGET machine:
Enable-PSRemoting -Force -SkipNetworkProfileCheck
New-ItemProperty -Path "HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System" -Name "LocalAccountTokenFilterPolicy" -Value 1 -PropertyType DWord -Force
Get-NetConnectionProfile | Set-NetConnectionProfile -NetworkCategory Private`;

export interface ReadinessCheck {
  Detail: string;
  Fix: string;
  Name: string;
  Status: string; // "pass" | "warn" | "fail"
}

export interface ReadinessResult {
  AllPassed: boolean;
  Checks: ReadinessCheck[];
  Failed: number;
  Hostname: string;
  Passed: number;
  Total: number;
  Warnings: number;
}
