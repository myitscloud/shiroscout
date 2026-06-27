// src/components/agent/HITLGateDialog.tsx
// HITL gate approval dialog for destructive agent actions (OWASP ASI03).
// WCAG: role="alertdialog", aria-describedby, focus trap, keyboard dismissal

import GppMaybeIcon from "@mui/icons-material/GppMaybe";
import SecurityIcon from "@mui/icons-material/Security";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  Typography,
} from "@mui/material";
import { useEffect, useRef, useState } from "react";
import type { GateRequest, GateDecision } from "@/types/agent";

interface HITLGateDialogProps {
  request: GateRequest | null;
  open: boolean;
  onDecision: (decision: GateDecision) => void;
  onDismiss: () => void;
}

const RISK_COLORS: Record<string, "warning" | "error" | "info" | "success"> = {
  Low: "success", Medium: "info", High: "warning", Critical: "error",
};

function formatTimeLeft(expiresAt: number): string {
  const now = Math.floor(Date.now() / 1000);
  const diff = Math.max(0, expiresAt - now);
  if (diff <= 0) return "Expired";

  // Auto-dismiss countdown
  useEffect(() => {
    if (!open || !request) {
      if (intervalRef.current) clearInterval(intervalRef.current);
      return;
    }
    intervalRef.current = setInterval(() => {
      const now = Math.floor(Date.now() / 1000);
      const remaining = Math.max(0, request.expiresAt - now);
      setTimeLeft(formatTimeLeft(request.expiresAt));
      const total = 60;
      const pct = (remaining / total) * 100;
      setCountdown(Math.min(100, Math.max(0, pct)));
      if (remaining <= 0) {
        if (intervalRef.current) clearInterval(intervalRef.current);
        onDecision({
          requestId: request.requestId,
          approved: false,
          approvedBy: null,
          reason: "Auto-rejected: gate request expired",
          decidedAt: now,
        });
      }
    }, 1000);
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [open, request, onDecision]);

  useEffect(() => {
    if (open) setTimeout(() => focusRef.current?.focus(), 100);
  }, [open]);

  if (!request) return <></>;

  const riskColor = RISK_COLORS[request.riskLevel] ?? "warning";
  const isExpired = timeLeft === "Expired";

  const handleApprove = () => {
    onDecision({
      requestId: request.requestId,
      approved: true,
      approvedBy: "operator",
      reason: "Approved by operator",
      decidedAt: Math.floor(Date.now() / 1000),
    });
  };

  const handleReject = () => {
    onDecision({
      requestId: request.requestId,
      approved: false,
      approvedBy: "operator",
      reason: "Rejected by operator",
      decidedAt: Math.floor(Date.now() / 1000),
    });
  };

  return (
    <Dialog fullWidth maxWidth="sm" open={open}
      onClose={onDismiss} role="alertdialog"
      aria-describedby="hitl-gate-description" aria-labelledby="hitl-gate-title">
      <DialogTitle id="hitl-gate-title" sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
        <SecurityIcon color={riskColor} sx={{ fontSize: 28 }} />
        <Box sx={{ flex: 1 }}>
          <Typography variant="h6">Action Requires Approval</Typography>
          <Typography color="text.secondary" variant="body2">
            A high-risk action needs your authorization
          </Typography>
        </Box>
        <Chip color={riskColor} label={request.riskLevel} size="small" variant="outlined" />
      </DialogTitle>

      <DialogContent id="hitl-gate-description">
        <Box sx={{ mb: 2 }}>
          <LinearProgress color={countdown < 30 ? "error" : countdown < 60 ? "warning" : "primary"}
            sx={{ height: 4, borderRadius: 2 }} value={countdown} variant="determinate" />
          <Typography align="right" color={isExpired ? "error" : "text.secondary"} variant="caption">
            {isExpired ? "EXPIRED" : `Auto-rejects in ${timeLeft}`}
          </Typography>
        </Box>

        <Box sx={{ bgcolor: "background.default", border: 1, borderColor: "divider", borderRadius: 1, mb: 2, p: 2 }}>
          <Typography gutterBottom variant="subtitle2">Command Details</Typography>
          <Typography variant="body2"><strong>Agent:</strong> {request.agentId}</Typography>
          <Typography variant="body2"><strong>Command:</strong> {request.commandId}</Typography>
          {Object.keys(request.commandArgs).length > 0 && (
            <Typography variant="body2"><strong>Args:</strong> {JSON.stringify(request.commandArgs)}</Typography>
          )}
        </Box>

        <Box sx={{ bgcolor: "warning.50", border: 1, borderColor: "warning.200", borderRadius: 1, display: "flex", gap: 1, p: 1.5 }}>
          <WarningAmberIcon color="warning" sx={{ fontSize: 20 }} />
          <Box>
            <Typography color="warning.dark" variant="body2">
              <strong>Rollback:</strong> {request.rollbackPlan}
            </Typography>
          </Box>
        </Box>
      </DialogContent>

      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button disabled={isExpired} onClick={onDismiss} sx={{ mr: "auto" }} variant="text">Later</Button>
        <Button disabled={isExpired} onClick={handleReject} ref={focusRef} variant="outlined">Reject</Button>
        <Button disabled={isExpired} color={riskColor} onClick={handleApprove}
          startIcon={<GppMaybeIcon />} variant="contained">Approve</Button>
      </DialogActions>
    </Dialog>
  );
}

export default HITLGateDialog;

  if (diff < 60) return `${diff}s`;
  return `${Math.floor(diff / 60)}m ${diff % 60}s`;
}

export function HITLGateDialog({
  request, open, onDecision, onDismiss,
}: HITLGateDialogProps): JSX.Element {
  const [timeLeft, setTimeLeft] = useState("");
  const [countdown, setCountdown] = useState(100);
  const focusRef = useRef<HTMLButtonElement>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
