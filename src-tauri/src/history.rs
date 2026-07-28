// src-tauri/src/history.rs
use chrono::Local;
use rusqlite::{params, Connection, Result as SqlResult};
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::fs;
use tokio::task;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct FixRecord {
    pub id:         Option<i64>,
    pub machine:    String,
    pub issue:      String,
    pub event_ids:  String,
    pub command:    String,
    pub result:     String,
    pub level:      String,
    pub confidence: f64,
    pub source:     String,
    pub technician: String,
    pub created_at: String,
}

fn db_path() -> PathBuf {
    PathBuf::from("C:\\ShiroScout_Logs\\db\\history.db")
}

/// One-time migration: move history.db from the old `ShiroScout\` directory
/// (capital S) to the new `shiroscout\` directory.  NTFS preserves casing so
/// on Windows these are different paths — existing data would be silently
/// abandoned without this migration.
fn migrate_db_if_needed(new_path: &Path) {
    if new_path.exists() {
        return; // already migrated or fresh install
    }
    // Build old path by replacing "shiroscout" with "ShiroScout" in the parent
    if let Some(parent) = new_path.parent() {
        if let Some(grandparent) = parent.parent() {
            let old_path = grandparent.join("ShiroScout").join("history.db");
            if old_path.exists() {
                // Ensure new directory exists before moving
                let _ = std::fs::create_dir_all(parent);
                let _ = std::fs::rename(&old_path, new_path);
            }
        }
    }
}

