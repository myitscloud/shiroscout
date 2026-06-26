import { useEffect } from "react";
import { idleTouch } from "@/lib/tauri-commands";

// Hook to track user activity and notify backend
export function useIdleTimer() {
  useEffect(() => {
    let lastCall = 0;
    const throttleMs = 5000; // only ping backend every 5 seconds max

    const onInteraction = () => {
      const now = Date.now();
      if (now - lastCall > throttleMs) {
        lastCall = now;
        idleTouch().catch(console.error);
      }
    };

    // Global listeners
    window.addEventListener("mousemove", onInteraction, { passive: true });
    window.addEventListener("keydown", onInteraction, { passive: true });
    window.addEventListener("click", onInteraction, { passive: true });
    window.addEventListener("scroll", onInteraction, { passive: true });

    return () => {
      window.removeEventListener("mousemove", onInteraction);
      window.removeEventListener("keydown", onInteraction);
      window.removeEventListener("click", onInteraction);
      window.removeEventListener("scroll", onInteraction);
    };
  }, []);
}
