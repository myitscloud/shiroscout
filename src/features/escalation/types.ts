export type EscalationLevel = "L1" | "L2" | "L3";
export type TicketStatus = "Open" | "InProgress" | "Resolved" | "Closed" | "Escalated";

export interface EscalationTicket {
  id: string;
  title: string;
  description: string;
  targetPc: string;
  createdBy: string;
  assignedTo: string;
  level: EscalationLevel;
  status: TicketStatus;
  createdAt: string;
  updatedAt: string;
  resolution: string;
  tags: string[];
}

export interface EscalationBoardSummary {
  totalTickets: number;
  openTickets: number;
  inProgress: number;
  escalated: number;
  resolvedToday: number;
}