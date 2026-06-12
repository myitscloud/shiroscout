import { Component, type ErrorInfo, type ReactNode } from "react";
import {
  Card,
  CardContent,
  Typography,
  Button,
  Alert,
  Box,
  Stack,
} from "@mui/material";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutline";

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode;
  onError?: (error: Error, errorInfo: ErrorInfo) => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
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
          display="flex"
          justifyContent="center"
          alignItems="center"
          minHeight={400}
          p={3}
        >
          <Card sx={{ maxWidth: 500, width: "100%" }}>
            <CardContent>
              <Stack spacing={2} alignItems="center" textAlign="center">
                <ErrorOutlineIcon color="error" sx={{ fontSize: 64 }} />
                <Typography variant="h5" gutterBottom>
                  Something went wrong
                </Typography>
                <Alert severity="error" sx={{ width: "100%" }}>
                  {this.state.error?.message || "An unexpected error occurred"}
                </Alert>
                <Typography variant="body2" color="text.secondary">
                  This feature encountered an error and couldn't load. You can
                  reload this section or copy the error details for reporting.
                </Typography>
                <Stack direction="row" spacing={2}>
                  <Button
                    variant="contained"
                    color="primary"
                    onClick={this.handleReload}
                  >
                    Reload
                  </Button>
                  <Button
                    variant="outlined"
                    color="secondary"
                    onClick={this.handleCopyError}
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


