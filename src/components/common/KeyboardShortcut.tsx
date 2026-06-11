import React from "react";
import { Chip, Tooltip } from "@mui/material";

interface KeyboardShortcutProps {
  keys: string[];
  description: string;
  action?: string;
}

export function KeyboardShortcut({
  keys,
  description,
  // action,
}: KeyboardShortcutProps): React.ReactElement {
  const shortcutLabel = keys.join(" + ");

  return (
    <Tooltip title={description} arrow>
      <Chip
        label={shortcutLabel}
        size="small"
        variant="outlined"
        color="default"
        sx={{
          fontFamily: "monospace",
          fontSize: "0.75rem",
          cursor: "pointer",
          "&:hover": {
            backgroundColor: "action.hover",
          },
        }}
        aria-label={`Keyboard shortcut: ${shortcutLabel} - ${description}`}
      />
    </Tooltip>
  );
}

export default KeyboardShortcut;

