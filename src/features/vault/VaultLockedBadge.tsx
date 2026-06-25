// src/features/vault/VaultLockedBadge.tsx
// Small chip/badge shown next to encrypted fields when vault is locked.
// Clicking triggers the vault unlock flow.

import { Lock as LockIcon } from "@mui/icons-material";
import { Chip } from "@mui/material";
import { useSs } from "../../features/shell/theme";
import { useVault } from "./VaultContext";

interface VaultLockedBadgeProps {
  /** Optional label override. Default: "Locked" */
  label?: string;
  /** Called when the badge is clicked */
  onClick?: () => void;
  /** Optional size. Default: "small" */
  size?: "small" | "medium";
  /** Optional variant. Default: "outlined" */
  variant?: "outlined" | "filled";
}

export function VaultLockedBadge({
  onClick,
  label = "Locked",
  variant = "outlined",
  size = "small",
}: VaultLockedBadgeProps) {
  const ss = useSs();
  const vault = useVault();

  if (vault.isUnlocked) {
    return null;
  }

  const handleClick = () => {
    if (vault.isLocked && onClick) {
      onClick();
    }
  };

  return (
    <Chip
      icon={<LockIcon sx={{ fontSize: size === "small" ? 14 : 18 }} />}
      label={vault.isLocked ? label : "No Vault"}
      onClick={vault.isLocked ? handleClick : undefined}
      size={size}
      sx={{
        cursor: vault.isLocked ? "pointer" : "default",
        borderColor: ss.textMuted,
        color: ss.textSecondary,
        "& .MuiChip-icon": { color: ss.textMuted },
        "&:hover": vault.isLocked
          ? {
              borderColor: ss.accentBlue,
              color: ss.accentBlue,
              "& .MuiChip-icon": { color: ss.accentBlue },
            }
          : {},
      }}
      variant={variant}
    />
  );
}
