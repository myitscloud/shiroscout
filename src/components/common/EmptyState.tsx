import InboxIcon from "@mui/icons-material/Inbox";
import { Box, Button, Stack, Typography } from "@mui/material";
import type React from "react";

interface EmptyStateProps {
  action?: {
    label: string;
    onClick: () => void;
  };
  icon?: React.ReactNode;
  message: string;
  title: string;
}

export function EmptyState({
  icon,
  title,
  message,
  action,
}: EmptyStateProps): React.ReactElement {
  return (
    <Box
      alignItems="center"
      display="flex"
      justifyContent="center"
      minHeight={300}
      p={4}
    >
      <Stack alignItems="center" maxWidth={400} spacing={2} textAlign="center">
        {icon || <InboxIcon sx={{ fontSize: 64, color: "text.disabled" }} />}
        <Typography color="text.secondary" variant="h6">
          {title}
        </Typography>
        <Typography color="text.disabled" variant="body2">
          {message}
        </Typography>
        {action && (
          <Button onClick={action.onClick} variant="outlined">
            {action.label}
          </Button>
        )}
      </Stack>
    </Box>
  );
}

export default EmptyState;
