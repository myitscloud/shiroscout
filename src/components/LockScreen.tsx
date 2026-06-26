import React, { useState, useEffect } from "react";
import { listen, UnlistenFn } from "@tauri-apps/api/event";
import { Lock, Unlock, Fingerprint } from "lucide-react";
import { idleUnlock, idleUnlockWithOs, idleCheck } from "@/lib/tauri-commands";
import { Box, Typography, TextField, Button, Paper, CircularProgress } from "@mui/material";

export function LockScreen() {
  const [locked, setLocked] = useState(false);
  const [pin, setPin] = useState("");
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);
  const [initialCheckDone, setInitialCheckDone] = useState(false);

  useEffect(() => {
    // Check initial state
    idleCheck()
      .then((status) => {
        setLocked(status.locked);
        setInitialCheckDone(true);
      })
      .catch((e) => {
        console.error("Failed to check idle status", e);
        setInitialCheckDone(true);
      });

    let unlistenLock: UnlistenFn;
    let unlistenUnlock: UnlistenFn;

    listen("idle:lock", () => setLocked(true))
      .then((unlisten) => (unlistenLock = unlisten));

    listen("idle:unlock", () => setLocked(false))
      .then((unlisten) => (unlistenUnlock = unlisten));

    return () => {
      if (unlistenLock) unlistenLock();
      if (unlistenUnlock) unlistenUnlock();
    };
  }, []);

  if (!initialCheckDone) return null; // Don't render until we know the state
  if (!locked) return null;

  const handleUnlock = async () => {
    if (!pin) return;
    setLoading(true);
    setError(false);
    try {
      const success = await idleUnlock(pin);
      if (success) {
        setLocked(false);
        setPin("");
      } else {
        setError(true);
      }
    } catch (e) {
      console.error(e);
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  const handleOsUnlock = async () => {
    setLoading(true);
    try {
      const success = await idleUnlockWithOs();
      if (success) {
        setLocked(false);
        setPin("");
      }
    } catch (e) {
      console.error("OS Unlock failed", e);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      handleUnlock();
    }
  };

  return (
    <Box
      sx={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 99999, // Above everything
        backdropFilter: "blur(20px)",
        backgroundColor: "rgba(0, 0, 0, 0.6)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Paper
        elevation={24}
        sx={{
          p: 5,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          maxWidth: 400,
          width: "100%",
          borderRadius: 3,
          background: "rgba(255, 255, 255, 0.1)", // Glassmorphic effect if dark mode, adjust later via theme
          border: "1px solid rgba(255, 255, 255, 0.2)",
        }}
      >
        <Box sx={{ mb: 3, color: "primary.main" }}>
          {locked ? <Lock size={48} /> : <Unlock size={48} />}
        </Box>
        <Typography variant="h5" fontWeight="bold" gutterBottom color="text.primary">
          Session Locked
        </Typography>
        <Typography variant="body2" color="text.secondary" align="center" sx={{ mb: 4 }}>
          ShiroScout has locked automatically to protect sensitive diagnostic data. Enter your PIN to continue.
        </Typography>

        <TextField
          fullWidth
          type="password"
          label="Application PIN"
          variant="outlined"
          value={pin}
          onChange={(e) => {
            setPin(e.target.value);
            setError(false);
          }}
          onKeyDown={handleKeyDown}
          error={error}
          helperText={error ? "Incorrect PIN" : " "}
          autoFocus
          disabled={loading}
          inputProps={{
            style: { textAlign: "center", letterSpacing: "0.2em", fontSize: "1.2rem" },
            maxLength: 10,
          }}
        />

        <Button
          fullWidth
          variant="contained"
          size="large"
          sx={{ mt: 2, mb: 2, height: 48 }}
          onClick={handleUnlock}
          disabled={loading || !pin}
        >
          {loading ? <CircularProgress size={24} color="inherit" /> : "Unlock"}
        </Button>

        <Button
          fullWidth
          variant="text"
          color="inherit"
          startIcon={<Fingerprint />}
          onClick={handleOsUnlock}
          disabled={loading}
          sx={{ opacity: 0.8 }}
        >
          Use Windows OS Login
        </Button>
      </Paper>
    </Box>
  );
}
