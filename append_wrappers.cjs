const fs = require('fs');
const path = 'c:/Powershell-React-Material-Dashboard/shiroscout/src/lib/tauri-commands.ts';
let content = fs.readFileSync(path, 'utf8');

// Append wrapper functions
content += `

// ════════════════════════════════════════════════════════════
// BatchOps Wrappers
// ════════════════════════════════════════════════════════════
export async function batchopsListJobs(): Promise<BatchJob[]> {
  return safeInvoke<BatchJob[]>('batchops_list_jobs');
}
export async function batchopsCreateJob(name: string, command: string, targets: string[]): Promise<BatchJob> {
  return safeInvoke<BatchJob>('batchops_create_job', { name, command, targets });
}
export async function batchopsRunJob(jobId: string): Promise<BatchJob> {
  return safeInvoke<BatchJob>('batchops_run_job', { jobId });
}
export async function batchopsRemoveJob(jobId: string): Promise<void> {
  return safeInvoke<void>('batchops_remove_job', { jobId });
}
export async function batchopsGetSummary(): Promise<BatchJobSummary> {
  return safeInvoke<BatchJobSummary>('batchops_get_summary');
}

// ════════════════════════════════════════════════════════════
// NetMon Wrappers
// ════════════════════════════════════════════════════════════
export async function netmonPing(target: string): Promise<NetMonSummary> {
  return safeInvoke<NetMonSummary>('netmon_ping', { target });
}
export async function netmonStartMonitoring(target: string): Promise<string> {
  return safeInvoke<string>('netmon_start_monitoring', { target });
}
export async function netmonGetSummary(): Promise<NetMonSummary> {
  return safeInvoke<NetMonSummary>('netmon_get_summary');
}
export async function netmonGetLatencyHistory(): Promise<NetworkLatencySample[]> {
  return safeInvoke<NetworkLatencySample[]>('netmon_get_latency_history');
}

// ════════════════════════════════════════════════════════════
// Escalation Wrappers
// ════════════════════════════════════════════════════════════
export async function escalationGetTickets(): Promise<EscalationTicket[]> {
  return safeInvoke<EscalationTicket[]>('escalation_get_tickets');
}
export async function escalationCreateTicket(title: string, description: string, targetPc: string, createdBy: string, level: string, tags: string[]): Promise<EscalationTicket> {
  return safeInvoke<EscalationTicket>('escalation_create_ticket', { title, description, targetPc, createdBy, level, tags });
}
export async function escalationUpdateStatus(ticketId: string, status: string, resolution: string): Promise<void> {
  return safeInvoke<void>('escalation_update_status', { ticketId, status, resolution });
}
export async function escalationAssignTicket(ticketId: string, assignedTo: string): Promise<void> {
  return safeInvoke<void>('escalation_assign_ticket', { ticketId, assignedTo });
}
export async function escalationGetSummary(): Promise<EscalationBoardSummary> {
  return safeInvoke<EscalationBoardSummary>('escalation_get_summary');
}
`;

fs.writeFileSync(path, content);
console.log('Appended wrappers successfully');