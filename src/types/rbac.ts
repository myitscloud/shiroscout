// src/types/rbac.ts

export enum AgentRole {
  Ingestion = "Ingestion",       // Layer 1
  Triage = "Triage",             // Layer 2
  Executioner = "Executioner",   // Layer 3 (Native)
  ADSpecialist = "ADSpecialist", // Layer 3 (AD)
  Auditor = "Auditor"            // Layer 4
}

export interface ExecutionTicket {
  ticket_id: string;
  command: string;
  parameters: Record<string, unknown>;
  issued_by: AgentRole;
  target_layer: AgentRole;
  signature: string;
}

/**
 * Helper to construct an execution ticket for the backend.
 * In a real environment, the signature would be generated securely by a proxy or via IPC,
 * but for this prototype, we mock the signature process that matches the backend.
 */
export async function createExecutionTicket(
  command: string, 
  parameters: Record<string, unknown>, 
  issuedBy: AgentRole, 
  targetLayer: AgentRole
): Promise<ExecutionTicket> {
  const ticketId = crypto.randomUUID();
  
  // A mock signature generator to match the Rust backend's current mocked HMAC
  const payload = `${ticketId}:${command}:${JSON.stringify(parameters)}:${issuedBy}:${targetLayer}`;
  const secret = "mock_secret_key";
  
  // Use Web Crypto API to generate SHA-256 hash (matching Rust's base64 standard encoding)
  const encoder = new TextEncoder();
  const data = encoder.encode(payload + secret);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const signature = btoa(String.fromCharCode.apply(null, hashArray));

  return {
    ticket_id: ticketId,
    command,
    parameters,
    issued_by: issuedBy,
    target_layer: targetLayer,
    signature
  };
}
