// src/features/playbook/PlaybookPanel.tsx
// Playbook execution panel — lists 20 playbooks, shows definition, runs them, displays results

import {
  Box,
  Button,
  Card,
  Chip,
  CircularProgress,
  Divider,
  Typography,
} from "@mui/material";
import { useCallback, useEffect, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import type {
  PlaybookResult,
  PlaybookSummary,
  StepResult,
} from "@/features/playbook/types";
import { useTerminal } from "@/features/terminal/terminal-context";
import { playbookExecute, playbookList } from "@/lib/tauri-commands";
import SchedulerTab from "./components/SchedulerTab";

// ─── Color maps ────────────────────────────────────────────────

const CATEGORY_COLORS: Record<string, string> = {
  Diagnostic: "#58a6ff",
  Maintenance: "#d29922",
  Troubleshooting: "#f85149",
  Remediation: "#3fb950",
};

const STATUS_COLORS: Record<string, string> = {
  success: "#3fb950",
  failure: "#f85149",
};

// ─── Helpers ───────────────────────────────────────────────────

function formatDuration(ms: number): string {
  if (ms < 1000) {
    return `${ms}ms`;
  }
  if (ms < 60_000) {
    return `${(ms / 1000).toFixed(1)}s`;
  }
  const min = Math.floor(ms / 60_000);
  const sec = Math.round((ms % 60_000) / 1000);
  return `${min}m ${sec}s`;
}

function formatTimestamp(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return iso;
  }
}

// ─── PlaybookCard ──────────────────────────────────────────────

function PlaybookCard({
  pb,
  onRun,
  running,
}: {
  pb: PlaybookSummary;
  onRun: (id: string) => void;
  running: boolean;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <Card
      sx={{
        p: 2,
        bgcolor: "#161b22",
        border: "1px solid #30363d",
        borderRadius: 2,
        display: "flex",
        flexDirection: "column",
        gap: 1.5,
        transition: "border-color 0.15s",
        "&:hover": { borderColor: "#388bfd" },
      }}
    >
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
        }}
      >
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography
            sx={{ color: "#e5e5e6", fontSize: 14, fontWeight: 600, mb: 0.25 }}
          >
            {pb.name}
          </Typography>
          <Typography
            sx={{
              color: "#8b949e",
              fontSize: 12,
              lineHeight: 1.5,
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
            }}
          >
            {pb.description}
          </Typography>
        </Box>
        <Chip
          label={pb.category}
          size="small"
          sx={{
            ml: 1,
            fontSize: 10,
            fontWeight: 600,
            color: CATEGORY_COLORS[pb.category] || "#8b949e",
            bgcolor: `${CATEGORY_COLORS[pb.category] || "#8b949e"}18`,
            border: `1px solid ${CATEGORY_COLORS[pb.category] || "#8b949e"}40`,
            borderRadius: 1,
            flexShrink: 0,
          }}
        />
      </Box>

      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Box sx={{ display: "flex", gap: 2, alignItems: "center" }}>
          <Typography sx={{ color: "#8b949e", fontSize: 11 }}>
            {pb.steps.length} step{pb.steps.length === 1 ? "" : "s"}
          </Typography>
          <Typography sx={{ color: "#8b949e", fontSize: 11 }}>
            ~{pb.timeoutSecs}s
          </Typography>
          {pb.requiresTarget && (
            <Chip
              label="Remote"
              size="small"
              sx={{
                fontSize: 10,
                color: "#58a6ff",
                bgcolor: "#58a6ff18",
                border: "1px solid #58a6ff40",
                borderRadius: 1,
                height: 20,
              }}
            />
          )}
        </Box>
        <Button
          onClick={() => setExpanded(!expanded)}
          size="small"
          sx={{
            color: "#8b949e",
            fontSize: 11,
            textTransform: "none",
            minWidth: 0,
            p: 0,
            "&:hover": { color: "#58a6ff" },
          }}
        >
          {expanded ? "Hide Steps ▲" : "Preview Steps ▼"}
        </Button>
      </Box>

      {expanded && (
        <Box
          sx={{
            display: "flex",
            flexDirection: "column",
            gap: 1.25,
            bgcolor: "#0d1117",
            p: 1.5,
            borderRadius: 1,
            border: "1px solid #30363d",
            mt: 0.5,
            maxHeight: 250,
            overflowY: "auto",
          }}
        >
          {pb.steps.map((step, i) => (
            <Box
              key={step.id}
              sx={{ display: "flex", flexDirection: "column", gap: 0.5 }}
            >
              <Typography
                sx={{ color: "#e5e5e6", fontSize: 12, fontWeight: 600 }}
              >
                {i + 1}. {step.name}
              </Typography>
              <Typography
                sx={{ color: "#8b949e", fontSize: 11, lineHeight: 1.4 }}
              >
                {step.description}
              </Typography>
              <Typography
                component="pre"
                sx={{
                  margin: 0,
                  p: 1,
                  bgcolor: "#161b22",
                  border: "1px solid #21262d",
                  borderRadius: 0.5,
                  color: "#79c0ff",
                  fontSize: 10,
                  fontFamily: "monospace",
                  whiteSpace: "pre-wrap",
                  wordBreak: "break-all",
                  maxHeight: 120,
                  overflowY: "auto",
                }}
              >
                {step.command}
              </Typography>
            </Box>
          ))}
        </Box>
      )}

      <Button
        disabled={running}
        onClick={() => onRun(pb.id)}
        size="small"
        sx={{
          color: "#58a6ff",
          borderColor: "#388bfd",
          fontSize: 12,
          fontWeight: 600,
          textTransform: "none",
          "&:hover": { bgcolor: "#1a3a5c", borderColor: "#58a6ff" },
          "&.Mui-disabled": { opacity: 0.5 },
        }}
        variant="outlined"
      >
        {running ? (
          <CircularProgress size={14} sx={{ color: "#58a6ff", mr: 1 }} />
        ) : null}
        {running ? "Running..." : "Run Playbook"}
      </Button>
    </Card>
  );
}