pub fn init_db() -> SqlResult<Connection> {
    let path = db_path();

    // Run migration before we try to open (or create) the DB so we don't
    // silently start a fresh database when an old one exists under the old
    // ShiroScout\ casing.
    migrate_db_if_needed(&path);

    if let Some(parent) = path.parent() {
        let _ = task::block_in_place(|| std::fs::create_dir_all(parent));
    }

    let conn = task::block_in_place(|| Connection::open(&path))?;
    conn.execute_batch("PRAGMA journal_mode=WAL;")?;

    conn.execute_batch(r#"
        CREATE TABLE IF NOT EXISTS fix_history (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            machine     TEXT    NOT NULL,
            issue       TEXT    NOT NULL,
            event_ids   TEXT    DEFAULT '',
            command     TEXT    NOT NULL,
            result      TEXT    NOT NULL,
            level       TEXT    DEFAULT 'L1',
            confidence  REAL    DEFAULT 0.0,
            source      TEXT    DEFAULT 'manual',
            technician  TEXT    DEFAULT '',
            created_at  TEXT    NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_machine    ON fix_history(machine);
        CREATE INDEX IF NOT EXISTS idx_issue      ON fix_history(issue);
        CREATE INDEX IF NOT EXISTS idx_created_at ON fix_history(created_at DESC);
    "#)?;

    Ok(conn)
}

/// Create both fix_history and cmdlet_reference tables in the given connection.
/// Used by main.rs to initialize a single managed connection to history.db.
pub fn initialize(conn: &Connection) -> SqlResult<()> {
    conn.execute_batch("PRAGMA journal_mode=WAL;")?;
    conn.execute_batch(r#"
        CREATE TABLE IF NOT EXISTS fix_history (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            machine     TEXT    NOT NULL,
            issue       TEXT    NOT NULL,
            event_ids   TEXT    DEFAULT '',
            command     TEXT    NOT NULL,
            result      TEXT    NOT NULL,
            level       TEXT    DEFAULT 'L1',
            confidence  REAL    DEFAULT 0.0,
            source      TEXT    DEFAULT 'manual',
            technician  TEXT    DEFAULT '',
            created_at  TEXT    NOT NULL
        );
        CREATE INDEX IF NOT EXISTS idx_machine    ON fix_history(machine);
        CREATE INDEX IF NOT EXISTS idx_issue      ON fix_history(issue);
        CREATE INDEX IF NOT EXISTS idx_created_at ON fix_history(created_at DESC);
    "#)?;
    // Initialize cmdlet_reference in the same database
    if let Err(e) = crate::cmdlet_reference::initialize_cmdlet_reference(conn) {
        eprintln!("Warning: Could not initialize cmdlet_reference: {}", e);
    }
    Ok(())
}

/// Backup history.db to C:\ShiroScout_Logs\backups\history-YYYY-MM-DD.db.
/// Keeps last 7 backups; older ones are removed.
pub fn backup_db(path: &Path) -> SqlResult<()> {
    let backup_dir = path.parent().unwrap_or(Path::new("C:\\ShiroScout_Logs\\db")).join("backups");
    fs::create_dir_all(&backup_dir).ok();
    let date = Local::now().format("%Y-%m-%d").to_string();
    let backup_path = backup_dir.join(format!("history-{}.db", date));
    if backup_path.exists() {
        return Ok(()); // already backed up today
    }
    // Only backup if source exists (fresh installs have none yet)
    if path.exists() {
        fs::copy(path, &backup_path).ok();
    }
    // Remove backups older than 7 days
    let cutoff = Local::now() - chrono::Duration::days(7);
    if let Ok(entries) = fs::read_dir(&backup_dir) {
        for entry in entries.flatten() {
            let name = entry.file_name();
            let name_str = name.to_string_lossy();
            if name_str.starts_with("history-") && name_str.ends_with(".db") {
                if let Ok(modified) = entry.metadata().and_then(|m| m.modified()) {
                    let datetime: chrono::DateTime<chrono::Local> = modified.into();
                    if datetime < cutoff {
                        fs::remove_file(entry.path()).ok();
                    }
                }
            }
        }
    }
    Ok(())
}

pub fn record_fix(record: &FixRecord) -> SqlResult<i64> {
    let conn = init_db()?;
    let created_at = Local::now().format("%Y-%m-%d %H:%M:%S").to_string();
    conn.execute(
        r#"INSERT INTO fix_history
           (machine,issue,event_ids,command,result,level,confidence,source,technician,created_at)
           VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)"#,
        params![
            record.machine, record.issue, record.event_ids,
            record.command, record.result, record.level,
            record.confidence, record.source, record.technician,
            created_at,
        ],
    )?;
    Ok(conn.last_insert_rowid())
}

pub fn get_all_history(limit: usize) -> SqlResult<Vec<FixRecord>> {
    let conn = init_db()?;
    let mut stmt = conn.prepare(
        "SELECT id,machine,issue,event_ids,command,result,level,confidence,source,technician,created_at
         FROM fix_history ORDER BY created_at DESC LIMIT ?1"
    )?;
    let records = stmt.query_map(params![limit as i64], row_to_record)?
        .filter_map(|r| r.ok()).collect();
    Ok(records)
}

pub fn get_machine_history(machine: &str, limit: usize) -> SqlResult<Vec<FixRecord>> {
    let conn = init_db()?;
    let mut stmt = conn.prepare(
        "SELECT id,machine,issue,event_ids,command,result,level,confidence,source,technician,created_at
         FROM fix_history WHERE machine=?1 ORDER BY created_at DESC LIMIT ?2"
    )?;
    let records = stmt.query_map(params![machine, limit as i64], row_to_record)?
        .filter_map(|r| r.ok()).collect();
    Ok(records)
}

pub fn get_similar_fixes(issue_keywords: &str, event_ids: &[i32], limit: usize) -> SqlResult<Vec<FixRecord>> {
    let conn = init_db()?;
    let keyword = format!("%{}%", issue_keywords.split_whitespace().next().unwrap_or(""));
    let event_filter = if event_ids.is_empty() {
        String::new()
    } else {
        let ids: Vec<String> = event_ids.iter().map(|id| id.to_string()).collect();
        format!("OR event_ids LIKE '%{}%'", ids.join("%' OR event_ids LIKE '%"))
    };
    let query = format!(
        "SELECT id,machine,issue,event_ids,command,result,level,confidence,source,technician,created_at
         FROM fix_history WHERE result='Success' AND (issue LIKE ?1 {})
         ORDER BY created_at DESC LIMIT ?2",
        event_filter
    );
    let mut stmt = conn.prepare(&query)?;
    let records = stmt.query_map(params![keyword, limit as i64], row_to_record)?
        .filter_map(|r| r.ok()).collect();
    Ok(records)
}

pub fn format_as_context(records: &[FixRecord]) -> String {
    if records.is_empty() { return String::new(); }
    let mut ctx = String::from("\n\n--- PAST FIX HISTORY ---\n");
    for r in records.iter().take(10) {
        ctx.push_str(&format!(
            "\nMachine:{}\nIssue:{}\nFix:{}\nResult:{}\nDate:{}\n---",
            r.machine, r.issue, r.command, r.result, r.created_at
        ));
    }
    ctx
}

pub fn clear_history() -> SqlResult<usize> {
    let conn = init_db()?;
    conn.execute("DELETE FROM fix_history", [])
}

fn row_to_record(row: &rusqlite::Row) -> SqlResult<FixRecord> {
    Ok(FixRecord {
        id:         Some(row.get(0)?),
        machine:    row.get(1)?,
        issue:      row.get(2)?,
        event_ids:  row.get(3)?,
        command:    row.get(4)?,
        result:     row.get(5)?,
        level:      row.get(6)?,
        confidence: row.get(7)?,
        source:     row.get(8)?,
        technician: row.get(9)?,
        created_at: row.get(10)?,
    })
}
