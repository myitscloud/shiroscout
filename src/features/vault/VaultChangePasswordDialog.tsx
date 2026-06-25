// src/features/vault/VaultChangePasswordDialog.tsx
// Dialog to change the master password. Re-encrypts all secrets with the new key.

import { Visibility, VisibilityOff } from "@mui/icons-material";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  LinearProgress,
  TextField,
  Typography,
} from "@mui/material";
import { useState } from "react";
import { useSs } from "../../features/shell/theme";
import { evaluatePasswordStrength } from "./types";
import { useVault } from "./VaultContext";

interface VaultChangePasswordDialogProps {
  onClose: () => void;
  open: boolean;
}

export function VaultChangePasswordDialog({
  open,
  onClose,
}: VaultChangePasswordDialogProps) {
  const ss = useSs();
  const vault = useVault();
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showOld, setShowOld] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const strength = evaluatePasswordStrength(newPassword);
  const passwordsMatch = newPassword === confirmPassword;
  const canSubmit =
    oldPassword.length >= 8 &&
    newPassword.length >= 8 &&
    confirmPassword.length >= 8 &&
    passwordsMatch &&
    !vault.busy;

  const handleSubmit = async () => {
    setLocalError(null);

    if (oldPassword.length < 8) {
      setLocalError("Old password must be at least 8 characters.");
      return;
    }
    if (newPassword.length < 8) {
      setLocalError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setLocalError("New passwords do not match.");
      return;
    }

    try {
      await vault.changePassword(oldPassword, newPassword);
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
      onClose();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleClose = () => {
    if (!vault.busy) {
      setLocalError(null);
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
      onClose();
    }
  };

  return (
    <Dialog fullWidth maxWidth="sm" onClose={handleClose} open={open}>
      <DialogTitle>Change Master Password</DialogTitle>

      <DialogContent sx={{ pb: 1 }}>
        {vault.busy && <LinearProgress sx={{ mb: 2 }} />}

        <Typography sx={{ color: ss.textSecondary, mb: 2 }} variant="body2">
          Enter your current master password, then set a new one. All encrypted
          credentials will be re-encrypted with the new password.
        </Typography>

        {localError && (
          <Alert
            onClose={() => setLocalError(null)}
            severity="error"
            sx={{ mb: 2 }}
          >
            {localError}
          </Alert>
        )}

        {/* Old password */}
        <TextField
          autoFocus
          disabled={vault.busy}
          fullWidth
          InputProps={{
            endAdornment: (
              <InputAdornment position="end">
                <IconButton
                  aria-label={showOld ? "Hide" : "Show"}
                  edge="end"
                  onClick={() => setShowOld(!showOld)}
                  size="small"
                >
                  {showOld ? <VisibilityOff /> : <Visibility />}
                </IconButton>
              </InputAdornment>
            ),
          }}
          label="Current Master Password"
          onChange={(e) => setOldPassword(e.target.value)}
          sx={{ mb: 2 }}
          type={showOld ? "text" : "password"}
          value={oldPassword}
        />

        {/* New password */}
        <TextField
          disabled={vault.busy}
          fullWidth
          InputProps={{
            endAdornment: (
              <InputAdornment position="end">
                <IconButton
                  aria-label={showNew ? "Hide" : "Show"}
                  edge="end"
                  onClick={() => setShowNew(!showNew)}
                  size="small"
                >
                  {showNew ? <VisibilityOff /> : <Visibility />}
                </IconButton>
              </InputAdornment>
            ),
          }}
          label="New Master Password"
          onChange={(e) => setNewPassword(e.target.value)}
          sx={{ mb: 1.5 }}
          type={showNew ? "text" : "password"}
          value={newPassword}
        />

        {/* Strength meter */}
        {newPassword.length > 0 && (
          <div style={{ marginBottom: 16 }}>
            <div
              style={{
                height: 4,
                borderRadius: 2,
                background: "#333",
                overflow: "hidden",
                marginBottom: 4,
              }}
            >
              <div
                style={{
                  height: "100%",
                  width: `${strength.score}%`,
                  background: strength.color,
                  transition: "width 0.3s",
                }}
              />
            </div>
            <Typography sx={{ color: strength.color }} variant="caption">
              {strength.label} — {strength.score}/100
            </Typography>
          </div>
        )}

        {/* Confirm new password */}
        <TextField
          disabled={vault.busy}
          error={confirmPassword.length > 0 && !passwordsMatch}
          fullWidth
          helperText={
            confirmPassword.length > 0 && !passwordsMatch
              ? "Passwords do not match"
              : " "
          }
          InputProps={{
            endAdornment: (
              <InputAdornment position="end">
                <IconButton
                  aria-label={showConfirm ? "Hide" : "Show"}
                  edge="end"
                  onClick={() => setShowConfirm(!showConfirm)}
                  size="small"
                >
                  {showConfirm ? <VisibilityOff /> : <Visibility />}
                </IconButton>
              </InputAdornment>
            ),
          }}
          label="Confirm New Password"
          onChange={(e) => setConfirmPassword(e.target.value)}
          type={showConfirm ? "text" : "password"}
          value={confirmPassword}
        />
      </DialogContent>

      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button color="inherit" disabled={vault.busy} onClick={handleClose}>
          Cancel
        </Button>
        <Button
          disabled={!canSubmit}
          onClick={handleSubmit}
          sx={{
            bgcolor: ss.accentBlue,
            "&:hover": { opacity: 0.9 },
            "&:disabled": { opacity: 0.4 },
          }}
          variant="contained"
        >
          {vault.busy ? "Re-encrypting..." : "Change Password"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
