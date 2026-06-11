import React from "react";
import {
  Box,
  Typography,
  Button,
  Stack,
} from "@mui/material";
import InboxIcon from "@mui/icons-material/Inbox";

interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  message: string;
  action?: {
    label: string;
    onClick: () => void;
  };
}

export function EmptyState({
  icon,
  title,
  message,
  action,
}: EmptyStateProps): React.ReactElement {
  return (
    <Box
      display="flex"
      justifyContent="center"
      alignItems="center"
      minHeight={300}
      p={4}
    >
      <Stack spacing={2} alignItems="center" textAlign="center" maxWidth={400}>
        {icon || <InboxIcon sx={{ fontSize: 64, color: "text.disabled" }} />}
        <Typography variant="h6" color="text.secondary">
          {title}
        </Typography>
        <Typography variant="body2" color="text.disabled">
          {message}
        </Typography>
        {action && (
          <Button variant="outlined" onClick={action.onClick}>
            {action.label}
          </Button>
        )}
      </Stack>
    </Box>
  );
}

export default EmptyState;
