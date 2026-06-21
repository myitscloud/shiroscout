// useCommandPalette — global keyboard shortcut hook for toggling the command palette
//
// Listens for Ctrl+K (Windows/Linux) or Cmd+K (macOS) and calls
// the provided toggle function.
//
// Usage:
//   useCommandPalette(() => setPaletteOpen((p) => !p));

import { useEffect } from "react";

export function useCommandPalette(toggle: () => void): void {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      // Ctrl+K (Windows/Linux) or Cmd+K (macOS)
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        e.stopPropagation();
        toggle();
      }
    };

    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [toggle]);
}
