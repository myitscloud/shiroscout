import { useState, useRef, useEffect } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { saveConfig, saveApiKey } from "@/lib/tauri-commands";
import { ss } from "@/features/shell/theme";

function Card({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
	return (
		<div
			style={{
				background: ss.bgSurface,
				border: `1px solid ${ss.border}`,
				borderRadius: 8,
				padding: 16,
				...style,
			}}
		>
			{children}
		</div>
	);
}

function CardTitle({ children, color }: { children: React.ReactNode; color?: string }) {
	return (
		<div
			style={{
				fontSize: 11,
				fontWeight: 600,
				color: color ?? ss.textSecondary,
				marginBottom: 14,
				textTransform: "uppercase",
				letterSpacing: ".06em",
				display: "flex",
				alignItems: "center",
				gap: 6,
				paddingBottom: 10,
				borderBottom: `1px solid ${ss.border}`,
			}}
		>
			{children}
		</div>
	);
}

function SettingRow({
	label,
	description,
	children,
}: { label: string; description?: string; children: React.ReactNode }) {
	return (
		<div
			style={{
				display: "flex",
				alignItems: "center",
				justifyContent: "space-between",
				padding: "10px 0",
				borderBottom: `1px solid ${ss.borderSubtle}`,
				gap: 16,
			}}
		>
			<div style={{ flex: 1 }}>
				<div style={{ fontSize: 12, color: ss.textPrimary, marginBottom: description ? 2 : 0 }}>
					{label}
				</div>
				{description && <div style={{ fontSize: 11, color: ss.textMuted }}>{description}</div>}
			</div>
			{children}
		</div>
	);
}

function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
	return (
		<button
			type="button"
			onClick={() => onChange(!value)}
			style={{
				width: 40,
				height: 22,
				borderRadius: 11,
				background: value ? ss.ledGreen : ss.bgActive,
				border: "none",
				cursor: "pointer",
				position: "relative",
				transition: "background .2s",
				flexShrink: 0,
			}}
		>
			<div
				style={{
					position: "absolute",
					top: 3,
					left: value ? 21 : 3,
					width: 16,
					height: 16,
					borderRadius: "50%",
					background: "white",
					transition: "left .2s",
					boxShadow: "0 1px 3px rgba(0,0,0,.3)",
				}}
			/>
		</button>
	);
}

function Select({
	value,
	options,
	onChange,
}: { value: string; options: string[]; onChange: (v: string) => void }) {
	return (
		<select
			value={value}
			onChange={(e) => onChange(e.target.value)}
			style={{
				background: ss.bgRaised,
				border: `1px solid ${ss.border}`,
				borderRadius: 6,
				padding: "5px 10px",
				color: ss.textPrimary,
				fontSize: 11,
				fontFamily: ss.fontUI,
				cursor: "pointer",
				outline: "none",
			}}
		>
			{options.map((o) => (
				<option key={o} value={o}>
					{o}
				</option>
			))}
		</select>
	);
}

function TextInput({
	value,
	onChange,
	placeholder,
	type = "text",
	wide,
}: {
	value: string;
	onChange: (v: string) => void;
	placeholder?: string;
	type?: string;
	wide?: boolean;
}) {
	return (
		<input
			type={type}
			value={value}
			onChange={(e) => onChange(e.target.value)}
			placeholder={placeholder}
			style={{
				background: ss.bgRaised,
				border: `1px solid ${ss.border}`,
				borderRadius: 6,
				padding: "5px 10px",
				color: ss.textPrimary,
				fontSize: 11,
				fontFamily: type === "password" || !wide ? ss.fontMono : ss.fontUI,
				outline: "none",
				width: wide ? 260 : 160,
			}}
		/>
	);
}

function NumberInput({
	value,
	onChange,
	min,
	max,
}: {
	value: number;
	onChange: (v: number) => void;
	min?: number;
	max?: number;
}) {
	return (
		<input
			type="number"
			value={value}
			min={min}
			max={max}
			onChange={(e) => onChange(Number(e.target.value))}
			style={{
				background: ss.bgRaised,
				border: `1px solid ${ss.border}`,
				borderRadius: 6,
				padding: "5px 10px",
				color: ss.textPrimary,
				fontSize: 11,
				fontFamily: ss.fontMono,
				outline: "none",
				width: 80,
			}}
		/>
	);
}

