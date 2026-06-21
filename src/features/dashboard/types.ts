// ─── Dashboard Types ───────────────────────────────────────────

export interface MachineStats {
  biosDate: string;
  biosVer: string;
  diskTotalGB: number;
  diskUsedGB: number;
  ipAddress: string;
  lastBoot: string;
  lastLogon: string;
  loggedUser: string;
  manufacturer: string;
  model: string;
  osCaption: string;
  serialNum: string;
  totalRAM: number;
  uptimeDays: number;
  uptimeHours: number;
  usedRAM: number;
}

export interface Issue {
  badge: string;
  label: string;
  variant: "ok" | "warn" | "err" | "info" | "purple";
}

export interface SysHardware {
  biosDate: string;
  biosVer: string;
  cpuBaseMHz: number;
  cpuCores: number;
  cpuMaxMHz: number;
  cpuName: string;
  cpuThreads: number;
  cpuUsePct: number;
  dns1: string;
  domain: string;
  fqdn: string;
  gateway: string;
  gpuDriver: string;
  gpuName: string;
  gpuVRAMMB: number;
  ipv4: string;
  lastBoot: string;
  license: string;
  mac: string;
  manufacturer: string;
  model: string;
  osArch: string;
  osInstall: string;
  osName: string;
  osVersion: string;
  ramSlots: number;
  ramSpeed: number;
  serial: string;
  totalRAMGB: number;
  uptime: string;
  usedRAMGB: number;
}
