param([string]$file) $text = [System.IO.File]::ReadAllText($file).TrimEnd(); $clean = $text.TrimEnd([char]0xFFFD).TrimEnd([char]0).TrimEnd([char]0x7F); [System.IO.File]::WriteAllText($file, $clean)
