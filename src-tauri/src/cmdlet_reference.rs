// src-tauri/src/cmdlet_reference.rs
// PowerShell cmdlet reference database for output parsing validation.
// Reuses the same SQLite database as history.rs (shiroscout.db).

use rusqlite::{Connection, params};
use serde::{Deserialize, Serialize};
use std::sync::Mutex;

/// A single field in a cmdlet's output.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CmdletField {
    pub name: String,
    pub field_type: String,
    pub description: String,
}

/// Full cmdlet reference entry.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CmdletReference {
    pub cmdlet_name: String,
    pub description: String,
    pub output_schema: Vec<CmdletField>,
    pub ps_version_notes: String,
    pub example_usage: String,
}

/// Result from a cmdlet lookup query.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CmdletQueryResult {
    pub cmdlet_name: String,
    pub description: String,
    pub fields_json: String,       // JSON array of {name, type, description}
    pub ps_version_notes: String,
    pub example_usage: String,
}

// ---------------------------------------------------------------------------
// Database initialization
// ---------------------------------------------------------------------------

/// Create the cmdlet_reference table if it doesn't exist, then seed it
/// with known cmdlet data if the table is empty.
pub fn initialize_cmdlet_reference(conn: &Connection) -> Result<(), String> {
    conn.execute(
        "CREATE TABLE IF NOT EXISTS cmdlet_reference (
            id          INTEGER PRIMARY KEY AUTOINCREMENT,
            cmdlet_name TEXT NOT NULL UNIQUE,
            description TEXT NOT NULL DEFAULT '',
            fields_json TEXT NOT NULL DEFAULT '[]',
            ps_version_notes TEXT NOT NULL DEFAULT '',
            example_usage TEXT NOT NULL DEFAULT ''
        )",
        [],
    )
    .map_err(|e| format!("Failed to create cmdlet_reference table: {}", e))?;

    // Only seed if the table is empty.
    let count: i64 = conn
        .query_row("SELECT COUNT(*) FROM cmdlet_reference", [], |row| row.get(0))
        .map_err(|e| format!("Failed to count cmdlet_reference rows: {}", e))?;

    if count == 0 {
        seed_cmdlet_data(conn)?;
    }

    Ok(())
}