function SaveBtn({ onClick, saved, saving }: { onClick: () => void; saved: boolean; saving?: boolean }) {
	return (
		<button
			type="button"
			onClick={onClick}
			disabled={saving}
			style={{
				display: "flex",
				alignItems: "center",
				gap: 5,
				padding: "7px 16px",
				borderRadius: 6,
				marginTop: 14,
				background: saved ? ss.badgeOkBg : ss.accentBlueBg,
				border: `1px solid ${saved ? "rgba(63,185,80,.35)" : ss.accentBlueBorder}`,
				color: saved ? ss.badgeOk : ss.accentBlue,
				fontSize: 11,
				cursor: saving ? "wait" : "pointer",
				fontFamily: ss.fontUI,
				transition: "all .2s",
			}}
		>
			{saved ? (
				<>
					<svg
						width="11"
						height="11"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						strokeWidth="2.5"
					>
						<title>Saved</title>
						<polyline points="20 6 9 17 4 12" />
					</svg>
					Saved!
				</>
			) : saving ? (
				"Saving…"
			) : (
				"Save Settings"
			)}
		</button>
	);
}

// ─── Helper: manage a per-section save timer ──────────────────
function useSaveTimer(setterFn: (v: boolean) => void) {
	const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	useEffect(
		() => () => {
			if (timerRef.current) {
				clearTimeout(timerRef.current);
			}
		},
		[],
	);

	function flashSaved() {
		setterFn(true);
		if (timerRef.current) {
			clearTimeout(timerRef.current);
		}
		timerRef.current = setTimeout(() => setterFn(false), 2500);
	}

	return flashSaved;
}

