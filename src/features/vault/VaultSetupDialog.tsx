// src/features/vault/VaultSetupDialog.tsx
// First-time vault setup dialog. Shown when vault is uninitialized and user
// navigates to Settings. Creates the master password and encrypts secrets.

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
import { Visibility, VisibilityOff, Lock as LockIcon } from "@mui/icons-material";
import { useVault } from "./VaultContext";
import { evaluatePasswordStrength } from "./types";
import { useSs } from "../../features/shell/theme";

interface VaultSetupDialogProps {
  open: boolean;
  onClose?: () => void;
}

const SECRET_DESCRIPTIONS: Record<string, string> = {
  smtp_password: "SMTP Email Password",
  smtp_username: "SMTP Login Username",
  snow_password: "ServiceNow API Password",
  jira_token: "Jira API Token",
};

export function VaultSetupDialog({ open, onClose }: VaultSetupDialogProps) {
  const ss = useSs();
  const vault = useVault();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const strength = evaluatePasswordStrength(password);
  const passwordsMatch = password === confirmPassword;
  const canSubmit =
    password.length >= 8 && confirmPassword.length >= 8 && passwordsMatch && !vault.busy;

  const handleSubmit = async () => {
    setLocalError(null);

    if (password.length < 8) {
      setLocalError("Master password must be at least 8 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setLocalError("Passwords do not match.");
      return;
    }

    try {
      await vault.setup(password);
      setPassword("");
      setConfirmPassword("");
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleClose = () => {
    if (!vault.busy) {
      setLocalError(null);
      onClose?.();
    }
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      maxWidth="sm"
      fullWidth
      disableEscapeKeyDown={vault.busy}
      aria-labelledby="vault-setup-title"
    >
      <DialogTitle id="vault-setup-title" sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
        <LockIcon sx={{ color: ss.accentBlue }} />
        <span>Set Up Credential Vault</span>
      </DialogTitle>

      <DialogContent sx={{ pb: 1 }}>
        {vault.busy && <LinearProgress sx={{ mb: 2 }} />}

        <Typography variant="body2" sx={{ color: ss.textSecondary, mb: 2 }}>
          Create a master password to encrypt your stored credentials. This password
          will be required to access sensitive settings like SMTP, ServiceNow, and Jira credentials.
        </Typography>

        <Alert severity="info" sx={{ mb: 2, fontSize: 13 }}>
          <strong>What gets encrypted?</strong>
          <ul style={{ margin: "4px 0 0 0", paddingLeft: 20 }}>
            {vault.secretKeys.length > 0
              ? vault.secretKeys.map((key) => (
                  <li key={key}>{SECRET_DESCRIPTIONS[key] || key}</li>
                ))
              : Object.entries(SECRET_DESCRIPTIONS).map(([key, desc]) => (
                  <li key={key}>{desc}</li>
                ))}
          </ul>
          <div style={{ marginTop: 8, fontSize: 12 }}>
            Encryption: <strong>AES-256-GCM</strong> + <strong>Windows DPAPI</strong>.
            The master password is never stored.
          </div>
        </Alert>

        {(localError || vault.error) && (
          <Alert severity="error" sx={{ mb: 2 }} onClose={() => setLocalError(null)}>
            {localError || vault.error}
          </Alert>
        )}

        <TextField
          fullWidth
          label="Master Password"
          type={showPassword ? "text" : "password"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={vault.busy}
          autoFocus
          sx={{ mb: 1.5 }}
          InputProps={{
            endAdornment: (
              <InputAdornment position="end">
                <IconButton onClick={() => setShowPassword(!showPassword)} edge="end" size="small" aria-label={showPassword ? "Hide" : "Show"}>
                  {showPassword ? <VisibilityOff /> : <Visibility />}
                </IconButton>
              </InputAdornment>
            ),
          }}
        />

        {password.length > 0 && (
          <div style={{ marginBottom: 16 }}>
            <div style={{ height: 4, borderRadius: 2, background: "#333", overflow: "hidden", marginBottom: 4 }}>
              <div style={{ height: "100%", width: `${strength.score}%`, background: strength.color, transition: "width 0.3s" }} />
            </div>
            <Typography variant="caption" sx={{ color: strength.color }}>
              {strength.label} — {strength.score}/100
            </Typography>
          </div>
        )}

        <TextField
          fullWidth
          label="Confirm Master Password"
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
        <Button onClick={handleSubmit} variant="contained" disabled={!canSubmit} sx={{ bgcolor: ss.accentBlue, "&:hover": { opacity: 0.9 }, "&:disabled": { opacity: 0.4 } }}>
          {vault.busy ? "Encrypting..." : "Set Up Vault"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}