/// Seed the cmdlet_reference table with known PowerShell cmdlets used by ShiroScout.
fn seed_cmdlet_data(conn: &Connection) -> Result<(), String> {
    let cmdlets = vec![
        CmdletReference {
            cmdlet_name: "Get-Service".into(),
            description: "Gets the services on a local or remote computer. Returns service status, name, display name, and dependencies.".into(),
            output_schema: vec![
                CmdletField { name: "Name".into(), field_type: "String".into(), description: "Service short name".into() },
                CmdletField { name: "DisplayName".into(), field_type: "String".into(), description: "Human-readable service name".into() },
                CmdletField { name: "Status".into(), field_type: "ServiceControllerStatus (enum)".into(), description: "Running, Stopped, Paused, StartPending, StopPending, ContinuePending, PausePending — serializes as integer in PS5.1 JSON, string in PS7".into() },
                CmdletField { name: "StartType".into(), field_type: "ServiceStartMode (enum)".into(), description: "Automatic, Manual, Disabled, AutomaticDelayedStart — serializes as integer in PS5.1, string in PS7".into() },
                CmdletField { name: "DependentServices".into(), field_type: "ServiceController[]".into(), description: "Array of services that depend on this one".into() },
                CmdletField { name: "RequiredServices".into(), field_type: "ServiceController[]".into(), description: "Array of services this service depends on".into() },
            ],
            ps_version_notes: "Status/StartType enums serialize as integers in PS5.1 JSON, strings in PS7. Use @{N='Status';E={$_.Status.ToString()}} for consistent output.".into(),
            example_usage: r#"Get-Service -Name "Spooler" | Select-Object Name, DisplayName, @{N='Status';E={$_.Status.ToString()}}, @{N='StartType';E={$_.StartType.ToString()}} | ConvertTo-Json -Depth 10"#.into(),
        },
        CmdletReference {
            cmdlet_name: "Get-Process".into(),
            description: "Gets the processes that are running on the local computer or a remote computer.".into(),
            output_schema: vec![
                CmdletField { name: "Id".into(), field_type: "Int32".into(), description: "Process ID (PID)".into() },
                CmdletField { name: "Name".into(), field_type: "String".into(), description: "Process name without .exe extension".into() },
                CmdletField { name: "CPU".into(), field_type: "Double".into(), description: "Cumulative CPU time in seconds (NOT percentage). Calculate delta between samples for load.".into() },
                CmdletField { name: "WorkingSet".into(), field_type: "Int64".into(), description: "Memory usage in bytes. Divide by 1MB for display.".into() },
                CmdletField { name: "Responding".into(), field_type: "Boolean".into(), description: "Whether the process window is responding".into() },
                CmdletField { name: "StartTime".into(), field_type: "DateTime".into(), description: "When the process started".into() },
                CmdletField { name: "Threads".into(), field_type: "ProcessThreadCollection".into(), description: "Collection of process threads".into() },
            ],
            ps_version_notes: "CPU is cumulative seconds since process start, NOT percentage. WorkingSet is bytes. PS7 DateTime serializes as ISO 8601 invariant; PS5.1 is culture-specific.".into(),
            example_usage: r#"Get-Process | Select-Object Id, Name, @{N='CPU_s';E={$_.CPU}}, @{N='MemoryMB';E={[math]::Round($_.WorkingSet/1MB,1)}}, Responding | ConvertTo-Json -Depth 5"#.into(),
        },
        CmdletReference {
            cmdlet_name: "Get-WinEvent".into(),
            description: "Gets events from event logs and event tracing log files on local and remote computers. Preferred over Get-EventLog for PS7.".into(),
            output_schema: vec![
                CmdletField { name: "TimeCreated".into(), field_type: "DateTime".into(), description: "When the event was logged".into() },
                CmdletField { name: "Id".into(), field_type: "Int32".into(), description: "Event ID number (e.g., 7034 for service crash)".into() },
                CmdletField { name: "LevelDisplayName".into(), field_type: "String".into(), description: "Critical, Error, Warning, Information, Verbose".into() },
                CmdletField { name: "ProviderName".into(), field_type: "String".into(), description: "Source/provider that logged the event (e.g., Service Control Manager)".into() },
                CmdletField { name: "Message".into(), field_type: "String".into(), description: "Full event message text (can be very long)".into() },
                CmdletField { name: "LogName".into(), field_type: "String".into(), description: "System, Application, Security, Setup, etc.".into() },
            ],
            ps_version_notes: "Get-EventLog is deprecated in PS7. Use Get-WinEvent with -FilterHashtable or -FilterXPath. DateTime is ISO 8601 invariant in PS7, culture-specific in PS5.1.".into(),
            example_usage: r#"Get-WinEvent -LogName System -MaxEvents 50 | Where-Object { $_.LevelDisplayName -in @('Error','Critical') } | Select-Object TimeCreated, Id, ProviderName, LevelDisplayName, Message | ConvertTo-Json -Depth 5"#.into(),
        },
        CmdletReference {
            cmdlet_name: "Get-CimInstance".into(),
            description: "Gets CIM instances from a CIM server. Replaces Get-WmiObject for PowerShell 7. Used for disk, network, and hardware queries.".into(),
            output_schema: vec![
                CmdletField { name: "Varies by class".into(), field_type: "CimInstance".into(), description: "Output type depends on the CIM class queried (Win32_LogicalDisk, Win32_NetworkAdapter, etc.)".into() },
            ],
            ps_version_notes: "CIM uses WS-Management (WinRM) protocol. Output types are CimInstance, not ManagementObject. Get-WmiObject is deprecated in PS7 — always use Get-CimInstance for new code.".into(),
            example_usage: r#"Get-CimInstance Win32_LogicalDisk -Filter "DriveType=3" | Select-Object DeviceID, @{N='SizeGB';E={[math]::Round($_.Size/1GB,1)}}, @{N='FreeGB';E={[math]::Round($_.FreeSpace/1GB,1)}} | ConvertTo-Json -Depth 5"#.into(),
        },
        CmdletReference {
            cmdlet_name: "Get-NetAdapter".into(),
            description: "Gets the basic network adapter properties. Part of the NetAdapter module (may not be installed on all Windows versions).".into(),
            output_schema: vec![
                CmdletField { name: "Name".into(), field_type: "String".into(), description: "Adapter display name".into() },
                CmdletField { name: "InterfaceDescription".into(), field_type: "String".into(), description: "Hardware description from driver".into() },
                CmdletField { name: "Status".into(), field_type: "String".into(), description: "Up, Down, Disabled, Not Present".into() },
                CmdletField { name: "LinkSpeed".into(), field_type: "String".into(), description: "Human-readable speed string (e.g., '1 Gbps'). NOT numeric — do not parse as number.".into() },
                CmdletField { name: "MacAddress".into(), field_type: "String".into(), description: "Colon-separated hex MAC address".into() },
            ],
            ps_version_notes: "NetAdapter module may not be installed on all systems (especially Windows Server Core). LinkSpeed is a human-readable STRING, not a number. Check module availability before calling.".into(),
            example_usage: r#"Get-NetAdapter | Select-Object Name, Status, LinkSpeed, MacAddress, InterfaceDescription | ConvertTo-Json -Depth 5"#.into(),
        },
        CmdletReference {
            cmdlet_name: "Get-WindowsUpdate".into(),
            description: "Gets Windows Update information. Part of the PSWindowsUpdate community module (NOT built into Windows). Lists available, installed, and hidden updates.".into(),
            output_schema: vec![
                CmdletField { name: "KB".into(), field_type: "String".into(), description: "KB article identifier (e.g., KB5034122)".into() },
                CmdletField { name: "Title".into(), field_type: "String".into(), description: "Update title/description".into() },
                CmdletField { name: "Size".into(), field_type: "String".into(), description: "Human-readable size string (e.g., '2.5 GB')".into() },
                CmdletField { name: "Status".into(), field_type: "String".into(), description: "Installed, Available, Downloading, Failed".into() },
            ],
            ps_version_notes: "PSWindowsUpdate is NOT a built-in module. Module must be installed via 'Install-Module PSWindowsUpdate'. Check if module exists before calling — on fresh Windows installs this cmdlet will fail with 'command not found'.".into(),
            example_usage: r#"if (Get-Module -ListAvailable -Name PSWindowsUpdate) { Get-WindowsUpdate | Select-Object KB, Title, Size, Status | ConvertTo-Json -Depth 5 } else { Write-Host 'MODULE_NOT_FOUND' }"#.into(),
        },
        CmdletReference {
            cmdlet_name: "Get-PhysicalDisk".into(),
            description: "Gets physical disk devices including health status. Used for disk health diagnostics via SMART data.".into(),
            output_schema: vec![
                CmdletField { name: "FriendlyName".into(), field_type: "String".into(), description: "Human-readable disk name".into() },
                CmdletField { name: "HealthStatus".into(), field_type: "String".into(), description: "Healthy, Warning, Unhealthy — Warning means SMART errors detected".into() },
                CmdletField { name: "OperationalStatus".into(), field_type: "String".into(), description: "OK, Lost Communication, etc.".into() },
                CmdletField { name: "MediaType".into(), field_type: "String".into(), description: "HDD, SSD, Unspecified".into() },
                CmdletField { name: "Size".into(), field_type: "UInt64".into(), description: "Total disk size in bytes".into() },
            ],
            ps_version_notes: "Requires admin rights on some systems. HealthStatus of 'Warning' means imminent failure — escalate immediately.".into(),
            example_usage: r#"Get-PhysicalDisk | Select-Object FriendlyName, HealthStatus, OperationalStatus, MediaType, @{N='SizeGB';E={[math]::Round($_.Size/1GB,1)}} | ConvertTo-Json -Depth 5"#.into(),
        },
        CmdletReference {
            cmdlet_name: "Test-NetConnection".into(),
            description: "Displays diagnostic information for a connection. Supports ping, port testing, and route tracing.".into(),
            output_schema: vec![
                CmdletField { name: "ComputerName".into(), field_type: "String".into(), description: "Target hostname or IP".into() },
                CmdletField { name: "RemotePort".into(), field_type: "Int32".into(), description: "Port tested (if -Port specified)".into() },
                CmdletField { name: "TcpTestSucceeded".into(), field_type: "Boolean".into(), description: "Whether TCP connection to port succeeded".into() },
                CmdletField { name: "PingSucceeded".into(), field_type: "Boolean".into(), description: "Whether ICMP ping succeeded".into() },
                CmdletField { name: "NameResolutionResults".into(), field_type: "String".into(), description: "DNS resolution details".into() },
            ],
            ps_version_notes: "Replaces deprecated Test-Connection for port testing. Use -Port for specific service checks (443=HTTPS, 3389=RDP, 445=SMB).".into(),
            example_usage: r#"Test-NetConnection -ComputerName server01 -Port 443 | Select-Object ComputerName, RemotePort, TcpTestSucceeded, PingSucceeded | ConvertTo-Json"#.into(),
        },
        CmdletReference {
            cmdlet_name: "Get-NetFirewallProfile".into(),
            description: "Displays Windows Firewall profile settings (Domain, Private, Public).".into(),
            output_schema: vec![
                CmdletField { name: "Name".into(), field_type: "String".into(), description: "Profile name: Domain, Private, Public".into() },
                CmdletField { name: "Enabled".into(), field_type: "Boolean".into(), description: "Whether firewall is enabled for this profile".into() },
                CmdletField { name: "DefaultInboundAction".into(), field_type: "String".into(), description: "Allow, Block".into() },
                CmdletField { name: "DefaultOutboundAction".into(), field_type: "String".into(), description: "Allow, Block".into() },
            ],
            ps_version_notes: "Standard cmdlet available on all Windows versions with PowerShell. No special modules required.".into(),
            example_usage: r#"Get-NetFirewallProfile | Select-Object Name, Enabled, DefaultInboundAction, DefaultOutboundAction | ConvertTo-Json -Depth 5"#.into(),
        },
        CmdletReference {
            cmdlet_name: "Get-Volume".into(),
            description: "Gets volume objects including file system type, health status, and free space.".into(),
            output_schema: vec![
                CmdletField { name: "DriveLetter".into(), field_type: "Char".into(), description: "Drive letter (C, D, etc. — null for system volumes)".into() },
                CmdletField { name: "FileSystem".into(), field_type: "String".into(), description: "NTFS, FAT32, ReFS".into() },
                CmdletField { name: "HealthStatus".into(), field_type: "String".into(), description: "Healthy, Warning, Unhealthy — Warning means potential file system corruption".into() },
                CmdletField { name: "OperationalStatus".into(), field_type: "String".into(), description: "OK, Stressed, etc.".into() },
                CmdletField { name: "SizeRemaining".into(), field_type: "UInt64".into(), description: "Free space in bytes".into() },
                CmdletField { name: "Size".into(), field_type: "UInt64".into(), description: "Total volume size in bytes".into() },
            ],
            ps_version_notes: "If HealthStatus is not 'Healthy', run chkdsk. DriveLetter may be null for system/reserved volumes — filter those out.".into(),
            example_usage: r#"Get-Volume | Where-Object { $_.DriveLetter } | Select-Object DriveLetter, FileSystem, HealthStatus, @{N='FreeGB';E={[math]::Round($_.SizeRemaining/1GB,1)}}, @{N='TotalGB';E={[math]::Round($_.Size/1GB,1)}} | ConvertTo-Json -Depth 5"#.into(),
        },
    ];

    for cmdlet in &cmdlets {
        let fields_json =
            serde_json::to_string(&cmdlet.output_schema).map_err(|e| format!("Serialize error: {}", e))?;
        conn.execute(
            "INSERT OR IGNORE INTO cmdlet_reference (cmdlet_name, description, fields_json, ps_version_notes, example_usage) VALUES (?1, ?2, ?3, ?4, ?5)",
            params![cmdlet.cmdlet_name, cmdlet.description, fields_json, cmdlet.ps_version_notes, cmdlet.example_usage],
        )
        .map_err(|e| format!("Failed to insert cmdlet '{}': {}", cmdlet.cmdlet_name, e))?;
    }

    Ok(())
}

