import React, { useState } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogContentText,
  DialogActions,
  Button,
  TextField,
  Typography,
  Alert,
} from "@mui/material";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import ErrorIcon from "@mui/icons-material/Error";
import InfoIcon from "@mui/icons-material/Info";

type Severity = "info" | "warning" | "danger";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  severity?: Severity;
  onConfirm: () => void;
  onCancel: () => void;
}

const severityConfig: Record<
  Severity,
  { color: "primary" | "warning" | "error"; icon: React.ReactNode }
> = {
  info: { color: "primary", icon: <InfoIcon color="info" /> },
  warning: { color: "warning", icon: <WarningAmberIcon color="warning" /> },
  danger: { color: "error", icon: <ErrorIcon color="error" /> },
};

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  severity = "warning",
  onConfirm,
  onCancel,
}: ConfirmDialogProps): React.ReactElement {
  const [confirmText, setConfirmText] = useState("");
  const config = severityConfig[severity];
  const requiresTyping = severity === "danger";
  const canConfirm = !requiresTyping || confirmText === "CONFIRM";

  const handleConfirm = (): void => {
    if (canConfirm) {
      setConfirmText("");
      onConfirm();
    }
  };

  const handleCancel = (): void => {
    setConfirmText("");
    onCancel();
  };

  const handleClose = (_: unknown, reason: string): void => {
    if (reason !== "backdropClick") {
      handleCancel();
    }
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth="sm"
      fullWidth
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-description"
    >
      <DialogTitle id="confirm-dialog-title">
        <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
          {config.icon}
          {title}
        </span>
      </DialogTitle>
      <DialogContent>
        <DialogContentText id="confirm-dialog-description" component="div">
          <Typography variant="body1" sx={{ mb: 2 }}>
            {message}
          </Typography>
          {severity === "danger" && (
            <Alert severity="error" sx={{ mb: 2 }}>
              This action is destructive and cannot be undone. Please proceed
              with caution.
            </Alert>
          )}
          {requiresTyping && (
            <TextField
              fullWidth
              size="small"
              label='Type "CONFIRM" to proceed'
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              autoFocus
              error={confirmText.length > 0 && confirmText !== "CONFIRM"}
              helperText={
                confirmText.length > 0 && confirmText !== "CONFIRM"
                  ? "Type CONFIRM exactly to enable the confirm button"
                  : ""
              }
              inputProps={{
                "aria-label": 'Type CONFIRM to proceed',
              }}
            />
          )}
        </DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={handleCancel} color="inherit">
          {cancelLabel}
        </Button>
        <Button
          onClick={handleConfirm}
          color={config.color}
          variant="contained"
          disabled={!canConfirm}
          aria-label={confirmLabel}
        >
          {confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default ConfirmDialog;
