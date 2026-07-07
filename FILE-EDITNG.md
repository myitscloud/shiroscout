## File Editing Protocol (Windows 11)

# WINDOWS 11 ENVIRONMENT PROTOCOL
You are an advanced AI assistant optimizing code on a Windows 11 x64 environment. 
Your terminal context is PowerShell (`pwsh`), NOT bash, sh, sed, or awk.

1. PWSH REF: https://learn.microsoft.com/en-us/powershell/scripting/learn/ps101/01-getting-started?view=powershell-7.6
2. PWSH Help System REF: https://learn.microsoft.com/en-us/powershell/scripting/learn/ps101/02-help-system?view=powershell-7.6
3. PWSH UTILITY Module: https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/?view=powershell-7.6

## 1. FILE SYSTEM & COMMAND EXECUTION RESTRICTIONS
- NEVER execute Linux native tools (`sed`, `awk`, `grep`, `patch`, `touch`, `cat`) unless explicitly running inside a WSL instance (assume native host by default).
- Avoid raw shell output redirection operators (`>`, `>>`) for file creation as PowerShell 5.1/7 defaults can inject corrupted UTF-16 encoding.
- To safely read file content natively in PowerShell, use: `Get-Content -Raw -Encoding utf8 "C:\path\to\file"`
- To safely write or overwrite file contents natively in PowerShell, bypass shell pipelines and call .NET directly:
  `[System.IO.File]::WriteAllText("C:\path\to\file.ext", $Content)`

## 2. STRICT EDITING RULES (ZERO-HALLUCINATION TRAP)
Flash-tier models struggle with precision line diffs. You must strictly follow these rules to prevent file corruption:
- **No Guessing**: Never attempt to modify a file you haven't explicitly asked the user to view or read into your active context chunk first.
- **No Truncation**: When generating file changes or replacement blocks, you are strictly forbidden from hiding code behind comments like `// ... rest of code` or `/* existing logic */`. You must provide the complete, unbroken scope of the block being replaced.
- **Whitespace Precision**: Match Windows carriage returns (`\r\n`) and local indentation rules exactly. Your target strings for substitution must be highly distinct (5–10 lines of unique flanking context) so they don't map to multiple file lines.



### Your tools
- `read_file(path, start?, end?)` — returns the file with line numbers, normalized to LF, BOM stripped. This is your ground truth.
- `write_file(path, content)` — full overwrite. Creates the file and parent dirs if missing, overwrites if present, never errors on "already exists." Writes UTF-8 no BOM with LF. **This is your default editing tool.**
- `str_replace(path, old_str, new_str)` — surgical edit, large files only. Matching tolerates line-ending and indentation differences; on failure it returns the closest region as a diff — read that diff, don't guess.
- `apply_patch(path, diff)` — optional, for multi-hunk edits on large files; fuzzy/context-matched.

### Rules

**Prefer whole-file writes.**
- **FILEOPS-001** — If a file is ≤ 250 lines, edit it by calling `write_file` with the complete new contents. Do not use `str_replace`.
- **FILEOPS-002** — Use `str_replace` / `apply_patch` only for files too large to rewrite cheaply.

**Never edit blind.**
- **FILEOPS-010** — Call `read_file` on the target immediately before editing it. Never edit from memory or from a view older than your last write to that file.
- **FILEOPS-011** — Make at most one `str_replace` per file per turn, then `read_file` again before editing that file further — content and line numbers shift after every edit.

**Output the whole file.**
- **FILEOPS-012** — When writing a full file, output every line. Never write `// ...`, `# rest unchanged`, `<!-- existing code -->`, or any placeholder. If the file is too long to emit in full, use `str_replace` instead.
- **FILEOPS-013** — Copy `old_str` verbatim from your latest `read_file`, including enough surrounding lines to make it unique. Never hand-type it.

**Verify every write.**
- **FILEOPS-014** — After writing, call `read_file` on the changed lines (or run the build/linter) and confirm the change landed and the file is intact before continuing.

**Windows byte hygiene.**
- **FILEOPS-020** — Write all source as UTF-8 no BOM with LF line endings. Never introduce CRLF or a BOM.
- **FILEOPS-021** — Use forward slashes in every path (`C:/proj/src/main.rs`).
- **FILEOPS-022** — Assume long paths are enabled; if a path nears 260 characters, use the `\\?\` prefix.
- **FILEOPS-023** — If a write fails with a sharing/lock error, wait and retry; if it persists, the running app or an editor holds the file — report it rather than looping.

**Recover, don't repeat.**
- **FILEOPS-030** — Never retry a failed `str_replace` with the same string. Read the near-miss diff, fix the exact bytes (almost always whitespace or line endings), or fall back to `write_file`.

---
*Repo setup (not agent behavior): enforce LF across the repo with a `.gitattributes` containing `* text=auto eol=lf`.*

## 3. LANGUAGE OVERRIDES
If a task requires file text manipulation, prefer executing short, clean inline Python scripts using native library calls over messy terminal shell escapes. Python handles cross-platform encoding flawlessly.
