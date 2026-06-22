// src-tauri/src/tickets.rs
//
// Ticket system backend commands.
// Provides SMTP email sending for tickets.
// ServiceNow and Jira commands are in main.rs (test_servicenow_connection,
// send_to_servicenow, test_jira_connection, send_to_jira).

use lettre::{
    message::header::ContentType,
    transport::smtp::authentication::Credentials,
    AsyncSmtpTransport, AsyncTransport, Message, Tokio1Executor,
};
use serde::Deserialize;
use std::time::Duration;

/// Input struct for the send_ticket_email command.
#[derive(Debug, Deserialize)]
pub struct TicketEmailInput {
    pub server: String,
    pub port: u16,
    pub from_addr: String,
    pub to_addr: String,
    pub encryption: String, // "none" | "starttls" | "ssl_tls"
    pub username: Option<String>,
    pub password: Option<String>,
    pub subject: String,
    pub body: String,
}

/// Send a ticket email via SMTP.
/// This is a stripped-down version of test_smtp_connection that always
/// requires subject + body (no test defaults).
#[tauri::command]
pub async fn send_ticket_email(input: TicketEmailInput) -> Result<String, String> {
    if input.port == 0 {
        return Err("Invalid SMTP port: 0".into());
    }

    let email = Message::builder()
        .from(
            input
                .from_addr
                .parse()
                .map_err(|e| format!("Invalid from address: {e}"))?,
        )
        .to(
            input
                .to_addr
                .parse()
                .map_err(|e| format!("Invalid to address: {e}"))?,
        )
        .subject(input.subject)
        .header(ContentType::TEXT_PLAIN)
        .body(input.body)
        .map_err(|e| format!("Failed to build email: {e}"))?;

    let mut builder = match input.encryption.as_str() {
        "none" => AsyncSmtpTransport::<Tokio1Executor>::builder_dangerous(&input.server),
        "ssl_tls" => AsyncSmtpTransport::<Tokio1Executor>::relay(&input.server)
            .map_err(|e| format!("SMTP relay error: {e}"))?,
        _ => AsyncSmtpTransport::<Tokio1Executor>::starttls_relay(&input.server)
            .map_err(|e| format!("SMTP STARTTLS error: {e}"))?,
    };

    builder = builder
        .port(input.port)
        .timeout(Some(Duration::from_secs(15)));

    // Attach credentials only when NOT using plaintext mode
    if input.encryption.as_str() != "none" {
        if let (Some(u), Some(p)) = (input.username.as_deref(), input.password.as_deref()) {
            if !u.is_empty() && !p.is_empty() {
                builder = builder.credentials(Credentials::new(u.to_string(), p.to_string()));
            }
        }
    }

    let transport = builder.build();
    transport
        .send(email)
        .await
        .map(|_| "OK".to_string())
        .map_err(|e| format!("SMTP send failed: {e}"))
}