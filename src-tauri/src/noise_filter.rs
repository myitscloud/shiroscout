//! ShiroScout :: noise_filter.rs
//! ============================================================================
//! Production port of the Layer 3 optimizer (see docs/noise-filtering/README.md).
//!
//! The PowerShell collector remains the data-acquisition layer (that is where
//! the Windows event APIs live). This Rust module is the fast, in-process
//! reducer the Tauri backend calls on the collector's NDJSON output to produce
//! the LLM-ready bundle without spawning a second PowerShell process.
//!
//! Pipeline mirrors the PS reference exactly:
//!   normalize -> signature -> baseline diff -> fold -> score -> token budget.
//!
//! Tauri wiring (in main.rs):
//!   #[tauri::command]
//!   fn optimize_telemetry_bundle(ndjson: String, baseline: Option<String>, opts: Option<Options>)
//!       -> Result<Bundle, String> {
//!       let events = parse_ndjson(&ndjson);
//!       let base   = baseline.map(|b| baseline_signatures(&parse_ndjson(&b)));
//!       Ok(optimize(events, base, &opts.unwrap_or_default()))
//!   }
//! ============================================================================

use std::collections::{HashMap, HashSet};

use chrono::{DateTime, Utc};
use once_cell::sync::Lazy;
use regex::Regex;
use serde::{Deserialize, Serialize};
use sha1::{Digest, Sha1};

// ----------------------------------------------------------------------------
// Input: one canonical event as emitted by the collector (NDJSON line).
// ----------------------------------------------------------------------------
#[derive(Debug, Clone, Deserialize)]
pub struct RawEvent {
    pub ts: String,
    pub provider: String,
    pub channel: String,
    pub id: i64,
    pub level: String,
    #[serde(rename = "levelValue")]
    pub level_value: i64,
    pub machine: String,
    pub category: String,
    #[serde(rename = "alwaysKeep")]
    pub always_keep: bool,
    pub message: String,
    #[serde(default)]
    pub data: HashMap<String, String>,
}

// ----------------------------------------------------------------------------
// Tunables. Defaults match the PowerShell reference; tune per environment.
// ----------------------------------------------------------------------------
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Options {
    pub token_budget: usize,
    pub max_findings: usize,
    pub score_threshold: f64,
    /// Incident time; events near it score higher. None = neutral.
    pub focus_time: Option<String>,
    /// Window start; used for the recency decay. None = assume 168h.
    pub window_from: Option<String>,
}

impl Default for Options {
    fn default() -> Self {
        Options {
            token_budget: 8000,
            max_findings: 60,
            score_threshold: 0.30,
            focus_time: None,
            window_from: None,
        }
    }
}

// Component weights (sum = 1.0).
pub const W_SEVERITY: f64 = 0.35;
pub const W_CATEGORY: f64 = 0.30;
pub const W_NOVELTY: f64 = 0.15;
pub const W_RECENCY: f64 = 0.10;
pub const W_FOCUS: f64 = 0.10;

fn severity_weight(sev: &str) -> f64 {
    match sev {
        "Critical" => 1.00,
        "Error" => 0.80,
        "Warning" => 0.50,
        "Information" => 0.20,
        "Verbose" => 0.05,
        _ => 0.30,
    }
}

fn category_weight(cat: &str) -> f64 {
    match cat {
        "bugcheck" | "hardware" => 1.00,
        "disk" => 0.95,
        "power" | "driver" => 0.85,
        "service" => 0.80,
        "memory" => 0.75,
        "profile" | "application" => 0.70,
        "performance" | "update" | "network" => 0.60,
        "policy" => 0.55,
        "context" => 0.10,
        _ => 0.40,
    }
}

// ----------------------------------------------------------------------------
// Normalization: mask volatile tokens. ORDER MATTERS.
// ----------------------------------------------------------------------------
static RE_GUID: Lazy<Regex> =
    Lazy::new(|| Regex::new(r"[0-9a-fA-F]{8}-(?:[0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}").unwrap());