// ---------------------------------------------------------------------------
// Query functions (used by Tauri commands)
// ---------------------------------------------------------------------------

/// Query a single cmdlet by exact name.
pub fn query_cmdlet_by_name(conn: &Mutex<Connection>, cmdlet_name: &str) -> Result<Option<CmdletQueryResult>, String> {
    let conn = conn.lock().map_err(|e| format!("Lock error: {}", e))?;
    let mut stmt = conn
        .prepare("SELECT cmdlet_name, description, fields_json, ps_version_notes, example_usage FROM cmdlet_reference WHERE cmdlet_name = ?1")
        .map_err(|e| format!("Prepare error: {}", e))?;

    let result = stmt
        .query_row(params![cmdlet_name], |row| {
            Ok(CmdletQueryResult {
                cmdlet_name: row.get(0)?,
                description: row.get(1)?,
                fields_json: row.get(2)?,
                ps_version_notes: row.get(3)?,
                example_usage: row.get(4)?,
            })
        })
        .optional()
        .map_err(|e| format!("Query error: {}", e))?;

    Ok(result)
}

/// Search cmdlets by name (LIKE match). Returns all matching entries.
pub fn search_cmdlets(conn: &Mutex<Connection>, search: &str) -> Result<Vec<CmdletQueryResult>, String> {
    let conn = conn.lock().map_err(|e| format!("Lock error: {}", e))?;
    let pattern = format!("%{}%", search);
    let mut stmt = conn
        .prepare("SELECT cmdlet_name, description, fields_json, ps_version_notes, example_usage FROM cmdlet_reference WHERE cmdlet_name LIKE ?1 ORDER BY cmdlet_name")
        .map_err(|e| format!("Prepare error: {}", e))?;

    let results = stmt
        .query_map(params![pattern], |row| {
            Ok(CmdletQueryResult {
                cmdlet_name: row.get(0)?,
                description: row.get(1)?,
                fields_json: row.get(2)?,
                ps_version_notes: row.get(3)?,
                example_usage: row.get(4)?,
            })
        })
        .map_err(|e| format!("Query error: {}", e))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("Collect error: {}", e))?;

    Ok(results)
}

