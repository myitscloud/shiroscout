use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::sync::Mutex;
use tauri::State;
use uuid::Uuid;

// ─── Types ────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum EscalationLevel {
    L1,
    L2,
    L3,
}

impl EscalationLevel {
    fn from_str(s: &str) -> Self {
        match s.to_uppercase().as_str() {
            "L2" => EscalationLevel::L2,
            "L3" => EscalationLevel::L3,
            _ => EscalationLevel::L1,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum TicketStatus {
    Open,
    InProgress,
    Resolved,
    Closed,
    Escalated,
}

impl TicketStatus {
    fn from_str(s: &str) -> Self {
        match s.to_lowercase().as_str() {
            "inprogress" | "in_progress" => TicketStatus::InProgress,
            "resolved" => TicketStatus::Resolved,
            "closed" => TicketStatus::Closed,
            "escalated" => TicketStatus::Escalated,
            _ => TicketStatus::Open,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EscalationTicket {
    pub id: String,
    pub title: String,
    pub description: String,
    pub target_pc: String,
    pub created_by: String,
    pub assigned_to: String,
    pub level: EscalationLevel,
    pub status: TicketStatus,
    pub created_at: String,
    pub updated_at: String,
    pub resolution: String,
    pub tags: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EscalationBoardSummary {
    pub total_tickets: u32,
    pub open_tickets: u32,
    pub in_progress: u32,
    pub escalated: u32,
    pub resolved_today: u32,
}

// ─── State ────────────────────────────────────────────────────────────────

#[derive(Default)]
pub struct EscalationState(pub Mutex<Vec<EscalationTicket>>);

// ─── Tauri Commands ──────────────────────────────────────────────────────

#[tauri::command]
pub async fn escalation_get_tickets(
    state: State<'_, EscalationState>,
) -> Result<Vec<EscalationTicket>, String> {
    let tickets = state.0.lock().map_err(|e| e.to_string())?;
    Ok(tickets.clone())
}

#[tauri::command]
pub async fn escalation_create_ticket(
    state: State<'_, EscalationState>,
    title: String,
    description: String,
    target_pc: String,
    created_by: String,
    level: String,
    tags: Vec<String>,
) -> Result<EscalationTicket, String> {
    let now = Utc::now().to_rfc3339();
    let ticket = EscalationTicket {
        id: Uuid::new_v4().to_string(),
        title,
        description,
        target_pc,
        created_by,
        assigned_to: String::new(),
        level: EscalationLevel::from_str(&level),
        status: TicketStatus::Open,
        created_at: now.clone(),
        updated_at: now,
        resolution: String::new(),
        tags,
    };

    let mut tickets = state.0.lock().map_err(|e| e.to_string())?;
    tickets.push(ticket.clone());
    Ok(ticket)
}

#[tauri::command]
pub async fn escalation_update_status(
    state: State<'_, EscalationState>,
    ticket_id: String,
    status: String,
    resolution: String,
) -> Result<(), String> {
    let mut tickets = state.0.lock().map_err(|e| e.to_string())?;
    let ticket = tickets
        .iter_mut()
        .find(|t| t.id == ticket_id)
        .ok_or_else(|| format!("Ticket not found: {}", ticket_id))?;

    ticket.status = TicketStatus::from_str(&status);
    ticket.updated_at = Utc::now().to_rfc3339();
    if !resolution.is_empty() {
        ticket.resolution = resolution;
    }
    Ok(())
}

#[tauri::command]
pub async fn escalation_assign_ticket(
    state: State<'_, EscalationState>,
    ticket_id: String,
    assigned_to: String,
) -> Result<(), String> {
    let mut tickets = state.0.lock().map_err(|e| e.to_string())?;
    let ticket = tickets
        .iter_mut()
        .find(|t| t.id == ticket_id)
        .ok_or_else(|| format!("Ticket not found: {}", ticket_id))?;

    ticket.assigned_to = assigned_to;
    ticket.updated_at = Utc::now().to_rfc3339();
    Ok(())
}

#[tauri::command]
pub async fn escalation_get_summary(
    state: State<'_, EscalationState>,
) -> Result<EscalationBoardSummary, String> {
    let tickets = state.0.lock().map_err(|e| e.to_string())?;
    let today = Utc::now().format("%Y-%m-%d").to_string();

    Ok(EscalationBoardSummary {
        total_tickets: tickets.len() as u32,
        open_tickets: tickets
            .iter()
            .filter(|t| t.status == TicketStatus::Open)
            .count() as u32,
        in_progress: tickets
            .iter()
            .filter(|t| t.status == TicketStatus::InProgress)
            .count() as u32,
        escalated: tickets
            .iter()
            .filter(|t| t.status == TicketStatus::Escalated)
            .count() as u32,
        resolved_today: tickets
            .iter()
            .filter(|t| {
                (t.status == TicketStatus::Resolved || t.status == TicketStatus::Closed)
                    && t.updated_at.starts_with(&today)
            })
            .count() as u32,
    })
}