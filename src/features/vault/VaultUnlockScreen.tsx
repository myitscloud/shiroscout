// src/features/vault/VaultUnlockScreen.tsx
// Full-screen unlock overlay. Shown when vault is locked and the user
// navigates to a credential-requiring settings page.

import { useState, useRef } from "react";
import {
  TextField,
  Button,
  Typography,
  IconButton,
  InputAdornment,
  Alert,
  Box,
} from "@mui/material";
import { Visibility, VisibilityOff, Lock as LockIcon } from "@mui/icons-material";
import { useVault } from "./VaultContext";
import { useSs } from "../../features/shell/theme";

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
      setLocalError(err instanceof Error ? err.message : "Invalid master password.");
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

        <Typography variant="h6" sx={{ color: ss.textPrimary, mb: 1 }}>
          Vault Locked
        </Typography>

        <Typography variant="body2" sx={{ color: ss.textSecondary, mb: 3 }}>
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
            Too many failed attempts. Forgot your password? The vault must be reset,
            which will permanently delete all encrypted secrets.
          </Alert>
        )}

        {/* Password input */}
        <TextField
          fullWidth
          label="Master Password"
          type={showPassword ? "text" : "password"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={vault.busy || isRateLimited}
          autoFocus
          inputRef={inputRef}
          InputProps={{
            endAdornment: (
              <InputAdornment position="end">
                <IconButton
                  onClick={() => setShowPassword(!showPassword)}
                  edge="end"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  size="small"
                >
                  {showPassword ? <VisibilityOff /> : <Visibility />}
                </IconButton>
              </InputAdornment>
            ),
          }}
          sx={{ mb: 2 }}
        />

        {/* Unlock button */}
        <Button
          fullWidth
          variant="contained"
          onClick={handleUnlock}
          disabled={!password || vault.busy || isRateLimited}
          sx={{
            height: 44,
            bgcolor: ss.accentBlue,
            "&:hover": { opacity: 0.9 },
            "&:disabled": { opacity: 0.4 },
            mb: 1,
          }}
        >
          {vault.busy ? "Unlocking..." : "Unlock Vault"}
        </Button>

        {/* Reset link */}
        <Button
          size="small"
          color="error"
          onClick={() => {
            if (
              window.confirm(
                "Reset the vault? This will permanently delete all encrypted credentials (SMTP password, ServiceNow password, Jira token). You will need to re-enter them manually."
              ) &&
              window.confirm(
                "Are you absolutely sure? This cannot be undone. All encrypted secrets will be permanently lost."
              )
            ) {
              vault.reset().catch(() => {});
            }
          }}
          disabled={vault.busy}
          sx={{ textTransform: "none", mt: 1 }}
        >
          Forgot password? Reset vault
        </Button>
      </Box>
    </Box>
  );
}