export default function Settings() {
	const { addLog } = useEnvironment();

	// AI Settings
	const [aiProvider, setAiProvider] = useState("Anthropic Claude");
	const [aiModel, setAiModel] = useState("claude-sonnet-4-5-20251022");
	const [aiApiKey, setAiApiKey] = useState("sk-ant-••••••••••••4a2f");
	const [autoAnalyze, setAutoAnalyze] = useState(true);
	const [aiSaved, setAiSaved] = useState(false);
	const [aiSaving, setAiSaving] = useState(false);
	const flashAiSaved = useSaveTimer(setAiSaved);

	// Detection Settings
	const [autoDetect, setAutoDetect] = useState(true);
	const [recheckOnChange, setRecheckOnChange] = useState(true);
	const [pingInterval, setPingInterval] = useState(30);
	const [latencyThreshold, setLatencyThreshold] = useState(100);
	const [detSaved, setDetSaved] = useState(false);
	const [detSaving, setDetSaving] = useState(false);
	const flashDetSaved = useSaveTimer(setDetSaved);

	// Display Settings
	const [textPrimary, setTextPrimary] = useState("#e5e5e6");
	const [textSecondary, setTextSecondary] = useState("#cacaca");
	const [textMuted, setTextMuted] = useState("#888888");
	const [dispSaved, setDispSaved] = useState(false);
	const [dispSaving, setDispSaving] = useState(false);
	const flashDispSaved = useSaveTimer(setDispSaved);

	// Integrations
	const [smtpServer, setSmtpServer] = useState("smtp.corp.local");
	const [smtpFrom, setSmtpFrom] = useState("helpdesk@corp.local");
	const [snowInstance, setSnowInstance] = useState("corp.service-now.com");
	const [intSaved, setIntSaved] = useState(false);
	const [intSaving, setIntSaving] = useState(false);
	const flashIntSaved = useSaveTimer(setIntSaved);

	async function saveAiSection() {
		setAiSaving(true);
		try {
			await saveConfig({ aiProvider, aiModel, autoAnalyze });
			if (aiApiKey && !aiApiKey.includes("•")) {
				await saveApiKey("ai-provider", aiApiKey);
			}
			flashAiSaved();
			addLog("log-ok", "[SETTINGS] AI settings saved");
		} catch (err) {
			addLog("log-err", `[ERR] Save AI settings: ${String(err)}`);
		} finally {
			setAiSaving(false);
		}
	}

	async function saveDetSection() {
		setDetSaving(true);
		try {
			await saveConfig({ autoDetect, recheckOnChange, pingInterval, latencyThreshold });
			flashDetSaved();
			addLog("log-ok", "[SETTINGS] Detection settings saved");
		} catch (err) {
			addLog("log-err", `[ERR] Save detection settings: ${String(err)}`);
		} finally {
			setDetSaving(false);
		}
	}

	async function saveDispSection() {
		setDispSaving(true);
		try {
			await saveConfig({ textPrimary, textSecondary, textMuted });
			flashDispSaved();
			addLog("log-ok", "[SETTINGS] Display settings saved");
		} catch (err) {
			addLog("log-err", `[ERR] Save display settings: ${String(err)}`);
		} finally {
			setDispSaving(false);
		}
	}

	async function saveIntSection() {
		setIntSaving(true);
		try {
			await saveConfig({ smtpServer, smtpFrom, snowInstance });
			flashIntSaved();
			addLog("log-ok", "[SETTINGS] Integration settings saved");
		} catch (err) {
			addLog("log-err", `[ERR] Save integration settings: ${String(err)}`);
		} finally {
			setIntSaving(false);
		}
	}

	return (
		<div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>
			{/* Header */}
			<div style={{ marginBottom: 14 }}>
				<div
					style={{
						display: "flex",
						alignItems: "center",
						gap: 8,
						fontSize: 15,
						fontWeight: 600,
					}}
				>
					<svg
						width="18"
						height="18"
						viewBox="0 0 24 24"
						fill="none"
						stroke={ss.accentBlue}
						strokeWidth="2"
					>
						<title>Settings</title>
						<circle cx="12" cy="12" r="3" />
						<path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83-2.83l.06-.06A1.65 1.65 0 004.68 15a1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 012.83-2.83l.06.06A1.65 1.65 0 009 4.68a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06A1.65 1.65 0 0019.4 9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" />
					</svg>
					Settings
				</div>
				<div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
					Configure AI provider, detection behavior, display, and integrations
				</div>
			</div>

			<div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
				{/* AI / LLM Provider */}
				<Card>
					<CardTitle color={ss.badgePurple}>
						<svg
							width="12"
							height="12"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							strokeWidth="2"
						>
							<title>AI</title>
							<path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
						</svg>
						AI / LLM Provider
					</CardTitle>

					<SettingRow label="Provider" description="LLM provider for AI diagnostics">
						<Select
							value={aiProvider}
							options={["Anthropic Claude", "OpenAI", "Local (Ollama)", "Azure OpenAI"]}
							onChange={setAiProvider}
						/>
					</SettingRow>
					<SettingRow label="Model" description="Model to use for log analysis">
						<Select
							value={aiModel}
							options={[
								"claude-sonnet-4-5-20251022",
								"claude-opus-4-5",
								"claude-haiku-4-5",
								"gpt-4o",
								"gpt-4-turbo",
							]}
							onChange={setAiModel}
						/>
					</SettingRow>
					<SettingRow label="API Key" description="Your provider API key">
						<TextInput
							value={aiApiKey}
							onChange={setAiApiKey}
							type="password"
							placeholder="sk-ant-…"
						/>
					</SettingRow>
					<SettingRow
						label="Auto-analyze on connect"
						description="Run AI scan when connecting to a PC"
					>
						<Toggle value={autoAnalyze} onChange={setAutoAnalyze} />
					</SettingRow>

					<SaveBtn onClick={saveAiSection} saved={aiSaved} saving={aiSaving} />
				</Card>

				{/* Detection Settings */}
				<Card>
					<CardTitle color={ss.accentBlue}>
						<svg
							width="12"
							height="12"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							strokeWidth="2"
						>
							<title>Detection</title>
							<circle cx="12" cy="12" r="3" />
							<path d="M12 1v4M12 19v4M4.22 4.22l2.83 2.83M16.95 16.95l2.83 2.83M1 12h4M19 12h4M4.22 19.78l2.83-2.83M16.95 7.05l2.83-2.83" />
						</svg>
						Detection Settings
					</CardTitle>

					<SettingRow
						label="Auto-detect on launch"
						description="Run environment detection when app starts"
					>
						<Toggle value={autoDetect} onChange={setAutoDetect} />
					</SettingRow>
					<SettingRow
						label="Re-check on PC name change"
						description="Auto re-detect when a new PC name is entered"
					>
						<Toggle value={recheckOnChange} onChange={setRecheckOnChange} />
					</SettingRow>
					<SettingRow
						label="Heartbeat ping interval (sec)"
						description="How often to check if the PC is online"
					>
						<NumberInput
							value={pingInterval}
							onChange={setPingInterval}
							min={10}
							max={300}
						/>
					</SettingRow>
					<SettingRow
						label="Yellow LED latency threshold (ms)"
						description="Ping above this value turns LED yellow"
					>
						<NumberInput
							value={latencyThreshold}
							onChange={setLatencyThreshold}
							min={10}
							max={1000}
						/>
					</SettingRow>

					<SaveBtn onClick={saveDetSection} saved={detSaved} saving={detSaving} />
				</Card>

				{/* Display / Theme */}
				<Card>
					<CardTitle color={ss.ledYellow}>
						<svg
							width="12"
							height="12"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							strokeWidth="2"
						>
							<title>Display</title>
							<circle cx="12" cy="12" r="5" />
							<path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" />
						</svg>
						Display / Theme
					</CardTitle>

					<SettingRow label="Primary text color" description="Main content text color">
						<div style={{ display: "flex", alignItems: "center", gap: 8 }}>
							<div
								style={{
									width: 20,
									height: 20,
									borderRadius: 4,
									background: textPrimary,
									border: `1px solid ${ss.border}`,
									flexShrink: 0,
								}}
							/>
							<TextInput
								value={textPrimary}
								onChange={setTextPrimary}
								placeholder="#e5e5e6"
							/>
						</div>
					</SettingRow>
					<SettingRow label="Secondary text color" description="Labels and metadata">
						<div style={{ display: "flex", alignItems: "center", gap: 8 }}>
							<div
								style={{
									width: 20,
									height: 20,
									borderRadius: 4,
									background: textSecondary,
									border: `1px solid ${ss.border}`,
									flexShrink: 0,
								}}
							/>
							<TextInput
								value={textSecondary}
								onChange={setTextSecondary}
								placeholder="#cacaca"
							/>
						</div>
					</SettingRow>
					<SettingRow label="Muted text color" description="Timestamps and hints">
						<div style={{ display: "flex", alignItems: "center", gap: 8 }}>
							<div
								style={{
									width: 20,
									height: 20,
									borderRadius: 4,
									background: textMuted,
									border: `1px solid ${ss.border}`,
									flexShrink: 0,
								}}
							/>
							<TextInput value={textMuted} onChange={setTextMuted} placeholder="#888888" />
						</div>
					</SettingRow>

					<div
						style={{
							marginTop: 10,
							padding: "8px 10px",
							background: ss.bgRaised,
							borderRadius: 6,
							fontSize: 11,
							color: ss.textMuted,
						}}
					>
						Color changes take effect after updating{" "}
						<span style={{ fontFamily: ss.fontMono, color: ss.accentBlue }}>
							src/features/shell/theme.ts
						</span>
					</div>

					<SaveBtn onClick={saveDispSection} saved={dispSaved} saving={dispSaving} />
				</Card>

				{/* Integrations */}
				<Card>
					<CardTitle color={ss.badgeOk}>
						<svg
							width="12"
							height="12"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							strokeWidth="2"
						>
							<title>Integrations</title>
							<circle cx="18" cy="18" r="3" />
							<circle cx="6" cy="6" r="3" />
							<path d="M13 6h3a2 2 0 012 2v7" />
							<line x1="6" y1="9" x2="6" y2="21" />
						</svg>
						Integrations
					</CardTitle>

					<SettingRow label="SMTP Server" description="Server for sending email reports">
						<TextInput
							value={smtpServer}
							onChange={setSmtpServer}
							placeholder="smtp.corp.local"
							wide
						/>
					</SettingRow>
					<SettingRow label="From Address" description="Sender email address">
						<TextInput
							value={smtpFrom}
							onChange={setSmtpFrom}
							placeholder="helpdesk@corp.local"
							wide
						/>
					</SettingRow>
					<SettingRow label="ServiceNow Instance" description="Your ServiceNow instance URL">
						<TextInput
							value={snowInstance}
							onChange={setSnowInstance}
							placeholder="corp.service-now.com"
							wide
						/>
					</SettingRow>

					<div style={{ marginTop: 10 }}>
						<div style={{ fontSize: 11, color: ss.textMuted, marginBottom: 8 }}>
							Additional integrations (Jira, Zendesk, Slack/Teams) can be configured on the
							Integrations page.
						</div>
						<SaveBtn onClick={saveIntSection} saved={intSaved} saving={intSaving} />
					</div>
				</Card>
			</div>

			{/* App info footer */}
			<div
				style={{
					marginTop: 14,
					padding: "10px 14px",
					background: ss.bgSurface,
					border: `1px solid ${ss.border}`,
					borderRadius: 8,
					display: "flex",
					alignItems: "center",
					justifyContent: "space-between",
				}}
			>
				<div style={{ display: "flex", alignItems: "center", gap: 8 }}>
					<svg
						width="16"
						height="16"
						viewBox="0 0 24 24"
						fill="none"
						stroke={ss.accentBlue}
						strokeWidth="2"
						strokeLinecap="round"
						strokeLinejoin="round"
					>
						<title>ShiroScout</title>
						<rect x="2" y="3" width="20" height="14" rx="2" />
						<path d="M8 21h8M12 17v4" />
						<path d="M9 8l2 2-2 2M13 10h3" />
					</svg>
					<span style={{ fontSize: 12, fontWeight: 600, color: ss.textPrimary }}>ShiroScout</span>
					<span style={{ fontSize: 11, color: ss.textMuted }}>PC Desktop Support Tool</span>
				</div>
				<div style={{ display: "flex", gap: 20 }}>
					{[
						{ label: "Version", value: "0.1.0-dev" },
						{ label: "Framework", value: "Tauri + React + Vite" },
						{ label: "Repo", value: "github.com/myitscloud/shiroscout" },
					].map(({ label, value }) => (
						<div key={label} style={{ textAlign: "right" }}>
							<div
								style={{
									fontSize: 9,
									color: ss.textMuted,
									textTransform: "uppercase",
									letterSpacing: ".06em",
								}}
							>
								{label}
							</div>
							<div style={{ fontFamily: ss.fontMono, fontSize: 10, color: ss.textSecondary }}>
								{value}
							</div>
						</div>
					))}
				</div>
			</div>
		</div>
	);
}