// ─── StepResultRow ─────────────────────────────────────────────

function StepResultRow({ step, index }: { step: StepResult; index: number }) {
  const statusColor = step.success
    ? STATUS_COLORS.success
    : STATUS_COLORS.failure;
  const statusIcon = step.success ? "✓" : "✗";

  return (
    <Box
      sx={{
        p: 1.5,
        bgcolor: "#0d1117",
        borderRadius: 1,
        borderLeft: `3px solid ${statusColor}`,
        mb: 1,
      }}
    >
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          mb: 0.5,
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
          <Typography
            sx={{
              color: statusColor,
              fontSize: 13,
              fontWeight: 700,
              fontFamily: "monospace",
            }}
          >
            {statusIcon}
          </Typography>
          <Typography sx={{ color: "#e5e5e6", fontSize: 13, fontWeight: 600 }}>
            {index + 1}. {step.name}
          </Typography>
          <Chip
            label={step.success ? "Pass" : "Fail"}
            size="small"
            sx={{
              fontSize: 10,
              fontWeight: 600,
              color: statusColor,
              bgcolor: `${statusColor}18`,
              border: `1px solid ${statusColor}40`,
              borderRadius: 1,
              height: 20,
            }}
          />
        </Box>
        <Typography
          sx={{ color: "#8b949e", fontSize: 11, fontFamily: "monospace" }}
        >
          {formatDuration(step.durationMs)}
        </Typography>
      </Box>

      {step.error && (
        <Typography
          sx={{
            color: "#f85149",
            fontSize: 12,
            fontFamily: "monospace",
            whiteSpace: "pre-wrap",
            wordBreak: "break-word",
            bgcolor: "#f8514910",
            p: 1,
            borderRadius: 1,
            mt: 0.5,
          }}
        >
          {step.error}
        </Typography>
      )}

      {step.output && (
        <Typography
          sx={{
            color: "#8b949e",
            fontSize: 11,
            fontFamily: "monospace",
            whiteSpace: "pre-wrap",
            wordBreak: "break-word",
            mt: 0.5,
            maxHeight: 80,
            overflow: "auto",
          }}
        >
          {JSON.stringify(step.output, null, 2)}
        </Typography>
      )}

      {step.warnings && step.warnings.length > 0 && (
        <Typography
          sx={{
            color: "#d29922",
            fontSize: 11,
            fontFamily: "monospace",
            mt: 0.5,
          }}
        >
          ⚠ {step.warnings.join("; ")}
        </Typography>
      )}
    </Box>
  );
}

// ─── ResultPanel ───────────────────────────────────────────────

