import CssBaseline from "@mui/material/CssBaseline";
import { createTheme, ThemeProvider } from "@mui/material/styles";
import React from "react";
import ReactDOM from "react-dom/client";
import App from "@/app";
import { ThemeModeProvider, useThemeMode } from "@/features/shell/theme-mode";
import { shiroHorizonTheme } from "@/config/theme-horizon";
import "@/styles/index.css";
import "@/styles/print.css";
import "@/styles/focus.css";

const DARK_THEME = createTheme({
  palette: {
    mode: "dark",
    background: {
      default: "#0d1117",
      paper: "#161b22",
    },
    primary: { main: "#58a6ff" },
    success: { main: "#3fb950" },
    error: { main: "#f85149" },
    warning: { main: "#d29922" },
    text: {
      primary: "#e5e5e6",
      secondary: "#cacaca",
    },
  },
});

const LIGHT_THEME = createTheme({
  palette: {
    mode: "light",
    background: {
      default: "#ffffff",
      paper: "#f6f8fa",
    },
    primary: { main: "#0969da" },
    success: { main: "#1a7f37" },
    error: { main: "#cf222e" },
    warning: { main: "#9a6700" },
    text: {
      primary: "#1f2328",
      secondary: "#656d76",
    },
  },
});

function ThemedApp() {
  const { mode, resolvedMode } = useThemeMode();
  const theme = mode === "horizon" ? shiroHorizonTheme
    : resolvedMode === "dark" ? DARK_THEME : LIGHT_THEME;

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <App />
    </ThemeProvider>
  );
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <ThemeModeProvider>
      <ThemedApp />
    </ThemeModeProvider>
  </React.StrictMode>
);
