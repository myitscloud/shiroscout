// ─── Shiro Horizon Theme ──────────────────────────────────────────────
// Theme Name: Shiro Horizon
// Palette:
//   Primary:    #659900  (Leaf Green)
//   Secondary:  #006699  (Teal)
//   Error:      #990066  (Magenta)
//   Background: #483D8B  (Dark Slate Blue)
//
// A modern dark glassmorphism theme with organic green accents.
// ============================================================================

import { createTheme, type ThemeOptions } from "@mui/material/styles";

export const SHIRO_HORIZON_OPTIONS: ThemeOptions = {
  palette: {
    mode: "dark",
    primary: { main: "#659900" },       // Leaf Green
    secondary: { main: "#006699" },      // Teal
    error: { main: "#990066" },          // Magenta
    warning: { main: "#D4A017" },        // Goldenrod — complements the palette
    info: { main: "#006699" },           // Teal (shared with secondary)
    success: { main: "#659900" },        // Leaf Green (shared with primary)
    background: {
      default: "#1a1a2e",                // Deep dark slate
      paper: "#232544",                  // Slightly lighter slate for cards/surfaces
    },
    text: {
      primary: "#e8e8f0",
      secondary: "#b0b0c8",
    },
    divider: "rgba(101, 153, 0, 0.15)", // subtle green-tinted divider
  },
  shape: {
    borderRadius: 14,                    // Glassmorphism-friendly radius
  },
  components: {
    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundImage: "none",
          backgroundColor: "rgba(35, 37, 68, 0.75)",
          backdropFilter: "blur(12px)",
          WebkitBackdropFilter: "blur(12px)",
          border: "1px solid rgba(255, 255, 255, 0.06)",
        },
      },
    },
    MuiCard: {
      styleOverrides: {
        root: {
          backgroundImage: "none",
          backgroundColor: "rgba(35, 37, 68, 0.75)",
          backdropFilter: "blur(12px)",
          WebkitBackdropFilter: "blur(12px)",
          border: "1px solid rgba(255, 255, 255, 0.06)",
        },
      },
    },
    MuiButton: {
      styleOverrides: {
        root: {
          textTransform: "none",
          borderRadius: 10,
          transition: "transform 0.15s ease, box-shadow 0.2s ease",
          "&:hover": {
            boxShadow: "0 0 20px rgba(101, 153, 0, 0.2)",
          },
          "&:active": {
            transform: "scale(0.97)",
          },
        },
      },
    },
    MuiIconButton: {
      styleOverrides: {
        root: {
          transition: "transform 0.15s ease, box-shadow 0.2s ease",
          "&:hover": {
            boxShadow: "0 0 16px rgba(101, 153, 0, 0.15)",
          },
          "&:active": {
            transform: "scale(0.93)",
          },
        },
      },
    },
    MuiDrawer: {
      styleOverrides: {
        paper: {
          backgroundColor: "rgba(26, 26, 46, 0.92)",
          backdropFilter: "blur(16px)",
          WebkitBackdropFilter: "blur(16px)",
          borderRight: "1px solid rgba(101, 153, 0, 0.08)",
        },
      },
    },
    MuiAppBar: {
      styleOverrides: {
        root: {
          backgroundColor: "rgba(26, 26, 46, 0.85)",
          backdropFilter: "blur(12px)",
          WebkitBackdropFilter: "blur(12px)",
        },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        root: {
          borderBottom: "1px solid rgba(101, 153, 0, 0.1)",
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: {
          fontWeight: 600,
        },
      },
    },
    MuiTooltip: {
      styleOverrides: {
        tooltip: {
          backgroundColor: "#232544",
          border: "1px solid rgba(101, 153, 0, 0.2)",
          borderRadius: 8,
        },
      },
    },
  },
};

/**
 * Shiro Horizon — full dark theme with glassmorphism defaults.
 * Import and pass to <ThemeProvider theme={shiroHorizonTheme}> to use.
 */
export const shiroHorizonTheme = createTheme(SHIRO_HORIZON_OPTIONS);