import type { ScanResult } from "@/lib/tauri-commands";

export function ledColor(status: string): string {
  switch (status) {
    case "pass":
      return "#22c55e";
    case "warn":
      return "#f59e0b";
    case "fail":
      return "#ef4444";
    default:
      return "#484f58"; // grey
  }
}

export function ledGlow(status: string): string {
  switch (status) {
    case "pass":
      return "0 0 6px rgba(34,197,94,.5)";
    case "warn":
      return "0 0 6px rgba(245,158,11,.5)";
    case "fail":
      return "0 0 6px rgba(239,68,68,.5)";
    default:
      return "none";
  }
}

export function formatScanOutput(result: ScanResult): string {
  try {
    const data = JSON.parse(result.output);
    const lines: string[] = [];
    if (data.Manufacturer) {
      lines.push(`Manufacturer: ${data.Manufacturer}`);
    }
    if (data.Model) {
      lines.push(`Model: ${data.Model}`);
    }
    if (data.CPU) {
      lines.push(`CPU: ${data.CPU}`);
    }
    if (data.TotalRAM) {
      lines.push(`RAM: ${data.TotalRAM} GB`);
    }
    if (data.OS) {
      lines.push(`OS: ${data.OS}`);
    }
    if (data.OSVersion) {
      lines.push(`Version: ${data.OSVersion}`);
    }
    if (data.LastBoot) {
      lines.push(`Last Boot: ${data.LastBoot}`);
    }
    if (data.Disks && Array.isArray(data.Disks)) {
      for (const disk of data.Disks) {
        lines.push(
          `Disk ${disk.Drive}: ${disk.SizeGB}GB (${disk.FreePct}% free)`
        );
      }
    }
    if (data.NetworkAdapters && Array.isArray(data.NetworkAdapters)) {
      for (const net of data.NetworkAdapters.slice(0, 2)) {
        lines.push(`NIC: ${net.Description} — ${net.IP}`);
      }
    }
    if (data.SoftwareNote) {
      lines.push(`Note: ${data.SoftwareNote}`);
    }
    if (
      data.Software &&
      Array.isArray(data.Software) &&
      data.Software.length > 0
    ) {
      lines.push(`\nInstalled Software (${data.Software.length} items):`);
      for (const sw of data.Software.slice(0, 20)) {
        lines.push(`  ${sw}`);
      }
      if (data.Software.length > 20) {
        lines.push(`  ... and ${data.Software.length - 20} more`);
      }
    }
    return lines.join("\n");
  } catch {
    return result.output || "No output";
  }
}
