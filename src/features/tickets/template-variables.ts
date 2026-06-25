// ─── Template Variable Reference ────────────────────────────
// Central registry of all template variables available in webhook
// body templates, ticket bodies, and playbook payloads.
//
// When adding new variables, add them here AND in the resolver.

export interface TemplateVariable {
  /** Category for grouping in the editor */
  category: "machine" | "ticket" | "session" | "system" | "custom";
  /** Description of what this variable resolves to */
  description: string;
  /** Example resolved value */
  example: string;
  /** Human-readable label */
  label: string;
  /** The variable name (without brackets) e.g. "pcName" */
  name: string;
}

/**
 * All available template variables with metadata.
 * This is the single source of truth — both the TemplateEditor UI
 * and the resolver engine read from this list.
 */
export const TEMPLATE_VARIABLES: TemplateVariable[] = [
  // ── Machine ────────────────────────────────────────────────
  {
    name: "pcName",
    label: "PC Name",
    description: "Target computer hostname",
    example: "DESKTOP-ABC123",
    category: "machine",
  },
  {
    name: "ipAddress",
    label: "IP Address",
    description: "Primary IPv4 address of the target",
    example: "192.168.1.100",
    category: "machine",
  },
  {
    name: "macAddress",
    label: "MAC Address",
    description: "Primary MAC address",
    example: "AA:BB:CC:DD:EE:FF",
    category: "machine",
  },
  {
    name: "osVersion",
    label: "OS Version",
    description: "Windows version string",
    example: "Windows 11 Pro 23H2",
    category: "machine",
  },
  {
    name: "loggedUser",
    label: "Logged-in User",
    description: "Currently logged-in user",
    example: "DOMAIN\\jdoe",
    category: "machine",
  },
  {
    name: "domainName",
    label: "Domain Name",
    description: "AD domain or workgroup name",
    example: "myitscloud.com",
    category: "machine",
  },
  {
    name: "environmentType",
    label: "Environment Type",
    description: "Domain / Workgroup / Azure AD",
    example: "Domain",
    category: "machine",
  },

  // ── Ticket ─────────────────────────────────────────────────
  {
    name: "ticketId",
    label: "Ticket ID",
    description: "Auto-generated ticket ID",
    example: "SS-20260623-001",
    category: "ticket",
  },
  {
    name: "subject",
    label: "Subject",
    description: "Ticket subject line",
    example: "[ShiroScout] Support Session — DESKTOP-ABC123",
    category: "ticket",
  },
  {
    name: "body",
    label: "Body",
    description: "Full ticket body text",
    example: "ShiroScout Ticket — ...",
    category: "ticket",
  },
  {
    name: "priority",
    label: "Priority",
    description: "Ticket priority level",
    example: "P3-Medium",
    category: "ticket",
  },
  {
    name: "technician",
    label: "Technician",
    description: "Current technician name",
    example: "jdoe",
    category: "ticket",
  },

  // ── Session ────────────────────────────────────────────────
  {
    name: "timestamp",
    label: "Timestamp",
    description: "Current date/time (locale-formatted)",
    example: "6/23/2026, 5:30:00 PM",
    category: "session",
  },
  {
    name: "isoTimestamp",
    label: "ISO Timestamp",
    description: "Current date/time in ISO 8601 format",
    example: "2026-06-23T17:30:00.000Z",
    category: "session",
  },
  {
    name: "message",
    label: "Message",
    description: "Custom alert message for the webhook",
    example: "ShiroScout alert from DESKTOP-ABC123",
    category: "session",
  },
  {
    name: "fixes",
    label: "Fixes Applied",
    description: "List of fixes applied in the session",
    example: "• Flush DNS — Remediated\n• Restart Spooler — Remediated",
    category: "session",
  },
  {
    name: "findings",
    label: "AI Findings",
    description: "Summary of AI diagnostic findings",
    example: "3 AI findings included",
    category: "session",
  },

  // ── System ─────────────────────────────────────────────────
  {
    name: "cpuModel",
    label: "CPU Model",
    description: "Processor model name",
    example: "Intel(R) Core(TM) i7-13700K",
    category: "system",
  },
  {
    name: "totalRamGb",
    label: "Total RAM (GB)",
    description: "Total installed RAM in GB",
    example: "32",
    category: "system",
  },
  {
    name: "diskFreeGb",
    label: "Free Disk Space (GB)",
    description: "Free space on C: drive in GB",
    example: "128.5",
    category: "system",
  },
  {
    name: "uptime",
    label: "Uptime",
    description: "System uptime duration",
    example: "5d 12h 34m",
    category: "system",
  },
  {
    name: "serialNumber",
    label: "Serial Number",
    description: "Motherboard or chassis serial",
    example: "ABC123456789",
    category: "system",
  },
];

/**
 * Get variables grouped by category for the template editor UI.
 */
export function getVariablesByCategory(): Record<
  TemplateVariable["category"],
  TemplateVariable[]
> {
  const grouped: Record<TemplateVariable["category"], TemplateVariable[]> = {
    machine: [],
    ticket: [],
    session: [],
    system: [],
    custom: [],
  };
  for (const v of TEMPLATE_VARIABLES) {
    grouped[v.category].push(v);
  }
  return grouped;
}

/**
 * Get a variable definition by name.
 */
export function getVariable(name: string): TemplateVariable | undefined {
  return TEMPLATE_VARIABLES.find((v) => v.name === name);
}

/**
 * Category display labels.
 */
export const CATEGORY_LABELS: Record<TemplateVariable["category"], string> = {
  machine: "Machine Info",
  ticket: "Ticket Fields",
  session: "Session Data",
  system: "System Info",
  custom: "Custom",
};

/**
 * Category icon emojis / indicators.
 */
export const CATEGORY_ICONS: Record<TemplateVariable["category"], string> = {
  machine: "🖥",
  ticket: "🎫",
  session: "📋",
  system: "⚙",
  custom: "🔧",
};

/**
 * Resolve template variables in a string given a context object.
 * Supports: {{variableName}}
 * Unknown variables are left as-is.
 */
export function resolveTemplate(
  template: string,
  context: Record<string, string>
): string {
  let result = template;
  for (const v of TEMPLATE_VARIABLES) {
    const val = context[v.name];
    if (val !== undefined) {
      result = result.replace(
        new RegExp(`\\{\\{${escapeRegex(v.name)}\\}\\}`, "g"),
        val
      );
    }
  }
  return result;
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Extract all variable names used in a template string.
 */
export function extractUsedVariables(template: string): string[] {
  const matches = template.match(/\{\{(\w+)\}\}/g);
  if (!matches) {
    return [];
  }
  const names = matches.map((m) => m.slice(2, -2));
  return [...new Set(names)];
}

/**
 * Validate a template: returns warnings for unknown variables.
 */
export function validateTemplate(template: string): {
  unknownVariables: string[];
  valid: boolean;
} {
  const used = extractUsedVariables(template);
  const known = new Set(TEMPLATE_VARIABLES.map((v) => v.name));
  const unknown = used.filter((name) => !known.has(name));
  return {
    unknownVariables: unknown,
    valid: unknown.length === 0,
  };
}
