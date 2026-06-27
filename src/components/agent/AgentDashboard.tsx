// src/components/agent/AgentDashboard.tsx
// Agent orchestration dashboard — shows active agents, TTL, intent scopes.
// Allows spawning, inspecting, and terminating agents.
// Integrates simulation mode toggle + HITL gate approval.

import AddCircleOutlineIcon from "@mui/icons-material/AddCircleOutline";
import PlayCircleFilledIcon from "@mui/icons-material/PlayCircleFilled";
import ScienceIcon from "@mui/icons-material/Science";
import StopCircleIcon from "@mui/icons-material/StopCircle";
import TimelineIcon from "@mui/icons-material/Timeline";
import { Box, Button, Card, CardContent, Chip, CircularProgress, FormControlLabel, IconButton, LinearProgress, List, Switch, Tooltip, Typography } from "@mui/material";
import { useCallback, useEffect, useState } from "react";
import type { AgentDescriptor, CommandResult, GateDecision, GateRequest, OrchestratorStatus } from "@/types/agent";
import { orchestratorEndSession, orchestratorExecuteCommand, orchestratorListAgents, orchestratorSetSimulation, orchestratorSpawnAgent, orchestratorStartSession, orchestratorStatus, orchestratorTerminateAgent } from "@/lib/tauri-commands";
import { HITLGateDialog } from "./HITLGateDialog";

const AGENT_TYPE_COLORS: Record<string, string> = {
  Diagnostic: "#4CAF50", Remediation: "#FF9800", RemoteControl: "#F44336",
  LLM: "#9C27B0", Triage: "#2196F3", RCA: "#00BCD4",
};

function ttlColor(pct: number): "success" | "warning" | "error" {
  return pct > 50 ? "success" : pct > 20 ? "warning" : "error";
}

function formatAgentType(t: string): string {
  const m: Record<string,string> = { Diagnostic:"🩺 Diagnostic", Remediation:"🔧 Remediation", RemoteControl:"🖥️ Remote", LLM:"🧠 LLM", Triage:"📋 Triage", RCA:"🔍 RCA" };
  return m[t] ?? t;
}

