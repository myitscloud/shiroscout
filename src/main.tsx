import React from "react";
import ReactDOM from "react-dom/client";
import { ThemeProvider, createTheme } from "@mui/material/styles";
import CssBaseline from "@mui/material/CssBaseline";
import App from "@/app";

const theme = createTheme({
  palette: {
    mode: "dark",
    background: {
      default: "#0d1117",
      paper:   "#161b22",
    },
    primary: { main: "#58a6ff" },
    success: { main: "#3fb950" },
    error:   { main: "#f85149" },
    warning: { main: "#d29922" },
    text: {
      primary:   "#e5e5e6",
      secondary: "#cacaca",
    },
  },
});

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <App />
    </ThemeProvider>
  </React.StrictMode>
);
