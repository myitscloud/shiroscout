import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, beforeEach, vi } from "vitest";

// Mock the environment module to avoid provider requirement
vi.mock("@/features/environment/use-environment", () => ({
  useEnvironment: () => ({
    addLog: vi.fn(),
    pcName: "TEST-PC",
    env: { environmentType: "workgroup" },
    networkInfo: { is_localhost: true },
    recheck: vi.fn(),
    checking: false,
    setPcName: vi.fn(),
    logs: [],
  }),
  EnvironmentProvider: "div",
}));

// Mock the target context
vi.mock("@/features/host-management/TargetContext", () => ({
  useTarget: () => ({
    hostname: "TEST-PC",
    setHostname: vi.fn(),
    target: { hostname: "TEST-PC", discovery: "local" },
    setDiscovery: vi.fn(),
  }),
  TargetProvider: "div",
}));

// Mock the tauri-commands module
vi.mock("@/lib/tauri-commands", () => {
  const computers = [
    {
      hostname: "DESKTOP-ABC123",
      groupName: "Engineering",
      status: "Ready",
      targetType: "Domain",
      osName: "Windows 11 Pro",
      cpu: "Intel i7-12700K",
      ramGb: 32,
      diskFreePct: 45,
      lastScan: "2026-06-29T10:00:00Z",
      pingMs: 12,
    },
    {
      hostname: "SRV-DB-01",
      groupName: "Servers",
      status: "Offline",
      targetType: "Domain",
      osName: "Windows Server 2022",
      cpu: "Intel Xeon Gold 6338",
      ramGb: 128,
      diskFreePct: 72,
      lastScan: "2026-06-28T08:00:00Z",
      pingMs: -1,
    },
    {
      hostname: "LAPTOP-XYZ789",
      groupName: "Engineering",
      status: "Ready",
      targetType: "Domain",
      osName: "Windows 11 Pro",
      cpu: "AMD Ryzen 7 7840U",
      ramGb: 16,
      diskFreePct: 33,
      lastScan: "2026-06-29T12:00:00Z",
      pingMs: 5,
    },
  ];

  const computersTyped = computers as {
    hostname: string;
    groupName: string;
    status: string;
    targetType: string;
    osName: string;
    cpu: string;
    ramGb: number;
    diskFreePct: number;
    lastScan: string;
    pingMs: number | null;
  }[];

  let state = computersTyped.map((c) => ({ ...c }));

  return {
    fleetGetComputers: vi.fn(() =>
      Promise.resolve(state.map((c) => ({ ...c })))
    ),
    fleetGetSummary: vi.fn(() =>
      Promise.resolve({
        total: 3,
        online: 2,
        offline: 1,
        totalRamGb: 176,
        avgDiskFreePct: 50,
      })
    ),
    fleetAddComputer: vi.fn((_computer: { hostname: string }) => {
      state.push({ ..._computer, status: "Idle", targetType: "Unknown", osName: "", cpu: "", ramGb: 0, diskFreePct: 0, lastScan: "", pingMs: null } as typeof state[0]);
      return Promise.resolve();
    }),
    fleetRemoveComputer: vi.fn((_hostname: string) => {
      state = state.filter((c) => c.hostname !== _hostname);
      return Promise.resolve();
    }),
    fleetScanComputer: vi.fn((_hostname: string) => {
      const found = state.find((c) => c.hostname.toLowerCase() === _hostname.toLowerCase());
      if (found) {
        found.status = "Ready";
        found.lastScan = new Date().toISOString();
      }
      return Promise.resolve(found ? { ...found } : null);
    }),
    loadConfig: vi.fn(() => Promise.resolve({ labSimulationMode: false })),
  };
});

import { FleetViewPanel } from "@/features/fleet/FleetViewPanel";

describe("FleetViewPanel CRUD", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders the fleet panel and loads computers", async () => {
    render(<FleetViewPanel />);

    await waitFor(() => {
      expect(screen.getByText(/DESKTOP-ABC123/i)).toBeInTheDocument();
    });

    expect(screen.getByText(/SRV-DB-01/i)).toBeInTheDocument();
    expect(screen.getByText(/LAPTOP-XYZ789/i)).toBeInTheDocument();
  });

  it("displays group names from loaded data", async () => {
    render(<FleetViewPanel />);

    await waitFor(() => {
      expect(screen.getByText(/DESKTOP-ABC123/i)).toBeInTheDocument();
    });

    expect(screen.getAllByText(/Engineering/i).length).toBeGreaterThanOrEqual(
      1
    );
    expect(screen.getAllByText(/Servers/i).length).toBeGreaterThanOrEqual(1);
  });

  it("allows opening the onboard dialog", async () => {
    const user = userEvent.setup();
    render(<FleetViewPanel />);

    await waitFor(() => {
      expect(screen.getByText(/DESKTOP-ABC123/i)).toBeInTheDocument();
    });

    const addButton = screen.getByRole("button", { name: /add|onboard|new/i });
    await user.click(addButton);

    await waitFor(() => {
      const inputs = screen.getAllByRole("textbox");
      expect(inputs.length).toBeGreaterThanOrEqual(1);
    });
  });
});