// src/features/vault/VaultLockedBadge.tsx
// Small chip/badge shown next to encrypted fields when vault is locked.
// Clicking triggers the vault unlock flow.

import { Chip } from "@mui/material";
import { Lock as LockIcon } from "@mui/icons-material";
import { useSs } from "../../features/shell/theme";
import { useVault } from "./VaultContext";

interface VaultLockedBadgeProps {
  /** Called when the badge is clicked */
  onClick?: () => void;
  /** Optional label override. Default: "Locked" */
  label?: string;
  /** Optional variant. Default: "outlined" */
  variant?: "outlined" | "filled";
  /** Optional size. Default: "small" */
  size?: "small" | "medium";
}

export function VaultLockedBadge({
  onClick,
  label = "Locked",
  variant = "outlined",
  size = "small",
}: VaultLockedBadgeProps) {
  const ss = useSs();
  const vault = useVault();

  if (vault.isUnlocked) return null;

  const handleClick = () => {
    if (vault.isLocked && onClick) {
      onClick();
    }
  };

  return (
    <Chip
      icon={<LockIcon sx={{ fontSize: size === "small" ? 14 : 18 }} />}
      label={vault.isLocked ? label : "No Vault"}
      size={size}
      variant={variant}
      onClick={vault.isLocked ? handleClick : undefined}
      sx={{
        cursor: vault.isLocked ? "pointer" : "default",
        borderColor: ss.textMuted,
        color: ss.textSecondary,
        "& .MuiChip-icon": { color: ss.textMuted },
        "&:hover": vault.isLocked
          ? { borderColor: ss.accentBlue, color: ss.accentBlue, "& .MuiChip-icon": { color: ss.accentBlue } }
          : {},
      }}
    />
  );
}