function ResultPanel({
  result,
  onClose,
}: {
  result: PlaybookResult;
  onClose: () => void;
}) {
  const statusColor = result.success
    ? STATUS_COLORS.success
    : STATUS_COLORS.failure;
  const statusLabel = result.success ? "PASSED" : "FAILED";

  return (
    <Card
      sx={{
        mt: 3,
        bgcolor: "#161b22",
        border: `1px solid ${statusColor}60`,
        borderRadius: 2,
        overflow: "hidden",
      }}
    >
      {/* Header */}
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          p: 2,
          borderBottom: `1px solid ${statusColor}30`,
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
          <Typography
            sx={{
              color: statusColor,
              fontSize: 14,
              fontWeight: 700,
              fontFamily: "monospace",
              bgcolor: `${statusColor}15`,
              px: 1.5,
              py: 0.5,
              borderRadius: 1,
            }}
          >
            {statusLabel}
          </Typography>
          <Typography sx={{ color: "#e5e5e6", fontSize: 14, fontWeight: 600 }}>
            {result.summary}
          </Typography>
        </Box>
        <Box sx={{ display: "flex", gap: 2, alignItems: "center" }}>
          <Typography
            sx={{ color: "#8b949e", fontSize: 11, fontFamily: "monospace" }}
          >
            {formatTimestamp(result.startedAt)} →{" "}
            {formatTimestamp(result.completedAt)}
          </Typography>
          <Typography
            sx={{ color: "#8b949e", fontSize: 11, fontFamily: "monospace" }}
          >
            {formatDuration(result.durationMs)}
          </Typography>
          <Button
            onClick={onClose}
            size="small"
            sx={{
              color: "#8b949e",
              fontSize: 12,
              minWidth: 0,
              textTransform: "none",
              "&:hover": { color: "#e5e5e6" },
            }}
          >
            ✕
          </Button>
        </Box>
      </Box>

      {/* Steps */}
      <Box sx={{ p: 2 }}>
        {result.steps.map((step, i) => (
          <StepResultRow index={i} key={step.stepId} step={step} />
        ))}
      </Box>

      {/* Warnings */}
      {result.warnings && result.warnings.length > 0 && (
        <Box sx={{ px: 2, pb: 2 }}>
          <Divider sx={{ mb: 1.5, borderColor: "#30363d" }} />
          {result.warnings.map((w, i) => (
            <Typography
              key={i}
              sx={{
                color: "#d29922",
                fontSize: 12,
                fontFamily: "monospace",
                mb: 0.5,
              }}
            >
              ⚠ {w}
            </Typography>
          ))}
        </Box>
      )}
    </Card>
  );
}

// ─── Main Component ────────────────────────────────────────────

