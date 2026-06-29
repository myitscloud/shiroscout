import React from "react";
import {
  Box,
  Typography,
  TextField,
  Button,
  Paper,
  Tabs,
  Tab,
  Slider,
  Chip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  CircularProgress,
  Alert,
  Divider,
  Tooltip,
  IconButton,
  Card,
} from "@mui/material";
import ContentPasteIcon from "@mui/icons-material/ContentPaste";
import DeleteIcon from "@mui/icons-material/Delete";
import ScienceIcon from "@mui/icons-material/Science";
import FilterAltIcon from "@mui/icons-material/FilterAlt";
import type { TelemetryBundle, TelemetryFinding, TelemetrySummary, NoiseFilterOptions } from "./types";
import { safeInvoke } from "@/lib/tauri-commands";

// ─── Severity color mapping ──────────────────────────────────────────
const severityColor = (sev: string): string => {
  switch (sev) {
    case "Critical": return "#e53935";
    case "Error": return "#f44336";
    case "Warning": return "#ff9800";
    case "Information": return "#2196f3";
    case "Verbose": return "#9e9e9e";
    default: return "#757575";
  }
};

const categoryIcon = (cat: string): string => {
  switch (cat) {
    case "bugcheck": return "💥";
    case "hardware": return "🔧";
    case "disk": return "💾";
    case "power": return "🔋";
    case "driver": return "📟";
    case "service": return "⚙️";
    case "memory": return "🧠";
    case "network": return "🌐";
    case "application": return "📱";
    case "performance": return "📊";
    case "update": return "🔄";
    case "policy": return "📋";
    default: return "📝";
  }
};

// ─── Summary Cards ───────────────────────────────────────────────────
function SummaryCards({ summary }: { summary: TelemetrySummary }) {
  return (
    <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", mb: 3 }}>
      <Card variant="outlined" sx={{ textAlign: "center", py: 1.5, flex: "1 1 120px" }}>
        <Typography variant="h5" fontWeight="bold">{summary.eventsConsidered}</Typography>
        <Typography variant="caption" color="text.secondary">Events Ingested</Typography>
      </Card>
      <Card variant="outlined" sx={{ textAlign: "center", py: 1.5, flex: "1 1 120px" }}>
        <Typography variant="h5" fontWeight="bold">{summary.distinctSignatures}</Typography>
        <Typography variant="caption" color="text.secondary">Distinct Signatures</Typography>
      </Card>
      <Card variant="outlined" sx={{ textAlign: "center", py: 1.5, flex: "1 1 120px" }}>
        <Typography variant="h5" fontWeight="bold" color="primary">{summary.findingsReturned}</Typography>
        <Typography variant="caption" color="text.secondary">Findings Returned</Typography>
      </Card>
      <Card variant="outlined" sx={{ textAlign: "center", py: 1.5, flex: "1 1 120px" }}>
        <Typography variant="h5" fontWeight="bold" color="warning.main">{summary.droppedByBaseline}</Typography>
        <Typography variant="caption" color="text.secondary">Baseline Dropped</Typography>
      </Card>
      <Card variant="outlined" sx={{ textAlign: "center", py: 1.5, flex: "1 1 120px" }}>
        <Typography variant="h5" fontWeight="bold">{summary.droppedByThreshold}</Typography>
        <Typography variant="caption" color="text.secondary">Threshold Dropped</Typography>
      </Card>
      <Card variant="outlined" sx={{ textAlign: "center", py: 1.5, flex: "1 1 120px" }}>
        <Typography variant="h5" fontWeight="bold">{summary.droppedByBudget}</Typography>
        <Typography variant="caption" color="text.secondary">Budget Dropped</Typography>
      </Card>
    </Box>
  );
}

