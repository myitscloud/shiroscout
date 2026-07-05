import React from "react";
import ReactDOM from "react-dom/client";
import App from "@/app";
import { ThemeModeProvider } from "@/features/shell/theme-mode";
import "@/styles/index.css";
import "@/styles/print.css";
import "@/styles/focus.css";

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <ThemeModeProvider>
      <App />
    </ThemeModeProvider>
  </React.StrictMode>
);

