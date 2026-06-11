import React from "react";
import {
  Snackbar,
  Alert,
  Button,
  Stack,
} from "@mui/material";
import type { Toast } from "./ToastProvider";

interface ToastContainerProps {
  toasts: Toast[];
  onRemove: (id: string) => void;
}

export function ToastContainer({
  toasts,
  onRemove,
}: ToastContainerProps): React.ReactElement {
  // Only show the most recent toast at a time using Snackbar
  // For stacked toasts, we show them in a vertical stack
  if (toasts.length === 0) {
    return <></>;
  }

  // Show newest toast as a Snackbar
  // const latestToast = toasts[toasts.length - 1];

  return (
    <Stack
      spacing={1}
      sx={{
        position: "fixed",
        bottom: 24,
        right: 24,
        zIndex: 2000,
        maxWidth: 400,
      }}
    >
      {toasts.map((toast) => (
        <Snackbar
          key={toast.id}
          open={true}
          autoHideDuration={toast.duration ?? 4000}
          onClose={() => onRemove(toast.id)}
          anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
          sx={{ position: "static" }}
        >
          <Alert
            onClose={() => onRemove(toast.id)}
            severity={toast.severity}
            variant="filled"
            sx={{ width: "100%" }}
            action={
              toast.action ? (
                <Button
                  color="inherit"
                  size="small"
                  onClick={toast.action.onClick}
                >
                  {toast.action.label}
                </Button>
              ) : undefined
            }
          >
            {toast.message}
          </Alert>
        </Snackbar>
      ))}
    </Stack>
  );
}

export default ToastContainer;

