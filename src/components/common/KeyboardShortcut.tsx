import { Chip, Tooltip } from "@mui/material";
import type React from "react";

interface KeyboardShortcutProps {
  action?: string;
  description: string;
  keys: string[];
}

export function KeyboardShortcut({
  keys,
  description,
  // action,
}: KeyboardShortcutProps): React.ReactElement {
  const shortcutLabel = keys.join(" + ");

  return (
    <Tooltip arrow title={description}>
      <Chip
        aria-label={`Keyboard shortcut: ${shortcutLabel} - ${description}`}
        color="default"
        label={shortcutLabel}
        size="small"
        sx={{
          fontFamily: "monospace",
          fontSize: "0.75rem",
          cursor: "pointer",
          "&:hover": {
            backgroundColor: "action.hover",
          },
        }}
        variant="outlined"
      />
    </Tooltip>
  );
}

export default KeyboardShortcut;
