// src/features/vault/VaultSettingsPanel.tsx
// Vault management panel shown inside Settings when vault is initialized.
// Displays vault status, encrypted secrets count, and management actions.

import { useState } from "react";
import {
  Box,
  Button,
  Typography,
  Chip,
  Alert,
  Divider,
  List,
  ListItem,
  ListItemText,
  ListItemIcon,
} from "@mui/material";
import {
  Lock as LockIcon,
  LockOpen as LockOpenIcon,
  Key as KeyIcon,
  Refresh as RefreshIcon,
  Warning as WarningIcon,
} from "@mui/icons-material";
import { useVault } from "./VaultContext";
import { VaultChangePasswordDialog } from "./VaultChangePasswordDialog";
import { VaultUnlockScreen } from "./VaultUnlockScreen";
import { useSs } from "../../features/shell/theme";

const SECRET_LABELS: Record<string, string> = {
  smtp_password: "SMTP Password",
  smtp_username: "SMTP Username",
  snow_password: "ServiceNow Password",
  jira_token: "Jira Token",
};

export function VaultSettingsPanel() {
  const ss = useSs();
  const vault = useVault();
  const [showChangePw, setShowChangePw] = useState(false);
  const [showUnlockOverlay, setShowUnlockOverlay] = useState(false);
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  // If vault is uninitialized, show nothing (handled by parent)
  if (vault.isUninitialized) {
    return null;
  }

  // Show unlock overlay
  if (vault.isLocked && showUnlockOverlay) {
    return <VaultUnlockScreen onUnlocked={() => setShowUnlockOverlay(false)} />;
  }

  return (
    <Box sx={{ mb: 3 }}>
      {/* Change Password Dialog */}
      <VaultChangePasswordDialog open={showChangePw} onClose={() => setShowChangePw(false)} />

      {/* Vault status header */}
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, mb: 2 }}>
        {vault.isUnlocked ? (
          <LockOpenIcon sx={{ color: "#27ae60" }} />
        ) : (
          <LockIcon sx={{ color: ss.accentBlue }} />
        )}
        <Typography variant="subtitle1" sx={{ color: ss.textPrimary, fontWeight: 600 }}>
          Credential Vault
        </Typography>
        <Chip
          label={vault.isUnlocked ? "Unlocked" : "Locked"}
          size="small"
          color={vault.isUnlocked ? "success" : "default"}
          variant="outlined"
        />
      </Box>

      {/* Status info */}
      <Typography variant="body2" sx={{ color: ss.textSecondary, mb: 1 }}>
        {vault.isUnlocked
          ? `${vault.secretCount} secret(s) decrypted in memory.`
          : "Vault is locked. Credentials are encrypted on disk."}
      </Typography>

      {/* Encrypted secrets list */}
      {vault.isUnlocked && vault.secretKeys.length > 0 && (
        <List dense sx={{ mb: 2 }}>
          {vault.secretKeys.map((key) => (
            <ListItem key={key} sx={{ py: 0.5 }}>
              <ListItemIcon sx={{ minWidth: 32 }}>
                <KeyIcon sx={{ fontSize: 16, color: ss.textMuted }} />
              </ListItemIcon>
              <ListItemText
                primary={SECRET_LABELS[key] || key}
                primaryTypographyProps={{ variant: "body2", color: ss.textPrimary }}
                secondary="✓ Decrypted in memory"
                secondaryTypographyProps={{ variant: "caption", color: "#27ae60" }}
              />
            </ListItem>
          ))}
        </List>
      )}

      <Divider sx={{ my: 1.5, borderColor: ss.border }} />

      {/* Action buttons */}
      <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
        {vault.isLocked ? (
          <Button
            size="small"
            variant="outlined"
            startIcon={<LockOpenIcon />}
            onClick={() => setShowUnlockOverlay(true)}
            sx={{ borderColor: ss.border, color: ss.textPrimary }}
          >
            Unlock Vault
          </Button>
        ) : (
          <>
            <Button
              size="small"
              variant="outlined"
              startIcon={<LockIcon />}
              onClick={() => vault.lock().catch(() => {})}
              disabled={vault.busy}
              sx={{ borderColor: ss.border, color: ss.textPrimary }}
            >
              {vault.busy ? "Locking..." : "Lock Vault"}
            </Button>

            <Button
              size="small"
              variant="outlined"
              startIcon={<RefreshIcon />}
              onClick={() => setShowChangePw(true)}
              disabled={vault.busy}
              sx={{ borderColor: ss.border, color: ss.textPrimary }}
            >
              Change Password
            </Button>
          </>
        )}

        {/* Reset button (always visible when vault is initialized) */}
        <Button
          size="small"
          color="error"
          variant="outlined"
          startIcon={<WarningIcon />}
          onClick={() => setShowResetConfirm(true)}
          disabled={vault.busy}
          sx={{ ml: "auto", borderColor: "#e74c3c44", color: "#e74c3c" }}
        >
          Reset Vault
        </Button>
      </Box>

      {/* Reset confirmation */}
      {showResetConfirm && (
        <Alert
          severity="warning"
          sx={{ mt: 2 }}
          action={
            <Box sx={{ display: "flex", gap: 1 }}>
              <Button size="small" onClick={() => setShowResetConfirm(false)} color="inherit">
                Cancel
              </Button>
              <Button
                size="small"
                color="error"
                variant="contained"
                onClick={() => {
                  setShowResetConfirm(false);
                  vault.reset().catch(() => {});
                }}
              >
                Confirm Reset
              </Button>
            </Box>
          }
        >
          <strong>Warning:</strong> Resetting the vault will permanently delete all encrypted
          credentials. You will need to re-enter SMTP, ServiceNow, and Jira credentials manually.
        </Alert>
      )}
    </Box>
  );
}