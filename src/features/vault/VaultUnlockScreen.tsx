// src/features/vault/VaultUnlockScreen.tsx
// Full-screen unlock overlay. Shown when vault is locked and the user
// navigates to a credential-requiring settings page.

import {
  Lock as LockIcon,
  Visibility,
  VisibilityOff,
} from "@mui/icons-material";
import {
  Alert,
  Box,
  Button,
  IconButton,
  InputAdornment,
  TextField,
  Typography,
} from "@mui/material";
import { useRef, useState } from "react";
import { useSs } from "../../features/shell/theme";
import { useVault } from "./VaultContext";
import { useConfirm } from "@/components/common/ConfirmDialog";

interface VaultUnlockScreenProps {
  /**
   * Optional description shown above the password field.
   * Default: "Enter your master password to access credential settings."
   */
  description?: string;
  /**
   * Called after successful unlock.
   */
  onUnlocked?: () => void;
}

export function VaultUnlockScreen({
  description = "Enter your master password to access credential settings.",
  onUnlocked,
}: VaultUnlockScreenProps) {
  const ss = useSs();
  const vault = useVault();
  const confirm = useConfirm();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [attempts, setAttempts] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleUnlock = async () => {
    setLocalError(null);

    if (!password) {
      setLocalError("Please enter your master password.");
      return;
    }

    try {
      await vault.unlock(password);
      setPassword("");
      setAttempts(0);
      onUnlocked?.();
    } catch (err) {
      setAttempts((prev) => prev + 1);
      setLocalError(
        err instanceof Error ? err.message : "Invalid master password."
      );
      if (inputRef.current) {
        inputRef.current.focus();
        inputRef.current.select();
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !vault.busy) {
      handleUnlock();
    }
  };

  const isRateLimited = attempts >= 3;

  return (
    <Box
      sx={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        bgcolor: ss.bgBase,
      }}
    >
      <Box
        sx={{
          maxWidth: 420,
          width: "90%",
          p: 4,
          borderRadius: 2,
          bgcolor: ss.bgSurface,
          border: `1px solid ${ss.border}`,
          textAlign: "center",
        }}
      >
        {/* Lock icon */}
        <LockIcon
          sx={{
            fontSize: 48,
            color: ss.accentBlue,
            mb: 2,
          }}
        />

        <Typography sx={{ color: ss.textPrimary, mb: 1 }} variant="h6">
          Vault Locked
        </Typography>

        <Typography sx={{ color: ss.textSecondary, mb: 3 }} variant="body2">
          {description}
        </Typography>

        {/* Error message */}
        {(localError || vault.error) && (
          <Alert severity="error" sx={{ mb: 2, textAlign: "left" }}>
            {localError || vault.error}
          </Alert>
        )}

        {/* Rate limit warning */}
        {isRateLimited && (
          <Alert severity="warning" sx={{ mb: 2, textAlign: "left" }}>
            Too many failed attempts. Forgot your password? The vault must be
            reset, which will permanently delete all encrypted secrets.
          </Alert>
        )}

        {/* Password input */}
        <TextField
          autoFocus
          disabled={vault.busy || isRateLimited}
          fullWidth
          InputProps={{
            endAdornment: (
              <InputAdornment position="end">
                <IconButton
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  edge="end"
                  onClick={() => setShowPassword(!showPassword)}
                  size="small"
                >
                  {showPassword ? <VisibilityOff /> : <Visibility />}
                </IconButton>
              </InputAdornment>
            ),
          }}
          inputRef={inputRef}
          label="Master Password"
          onChange={(e) => setPassword(e.target.value)}
          onKeyDown={handleKeyDown}
          sx={{ mb: 2 }}
          type={showPassword ? "text" : "password"}
          value={password}
        />

        {/* Unlock button */}
        <Button
          disabled={!password || vault.busy || isRateLimited}
          fullWidth
          onClick={handleUnlock}
          sx={{
            height: 44,
            bgcolor: ss.accentBlue,
            "&:hover": { opacity: 0.9 },
            "&:disabled": { opacity: 0.4 },
            mb: 1,
          }}
          variant="contained"
        >
          {vault.busy ? "Unlocking..." : "Unlock Vault"}
        </Button>

        {/* Reset link */}
        <Button
          color="error"
          disabled={vault.busy}
          onClick={async () => {
            const confirmed1 = await confirm({
              title: "Reset Vault",
              message: "Reset the vault? This will permanently delete all encrypted credentials (SMTP password, ServiceNow password, Jira token). You will need to re-enter them manually.",
              confirmLabel: "Reset",
              severity: "error",
              destructiveLabel: "Destructive Action",
            });
            if (!confirmed1) return;
            
            const confirmed2 = await confirm({
              title: "Confirm Reset",
              message: "Are you absolutely sure? This cannot be undone. All encrypted secrets will be permanently lost.",
              confirmLabel: "Reset Everything",
              severity: "error",
              destructiveLabel: "Destructive Action",
            });
            if (confirmed2) {
              vault.reset().catch(() => {});
            }
          }}
          size="small"
          sx={{ textTransform: "none", mt: 1 }}
        >
          Forgot password? Reset vault
        </Button>
      </Box>
    </Box>
  );
}
