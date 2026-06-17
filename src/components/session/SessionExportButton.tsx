// src/components/session/SessionExportButton.tsx
//
// Export button for session reports. Shows a dropdown with HTML and JSON
// export options. Displays a success snackbar with the file path on completion.
// Styled to match the NavBtn component used elsewhere in the navbar.

import React, { useState, useCallback, useRef } from "react";

import {
  Menu,
  MenuItem,
  ListItemIcon,
  ListItemText,
  Snackbar,
  Alert,
  CircularProgress,
} from "@mui/material";
import DescriptionIcon from "@mui/icons-material/Description";
import CodeIcon from "@mui/icons-material/Code";
import FileDownloadIcon from "@mui/icons-material/FileDownload";
import { ss } from "@/features/shell/theme";

interface SessionExportButtonProps {
  /** Export the session as HTML. Returns the file path. */
  onExportHtml: () => Promise<string>;
  /** Export the session as JSON. Returns the file path. */
  onExportJson: () => Promise<string>;
  /** Whether the session is available for export. */
  disabled?: boolean;
}

export const SessionExportButton: React.FC<SessionExportButtonProps> = ({
  onExportHtml,
  onExportJson,
  disabled = false,
}) => {
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [exporting, setExporting] = useState(false);
  const [snackbar, setSnackbar] = useState<{
    open: boolean;
    message: string;
    severity: "success" | "error";
  }>({ open: false, message: "", severity: "success" });
  const [hov, setHov] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);

  const handleClick = useCallback(
    (event: React.MouseEvent<HTMLElement>) => {
      setAnchorEl(event.currentTarget);
    },
    [],
  );

  const handleClose = useCallback(() => {
    setAnchorEl(null);
  }, []);

  const doExport = useCallback(
    async (format: "html" | "json") => {
      setAnchorEl(null);
      setExporting(true);
      try {
        const filePath =
          format === "html" ? await onExportHtml() : await onExportJson();
        setSnackbar({
          open: true,
          message: `Report saved: ${filePath}`,
          severity: "success",
        });
      } catch (err) {
        setSnackbar({
          open: true,
          message: `Export failed: ${String(err)}`,
          severity: "error",
        });
      } finally {
        setExporting(false);
      }
    },
    [onExportHtml, onExportJson],
  );

  return (
    <>
      <button
        ref={btnRef}
        disabled={disabled || exporting}
        onClick={handleClick}
        onMouseEnter={() => setHov(true)}
        onMouseLeave={() => setHov(false)}
        title="Export session report"
        style={{
          display: "flex",
          alignItems: "center",
          gap: 5,
          height: 28,
          padding: "0 10px",
          background: hov ? ss.bgActive : ss.bgRaised,
          border: `1px solid ${hov ? "#444c56" : ss.border}`,
          borderRadius: 6,
          color: hov ? ss.textPrimary : ss.textSecondary,
          fontSize: 12,
          cursor: disabled || exporting ? "not-allowed" : "pointer",
          transition: "all .15s",
          fontFamily: ss.fontUI,
          flexShrink: 0,
          opacity: disabled || exporting ? 0.6 : 1,
          whiteSpace: "nowrap",
        }}
      >
        {exporting ? (
          <CircularProgress size={13} color="inherit" />
        ) : (
          <FileDownloadIcon sx={{ fontSize: 13 }} />
        )}
        Export Report
      </button>

      <Menu
        anchorEl={anchorEl}
        open={Boolean(anchorEl)}
        onClose={handleClose}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
      >
        <MenuItem onClick={() => doExport("html")} disabled={exporting}>
          <ListItemIcon>
            <DescriptionIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText
            primary="HTML Report"
            secondary="Formatted report with all session events"
          />
        </MenuItem>
        <MenuItem onClick={() => doExport("json")} disabled={exporting}>
          <ListItemIcon>
            <CodeIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText
            primary="JSON Export"
            secondary="Machine-readable JSON format"
          />
        </MenuItem>
      </Menu>

      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={() => setSnackbar((prev) => ({ ...prev, open: false }))}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
        sx={{ mt: 6 }}
      >
        <Alert
          onClose={() => setSnackbar((prev) => ({ ...prev, open: false }))}
          severity={snackbar.severity}
          variant="filled"
          sx={{
            py: 0.25,
            px: 1.5,
            fontSize: "0.75rem",
            maxWidth: 380,
            "& .MuiAlert-message": { overflow: "hidden", textOverflow: "ellipsis" },
          }}
        >
          {snackbar.message}
        </Alert>
      </Snackbar>

    </>
  );
};