// ─── Finding Row ─────────────────────────────────────────────────────
function FindingRow({ finding }: { finding: TelemetryFinding }) {
  const [expanded, setExpanded] = React.useState(false);
  return (
    <>
      <TableRow
        hover
        sx={{ cursor: "pointer", "&:hover": { bgcolor: "action.hover" } }}
        onClick={() => setExpanded(!expanded)}
      >
        <TableCell>{finding.rank}</TableCell>
        <TableCell>
          <Chip
            label={finding.severity}
            size="small"
            sx={{
              bgcolor: severityColor(finding.severity),
              color: "#fff",
              fontWeight: 600,
              fontSize: "0.7rem",
            }}
          />
        </TableCell>
        <TableCell>
          <Tooltip title={finding.category}>
            <span>{categoryIcon(finding.category)} {finding.category}</span>
          </Tooltip>
        </TableCell>
        <TableCell>{finding.provider}</TableCell>
        <TableCell>{finding.eventId}</TableCell>
        <TableCell align="right">{finding.count.toLocaleString()}</TableCell>
        <TableCell align="right">{finding.score.toFixed(4)}</TableCell>
        <TableCell>
          {finding.novelVsBaseline
            ? <Chip label="Novel" size="small" color="success" variant="outlined" />
            : <Chip label="Known" size="small" variant="outlined" />
          }
        </TableCell>
      </TableRow>
      {expanded && (
        <TableRow>
          <TableCell colSpan={8} sx={{ py: 2, bgcolor: "action.selected" }}>
            <Typography variant="body2" sx={{ fontFamily: "monospace", whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
              {finding.representativeMessage}
            </Typography>
            <Box sx={{ mt: 1, display: "flex", gap: 1, flexWrap: "wrap" }}>
              {Object.entries(finding.keyFields).slice(0, 5).map(([k, v]) => (
                <Chip key={k} label={`${k}: ${v}`} size="small" variant="outlined" />
              ))}
            </Box>
            <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: "block" }}>
              First: {new Date(finding.firstUtc).toLocaleString()} &middot; Last: {new Date(finding.lastUtc).toLocaleString()}
            </Typography>
          </TableCell>
        </TableRow>
      )}
    </>
  );
}

