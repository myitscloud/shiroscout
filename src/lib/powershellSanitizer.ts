/**
 * PowerShell Command Sanitizer — Frontend (Layer 3)
 *
 * Strips natural language, markdown, and parenthetical comments from
 * AI-generated text before displaying it in the PS> command field.
 *
 * This is the TypeScript mirror of the Rust `sanitize_to_powershell()`
 * function in src-tauri/src/llm.rs. It runs client-side as a final
 * safety net before the command reaches the PS> input field.
 */

const PS_CMDLET_PATTERN =
  /(Get-|Set-|Add-|Remove-|Clear-|Start-|Stop-|Restart-|Enable-|Disable-|Install-|Uninstall-|Repair-|Test-|Write-|Import-|Export-|Invoke-|New-|Out-|Convert-|Join-|Sort-|Where-|Select-|ForEach-|ipconfig|chkdsk|sfc|dism|ping|netsh|netstat|gpupdate|reg|sc|taskkill|powershell)/i;

/** Result of sanitizing an AI response for display in the PS> field. */
export interface SanitizedCommand {
  /** The cleaned PowerShell command, or a Write-Error fallback. */
  command: string;
  /** 0.0–1.0 confidence score. Below 0.7 suggests manual review. */
  confidence: number;
  /** True if the command accesses registry keys that typically need a reboot. */
  requiresReboot: boolean;
}

/**
 * Strip natural language, markdown, and explanatory text from an AI response
 * to produce a clean PowerShell command suitable for the PS> input field.
 */
export function sanitizeForPowerShellField(rawText: string): SanitizedCommand {
  let cleaned = rawText.trim();
  let confidence = 1.0;

  // 1. Remove markdown code blocks
  const mdBlock = cleaned.match(/```(?:powershell|ps1|pwsh)?\s*([\s\S]*?)\s*```/i);
  if (mdBlock) {
    cleaned = mdBlock[1].trim();
    confidence -= 0.05;
  }

  // 2. Remove inline code backticks
  if (/`[^`]+`/.test(cleaned)) {
    cleaned = cleaned.replace(/`([^`]+)`/g, "$1");
    confidence -= 0.03;
  }

  // 3. Remove common natural language prefixes
  const prefixPatterns = [
    /^(you can|you should|try|run|use|here'?s?|the command is|simply|to fix this|to resolve|as a solution|recommended command:?)\s+/i,
    /^(step \d+:|solution:?|fix:?|command:?|powershell:?)\s*/i,
    /^[\*\-\•]\s*/,
    /^\d+\.\s*/,
  ];
  for (const pattern of prefixPatterns) {
    if (pattern.test(cleaned)) {
      cleaned = cleaned.replace(pattern, "");
      confidence -= 0.05;
    }
  }

  // 4. Remove parenthetical comments containing natural language (biggest offender)
  const commentPatterns = [
    /\((?:this|will|should|can|note|tip|warning|recommended|e\.?g|i\.?e|like|such as)[^)]*\)/gi,
    /\((?:install|update|fix|repair|run|execute|use|try)[^)]*\)/gi,
    /\([^)]*\.{3}\)/g,
    /\((?:see|refer|check|ensure|make sure)[^)]*\)/gi,
  ];
  for (const pattern of commentPatterns) {
    if (pattern.test(cleaned)) {
      cleaned = cleaned.replace(pattern, "");
      confidence -= 0.1;
    }
  }

  // 5. Remove trailing explanations after semicolon
  if (/;\s*(this will|which will|that will|this is|this command)/i.test(cleaned)) {
    cleaned = cleaned.replace(/;\s*(this will|which will|that will|this is|this command).*$/i, "");
    confidence -= 0.1;
  }

  // 6. Remove trailing punctuation
  cleaned = cleaned.replace(/[.!?;]+$/, "");

  // 7. Remove non-ASCII / emoji characters
  cleaned = cleaned.replace(/[^\x20-\x7E\u00A0-\u00FF]/g, "");

  // 8. Take first non-empty line that looks like PowerShell
  const lines = cleaned
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  const command = lines[0] ?? "";

  // 9. Remove leading/trailing quotes
  let finalCommand = command.replace(/^["']|["']$/g, "").trim();

  // 10. Validate — must contain a recognizable PowerShell pattern
  if (!PS_CMDLET_PATTERN.test(finalCommand)) {
    finalCommand = `Write-Error 'Unable to parse AI response: ${rawText.substring(0, 80)}'`;
    return { command: finalCommand, confidence: 0.0, requiresReboot: false };
  }

  if (finalCommand.length === 0) {
    return {
      command: "Write-Error 'AI returned empty response'",
      confidence: 0.0,
      requiresReboot: false,
    };
  }

  const clampedConfidence = Math.max(0, Math.min(1, confidence));
  const reboot = detectRebootKeyword(finalCommand);

  return {
    command: finalCommand,
    confidence: clampedConfidence,
    requiresReboot: reboot,
  };
}

/** Check for keywords that suggest a reboot may be required. */
function detectRebootKeyword(command: string): boolean {
  const rebootKeywords = [
    "Restart-Computer",
    "Install-WindowsFeature",
    "Add-WindowsCapability",
    "DISM /Online",
    "sfc /scannow",
    "chkdsk /f",
    "Update-Help",
    "Register-",
    "Uninstall-",
  ];
  if (rebootKeywords.some((kw) => command.includes(kw))) {
    return true;
  }
  // Registry changes under HKLM\System or ControlSet
  if (
    (command.includes("HKLM") || command.includes("HKEY_LOCAL_MACHINE")) &&
    (command.includes("System") || command.includes("ControlSet"))
  ) {
    return true;
  }
  return false;
}