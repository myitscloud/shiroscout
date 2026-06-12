import React from "react";
import {
  Box,
  Typography,
  Button,
  Alert,
  Stack,
} from "@mui/material";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutline";

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = "Something went wrong",
  message,
  onRetry,
}: ErrorStateProps): React.ReactElement {
  return (
    <Box
      display="flex"
      justifyContent="center"
      alignItems="center"
      minHeight={300}
      p={4}
    >
      <Stack spacing={2} alignItems="center" textAlign="center" maxWidth={500}>
        <ErrorOutlineIcon sx={{ fontSize: 64, color: "error.main" }} />
        <Typography variant="h6" color="error.main">
          {title}
        </Typography>
        <Alert severity="error" sx={{ width: "100%" }}>
          {message}
        </Alert>
        {onRetry && (
          <Button variant="contained" color="primary" onClick={onRetry}>
            Try again
          </Button>
        )}
      </Stack>
    </Box>
  );
}

export default ErrorState;