/// List all cmdlets in the reference table.
pub fn list_all_cmdlets(conn: &Mutex<Connection>) -> Result<Vec<CmdletQueryResult>, String> {
    let conn = conn.lock().map_err(|e| format!("Lock error: {}", e))?;
    let mut stmt = conn
        .prepare("SELECT cmdlet_name, description, fields_json, ps_version_notes, example_usage FROM cmdlet_reference ORDER BY cmdlet_name")
        .map_err(|e| format!("Prepare error: {}", e))?;

    let results = stmt
        .query_map([], |row| {
            Ok(CmdletQueryResult {
                cmdlet_name: row.get(0)?,
                description: row.get(1)?,
                fields_json: row.get(2)?,
                ps_version_notes: row.get(3)?,
                example_usage: row.get(4)?,
            })
        })
        .map_err(|e| format!("Query error: {}", e))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| format!("Collect error: {}", e))?;

    Ok(results)
}

/// Helper to make rusqlite queries return Option<T>
trait OptionalExt<T> {
    fn optional(self) -> Result<Option<T>, rusqlite::Error>;
}

impl<T> OptionalExt<T> for Result<T, rusqlite::Error> {
    fn optional(self) -> Result<Option<T>, rusqlite::Error> {
        match self {
            Ok(val) => Ok(Some(val)),
            Err(rusqlite::Error::QueryReturnedNoRows) => Ok(None),
            Err(e) => Err(e),
        }
    }
}