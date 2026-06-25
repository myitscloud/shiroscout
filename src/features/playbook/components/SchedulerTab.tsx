// src/features/playbook/components/SchedulerTab.tsx
// Playbook Runbook Scheduler Component
// Allows scheduling playbooks, managing cron tasks, and viewing run reports

import {
  Box,
  Button,
  Card,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import { useCallback, useEffect, useState } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import type {
  PlaybookResult,
  PlaybookSummary,
} from "@/features/playbook/types";
import {
  type ScheduledJob,
  type SchedulerReportInfo,
  schedulerAddJob,
  schedulerGetJobs,
  schedulerGetReportDetails,
  schedulerGetReports,
  schedulerRemoveJob,
  schedulerToggleJob,
} from "@/lib/tauri-commands";

// Cron Presets
const CRON_PRESETS = [
  { label: "Every 5 Minutes", value: "0 */5 * * * *" },
  { label: "Every Hour", value: "0 0 * * * *" },
  { label: "Daily at Midnight", value: "0 0 0 * * *" },
  { label: "Daily at Noon", value: "0 0 12 * * *" },
  { label: "Weekly on Friday 11 PM", value: "0 0 23 * * FRI" },
  { label: "Weekly on Sunday 2 AM", value: "0 0 2 * * SUN" },
];

function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) {
    return "Never";
  }
  try {
    const d = new Date(iso);
    return d.toLocaleString("en-US", {
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return iso;
  }
}

export default function SchedulerTab({
  playbooks,
  onViewReportDetails,
}: {
  playbooks: PlaybookSummary[];
  onViewReportDetails: (result: PlaybookResult) => void;
}) {
  const [jobs, setJobs] = useState<ScheduledJob[]>([]);
  const [reports, setReports] = useState<SchedulerReportInfo[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(true);
  const [loadingReports, setLoadingReports] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Form State
  const [openAddDialog, setOpenAddDialog] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPlaybookId, setNewPlaybookId] = useState("");
  const [newTarget, setNewTarget] = useState("localhost");
  const [newCron, setNewCron] = useState("0 0 0 * * *");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const { addLog } = useEnvironment();

  // Load jobs and reports
  const loadData = useCallback(async () => {
    setLoadingJobs(true);
    setLoadingReports(true);
    setError(null);
    try {
      const fetchedJobs = await schedulerGetJobs();
      setJobs(fetchedJobs);
    } catch (e) {
      setError(`Failed to load scheduled jobs: ${e}`);
    } finally {
      setLoadingJobs(false);
    }

    try {
      const fetchedReports = await schedulerGetReports();
      setReports(fetchedReports);
    } catch (e) {
      console.warn("Failed to load reports:", e);
    } finally {
      setLoadingReports(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Toggle job enabled state
  const handleToggle = async (jobId: string, enabled: boolean) => {
    try {
      await schedulerToggleJob(jobId, enabled);
      addLog(
        enabled ? "log-ok" : "log-info",
        `[Scheduler] Job ${enabled ? "enabled" : "disabled"}: ${jobId}`
      );
      // Reload jobs
      const fetchedJobs = await schedulerGetJobs();
      setJobs(fetchedJobs);
    } catch (e) {
      setError(`Failed to toggle job: ${e}`);
    }
  };

  // Remove scheduled job
  const handleRemove = async (jobId: string, name: string) => {
    if (
      !window.confirm(
        `Are you sure you want to delete the scheduled runbook "${name}"?`
      )
    ) {
      return;
    }
    try {
      await schedulerRemoveJob(jobId);
      addLog(
        "log-info",
        `[Scheduler] Removed scheduled job "${name}" (${jobId})`
      );
      // Reload jobs
      const fetchedJobs = await schedulerGetJobs();
      setJobs(fetchedJobs);
    } catch (e) {
      setError(`Failed to remove job: ${e}`);
    }
  };

  // Add scheduled job
  const handleAddJob = async () => {
    setFormError(null);
    if (!newName.trim()) {
      setFormError("Job Name is required");
      return;
    }
    if (!newPlaybookId) {
      setFormError("Playbook selection is required");
      return;
    }
    if (!newTarget.trim()) {
      setFormError("Target Hostname is required");
      return;
    }
    if (!newCron.trim()) {
      setFormError("Cron Expression is required");
      return;
    }

    setSubmitting(true);
    try {
      await schedulerAddJob(
        newName.trim(),
        newPlaybookId,
        newTarget.trim(),
        newCron.trim()
      );
      addLog(
        "log-ok",
        `[Scheduler] Created scheduled job "${newName}" for playbook "${newPlaybookId}" on "${newTarget}"`
      );
      setOpenAddDialog(false);
      // Reset form
      setNewName("");
      setNewPlaybookId("");
      setNewTarget("localhost");
      setNewCron("0 0 0 * * *");
      // Reload data
      loadData();
    } catch (e) {
      setFormError(String(e));
    } finally {
      setSubmitting(false);
    }
  };

  // View Report Details
  const handleViewReport = async (filename: string) => {
    try {
      const details = await schedulerGetReportDetails(filename);
      onViewReportDetails(details);
    } catch (e) {
      alert(`Failed to load report details: ${e}`);
    }
  };

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 4 }}>
      {/* Upper Action Bar */}
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Typography sx={{ color: "#e5e5e6", fontSize: 16, fontWeight: 600 }}>
          Scheduled Runbooks ({jobs.length})
        </Typography>
        <Box sx={{ display: "flex", gap: 1.5 }}>
          <Button
            onClick={loadData}
            size="small"
            sx={{
              color: "#8b949e",
              borderColor: "#30363d",
              fontSize: 12,
              textTransform: "none",
              "&:hover": { color: "#e5e5e6", borderColor: "#8b949e" },
            }}
            variant="outlined"
          >
            Refresh
          </Button>
          <Button
            onClick={() => setOpenAddDialog(true)}
            size="small"
            sx={{
              bgcolor: "#238636",
              color: "#ffffff",
              fontSize: 12,
              fontWeight: 600,
              textTransform: "none",
              "&:hover": { bgcolor: "#2ea043" },
            }}
            variant="contained"
          >
            + Add Schedule
          </Button>
        </Box>
      </Box>

      {error && (
        <Typography
          sx={{
            color: "#f85149",
            fontSize: 12,
            p: 1.5,
            bgcolor: "#f8514910",
            borderRadius: 1.5,
            fontFamily: "monospace",
            border: "1px solid #f8514930",
          }}
        >
          {error}
        </Typography>
      )}

      {/* Jobs Grid/List */}
      {loadingJobs ? (
        <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
          <CircularProgress size={24} sx={{ color: "#58a6ff" }} />
        </Box>
      ) : (
        <TableContainer
          component={Paper}
          sx={{
            bgcolor: "#161b22",
            border: "1px solid #30363d",
            borderRadius: 2,
          }}
        >
          <Table size="small">
            <TableHead sx={{ bgcolor: "#0d1117" }}>
              <TableRow>
                <TableCell
                  sx={{
                    color: "#8b949e",
                    fontWeight: 600,
                    borderBottom: "1px solid #30363d",
                  }}
                >
                  Job Name
                </TableCell>
                <TableCell
                  sx={{
                    color: "#8b949e",
                    fontWeight: 600,
                    borderBottom: "1px solid #30363d",
                  }}
                >
                  Playbook
                </TableCell>
                <TableCell
                  sx={{
                    color: "#8b949e",
                    fontWeight: 600,
                    borderBottom: "1px solid #30363d",
                  }}
                >
                  Target
                </TableCell>
                <TableCell
                  sx={{
                    color: "#8b949e",
                    fontWeight: 600,
                    borderBottom: "1px solid #30363d",
                  }}
                >
                  Schedule (Cron)
                </TableCell>
                <TableCell
                  sx={{
                    color: "#8b949e",
                    fontWeight: 600,
                    borderBottom: "1px solid #30363d",
                  }}
                >
                  Last Run
                </TableCell>
                <TableCell
                  sx={{
                    color: "#8b949e",
                    fontWeight: 600,
                    borderBottom: "1px solid #30363d",
                  }}
                >
                  Next Run
                </TableCell>
                <TableCell
                  sx={{
                    color: "#8b949e",
                    fontWeight: 600,
                    borderBottom: "1px solid #30363d",
                    textAlign: "center",
                  }}
                >
                  Status
                </TableCell>
                <TableCell
                  sx={{
                    color: "#8b949e",
                    fontWeight: 600,
                    borderBottom: "1px solid #30363d",
                    textAlign: "right",
                  }}
                >
                  Actions
                </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {jobs.map((job) => {
                const pbName =
                  playbooks.find((p) => p.id === job.playbookId)?.name ??
                  job.playbookId;
                return (
                  <TableRow
                    key={job.id}
                    sx={{ "&:hover": { bgcolor: "#1c2128" } }}
                  >
                    <TableCell
                      sx={{
                        color: "#e5e5e6",
                        borderBottom: "1px solid #30363d",
                        fontWeight: 600,
                      }}
                    >
                      {job.name}
                    </TableCell>
                    <TableCell
                      sx={{
                        color: "#8b949e",
                        borderBottom: "1px solid #30363d",
                      }}
                    >
                      {pbName}
                    </TableCell>
                    <TableCell
                      sx={{
                        color: "#8b949e",
                        borderBottom: "1px solid #30363d",
                        fontFamily: "monospace",
                      }}
                    >
                      {job.targetHostname}
                    </TableCell>
                    <TableCell
                      sx={{
                        color: "#79c0ff",
                        borderBottom: "1px solid #30363d",
                        fontFamily: "monospace",
                      }}
                    >
                      {job.cronExpression}
                    </TableCell>
                    <TableCell
                      sx={{
                        color: "#8b949e",
                        borderBottom: "1px solid #30363d",
                        fontSize: 11,
                      }}
                    >
                      {formatTimestamp(job.lastRun)}
                    </TableCell>
                    <TableCell
                      sx={{
                        color: "#58a6ff",
                        borderBottom: "1px solid #30363d",
                        fontSize: 11,
                      }}
                    >
                      {formatTimestamp(job.nextRun)}
                    </TableCell>
                    <TableCell
                      sx={{
                        borderBottom: "1px solid #30363d",
                        textAlign: "center",
                      }}
                    >
                      {job.lastRun ? (
                        <Chip
                          label={job.lastRunSuccess ? "Success" : "Failed"}
                          size="small"
                          sx={{
                            fontSize: 10,
                            fontWeight: 600,
                            color: job.lastRunSuccess ? "#3fb950" : "#f85149",
                            bgcolor: job.lastRunSuccess
                              ? "#3fb95015"
                              : "#f8514915",
                            border: `1px solid ${job.lastRunSuccess ? "#3fb95040" : "#f8514940"}`,
                            borderRadius: 1,
                            height: 18,
                          }}
                        />
                      ) : (
                        <Typography sx={{ color: "#8b949e", fontSize: 11 }}>
                          —
                        </Typography>
                      )}
                    </TableCell>
                    <TableCell
                      sx={{
                        borderBottom: "1px solid #30363d",
                        textAlign: "right",
                      }}
                    >
                      <Box
                        sx={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "flex-end",
                          gap: 1,
                        }}
                      >
                        <Switch
                          checked={job.enabled}
                          onChange={(e) =>
                            handleToggle(job.id, e.target.checked)
                          }
                          size="small"
                          sx={{
                            "& .MuiSwitch-switchBase.Mui-checked": {
                              color: "#238636",
                            },
                            "& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track":
                              { bgcolor: "#2ea043" },
                          }}
                        />
                        <Button
                          onClick={() => handleRemove(job.id, job.name)}
                          size="small"
                          sx={{
                            color: "#f85149",
                            fontSize: 11,
                            textTransform: "none",
                            minWidth: 0,
                            p: 0.5,
                            "&:hover": { bgcolor: "#f8514910" },
                          }}
                        >
                          Delete
                        </Button>
                      </Box>
                    </TableCell>
                  </TableRow>
                );
              })}
              {jobs.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={8}
                    sx={{
                      color: "#8b949e",
                      textAlign: "center",
                      py: 4,
                      borderBottom: "none",
                    }}
                  >
                    No scheduled runbooks active. Click "+ Add Schedule" above
                    to automate diagnostics or remediation!
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {/* Background Run History Reports */}
      <Box sx={{ mt: 2 }}>
        <Typography
          sx={{ color: "#e5e5e6", fontSize: 16, fontWeight: 600, mb: 1.5 }}
        >
          Maintenance Run History & Reports
        </Typography>

        {loadingReports ? (
          <Box sx={{ display: "flex", justifyContent: "center", py: 3 }}>
            <CircularProgress size={20} sx={{ color: "#58a6ff" }} />
          </Box>
        ) : (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
            {reports.map((report) => {
              const pbName =
                playbooks.find((p) => p.id === report.playbookId)?.name ??
                report.playbookId;
              const statusColor = report.success ? "#3fb950" : "#f85149";
              return (
                <Card
                  key={report.filename}
                  sx={{
                    p: 2,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    bgcolor: "#161b22",
                    border: "1px solid #30363d",
                    borderRadius: 2,
                    "&:hover": { borderColor: "#388bfd" },
                  }}
                >
                  <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
                    <Box
                      sx={{
                        width: 8,
                        height: 8,
                        borderRadius: "50%",
                        bgcolor: statusColor,
                        boxShadow: `0 0 6px ${statusColor}`,
                      }}
                    />
                    <Box>
                      <Typography
                        sx={{ color: "#e5e5e6", fontSize: 13, fontWeight: 600 }}
                      >
                        {report.jobName}
                      </Typography>
                      <Typography sx={{ color: "#8b949e", fontSize: 11 }}>
                        Playbook: {pbName} • Completed{" "}
                        {formatTimestamp(report.timestamp)}
                      </Typography>
                    </Box>
                  </Box>
                  <Button
                    onClick={() => handleViewReport(report.filename)}
                    size="small"
                    sx={{
                      color: "#58a6ff",
                      borderColor: "#58a6ff30",
                      fontSize: 11,
                      fontWeight: 600,
                      textTransform: "none",
                      "&:hover": {
                        bgcolor: "#58a6ff10",
                        borderColor: "#58a6ff",
                      },
                    }}
                    variant="outlined"
                  >
                    View Report Details
                  </Button>
                </Card>
              );
            })}
            {reports.length === 0 && (
              <Typography
                sx={{
                  color: "#8b949e",
                  fontSize: 12,
                  textAlign: "center",
                  py: 3,
                  bgcolor: "#161b22",
                  borderRadius: 2,
                  border: "1px solid #30363d",
                }}
              >
                No completed automated run reports yet. Scheduled runbooks will
                auto-export reports here when triggered.
              </Typography>
            )}
          </Box>
        )}
      </Box>

      {/* Add Schedule Dialog */}
      <Dialog
        fullWidth
        maxWidth="sm"
        onClose={() => setOpenAddDialog(false)}
        open={openAddDialog}
        PaperProps={{
          sx: {
            bgcolor: "#161b22",
            border: "1px solid #30363d",
            borderRadius: 2,
            color: "#e5e5e6",
          },
        }}
      >
        <DialogTitle
          sx={{
            borderBottom: "1px solid #30363d",
            color: "#e5e5e6",
            fontSize: 16,
            fontWeight: 600,
            py: 2,
          }}
        >
          Schedule Automated Runbook
        </DialogTitle>
        <DialogContent
          sx={{
            display: "flex",
            flexDirection: "column",
            gap: 2.5,
            mt: 1,
            py: 2,
          }}
        >
          {formError && (
            <Typography
              sx={{
                color: "#f85149",
                fontSize: 12,
                p: 1,
                bgcolor: "#f8514910",
                borderRadius: 1,
                fontFamily: "monospace",
              }}
            >
              {formError}
            </Typography>
          )}

          <TextField
            fullWidth
            InputLabelProps={{ shrink: true }}
            inputProps={{ style: { color: "#e5e5e6" } }}
            label="Schedule Job Name"
            onChange={(e) => setNewName(e.target.value)}
            placeholder="e.g. Weekly Server Health Diagnostics"
            size="small"
            sx={{
              "& .MuiOutlinedInput-root": {
                "& fieldset": { borderColor: "#30363d" },
                "&:hover fieldset": { borderColor: "#8b949e" },
                "&.Mui-focused fieldset": { borderColor: "#58a6ff" },
              },
              "& .MuiInputLabel-root": { color: "#8b949e" },
            }}
            value={newName}
          />

          <FormControl fullWidth size="small">
            <InputLabel id="select-playbook-label" sx={{ color: "#8b949e" }}>
              Select Runbook Playbook
            </InputLabel>
            <Select
              label="Select Runbook Playbook"
              labelId="select-playbook-label"
              MenuProps={{
                PaperProps: {
                  sx: { bgcolor: "#161b22", border: "1px solid #30363d" },
                },
              }}
              onChange={(e) => setNewPlaybookId(e.target.value)}
              sx={{
                color: "#e5e5e6",
                "& .MuiOutlinedInput-notchedOutline": {
                  borderColor: "#30363d",
                },
                "&:hover .MuiOutlinedInput-notchedOutline": {
                  borderColor: "#8b949e",
                },
                "&.Mui-focused .MuiOutlinedInput-notchedOutline": {
                  borderColor: "#58a6ff",
                },
              }}
              value={newPlaybookId}
            >
              {playbooks.map((pb) => (
                <MenuItem
                  key={pb.id}
                  sx={{
                    color: "#e5e5e6",
                    fontSize: 13,
                    "&.Mui-selected": { bgcolor: "#1a3a5c" },
                  }}
                  value={pb.id}
                >
                  {pb.name} ({pb.category})
                </MenuItem>
              ))}
            </Select>
          </FormControl>

          <TextField
            fullWidth
            InputLabelProps={{ shrink: true }}
            inputProps={{ style: { color: "#e5e5e6" } }}
            label="Target Hostname"
            onChange={(e) => setNewTarget(e.target.value)}
            placeholder="localhost"
            size="small"
            sx={{
              "& .MuiOutlinedInput-root": {
                "& fieldset": { borderColor: "#30363d" },
                "&:hover fieldset": { borderColor: "#8b949e" },
                "&.Mui-focused fieldset": { borderColor: "#58a6ff" },
              },
              "& .MuiInputLabel-root": { color: "#8b949e" },
            }}
            value={newTarget}
          />

          <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
            <TextField
              fullWidth
              InputLabelProps={{ shrink: true }}
              inputProps={{
                style: { color: "#e5e5e6", fontFamily: "monospace" },
              }}
              label="Cron Expression (6-Field)"
              onChange={(e) => setNewCron(e.target.value)}
              placeholder="0 0 23 * * FRI"
              size="small"
              sx={{
                "& .MuiOutlinedInput-root": {
                  "& fieldset": { borderColor: "#30363d" },
                  "&:hover fieldset": { borderColor: "#8b949e" },
                  "&.Mui-focused fieldset": { borderColor: "#58a6ff" },
                },
                "& .MuiInputLabel-root": { color: "#8b949e" },
              }}
              value={newCron}
            />
            <Typography sx={{ color: "#8b949e", fontSize: 10, pl: 0.5 }}>
              6-field syntax: Sec Min Hour DayOfMonth Month DayOfWeek (e.g.,{" "}
              <code>0 0 23 * * FRI</code>)
            </Typography>
          </Box>

          {/* Quick Presets */}
          <Box>
            <Typography
              sx={{ color: "#8b949e", fontSize: 11, fontWeight: 600, mb: 1 }}
            >
              Quick Presets
            </Typography>
            <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
              {CRON_PRESETS.map((p) => (
                <Chip
                  key={p.label}
                  label={p.label}
                  onClick={() => setNewCron(p.value)}
                  size="small"
                  sx={{
                    fontSize: 10,
                    fontWeight: 600,
                    color: newCron === p.value ? "#79c0ff" : "#8b949e",
                    bgcolor: newCron === p.value ? "#1a3a5c" : "#1c2128",
                    border: `1px solid ${newCron === p.value ? "#388bfd" : "#30363d"}`,
                    cursor: "pointer",
                    borderRadius: 1,
                  }}
                />
              ))}
            </Box>
          </Box>
        </DialogContent>
        <DialogActions
          sx={{
            px: 3,
            pb: 2.5,
            gap: 1.5,
            borderTop: "1px solid #30363d",
            pt: 2,
          }}
        >
          <Button
            onClick={() => setOpenAddDialog(false)}
            size="small"
            sx={{
              color: "#8b949e",
              textTransform: "none",
              fontSize: 12,
              "&:hover": { color: "#e5e5e6" },
            }}
          >
            Cancel
          </Button>
          <Button
            disabled={submitting}
            onClick={handleAddJob}
            size="small"
            sx={{
              bgcolor: "#238636",
              color: "#ffffff",
              fontSize: 12,
              fontWeight: 600,
              textTransform: "none",
              "&:hover": { bgcolor: "#2ea043" },
              "&.Mui-disabled": { opacity: 0.5 },
            }}
            variant="contained"
          >
            {submitting ? "Saving..." : "Create Schedule"}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