export function AgentDashboard(): JSX.Element {
  const [agents, setAgents] = useState<AgentDescriptor[]>([]);
  const [status, setStatus] = useState<OrchestratorStatus | null>(null);
  const [sessionActive, setSessionActive] = useState(false);
  const [simulationMode, setSimulationMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [spawning, setSpawning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [executing, setExecuting] = useState(false);
  const [cmdResult, setCmdResult] = useState<CommandResult | null>(null);
  const [gateRequest, setGateRequest] = useState<GateRequest | null>(null);
  const [gateOpen, setGateOpen] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const [a, s] = await Promise.all([orchestratorListAgents(), orchestratorStatus()]);
      setAgents(a); setStatus(s); setSessionActive(s.sessionActive); setSimulationMode(s.simulationMode);
    } catch (e) { setError(String(e)); }
  }, []);

  useEffect(() => {
    (async () => { setLoading(true); try { await orchestratorStartSession(); await refresh(); } catch (e) { setError(String(e)); } setLoading(false); })();
  }, [refresh]);

  const spawn = async (t: string) => { setSpawning(true); try { await orchestratorSpawnAgent(t, 3600); await refresh(); } catch (e) { setError(String(e)); } setSpawning(false); };
  const kill = async (id: string) => { try { await orchestratorTerminateAgent(id); await refresh(); } catch (e) { setError(String(e)); } };

  const execute = async (agentId: string, commandId: string) => {
    setExecuting(true); setCmdResult(null);
    try { setCmdResult(await orchestratorExecuteCommand(agentId, commandId, {})); }
    catch (err) {
      const msg = String(err);
      if (msg.includes("requires HITL gate")) {
        setGateRequest({ requestId: `gate-${Date.now()}`, agentId, commandId, commandArgs: {}, riskLevel: "High", rollbackPlan: "Manual verification required.", expiresAt: Math.floor(Date.now() / 1000) + 60 });
        setGateOpen(true);
      } else { setCmdResult({ commandId, success: false, output: "", error: msg, durationMs: 0, rollbackAvailable: false }); }
    }
    setExecuting(false);
  };

  const gateDecision = async (d: GateDecision) => {
    setGateOpen(false);
    if (d.approved && gateRequest) {
      setExecuting(true);
      try { setCmdResult(await orchestratorExecuteCommand(gateRequest.agentId, gateRequest.commandId, gateRequest.commandArgs)); }
      catch (e) { setCmdResult({ commandId: gateRequest.commandId, success: false, output: "", error: String(e), durationMs: 0, rollbackAvailable: false }); }
      setExecuting(false);
    }
    setGateRequest(null);
  };

  const toggleSim = async () => { try { const v = !simulationMode; await orchestratorSetSimulation(v); setSimulationMode(v); } catch (e) { setError(String(e)); } };
  const endSession = async () => { try { await orchestratorEndSession(); setAgents([]); setSessionActive(false); } catch (e) { setError(String(e)); } };

  if (loading) return <Box sx={{ display:"flex", justifyContent:"center", p:4 }}><CircularProgress /></Box>;

  return (
    <Box sx={{ p:2 }}>
      <Box sx={{ display:"flex", alignItems:"center", gap:2, mb:3 }}>
        <TimelineIcon sx={{ fontSize:32 }} />
        <Typography sx={{ flex:1 }} variant="h5">Agent Orchestrator</Typography>
        <FormControlLabel control={<Switch checked={simulationMode} onChange={toggleSim} />}
          label={<Box sx={{ display:"flex", alignItems:"center", gap:0.5 }}><ScienceIcon fontSize="small" />Sim</Box>} />
        {sessionActive && <Button color="error" onClick={endSession} size="small" variant="outlined">End</Button>}
      </Box>

      {status && <Box sx={{ display:"flex", gap:2, mb:2, flexWrap:"wrap" }}>
        <Chip icon={<TimelineIcon />} label={`${status.agentCount} agents`} size="small" variant="outlined" />
        <Chip label={`${status.totalCommands} commands`} size="small" variant="outlined" />
      </Box>}

      <Box sx={{ display:"flex", gap:1, mb:3, flexWrap:"wrap" }}>
        <Typography sx={{ mr:1, py:0.5 }} variant="body2">Spawn:</Typography>
        {["Diagnostic","Remediation","RemoteControl","Triage","RCA","LLM"].map(t => (
          <Button key={t} disabled={spawning||!sessionActive} onClick={()=>spawn(t)} size="small" startIcon={<AddCircleOutlineIcon />}
            sx={{ borderColor: AGENT_TYPE_COLORS[t], color: AGENT_TYPE_COLORS[t] }} variant="outlined">{formatAgentType(t)}</Button>
        ))}
      </Box>

      {error && <Box sx={{ bgcolor:"error.50", border:1, borderColor:"error.200", borderRadius:1, mb:2, p:1.5 }}>
        <Typography color="error" variant="body2">{error}</Typography>
      </Box>}

      <Typography gutterBottom variant="h6">Active Agents ({agents.length})</Typography>
      {agents.length === 0 ? (
        <Box sx={{ bgcolor:"background.default", borderRadius:1, p:4, textAlign:"center" }}>
          <Typography color="text.secondary">No active agents. Spawn an agent to begin.</Typography>
        </Box>
      ) : (
        <List>
          {agents.map(a => {
            const ttlPct = (a.remainingTtl / a.ttlSeconds) * 100;
            return (
              <Card key={a.agentId} sx={{ mb:1 }}>
                <CardContent sx={{ "&:last-child":{pb:2}, py:1.5 }}>
                  <Box sx={{ display:"flex", alignItems:"center", gap:2 }}>
                    <Box sx={{ bgcolor: AGENT_TYPE_COLORS[a.agentType]??"#999", borderRadius:"50%", height:12, width:12 }} />
                    <Box sx={{ flex:1 }}>
                      <Typography variant="subtitle2">{a.humanReadableType}</Typography>
                      <Typography color="text.secondary" variant="caption">{a.agentId.slice(0,8)}... | {a.intentScopeName} | Cmds:{a.commandCount}</Typography>
                    </Box>
                    <Chip color={a.status==="Active"?"success":a.status==="Expiring"?"warning":"default"} label={a.status} size="small" />
                    <Tooltip title="Execute"><IconButton disabled={executing} onClick={()=>execute(a.agentId,"get_system_info")} size="small"><PlayCircleFilledIcon fontSize="small" /></IconButton></Tooltip>
                    <Tooltip title="Terminate"><IconButton onClick={()=>kill(a.agentId)} size="small"><StopCircleIcon fontSize="small" /></IconButton></Tooltip>
                  </Box>
                  <LinearProgress color={ttlColor(ttlPct)} sx={{ height:3, borderRadius:2, mt:1 }} value={ttlPct} variant="determinate" />
                  <Typography align="right" color="text.secondary" variant="caption">TTL: {a.remainingTtl}s / {a.ttlSeconds}s</Typography>
                </CardContent>
              </Card>);
          })}
        </List>
      )}

      {cmdResult && (<Card sx={{ bgcolor: cmdResult.success?"success.50":"error.50", mt:2 }}>
        <CardContent>
          <Typography variant="subtitle2">{cmdResult.success?"✅ Success":"❌ Failed"} — {cmdResult.commandId}</Typography>
          {cmdResult.output && <Typography sx={{ whiteSpace:"pre-wrap", fontFamily:"monospace", fontSize:12, mt:1 }}>{cmdResult.output.slice(0,500)}</Typography>}
          {cmdResult.error && <Typography color="error" sx={{ mt:1 }} variant="body2">{cmdResult.error}</Typography>}
          <Typography color="text.secondary" variant="caption">{cmdResult.durationMs}ms | Rollback: {cmdResult.rollbackAvailable?"Yes":"N/A"}</Typography>
        </CardContent>
      </Card>)}

      <HITLGateDialog open={gateOpen} request={gateRequest} onDecision={gateDecision}
        onDismiss={()=>{ setGateOpen(false); setGateRequest(null); }} />
    </Box>
  );
}
export default AgentDashboard;
