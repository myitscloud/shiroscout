import ErrorOutlineIcon from "@mui/icons-material/ErrorOutline";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Stack,
  Typography,
} from "@mui/material";
import { Component, type ErrorInfo, type ReactNode } from "react";

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode;
  onError?: (error: Error, errorInfo: ErrorInfo) => void;
}

interface ErrorBoundaryState {
  error: Error | null;
  hasError: boolean;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error("[ErrorBoundary]", error, errorInfo);
    this.props.onError?.(error, errorInfo);
  }

  handleReload = (): void => {
    this.setState({ hasError: false, error: null });
  };

  handleCopyError = (): void => {
    if (this.state.error) {
      const errorText = `Error: ${this.state.error.message}\nStack: ${this.state.error.stack}`;
      navigator.clipboard.writeText(errorText).catch(console.error);
    }
  };

  render(): ReactNode {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <Box
          alignItems="center"
          display="flex"
          justifyContent="center"
          minHeight={400}
          p={3}
        >
          <Card sx={{ maxWidth: 500, width: "100%" }}>
            <CardContent>
              <Stack alignItems="center" spacing={2} textAlign="center">
                <ErrorOutlineIcon color="error" sx={{ fontSize: 64 }} />
                <Typography gutterBottom variant="h5">
                  Something went wrong
                </Typography>
                <Alert severity="error" sx={{ width: "100%" }}>
                  {this.state.error?.message || "An unexpected error occurred"}
                </Alert>
                <Typography color="text.secondary" variant="body2">
                  This feature encountered an error and couldn't load. You can
                  reload this section or copy the error details for reporting.
                </Typography>
                <Stack direction="row" spacing={2}>
                  <Button
                    color="primary"
                    onClick={this.handleReload}
                    variant="contained"
                  >
                    Reload
                  </Button>
                  <Button
                    color="secondary"
                    onClick={this.handleCopyError}
                    variant="outlined"
                  >
                    Copy error report
                  </Button>
                </Stack>
              </Stack>
            </CardContent>
          </Card>
        </Box>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