// ─── Main Panel ──────────────────────────────────────────────────────
export default function TelemetryNoiseFilterPanel() {
  const [ndjsonInput, setNdjsonInput] = React.useState("");
  const [baselineInput, setBaselineInput] = React.useState("");
  const [tokenBudget, setTokenBudget] = React.useState(8000);
  const [maxFindings, setMaxFindings] = React.useState(60);
  const [scoreThreshold, setScoreThreshold] = React.useState(0.3);
  const [bundle, setBundle] = React.useState<TelemetryBundle | null>(null);
  const [options, setOptions] = React.useState<NoiseFilterOptions | null>(null);
  const [isLoading, setIsLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [tabIndex, setTabIndex] = React.useState(0);
  const [eventCount, setEventCount] = React.useState<number | null>(null);
  const [baselineCount, setBaselineCount] = React.useState<number | null>(null);

  // Load filter options on mount (F-3: retry with exponential backoff)
  React.useEffect(() => {
    (async () => {
      try {
        const res = await safeInvoke<NoiseFilterOptions>("noise_filter_options");
        setOptions(res);
      } catch { /* ignore */ }
    })();
  }, []);

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      setNdjsonInput(text);
    } catch { /* ignore */ }
  };

  const handleParse = async () => {
    if (!ndjsonInput.trim()) return;
    setIsLoading(true);
    setError(null);
    try {
      const count: number = await safeInvoke<number>("parse_ndjson_events", {
        ndjson: ndjsonInput,
      }, { maxRetries: 2 });
      setEventCount(count);
    } catch (e: any) {
      setError(`Parse error: ${e}`);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateBaseline = async () => {
    if (!baselineInput.trim()) return;
    setIsLoading(true);
    setError(null);
    try {
      const count: number = await safeInvoke<number>("create_telem_baseline", {
        ndjson: baselineInput,
      }, { maxRetries: 2 });
      setBaselineCount(count);
    } catch (e: any) {
      setError(`Baseline error: ${e}`);
    } finally {
      setIsLoading(false);
    }
  };

  const handleOptimize = async () => {
    if (!ndjsonInput.trim()) return;
    setIsLoading(true);
    setError(null);
    try {
      const result: TelemetryBundle = await safeInvoke<TelemetryBundle>("optimize_telemetry_bundle", {
        ndjson: ndjsonInput,
        baseline: baselineInput.trim() || null,
        tokenBudget,
        maxFindings,
        scoreThreshold,
      }, { maxRetries: 2 });
      setBundle(result);
      setTabIndex(1);
    } catch (e: any) {
      setError(`Optimization error: ${e}`);
    } finally {
      setIsLoading(false);
    }
  };

  const handleClear = () => {
    setBundle(null);
    setEventCount(null);
    setBaselineCount(null);
    setError(null);
  };

  const handleAnalyzeInRca = async () => {
    if (!bundle) return;
    setIsLoading(true);
    setError(null);
    try {
      const bundleJson = JSON.stringify(bundle);
      const result = await safeInvoke("analyze_noise_filter_bundle", {
        bundleJson,
        userComplaint: null,
      }, { maxRetries: 2 });
      // Navigate to RCA results — for now, show success alert
      alert(`RCA Analysis complete. Root cause findings: ${JSON.stringify(result, null, 2).substring(0, 200)}...`);
    } catch (e: any) {
      setError(`RCA Analysis error: ${e}`);
    } finally {
      setIsLoading(false);
    }
  };

  const handleExportBundle = async () => {
    if (!bundle) return;
    setIsLoading(true);
    setError(null);
    try {
      const bundleJson = JSON.stringify(bundle, null, 2);
      const filePath: string = await safeInvoke<string>("save_telem_bundle", {
        bundleJson,
      }, { maxRetries: 2 });
      alert(`Bundle exported to: ${filePath}`);
    } catch (e: any) {
      setError(`Export error: ${e}`);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 3 }}>
        <FilterAltIcon color="primary" sx={{ fontSize: 32 }} />
        <Typography variant="h5" fontWeight="600">
          Telemetry Noise Filter
        </Typography>
        <Chip label="Wave 6.7" size="small" color="primary" variant="outlined" sx={{ ml: 1 }} />
      </Box>

      <Paper sx={{ mb: 3 }}>
        <Tabs value={tabIndex} onChange={(_, v) => setTabIndex(v)}>
          <Tab label="Input & Optimize" />
          <Tab label="Results" disabled={!bundle} />
          <Tab label="Baseline Management" />
        </Tabs>
      </Paper>

      {/* ── Tab 0: Input ────────────────────────────────────────────── */}
      {tabIndex === 0 && (
        <Box>
          <Paper sx={{ p: 2, mb: 2 }}>
            <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 1 }}>
              <Typography variant="subtitle2">NDJSON Telemetry Input</Typography>
              <Box>
                <IconButton size="small" onClick={handlePaste} title="Paste from clipboard">
                  <ContentPasteIcon fontSize="small" />
                </IconButton>
                <IconButton size="small" onClick={() => setNdjsonInput("")} title="Clear">
                  <DeleteIcon fontSize="small" />
                </IconButton>
              </Box>
            </Box>
            <TextField
              multiline
              minRows={6}
              maxRows={12}
              fullWidth
              placeholder="Paste NDJSON telemetry data here..."
              value={ndjsonInput}
              onChange={(e) => setNdjsonInput(e.target.value)}
              sx={{ fontFamily: "monospace", fontSize: "0.8rem" }}
            />
            {eventCount !== null && (
              <Chip
                icon={<ScienceIcon />}
                label={`${eventCount} valid events parsed`}
                size="small"
                color="success"
                sx={{ mt: 1 }}
              />
            )}
            <Box sx={{ mt: 1, display: "flex", gap: 2 }}>
              <Button variant="outlined" size="small" onClick={handleParse} disabled={isLoading}>
                Count Events
              </Button>
              <Button variant="outlined" size="small" onClick={handleClear}>
                Clear Results
              </Button>
            </Box>
          </Paper>

          {/* Tuning knobs */}
          <Paper sx={{ p: 2, mb: 2 }}>
            <Typography variant="subtitle2" sx={{ mb: 2 }}>Optimization Tuning</Typography>
            <Box sx={{ mb: 2 }}>
              <Typography variant="body2">Token Budget: {tokenBudget}</Typography>
              <Slider
                value={tokenBudget}
                onChange={(_, v) => setTokenBudget(v as number)}
                min={500}
                max={32000}
                step={500}
                marks={[
                  { value: 1000, label: "1K" },
                  { value: 8000, label: "8K" },
                  { value: 16000, label: "16K" },
                  { value: 32000, label: "32K" },
                ]}
              />
            </Box>
            <Box sx={{ mb: 2 }}>
              <Typography variant="body2">Max Findings: {maxFindings}</Typography>
              <Slider
                value={maxFindings}
                onChange={(_, v) => setMaxFindings(v as number)}
                min={10}
                max={200}
                step={5}
              />
            </Box>
            <Box sx={{ mb: 1 }}>
              <Typography variant="body2">Score Threshold: {scoreThreshold.toFixed(2)}</Typography>
              <Slider
                value={scoreThreshold}
                onChange={(_, v) => setScoreThreshold(v as number)}
                min={0.0}
                max={1.0}
                step={0.05}
                marks={[
                  { value: 0.0, label: "0" },
                  { value: 0.5, label: "0.5" },
                  { value: 1.0, label: "1.0" },
                ]}
              />
            </Box>
          </Paper>

          {/* Baseline input */}
          <Paper sx={{ p: 2, mb: 2 }}>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>Baseline NDJSON (optional — known-good telemetry)</Typography>
            <TextField
              multiline
              minRows={3}
              maxRows={8}
              fullWidth
              placeholder="Paste known-good baseline NDJSON here..."
              value={baselineInput}
              onChange={(e) => setBaselineInput(e.target.value)}
              sx={{ fontFamily: "monospace", fontSize: "0.8rem" }}
            />
            {baselineCount !== null && (
              <Chip label={`${baselineCount} baseline signatures`} size="small" color="info" sx={{ mt: 1 }} />
            )}
            <Box sx={{ mt: 1, display: "flex", gap: 2 }}>
              <Button variant="outlined" size="small" onClick={handleCreateBaseline} disabled={isLoading}>
                Create Baseline
              </Button>
            </Box>
          </Paper>

          <Button
            variant="contained"
            onClick={handleOptimize}
            disabled={isLoading || !ndjsonInput.trim()}
            startIcon={isLoading ? <CircularProgress size={16} /> : <ScienceIcon />}
            size="large"
            fullWidth
          >
            {isLoading ? "Optimizing..." : "Optimize Telemetry Bundle"}
          </Button>

          {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}

          {/* Weight Reference */}
          {options && (
            <Paper sx={{ p: 2, mt: 2 }}>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>Scoring Weights (reference)</Typography>
              <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap" }}>
                <Chip label={`Severity: ${(options.weights.severity * 100).toFixed(0)}%`} size="small" variant="outlined" />
                <Chip label={`Category: ${(options.weights.category * 100).toFixed(0)}%`} size="small" variant="outlined" />
                <Chip label={`Novelty: ${(options.weights.novelty * 100).toFixed(0)}%`} size="small" variant="outlined" />
                <Chip label={`Recency: ${(options.weights.recency * 100).toFixed(0)}%`} size="small" variant="outlined" />
                <Chip label={`Focus: ${(options.weights.focus * 100).toFixed(0)}%`} size="small" variant="outlined" />
              </Box>
            </Paper>
          )}
        </Box>
      )}

      {/* ── Tab 1: Results ──────────────────────────────────────────── */}
      {tabIndex === 1 && bundle && (
        <Box>
          <SummaryCards summary={bundle.summary} />

          {/* Dropped breakdown */}
          <Paper sx={{ p: 2, mb: 2 }}>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>Dropped by Baseline Category</Typography>
            <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
              {Object.entries(bundle.droppedByBaselineCategory).map(([cat, count]) => (
                <Chip key={cat} label={`${cat}: ${count}`} size="small" variant="outlined" color="warning" />
              ))}
              {Object.keys(bundle.droppedByBaselineCategory).length === 0 && (
                <Typography variant="caption" color="text.secondary">No baseline drops</Typography>
              )}
            </Box>
          </Paper>

          {bundle.notableTrimmed.length > 0 && (
            <Paper sx={{ p: 2, mb: 2 }}>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>Notable Trimmed (top {bundle.notableTrimmed.length})</Typography>
              <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
                {bundle.notableTrimmed.map((b, i) => (
                  <Chip
                    key={i}
                    label={`${categoryIcon(b.category)} ${b.category} (${b.count}) — score: ${b.score.toFixed(3)}`}
                    size="small"
                    variant="outlined"
                  />
                ))}
              </Box>
            </Paper>
          )}

          {/* Findings Table */}
          <TableContainer component={Paper}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>#</TableCell>
                  <TableCell>Severity</TableCell>
                  <TableCell>Category</TableCell>
                  <TableCell>Provider</TableCell>
                  <TableCell>Event ID</TableCell>
                  <TableCell align="right">Count</TableCell>
                  <TableCell align="right">Score</TableCell>
                  <TableCell>Novelty</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {bundle.findings.map((f) => (
                  <FindingRow key={f.rank} finding={f} />
                ))}
              </TableBody>
            </Table>
          </TableContainer>

          <Box sx={{ mt: 2, display: "flex", gap: 2, flexWrap: "wrap" }}>
            <Button variant="outlined" onClick={() => setTabIndex(0)}>Back to Input</Button>
            {bundle.summary.baselineUsed && (
              <Chip label="Baseline applied" color="info" size="small" />
            )}
            <Chip label={`~${bundle.summary.estTokensUsed} / ${bundle.summary.tokenBudget} tokens`} size="small" variant="outlined" />
            <Button
              variant="contained"
              color="secondary"
              startIcon={<ScienceIcon />}
              onClick={handleAnalyzeInRca}
              disabled={isLoading}
            >
              Send to RCA Analysis
            </Button>
            <Button
              variant="outlined"
              color="primary"
              onClick={handleExportBundle}
              disabled={isLoading}
            >
              Export Bundle
            </Button>
          </Box>
        </Box>
      )}

      {/* ── Tab 2: Baseline Management ─────────────────────────────── */}
      {tabIndex === 2 && (
        <Paper sx={{ p: 2 }}>
          <Typography variant="subtitle2" sx={{ mb: 2 }}>Baseline Management</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            A baseline is a collection of known-good telemetry signatures from a healthy machine.
            Events matching baseline signatures are subtracted during optimization to reduce noise.
          </Typography>

          <TextField
            multiline
            minRows={4}
            maxRows={10}
            fullWidth
            placeholder="Paste known-good NDJSON telemetry here to create a baseline..."
            value={baselineInput}
            onChange={(e) => setBaselineInput(e.target.value)}
            sx={{ fontFamily: "monospace", fontSize: "0.8rem", mb: 2 }}
          />

          {baselineCount !== null && (
            <Alert severity="success" sx={{ mb: 2 }}>
              Baseline created with {baselineCount} distinct signatures. This baseline can now be used in the Input tab.
            </Alert>
          )}

          <Box sx={{ display: "flex", gap: 2 }}>
            <Button variant="contained" onClick={handleCreateBaseline} disabled={isLoading || !baselineInput.trim()}>
              Create Baseline
            </Button>
            <Button variant="outlined" onClick={() => setBaselineCount(null)}>
              Clear
            </Button>
          </Box>

          <Divider sx={{ my: 3 }} />

          <Typography variant="subtitle2" sx={{ mb: 1 }}>Tips for Good Baselines</Typography>
          <Typography variant="body2" color="text.secondary">
            • Capture the baseline on a known-good machine of the same OS build and hardware model.
            <br />
            • Use a lookback window of 168 hours (7 days) for the baseline collection.
            <br />
            • Refresh baselines after major Windows updates or hardware changes.
            <br />
            • A baseline is only truly valid for similar OS build and hardware SKU.
          </Typography>
        </Paper>
      )}
    </Box>
  );
}