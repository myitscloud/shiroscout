`$file = "src-tauri/src/agent_orchestrator.rs"
`$fullPath = Join-Path (Get-Location).Path `$file
`$content = [System.IO.File]::ReadAllText(`$fullPath, [System.Text.UTF8Encoding]::new(`$false))

# Add pending_delegations after mailboxes in struct
`$pattern1 = [regex]::Escape("mailboxes: tokio::sync::Mutex<Vec<AgentMailbox>>,")
`$replacement1 = "mailboxes: tokio::sync::Mutex<Vec<AgentMailbox>>,`n    /// Pending delegation requests awaiting responses.`n    pub pending_delegations: tokio::sync::Mutex<HashMap<String, Vec<tokio::sync::oneshot::Sender<(String, CommandResult)>>>>,"
`$content = `$content -replace `$pattern1, `$replacement1

# Add initialization in new()
`$pattern2 = [regex]::Escape("mailboxes: tokio::sync::Mutex::new(Vec::new()),`n        }")
`$replacement2 = "mailboxes: tokio::sync::Mutex::new(Vec::new()),`n            pending_delegations: tokio::sync::Mutex::new(HashMap::new()),`n        }"
`$content = `$content -replace `$pattern2, `$replacement2

# Add clearing of delegations in end_session
`$pattern3 = [regex]::Escape("boxes.clear();`n        }`n    }

    /// Spawn a background")
`$replacement3 = "boxes.clear();`n        }`n        // Clear pending delegations`n        let pd = self.pending_delegations.try_lock();`n        if let Ok(mut delegs) = pd {`n            delegs.clear();`n        }`n    }

    /// Spawn a background"
`$content = `$content -replace `$pattern3, `$replacement3

[System.IO.File]::WriteAllText(`$fullPath, `$content, [System.Text.UTF8Encoding]::new(`$false))
Write-Host "Step B done"
