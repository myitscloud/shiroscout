import { Alert, Button, Snackbar, Stack } from "@mui/material";
import type React from "react";
import type { Toast } from "./ToastProvider";

interface ToastContainerProps {
  onRemove: (id: string) => void;
  toasts: Toast[];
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
          anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
          autoHideDuration={toast.duration ?? 4000}
          key={toast.id}
          onClose={() => onRemove(toast.id)}
          open={true}
          sx={{ position: "static" }}
        >
          <Alert
            action={
              toast.action ? (
                <Button
                  color="inherit"
                  onClick={toast.action.onClick}
                  size="small"
                >
                  {toast.action.label}
                </Button>
              ) : undefined
            }
            onClose={() => onRemove(toast.id)}
            severity={toast.severity}
            sx={{ width: "100%" }}
            variant="filled"
          >
            {toast.message}
          </Alert>
        </Snackbar>
      ))}
    </Stack>
  );
}

export default ToastContainer;