export default function PlaybookPanel() {
  const [playbooks, setPlaybooks] = useState<PlaybookSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [result, setResult] = useState<PlaybookResult | null>(null);
  const [filter, setFilter] = useState<string>("All");
  const [activeTab, setActiveTab] = useState<"catalog" | "scheduler">(
    "catalog"
  );
  const { addLog } = useEnvironment();
  const { startEntry, finishEntry, failEntry } = useTerminal();

  const loadPlaybooks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await playbookList();
      setPlaybooks(list);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPlaybooks();
  }, [loadPlaybooks]);

  const handleRun = useCallback(
    async (id: string) => {
      setRunningId(id);
      setResult(null);

      // Find the playbook name for logging
      const pb = playbooks.find((p) => p.id === id);
      const pbName = pb?.name ?? id;

      addLog("log-info", `[PLAYBOOK] Starting: ${pbName} (${id})`);
      const entryId = startEntry(`Playbook: ${pbName}`, "playbook");

      try {
        const res = await playbookExecute(id);

        // Log each step result to activity log
        for (const step of res.steps) {
          addLog(
            step.success ? "log-ok" : "log-err",
            `[PLAYBOOK] ${pbName} > ${step.name}: ${step.success ? "OK" : "FAIL"} (${formatDuration(step.durationMs)})`
          );
        }

        finishEntry(entryId, {
          command: `Playbook: ${pbName}`,
          duration_ms: res.durationMs,
          exit_code: res.success ? 0 : 1,
          stderr: res.warnings?.join("\n") ?? "",
          stdout: res.summary,
          success: res.success,
        });

        addLog(
          res.success ? "log-ok" : "log-err",
          `[PLAYBOOK] ${pbName}: ${res.success ? "PASSED" : "FAILED"} (${formatDuration(res.durationMs)})`
        );
        setResult(res);
      } catch (e) {
        const errMsg = String(e);
        failEntry(entryId, errMsg);
        addLog("log-err", `[PLAYBOOK] ${pbName}: FAILED — ${errMsg}`);
        setResult({
          playbookId: id,
          success: false,
          startedAt: new Date().toISOString(),
          completedAt: new Date().toISOString(),
          durationMs: 0,
          steps: [],
          summary: `Execution error: ${errMsg}`,
          warnings: [errMsg],
        });
      } finally {
        setRunningId(null);
      }
    },
    [playbooks, addLog, startEntry, finishEntry, failEntry]
  );

  const categories = ["All", ...new Set(playbooks.map((p) => p.category))];
  const filtered =
    filter === "All"
      ? playbooks
      : playbooks.filter((p) => p.category === filter);

  return (
    <Box sx={{ p: 3, maxWidth: 960, mx: "auto" }}>
      {/* Header */}
      <Typography
        sx={{ color: "#e5e5e6", fontSize: 20, fontWeight: 700, mb: 0.5 }}
      >
        Playbook Engine & Scheduled Automation
      </Typography>
      <Typography sx={{ color: "#8b949e", fontSize: 13, mb: 3 }}>
        Structured diagnostic and remediation playbooks — execute on demand or
        schedule cron maintenance tasks across target systems
      </Typography>

      {/* Tab Navigation */}
      <Box
        sx={{
          display: "flex",
          gap: 3,
          borderBottom: "1px solid #30363d",
          mb: 3,
        }}
      >
        <Button
          onClick={() => setActiveTab("catalog")}
          sx={{
            color: activeTab === "catalog" ? "#e5e5e6" : "#8b949e",
            borderBottom:
              activeTab === "catalog" ? "2px solid #f78166" : "none",
            borderRadius: 0,
            textTransform: "none",
            fontWeight: 600,
            fontSize: 14,
            pb: 1,
            px: 1,
            minWidth: 0,
            "&:hover": { color: "#e5e5e6" },
          }}
        >
          Playbooks Catalog
        </Button>
        <Button
          onClick={() => {
            setActiveTab("scheduler");
            setResult(null); // Clear active playbook result view
          }}
          sx={{
            color: activeTab === "scheduler" ? "#e5e5e6" : "#8b949e",
            borderBottom:
              activeTab === "scheduler" ? "2px solid #f78166" : "none",
            borderRadius: 0,
            textTransform: "none",
            fontWeight: 600,
            fontSize: 14,
            pb: 1,
            px: 1,
            minWidth: 0,
            "&:hover": { color: "#e5e5e6" },
          }}
        >
          Runbook Scheduler & Reports
        </Button>
      </Box>

      {activeTab === "catalog" ? (
        <>
          {/* Filter chips */}
          <Box sx={{ display: "flex", gap: 1, mb: 2, flexWrap: "wrap" }}>
            {categories.map((cat) => (
              <Chip
                key={cat}
                label={cat}
                onClick={() => setFilter(cat)}
                size="small"
                sx={{
                  fontSize: 11,
                  fontWeight: 600,
                  color: filter === cat ? "#e5e5e6" : "#8b949e",
                  bgcolor: filter === cat ? "#1a3a5c" : "#1c2128",
                  border: `1px solid ${filter === cat ? "#388bfd" : "#30363d"}`,
                  borderRadius: 1,
                  cursor: "pointer",
                  "&:hover": { borderColor: "#388bfd" },
                }}
              />
            ))}
            <Button
              disabled={loading}
              onClick={loadPlaybooks}
              size="small"
              sx={{
                ml: "auto",
                color: "#8b949e",
                fontSize: 11,
                textTransform: "none",
                minWidth: 0,
                "&:hover": { color: "#e5e5e6" },
              }}
            >
              {loading ? "..." : "↻"}
            </Button>
          </Box>

          {/* Error */}
          {error && (
            <Typography
              sx={{
                color: "#f85149",
                fontSize: 12,
                mb: 2,
                p: 1,
                bgcolor: "#f8514910",
                borderRadius: 1,
                fontFamily: "monospace",
              }}
            >
              {error}
            </Typography>
          )}

          {/* Loading */}
          {loading && (
            <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
              <CircularProgress size={24} sx={{ color: "#58a6ff" }} />
            </Box>
          )}

          {/* Playbook Grid */}
          {!(loading || error) && (
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
                gap: 2,
              }}
            >
              {filtered.map((pb) => (
                <PlaybookCard
                  key={pb.id}
                  onRun={handleRun}
                  pb={pb}
                  running={runningId === pb.id}
                />
              ))}
              {filtered.length === 0 && (
                <Typography
                  sx={{
                    color: "#8b949e",
                    fontSize: 13,
                    gridColumn: "1 / -1",
                    textAlign: "center",
                    py: 4,
                  }}
                >
                  No playbooks match the selected filter.
                </Typography>
              )}
            </Box>
          )}

          {/* Result Panel */}
          {result && (
            <ResultPanel onClose={() => setResult(null)} result={result} />
          )}
        </>
      ) : (
        <>
          <SchedulerTab onViewReportDetails={setResult} playbooks={playbooks} />

          {/* Reuse the existing result panel if a user clicks on "View Report Details" */}
          {result && (
            <Box sx={{ mt: 4 }}>
              <Typography
                sx={{
                  color: "#e5e5e6",
                  fontSize: 15,
                  fontWeight: 600,
                  mb: 1.5,
                }}
              >
                Selected Report Run Inspection
              </Typography>
              <ResultPanel onClose={() => setResult(null)} result={result} />
            </Box>
          )}
        </>
      )}
    </Box>
  );
}
