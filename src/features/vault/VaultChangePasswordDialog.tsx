// src/features/vault/VaultChangePasswordDialog.tsx
// Dialog to change the master password. Re-encrypts all secrets with the new key.

import { useState } from "react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Button,
  Alert,
  LinearProgress,
  Typography,
  IconButton,
  InputAdornment,
} from "@mui/material";
import { Visibility, VisibilityOff } from "@mui/icons-material";
import { useVault } from "./VaultContext";
import { evaluatePasswordStrength } from "./types";
import { useSs } from "../../features/shell/theme";

interface VaultChangePasswordDialogProps {
  open: boolean;
  onClose: () => void;
}

export function VaultChangePasswordDialog({ open, onClose }: VaultChangePasswordDialogProps) {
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
    <Dialog open={open} onClose={handleClose} maxWidth="sm" fullWidth>
      <DialogTitle>Change Master Password</DialogTitle>

      <DialogContent sx={{ pb: 1 }}>
        {vault.busy && <LinearProgress sx={{ mb: 2 }} />}

        <Typography variant="body2" sx={{ color: ss.textSecondary, mb: 2 }}>
          Enter your current master password, then set a new one. All encrypted
          credentials will be re-encrypted with the new password.
        </Typography>

        {localError && (
          <Alert severity="error" sx={{ mb: 2 }} onClose={() => setLocalError(null)}>
            {localError}
          </Alert>
        )}

        {/* Old password */}
        <TextField
          fullWidth
          label="Current Master Password"
          type={showOld ? "text" : "password"}
          value={oldPassword}
          onChange={(e) => setOldPassword(e.target.value)}
          disabled={vault.busy}
          autoFocus
          sx={{ mb: 2 }}
          InputProps={{
            endAdornment: (
              <InputAdornment position="end">
                <IconButton onClick={() => setShowOld(!showOld)} edge="end" size="small" aria-label={showOld ? "Hide" : "Show"}>
                  {showOld ? <VisibilityOff /> : <Visibility />}
                </IconButton>
              </InputAdornment>
            ),
          }}
        />

        {/* New password */}
        <TextField
          fullWidth
          label="New Master Password"
          type={showNew ? "text" : "password"}
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          disabled={vault.busy}
          sx={{ mb: 1.5 }}
          InputProps={{
            endAdornment: (
              <InputAdornment position="end">
                <IconButton onClick={() => setShowNew(!showNew)} edge="end" size="small" aria-label={showNew ? "Hide" : "Show"}>
                  {showNew ? <VisibilityOff /> : <Visibility />}
                </IconButton>
              </InputAdornment>
            ),
          }}
        />

        {/* Strength meter */}
        {newPassword.length > 0 && (
          <div style={{ marginBottom: 16 }}>
            <div style={{ height: 4, borderRadius: 2, background: "#333", overflow: "hidden", marginBottom: 4 }}>
              <div style={{ height: "100%", width: `${strength.score}%`, background: strength.color, transition: "width 0.3s" }} />
            </div>
            <Typography variant="caption" sx={{ color: strength.color }}>
              {strength.label} — {strength.score}/100
            </Typography>
          </div>
        )}

        {/* Confirm new password */}
        <TextField
          fullWidth
          label="Confirm New Password"
          type={showConfirm ? "text" : "password"}
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          disabled={vault.busy}
          error={confirmPassword.length > 0 && !passwordsMatch}
          helperText={confirmPassword.length > 0 && !passwordsMatch ? "Passwords do not match" : " "}
          InputProps={{
            endAdornment: (
              <InputAdornment position="end">
                <IconButton onClick={() => setShowConfirm(!showConfirm)} edge="end" size="small" aria-label={showConfirm ? "Hide" : "Show"}>
                  {showConfirm ? <VisibilityOff /> : <Visibility />}
                </IconButton>
              </InputAdornment>
            ),
          }}
        />
      </DialogContent>

      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={handleClose} disabled={vault.busy} color="inherit">
          Cancel
        </Button>
        <Button
          onClick={handleSubmit}
          variant="contained"
          disabled={!canSubmit}
          sx={{ bgcolor: ss.accentBlue, "&:hover": { opacity: 0.9 }, "&:disabled": { opacity: 0.4 } }}
        >
          {vault.busy ? "Re-encrypting..." : "Change Password"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}