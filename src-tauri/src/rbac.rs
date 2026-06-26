use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
pub enum AgentRole {
    #[serde(rename = "Ingestion")]
    Ingestion,     // Layer 1 - Unprivileged
    #[serde(rename = "Triage")]
    Triage,        // Layer 2 - Read-Only Orchestrator
    #[serde(rename = "Executioner")]
    Executioner,   // Layer 3 - Native JIT Execution
    #[serde(rename = "ADSpecialist")]
    ADSpecialist,  // Layer 3 - AD JIT Execution
    #[serde(rename = "Auditor")]
    Auditor,       // Layer 4 - Overwatch
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutionTicket {
    pub ticket_id: String,
    pub command: String,
    pub parameters: serde_json::Value,
    pub issued_by: AgentRole,
    pub target_layer: AgentRole,
    pub signature: String, 
}

impl ExecutionTicket {
    pub fn new(command: &str, parameters: serde_json::Value, issued_by: AgentRole, target_layer: AgentRole) -> Self {
        let ticket_id = uuid::Uuid::new_v4().to_string();
        let mut ticket = Self {
            ticket_id,
            command: command.to_string(),
            parameters,
            issued_by,
            target_layer,
            signature: String::new(),
        };
        // In a real military environment, we would use a true HMAC with a DPAPI key.
        ticket.signature = ticket.generate_signature("mock_secret_key");
        ticket
    }

    pub fn generate_signature(&self, secret: &str) -> String {
        use sha2::{Sha256, Digest};
        use base64::{Engine as _, engine::general_purpose::STANDARD};
        
        let payload = format!("{}:{}:{}:{:?}:{:?}", 
            self.ticket_id, self.command, self.parameters, self.issued_by, self.target_layer);
        
        let mut hasher = Sha256::new();
        hasher.update(payload.as_bytes());
        hasher.update(secret.as_bytes());
        STANDARD.encode(hasher.finalize())
    }

    pub fn verify_signature(&self, secret: &str) -> bool {
        let expected = self.generate_signature(secret);
        self.signature == expected
    }

    pub fn check_rbac(&self) -> Result<(), String> {
        // Layer 1 cannot issue execution tickets.
        if self.issued_by == AgentRole::Ingestion {
            return Err("Layer 1 (Ingestion) lacks privilege to issue execution tickets.".to_string());
        }

        // Layer 2 can issue tickets to Layer 3.
        if self.issued_by == AgentRole::Triage {
            if self.target_layer != AgentRole::Executioner && self.target_layer != AgentRole::ADSpecialist {
                return Err("Triage can only issue tickets to Layer 3 executioners.".to_string());
            }
        }

        // Verify the signature.
        if !self.verify_signature("mock_secret_key") {
            return Err("Cryptographic handoff failed. Forged Execution Ticket detected.".to_string());
        }

        Ok(())
    }
}
