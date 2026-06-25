// src/features/vault/VaultSettingsPanel.tsx
// Vault management panel shown inside Settings when vault is initialized.
// Displays vault status, encrypted secrets count, and management actions.

import {
  Key as KeyIcon,
  Lock as LockIcon,
  LockOpen as LockOpenIcon,
  Refresh as RefreshIcon,
  Warning as WarningIcon,
} from "@mui/icons-material";
import {
  Alert,
  Box,
  Button,
  Chip,
  Divider,
  List,
  ListItem,
  ListItemIcon,
  ListItemText,
  Typography,
} from "@mui/material";
import { useState } from "react";
import { useSs } from "../../features/shell/theme";
import { VaultChangePasswordDialog } from "./VaultChangePasswordDialog";
import { useVault } from "./VaultContext";
import { VaultUnlockScreen } from "./VaultUnlockScreen";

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
      <VaultChangePasswordDialog
        onClose={() => setShowChangePw(false)}
        open={showChangePw}
      />

      {/* Vault status header */}
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, mb: 2 }}>
        {vault.isUnlocked ? (
          <LockOpenIcon sx={{ color: "#27ae60" }} />
        ) : (
          <LockIcon sx={{ color: ss.accentBlue }} />
        )}
        <Typography
          sx={{ color: ss.textPrimary, fontWeight: 600 }}
          variant="subtitle1"
        >
          Credential Vault
        </Typography>
        <Chip
          color={vault.isUnlocked ? "success" : "default"}
          label={vault.isUnlocked ? "Unlocked" : "Locked"}
          size="small"
          variant="outlined"
        />
      </Box>

      {/* Status info */}
      <Typography sx={{ color: ss.textSecondary, mb: 1 }} variant="body2">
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
                primaryTypographyProps={{
                  variant: "body2",
                  color: ss.textPrimary,
                }}
                secondary="✓ Decrypted in memory"
                secondaryTypographyProps={{
                  variant: "caption",
                  color: "#27ae60",
                }}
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
            onClick={() => setShowUnlockOverlay(true)}
            size="small"
            startIcon={<LockOpenIcon />}
            sx={{ borderColor: ss.border, color: ss.textPrimary }}
            variant="outlined"
          >
            Unlock Vault
          </Button>
        ) : (
          <>
            <Button
              disabled={vault.busy}
              onClick={() => vault.lock().catch(() => {})}
              size="small"
              startIcon={<LockIcon />}
              sx={{ borderColor: ss.border, color: ss.textPrimary }}
              variant="outlined"
            >
              {vault.busy ? "Locking..." : "Lock Vault"}
            </Button>

            <Button
              disabled={vault.busy}
              onClick={() => setShowChangePw(true)}
              size="small"
              startIcon={<RefreshIcon />}
              sx={{ borderColor: ss.border, color: ss.textPrimary }}
              variant="outlined"
            >
              Change Password
            </Button>
          </>
        )}

        {/* Reset button (always visible when vault is initialized) */}
        <Button
          color="error"
          disabled={vault.busy}
          onClick={() => setShowResetConfirm(true)}
          size="small"
          startIcon={<WarningIcon />}
          sx={{ ml: "auto", borderColor: "#e74c3c44", color: "#e74c3c" }}
          variant="outlined"
        >
          Reset Vault
        </Button>
      </Box>

      {/* Reset confirmation */}
      {showResetConfirm && (
        <Alert
          action={
            <Box sx={{ display: "flex", gap: 1 }}>
              <Button
                color="inherit"
                onClick={() => setShowResetConfirm(false)}
                size="small"
              >
                Cancel
              </Button>
              <Button
                color="error"
                onClick={() => {
                  setShowResetConfirm(false);
                  vault.reset().catch(() => {});
                }}
                size="small"
                variant="contained"
              >
                Confirm Reset
              </Button>
            </Box>
          }
          severity="warning"
          sx={{ mt: 2 }}
        >
          <strong>Warning:</strong> Resetting the vault will permanently delete
          all encrypted credentials. You will need to re-enter SMTP, ServiceNow,
          and Jira credentials manually.
        </Alert>
      )}
    </Box>
  );
}