static RE_WINPATH: Lazy<Regex> =
    Lazy::new(|| Regex::new(r#"[A-Za-z]:\\[^\s,;"')(]+"#).unwrap());
static RE_UNC: Lazy<Regex> = Lazy::new(|| Regex::new(r#"\\\\[^\s,;"')(]+"#).unwrap());
static RE_HEX: Lazy<Regex> = Lazy::new(|| Regex::new(r"0x[0-9a-fA-F]+").unwrap());
static RE_LONGHEX: Lazy<Regex> = Lazy::new(|| Regex::new(r"\b[0-9a-fA-F]{12,}\b").unwrap());
static RE_NUM: Lazy<Regex> = Lazy::new(|| Regex::new(r"\b\d+\b").unwrap());
static RE_WS: Lazy<Regex> = Lazy::new(|| Regex::new(r"\s+").unwrap());

pub fn template(message: &str) -> String {
    if message.is_empty() {
        return String::new();
    }
    let t = RE_GUID.replace_all(message, "<GUID>");
    let t = RE_WINPATH.replace_all(&t, "<PATH>");
    let t = RE_UNC.replace_all(&t, "<PATH>");
    let t = RE_HEX.replace_all(&t, "<HEX>");
    let t = RE_LONGHEX.replace_all(&t, "<HEX>");
    let t = RE_NUM.replace_all(&t, "<NUM>");
    RE_WS.replace_all(&t, " ").trim().to_string()
}

pub fn signature(provider: &str, id: i64, tmpl: &str) -> String {
    let raw = format!("{provider}|{id}|{tmpl}");
    let mut h = Sha1::new();
    h.update(raw.as_bytes());
    let digest = h.finalize();
    let hex: String = digest.iter().map(|b| format!("{b:02x}")).collect();
    hex[..16].to_string()
}

fn estimate_tokens(text: &str) -> usize {
    (text.len() as f64 / 4.0).ceil() as usize
}

fn parse_ts(s: &str) -> DateTime<Utc> {
    DateTime::parse_from_rfc3339(s)
        .map(|d| d.with_timezone(&Utc))
        .unwrap_or_else(|_| Utc::now())
}

/// Build the baseline signature set from a known-good collection.
pub fn baseline_signatures(events: &[RawEvent]) -> HashSet<String> {
    events
        .iter()
        .map(|e| signature(&e.provider, e.id, &template(&e.message)))
        .collect()
}

pub fn parse_ndjson(ndjson: &str) -> Vec<RawEvent> {
    ndjson
        .lines()
        .filter(|l| !l.trim().is_empty())
        .filter_map(|l| serde_json::from_str::<RawEvent>(l).ok())
        .collect()
}

// ----------------------------------------------------------------------------
// Internal fold accumulator
// ----------------------------------------------------------------------------
struct Acc {
    signature: String,
    provider: String,
    channel: String,
    event_id: i64,
    category: String,
    severity: String,
    sev_value: i64,
    always_keep: bool,
    count: u64,
    first: DateTime<Utc>,
    last: DateTime<Utc>,
    rep_message: String,
    key_fields: HashMap<String, String>,
    novel: bool,
    score: f64,
}

// ----------------------------------------------------------------------------
// Output bundle
// ----------------------------------------------------------------------------
#[derive(Debug, Serialize, Deserialize)]
pub struct Finding {
    pub rank: usize,
    pub signature: String,
    pub category: String,
    pub severity: String,
    pub provider: String,
    pub channel: String,
    #[serde(rename = "eventId")]
    pub event_id: i64,
    pub count: u64,
    #[serde(rename = "firstUtc")]
    pub first_utc: String,
    #[serde(rename = "lastUtc")]
    pub last_utc: String,
    pub score: f64,
    #[serde(rename = "novelVsBaseline")]
    pub novel_vs_baseline: bool,
    #[serde(rename = "representativeMessage")]
    pub representative_message: String,
    #[serde(rename = "keyFields")]
    pub key_fields: HashMap<String, String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct Breadcrumb {
    pub category: String,
    pub severity: String,
    pub provider: String,
    #[serde(rename = "eventId")]
    pub event_id: i64,
    pub count: u64,
    pub score: f64,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct Summary {
    #[serde(rename = "eventsConsidered")]
    pub events_considered: usize,
    #[serde(rename = "distinctSignatures")]
    pub distinct_signatures: usize,
    #[serde(rename = "findingsReturned")]
    pub findings_returned: usize,
    #[serde(rename = "droppedByBaseline")]
    pub dropped_by_baseline: usize,
    #[serde(rename = "droppedByThreshold")]
    pub dropped_by_threshold: usize,
    #[serde(rename = "droppedByBudget")]
    pub dropped_by_budget: usize,
    #[serde(rename = "tokenBudget")]
    pub token_budget: usize,
    #[serde(rename = "estTokensUsed")]
    pub est_tokens_used: usize,
    #[serde(rename = "baselineUsed")]
    pub baseline_used: bool,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct Bundle {
    #[serde(rename = "schemaVersion")]
    pub schema_version: String,
    #[serde(rename = "generatedUtc")]
    pub generated_utc: String,
    pub summary: Summary,
    pub findings: Vec<Finding>,
    #[serde(rename = "notableTrimmed")]
    pub notable_trimmed: Vec<Breadcrumb>,
    #[serde(rename = "droppedByBaselineCategory")]
    pub dropped_by_baseline_category: HashMap<String, usize>,
    #[serde(rename = "droppedByBudgetCategory")]
    pub dropped_by_budget_category: HashMap<String, usize>,
}

// ----------------------------------------------------------------------------
// The optimizer
// ----------------------------------------------------------------------------
pub fn optimize(
    events: Vec<RawEvent>,
    baseline: Option<HashSet<String>>,
    opts: &Options,
) -> Bundle {
    let now = Utc::now();
    let baseline_used = baseline.is_some();
    let empty = HashSet::new();
    let base = baseline.as_ref().unwrap_or(&empty);

    let lookback_hours = match opts.window_from {
        Some(ref w) => {
            let parsed = DateTime::parse_from_rfc3339(w)
                .map(|d| d.with_timezone(&Utc))
                .unwrap_or(now);
            ((now - parsed).num_minutes() as f64 / 60.0).max(1.0)
        }
        None => 168.0,
    };

    // --- FOLD -------------------------------------------------------------
    let mut folded: HashMap<String, Acc> = HashMap::new();
    let considered = events.len();
    for e in &events {
        let tmpl = template(&e.message);
        let sig = signature(&e.provider, e.id, &tmpl);
        let ts = parse_ts(&e.ts);
        let acc = folded.entry(sig.clone()).or_insert_with(|| Acc {
            signature: sig.clone(),
            provider: e.provider.clone(),
            channel: e.channel.clone(),
            event_id: e.id,
            category: e.category.clone(),
            severity: e.level.clone(),
            sev_value: e.level_value,
            always_keep: e.always_keep,
            count: 0,
            first: ts,
            last: ts,
            rep_message: e.message.clone(),
            key_fields: e.data.clone(),
            novel: true,
            score: 0.0,
        });
        acc.count += 1;
        if ts < acc.first {
            acc.first = ts;
        }
        if ts > acc.last {
            acc.last = ts;
            acc.rep_message = e.message.clone();
            acc.key_fields = e.data.clone();
        }
        if e.level_value < acc.sev_value {
            acc.sev_value = e.level_value;
            acc.severity = e.level.clone();
        }
    }
    let distinct = folded.len();

    // --- BASELINE DIFF + SCORE -------------------------------------------
    let mut dropped_by_baseline = 0usize;
    let mut dropped_baseline_cat: HashMap<String, usize> = HashMap::new();
    let mut kept: Vec<Acc> = Vec::new();

    for (_sig, mut acc) in folded.into_iter() {
        acc.novel = !base.contains(&acc.signature);

        let noisy_level =
            matches!(acc.severity.as_str(), "Information" | "Verbose" | "Warning");
        if !acc.novel && !acc.always_keep && noisy_level {
            dropped_by_baseline += 1;
            *dropped_baseline_cat.entry(acc.category.clone()).or_insert(0) += 1;
            continue;
        }

        let sev_w = severity_weight(&acc.severity);
        let cat_w = category_weight(&acc.category);
        let nov_w = if acc.novel { 1.0 } else { 0.3 };
        let age_h = (now - acc.last).num_minutes() as f64 / 60.0;
        let rec_w = (1.0 - age_h / lookback_hours).clamp(0.0, 1.0);
        let foc_w = match opts.focus_time {
            None => 0.5,
            Some(ref f) => {
                let focus = DateTime::parse_from_rfc3339(f)
                    .map(|d| d.with_timezone(&Utc))
                    .unwrap_or(now);
                let dmin = (acc.last - focus).num_minutes().abs() as f64;
                (-(dmin / 30.0).powi(2)).exp()
            }
        };

        let mut score = W_SEVERITY * sev_w
            + W_CATEGORY * cat_w
            + W_NOVELTY * nov_w
            + W_RECENCY * rec_w
            + W_FOCUS * foc_w;
        if acc.always_keep {
            score = score.max(0.90);
        }
        acc.score = (score * 10000.0).round() / 10000.0;
        kept.push(acc);
    }

    // --- THRESHOLD --------------------------------------------------------
    let before_threshold = kept.len();
    let mut above: Vec<Acc> = kept
        .into_iter()
        .filter(|a| a.score >= opts.score_threshold || a.always_keep)
        .collect();
    let dropped_by_threshold = before_threshold - above.len();

    // Sort: alwaysKeep first, then score desc, then count desc.
    above.sort_by(|a, b| {
        b.always_keep
            .cmp(&a.always_keep)
            .then(b.score.partial_cmp(&a.score).unwrap_or(std::cmp::Ordering::Equal))
            .then(b.count.cmp(&a.count))
    });

    // --- BUDGET -----------------------------------------------------------
    let mut findings: Vec<Finding> = Vec::new();
    let mut notable: Vec<Breadcrumb> = Vec::new();
    let mut dropped_by_budget = 0usize;
    let mut dropped_budget_cat: HashMap<String, usize> = HashMap::new();
    let mut tokens_used = 0usize;

    for acc in above.into_iter() {
        let rep: String = if acc.rep_message.chars().count() > 600 {
            let truncated: String = acc.rep_message.chars().take(600).collect();
            format!("{truncated} ...")
        } else {
            acc.rep_message.clone()
        };

        let finding = Finding {
            rank: findings.len() + 1,
            signature: acc.signature.clone(),
            category: acc.category.clone(),
            severity: acc.severity.clone(),
            provider: acc.provider.clone(),
            channel: acc.channel.clone(),
            event_id: acc.event_id,
            count: acc.count,
            first_utc: acc.first.to_rfc3339(),
            last_utc: acc.last.to_rfc3339(),
            score: acc.score,
            novel_vs_baseline: acc.novel,
            representative_message: rep,
            key_fields: acc.key_fields.clone(),
        };

        let cost = serde_json::to_string(&finding)
            .map(|s| estimate_tokens(&s))
            .unwrap_or(64);

        let over_budget = tokens_used + cost > opts.token_budget && !acc.always_keep;
        let over_count = findings.len() >= opts.max_findings && !acc.always_keep;

        if over_budget || over_count {
            dropped_by_budget += 1;
            *dropped_budget_cat.entry(acc.category.clone()).or_insert(0) += 1;
            if notable.len() < 10 {
                notable.push(Breadcrumb {
                    category: acc.category.clone(),
                    severity: acc.severity.clone(),
                    provider: acc.provider.clone(),
                    event_id: acc.event_id,
                    count: acc.count,
                    score: acc.score,
                });
            }
            continue;
        }

        tokens_used += cost;
        findings.push(finding);
    }

    Bundle {
        schema_version: "1.0".to_string(),
        generated_utc: now.to_rfc3339(),
        summary: Summary {
            events_considered: considered,
            distinct_signatures: distinct,
            findings_returned: findings.len(),
            dropped_by_baseline,
            dropped_by_threshold,
            dropped_by_budget,
            token_budget: opts.token_budget,
            est_tokens_used: tokens_used,
            baseline_used,
        },
        findings,
        notable_trimmed: notable,
        dropped_by_baseline_category: dropped_baseline_cat,
        dropped_by_budget_category: dropped_budget_cat,
    }
}

// ----------------------------------------------------------------------------
// Tests
// ----------------------------------------------------------------------------
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn masking_collapses_volatile_tokens() {
        let a = template("Service Foo failed with code 0x80070005 pid 1234 at C:\\Win\\x.dll");
        let b = template("Service Foo failed with code 0xC0000001 pid 9876 at C:\\Other\\y.dll");
        assert_eq!(a, b, "volatile tokens should normalize to one template");
    }

    #[test]
    fn identical_signatures_fold() {
        let mk = |ts: &str, pid: &str| RawEvent {
            ts: ts.to_string(),
            provider: "SvcCtl".into(),
            channel: "System".into(),
            id: 7034,
            level: "Error".into(),
            level_value: 2,
            machine: "PC".into(),
            category: "service".into(),
            always_keep: false,
            message: format!("Service crashed pid {pid}"),
            data: HashMap::new(),
        };
        let events = vec![
            mk("2026-06-27T10:00:00Z", "11"),
            mk("2026-06-27T10:05:00Z", "22"),
            mk("2026-06-27T10:09:00Z", "33"),
        ];
        let bundle = optimize(events, None, &Options::default());
        assert_eq!(bundle.summary.distinct_signatures, 1);
        assert_eq!(bundle.findings[0].count, 3);
    }

    #[test]
    fn baseline_subtracts_known_noise() {
        let noisy = RawEvent {
            ts: "2026-06-27T10:00:00Z".into(),
            provider: "Foo".into(),
            channel: "Application".into(),
            id: 1,
            level: "Information".into(),
            level_value: 4,
            machine: "PC".into(),
            category: "application".into(),
            always_keep: false,
            message: "Routine heartbeat 1".into(),
            data: HashMap::new(),
        };
        let base = baseline_signatures(&[noisy.clone()]);
        let bundle = optimize(vec![noisy], Some(base), &Options::default());
        assert_eq!(bundle.summary.dropped_by_baseline, 1);
        assert_eq!(bundle.findings.len(), 0);
    }

    #[test]
    fn always_keep_survives_baseline() {
        let critical = RawEvent {
            ts: "2026-06-27T10:00:00Z".into(),
            provider: "CriticalSvc".into(),
            channel: "System".into(),
            id: 1001,
            level: "Critical".into(),
            level_value: 1,
            machine: "PC".into(),
            category: "service".into(),
            always_keep: true,
            message: "Service terminated unexpectedly".into(),
            data: HashMap::new(),
        };
        let base = baseline_signatures(&[critical.clone()]);
        let bundle = optimize(vec![critical], Some(base), &Options::default());
        assert_eq!(bundle.summary.dropped_by_baseline, 0);
        assert_eq!(bundle.summary.findings_returned, 1);
    }

    #[test]
    fn empty_input_produces_empty_findings() {
        let bundle = optimize(vec![], None, &Options::default());
        assert_eq!(bundle.summary.events_considered, 0);
        assert_eq!(bundle.summary.findings_returned, 0);
    }

    #[test]
    fn score_threshold_filters_low_score() {
        let mut opts = Options::default();
        opts.score_threshold = 0.95; // Very high threshold
        let evt = RawEvent {
            ts: "2026-06-27T10:00:00Z".into(),
            provider: "Test".into(),
            channel: "Application".into(),
            id: 100,
            level: "Verbose".into(),
            level_value: 5,
            machine: "PC".into(),
            category: "context".into(),
            always_keep: false,
            message: "Not important".into(),
            data: HashMap::new(),
        };
        let bundle = optimize(vec![evt], None, &opts);
        assert_eq!(bundle.summary.findings_returned, 0);
        assert_eq!(bundle.summary.dropped_by_threshold, 1);
    }

    #[test]
    fn parse_bad_ndjson_lines_skipped() {
        let ndjson = "{\"ts\":\"2026-06-27T10:00:00Z\",\"provider\":\"X\",\"channel\":\"Y\",\"id\":1,\"level\":\"Error\",\"levelValue\":2,\"machine\":\"PC\",\"category\":\"disk\",\"alwaysKeep\":false,\"message\":\"test\",\"data\":{}}\nnot-json\n{\"ts\":\"2026-06-27T10:01:00Z\",\"provider\":\"X\",\"channel\":\"Y\",\"id\":2,\"level\":\"Error\",\"levelValue\":2,\"machine\":\"PC\",\"category\":\"disk\",\"alwaysKeep\":false,\"message\":\"test2\",\"data\":{}}";
        let events = parse_ndjson(ndjson);
        assert_eq!(events.len(), 2);
    }

    #[test]
    fn token_budget_respected() {
        let mut opts = Options::default();
        opts.token_budget = 1; // Extremely small budget
        let events: Vec<RawEvent> = (0..5)
            .map(|i| RawEvent {
                ts: "2026-06-27T10:00:00Z".into(),
                provider: "Test".into(),
                channel: "System".into(),
                id: i,
                level: "Error".into(),
                level_value: 2,
                machine: "PC".into(),
                category: "disk".into(),
                always_keep: false,
                message: format!("Disk error event {i}"),
                data: HashMap::new(),
            })
            .collect();
        let bundle = optimize(events, None, &opts);
        assert!(bundle.summary.est_tokens_used <= 1 || bundle.summary.dropped_by_budget > 0);
        assert!(bundle.summary.distinct_signatures == 5);
    }

    #[test]
    fn category_weights_are_deterministic() {
        assert!(category_weight("bugcheck") > category_weight("disk"));
        assert!(category_weight("disk") > category_weight("network"));
        assert!(category_weight("context") == 0.10);
    }

    #[test]
    fn severity_weights_are_deterministic() {
        assert!(severity_weight("Critical") > severity_weight("Error"));
        assert!(severity_weight("Error") > severity_weight("Warning"));
        assert!(severity_weight("Verbose") == 0.05);
    }

    #[test]
    fn template_with_guid_path_hex_masks_all() {
        let msg = "The application C:\\Users\\test\\app.exe with GUID {a1b2c3d4-e5f6-7890-abcd-ef1234567890} failed with error 0x80004005 at offset 0x00007FF.";
        let t = template(msg);
        assert!(t.contains("<GUID>"));
        assert!(t.contains("<PATH>"));
        assert!(t.contains("<HEX>"));
        assert!(!t.contains("0x80004005"));
        assert!(!t.contains("a1b2c3d4"));
    }
}