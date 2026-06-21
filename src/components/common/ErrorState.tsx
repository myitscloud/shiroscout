import ErrorOutlineIcon from "@mui/icons-material/ErrorOutline";
import { Alert, Box, Button, Stack, Typography } from "@mui/material";
import type React from "react";

interface ErrorStateProps {
  message: string;
  onRetry?: () => void;
  title?: string;
}

export function ErrorState({
  title = "Something went wrong",
  message,
  onRetry,
}: ErrorStateProps): React.ReactElement {
  return (
    <Box
      alignItems="center"
      display="flex"
      justifyContent="center"
      minHeight={300}
      p={4}
    >
      <Stack alignItems="center" maxWidth={500} spacing={2} textAlign="center">
        <ErrorOutlineIcon sx={{ fontSize: 64, color: "error.main" }} />
        <Typography color="error.main" variant="h6">
          {title}
        </Typography>
        <Alert severity="error" sx={{ width: "100%" }}>
          {message}
        </Alert>
        {onRetry && (
          <Button color="primary" onClick={onRetry} variant="contained">
            Try again
          </Button>
        )}
      </Stack>
    </Box>
  );
}

export default ErrorState;
