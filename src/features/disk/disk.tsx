import { useState, useCallback, useEffect } from "react";
import { useEnvironment } from "@/features/environment/use-environment";
import { runPs } from "@/lib/tauri-commands";
import { ss } from "@/features/shell/theme";

// ─── Types ────────────────────────────────────────────────────
type ToolStatus = "idle" | "running" | "done" | "error";

interface DriveInfo {
	letter: string;
	label: string;
	type: "SSD" | "HDD" | "USB" | "Network";
	totalGB: number;
	usedGB: number;
	filesystem: string;
	health: "Healthy" | "Warning" | "Critical";
}

interface SmartData {
	temperature: number | null;
	wear: number | null;
	readErrorsTotal: number | null;
	writeErrorsTotal: number | null;
	startStopCycleCount: number | null;
	powerOnHours: number | null;
	readLatencyMax: number | null;
	writeLatencyMax: number | null;
}

// ─── Mock drive data (replaced on mount) ──────────────────────
const DRIVES: DriveInfo[] = [
	{ letter: "C:", label: "Windows", type: "SSD", totalGB: 500, usedGB: 407, filesystem: "NTFS", health: "Warning" },
	{ letter: "D:", label: "Data", type: "HDD", totalGB: 1000, usedGB: 220, filesystem: "NTFS", health: "Healthy" },
];

// ─── SMART PS command ─────────────────────────────────────────
const SMART_PS_CMD =
	"Get-Disk | Select-Object -First 1 | Get-StorageReliabilityCounter | " +
	"Select-Object Temperature,Wear,ReadErrorsTotal,WriteErrorsTotal,StartStopCycleCount," +
	"PowerOnHours,ReadLatencyMax,WriteLatencyMax | ConvertTo-Json -Compress";

// ─── Shared components ────────────────────────────────────────
function Card({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
	return (
		<div
			style={{
				background: ss.bgSurface,
				border: `1px solid ${ss.border}`,
				borderRadius: 8,
				padding: 14,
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
				marginBottom: 10,
				textTransform: "uppercase",
				letterSpacing: ".06em",
				display: "flex",
				alignItems: "center",
				gap: 6,
			}}
		>
			{children}
		</div>
	);
}

// ─── Drive usage card ─────────────────────────────────────────
function DriveCard({ drive }: { drive: DriveInfo }) {
	const pct = Math.round((drive.usedGB / drive.totalGB) * 100);
	const freeGB = drive.totalGB - drive.usedGB;
	const barColor = pct > 90 ? ss.ledRed : pct > 75 ? ss.ledYellow : ss.ledGreen;
	const typeColor =
		drive.type === "SSD" ? ss.accentBlue : drive.type === "HDD" ? ss.badgePurple : ss.textMuted;

	const healthBadge = {
		Healthy: { bg: ss.badgeOkBg, color: ss.badgeOk },
		Warning: { bg: ss.badgeWarnBg, color: ss.badgeWarn },
		Critical: { bg: ss.badgeErrBg, color: ss.badgeErr },
	}[drive.health];

	return (
		<Card>
			{/* Drive header */}
			<div
				style={{
					display: "flex",
					alignItems: "center",
					justifyContent: "space-between",
					marginBottom: 10,
				}}
			>
				<div style={{ display: "flex", alignItems: "center", gap: 8 }}>
					<svg
						width="20"
						height="20"
						viewBox="0 0 24 24"
						fill="none"
						stroke={typeColor}
						strokeWidth="2"
					>
						<title>Drive</title>
						<ellipse cx="12" cy="5" rx="9" ry="3" />
						<path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" />
						<path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
					</svg>
					<div>
						<div
							style={{
								fontSize: 14,
								fontWeight: 600,
								color: ss.textPrimary,
								fontFamily: ss.fontMono,
							}}
						>
							{drive.letter}
						</div>
						<div style={{ fontSize: 10, color: ss.textMuted }}>
							{drive.label} — {drive.type} — {drive.filesystem}
						</div>
					</div>
				</div>
				<span
					style={{
						fontSize: 10,
						padding: "2px 8px",
						borderRadius: 10,
						fontWeight: 600,
						fontFamily: ss.fontMono,
						background: healthBadge.bg,
						color: healthBadge.color,
					}}
				>
					{drive.health}
				</span>
			</div>

			{/* Usage bar */}
			<div style={{ marginBottom: 8 }}>
				<div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
					<span style={{ fontSize: 10, color: ss.textMuted }}>
						{drive.usedGB} GB used of {drive.totalGB} GB
					</span>
					<span
						style={{ fontFamily: ss.fontMono, fontSize: 12, fontWeight: 600, color: barColor }}
					>
						{pct}%
					</span>
				</div>
				<div
					style={{ height: 8, background: ss.bgActive, borderRadius: 4, overflow: "hidden" }}
				>
					<div
						style={{
							height: "100%",
							width: `${pct}%`,
							background: barColor,
							borderRadius: 4,
							transition: "width .3s",
						}}
					/>
				</div>
				<div style={{ display: "flex", justifyContent: "flex-end", marginTop: 3 }}>
					<span style={{ fontSize: 10, color: ss.textMuted }}>{freeGB} GB free</span>
				</div>
			</div>
		</Card>
	);
}

// ─── Tool button ──────────────────────────────────────────────
function ToolBtn({
	label,
	cmd,
	status,
	onRun,
	variant = "default",
}: {
	label: string;
	cmd: string;
	status: ToolStatus;
	onRun: (label: string, cmd: string) => void;
	variant?: "default" | "success" | "warning" | "danger";
}) {
	const [hov, setHov] = useState(false);
	const isRunning = status === "running";
	const isDone = status === "done";

	const hoverMap = {
		default: { bg: ss.bgActive, color: ss.textPrimary, border: "#444c56" },
		success: { bg: ss.badgeOkBg, color: ss.badgeOk, border: "rgba(63,185,80,.35)" },
		warning: { bg: ss.badgeWarnBg, color: ss.badgeWarn, border: "rgba(210,153,34,.35)" },
		danger: { bg: ss.badgeErrBg, color: ss.badgeErr, border: "rgba(248,81,73,.35)" },
	};
	const hc = hoverMap[variant];

	return (
		<button
			type="button"
			disabled={isRunning}
			onClick={() => !isRunning && onRun(label, cmd)}
			onMouseEnter={() => setHov(true)}
			onMouseLeave={() => setHov(false)}
			style={{
				display: "flex",
				alignItems: "center",
				gap: 7,
				width: "100%",
				padding: "7px 9px",
				marginBottom: 5,
				background: isRunning ? ss.bgActive : isDone ? ss.badgeOkBg : hov ? hc.bg : ss.bgRaised,
				border: `1px solid ${isRunning ? ss.accentBlueBorder : isDone ? "rgba(63,185,80,.35)" : hov ? hc.border : ss.border}`,
				borderRadius: 6,
				fontSize: 11,
				cursor: isRunning ? "wait" : "pointer",
				color: isRunning
					? ss.accentBlue
					: isDone
						? ss.badgeOk
						: hov
							? hc.color
							: ss.textSecondary,
				transition: "all .12s",
				fontFamily: ss.fontUI,
			}}
		>
			{isRunning ? (
				<svg
					width="11"
					height="11"
					viewBox="0 0 24 24"
					fill="none"
					stroke={ss.accentBlue}
					strokeWidth="2.5"
					style={{ animation: "ss-spin .8s linear infinite", flexShrink: 0 }}
				>
					<title>Loading</title>
					<path d="M21 12a9 9 0 01-9 9M3 12a9 9 0 019-9" />
					<polyline points="21 3 21 9 15 9" />
				</svg>
			) : isDone ? (
				<svg
					width="11"
					height="11"
					viewBox="0 0 24 24"
					fill="none"
					stroke={ss.badgeOk}
					strokeWidth="2.5"
					style={{ flexShrink: 0 }}
				>
					<title>Done</title>
					<polyline points="20 6 9 17 4 12" />
				</svg>
			) : (
				<svg
					width="11"
					height="11"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					strokeWidth="2"
					style={{ flexShrink: 0 }}
				>
					<title>Run</title>
					<polygon points="5 3 19 12 5 21 5 3" />
				</svg>
			)}
			{label}
		</button>
	);
}

// ─── SMART attribute display row ──────────────────────────────
function SmartRow({
	label,
	value,
	status,
}: {
	label: string;
	value: string;
	status: "OK" | "Warning" | "—";
}) {
	return (
		<tr>
			<td
				style={{
					padding: "5px 8px",
					borderBottom: `1px solid ${ss.borderSubtle}`,
					fontSize: 11,
					color: ss.textSecondary,
				}}
			>
				{label}
			</td>
			<td
				style={{
					padding: "5px 8px",
					borderBottom: `1px solid ${ss.borderSubtle}`,
					fontFamily: ss.fontMono,
					fontSize: 11,
					color: ss.textPrimary,
				}}
			>
				{value}
			</td>
			<td style={{ padding: "5px 8px", borderBottom: `1px solid ${ss.borderSubtle}` }}>
				{status !== "—" && (
					<span
						style={{
							fontSize: 9,
							padding: "2px 6px",
							borderRadius: 10,
							fontWeight: 600,
							fontFamily: ss.fontMono,
							background: status === "OK" ? ss.badgeOkBg : ss.badgeWarnBg,
							color: status === "OK" ? ss.badgeOk : ss.badgeWarn,
						}}
					>
						{status}
					</span>
				)}
			</td>
		</tr>
	);
}

// ─── Main Disk page ───────────────────────────────────────────
export default function Disk() {
	const { addLog } = useEnvironment();
	const [tools, setTools] = useState<Record<string, ToolStatus>>({});
	const [drives, setDrives] = useState<DriveInfo[]>(DRIVES);
	const [smartData, setSmartData] = useState<SmartData | null>(null);
	const [smartLoading, setSmartLoading] = useState(false);

	useEffect(() => {
		async function load() {
			try {
				const ps =
					"Get-PSDrive -PSProvider FileSystem | Where-Object {$_.Root -match '^[A-Z]:\\\\'} | " +
					"Select-Object Name,Used,Free," +
					"@{n='Label';e={(Get-Volume -DriveLetter $_.Name -ErrorAction SilentlyContinue).FileSystemLabel}}," +
					"@{n='Type';e={(Get-PhysicalDisk -ErrorAction SilentlyContinue | Where-Object {$_.DeviceId -eq (Get-Disk -ErrorAction SilentlyContinue | Select-Object -First 1).Number}).MediaType}} | ConvertTo-Json -Compress";
				const r = await runPs(ps, undefined, 20);
				if (!r.success || !r.stdout) {
					return;
				}
				const raw = JSON.parse(r.stdout.trim());
				const arr: Array<{
					Name: string;
					Used: number;
					Free: number;
					Label: string | null;
					Type: string | null;
				}> = Array.isArray(raw) ? raw : [raw];
				const loaded: DriveInfo[] = arr.map((d) => {
					const totalGB = Math.round((d.Used + d.Free) / 1024 ** 3);
					const usedGB = Math.round(d.Used / 1024 ** 3);
					const pct = totalGB ? Math.round((usedGB / totalGB) * 100) : 0;
					return {
						letter: `${d.Name}:`,
						label: d.Label || d.Name,
						type: (d.Type === "SSD" ? "SSD" : d.Type === "HDD" ? "HDD" : "SSD") as DriveInfo["type"],
						totalGB,
						usedGB,
						filesystem: "NTFS",
						health: pct > 90 ? "Warning" : "Healthy",
					};
				});
				setDrives(loaded);
			} catch {
				/* keep mock */
			}
		}
		load();
	}, []);

	const setStatus = useCallback((name: string, status: ToolStatus) => {
		setTools((prev) => ({ ...prev, [name]: status }));
	}, []);

	const runTool = useCallback(
		async (label: string, cmd: string) => {
			setStatus(label, "running");
			addLog("log-info", `[DISK] ${label}: ${cmd.substring(0, 55)}…`);
			try {
				const result = await runPs(cmd, undefined, 120);
				if (!result.success) {
					throw new Error(result.stderr?.split("\n")[0] || "Command failed");
				}
				setStatus(label, "done");
				addLog("log-ok", `[OK] ${label} completed (${result.duration_ms}ms)`);
				setTimeout(() => setStatus(label, "idle"), 5000);
			} catch (err) {
				setStatus(label, "error");
				addLog(
					"log-err",
					`[ERR] ${label}: ${err instanceof Error ? err.message : String(err)}`,
				);
				setTimeout(() => setStatus(label, "idle"), 6000);
			}
		},
		[addLog, setStatus],
	);

	const runSmartCheck = useCallback(async () => {
		setSmartLoading(true);
		setStatus("SMART Status Check", "running");
		addLog("log-info", "[DISK] SMART Status Check running…");
		try {
			const result = await runPs(SMART_PS_CMD, undefined, 30);
			if (!result.success) {
				throw new Error(result.stderr?.split("\n")[0] || "SMART query failed");
			}
			if (result.stdout) {
				const raw = JSON.parse(result.stdout.trim()) as {
					Temperature?: number | null;
					Wear?: number | null;
					ReadErrorsTotal?: number | null;
					WriteErrorsTotal?: number | null;
					StartStopCycleCount?: number | null;
					PowerOnHours?: number | null;
					ReadLatencyMax?: number | null;
					WriteLatencyMax?: number | null;
				};
				setSmartData({
					temperature: raw.Temperature ?? null,
					wear: raw.Wear ?? null,
					readErrorsTotal: raw.ReadErrorsTotal ?? null,
					writeErrorsTotal: raw.WriteErrorsTotal ?? null,
					startStopCycleCount: raw.StartStopCycleCount ?? null,
					powerOnHours: raw.PowerOnHours ?? null,
					readLatencyMax: raw.ReadLatencyMax ?? null,
					writeLatencyMax: raw.WriteLatencyMax ?? null,
				});
			}
			setStatus("SMART Status Check", "done");
			addLog("log-ok", `[OK] SMART check completed (${result.duration_ms}ms)`);
			setTimeout(() => setStatus("SMART Status Check", "idle"), 5000);
		} catch (err) {
			setStatus("SMART Status Check", "error");
			addLog(
				"log-err",
				`[ERR] SMART check: ${err instanceof Error ? err.message : String(err)}`,
			);
			setTimeout(() => setStatus("SMART Status Check", "idle"), 6000);
		} finally {
			setSmartLoading(false);
		}
	}, [addLog, setStatus]);

	// Determine if there's a SMART problem
	const hasPendingSectors =
		smartData !== null &&
		((smartData.readErrorsTotal !== null && smartData.readErrorsTotal > 0) ||
			(smartData.writeErrorsTotal !== null && smartData.writeErrorsTotal > 0));

	function fmt(val: number | null, suffix = ""): string {
		if (val === null) {
			return "—";
		}
		return `${val}${suffix}`;
	}

	return (
		<div style={{ fontFamily: ss.fontUI, color: ss.textPrimary }}>
			<style>{"@keyframes ss-spin { to { transform: rotate(360deg) } }"}</style>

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
						<title>Disk</title>
						<ellipse cx="12" cy="5" rx="9" ry="3" />
						<path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" />
						<path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
					</svg>
					Disk Management
				</div>
				<div style={{ fontSize: 12, color: ss.textMuted, marginTop: 1 }}>
					Drive health, usage, SMART status, and disk repair tools
				</div>
			</div>

			{/* Drive cards */}
			<div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 14 }}>
				{drives.map((d) => (
					<DriveCard key={d.letter} drive={d} />
				))}
			</div>

			{/* Tools + SMART */}
			<div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
				{/* Disk tools */}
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
							<title>Tools</title>
							<path d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z" />
						</svg>
						Disk Tools
					</CardTitle>
					<ToolBtn
						label="Disk Cleanup (C:)"
						cmd="cleanmgr /d C: /sageset:65535; cleanmgr /d C: /sagerun:65535"
						status={tools["Disk Cleanup (C:)"] ?? "idle"}
						onRun={runTool}
						variant="success"
					/>
					<ToolBtn
						label="CHKDSK C: /f"
						cmd="echo Y | chkdsk C: /f"
						status={tools["CHKDSK C: /f"] ?? "idle"}
						onRun={runTool}
						variant="warning"
					/>
					<ToolBtn
						label="CHKDSK C: /f /r"
						cmd="echo Y | chkdsk C: /f /r /x"
						status={tools["CHKDSK C: /f /r"] ?? "idle"}
						onRun={runTool}
						variant="warning"
					/>
					<ToolBtn
						label="Optimize / Defrag C:"
						cmd="Optimize-Volume -DriveLetter C -Verbose"
						status={tools["Optimize / Defrag C:"] ?? "idle"}
						onRun={runTool}
					/>
					<ToolBtn
						label="SMART Status Check"
						cmd={SMART_PS_CMD}
						status={tools["SMART Status Check"] ?? "idle"}
						onRun={() => runSmartCheck()}
						variant="default"
					/>
					<ToolBtn
						label="Physical Disk Info"
						cmd="Get-PhysicalDisk | Select FriendlyName,MediaType,Size,HealthStatus"
						status={tools["Physical Disk Info"] ?? "idle"}
						onRun={runTool}
					/>
					<ToolBtn
						label="Shadow Copy (VSS) List"
						cmd="vssadmin list shadows"
						status={tools["Shadow Copy (VSS) List"] ?? "idle"}
						onRun={runTool}
					/>
					<ToolBtn
						label="Clear WinSxS Cache"
						cmd="Dism.exe /online /Cleanup-Image /StartComponentCleanup /ResetBase"
						status={tools["Clear WinSxS Cache"] ?? "idle"}
						onRun={runTool}
						variant="warning"
					/>
				</Card>

				{/* SMART data */}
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
							<title>SMART</title>
							<polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
						</svg>
						SMART Attributes — C: (Harddisk0)
					</CardTitle>

					{/* Warning banner — only shown when SMART data indicates a problem */}
					{hasPendingSectors && (
						<div
							style={{
								display: "flex",
								alignItems: "center",
								gap: 8,
								padding: "7px 10px",
								marginBottom: 10,
								background: ss.badgeWarnBg,
								border: "1px solid rgba(210,153,34,.25)",
								borderRadius: 5,
								fontSize: 11,
								color: ss.badgeWarn,
							}}
						>
							<svg
								width="12"
								height="12"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								strokeWidth="2"
							>
								<title>Warning</title>
								<path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
								<line x1="12" y1="9" x2="12" y2="13" />
								<line x1="12" y1="17" x2="12.01" y2="17" />
							</svg>
							Read/write errors detected — consider backup and replacement
						</div>
					)}

					{/* Loading state hint */}
					{!smartLoading && smartData === null && (
						<div
							style={{
								padding: "8px 10px",
								marginBottom: 10,
								background: ss.bgRaised,
								border: `1px solid ${ss.borderSubtle}`,
								borderRadius: 5,
								fontSize: 11,
								color: ss.textMuted,
							}}
						>
							Click "SMART Status Check" to load live disk health data
						</div>
					)}

					<table style={{ width: "100%", borderCollapse: "collapse" }}>
						<thead>
							<tr>
								{["Attribute", "Value", "Status"].map((h) => (
									<th
										key={h}
										style={{
											padding: "5px 8px",
											textAlign: "left",
											fontSize: 9,
											fontWeight: 600,
											color: ss.textMuted,
											textTransform: "uppercase",
											letterSpacing: ".06em",
											borderBottom: `1px solid ${ss.border}`,
											background: ss.bgRaised,
										}}
									>
										{h}
									</th>
								))}
							</tr>
						</thead>
						<tbody>
							<SmartRow
								label="Temperature (°C)"
								value={fmt(smartData?.temperature ?? null)}
								status={
									smartData === null
										? "—"
										: (smartData.temperature ?? 0) > 55
											? "Warning"
											: "OK"
								}
							/>
							<SmartRow
								label="Wear Level (%)"
								value={fmt(smartData?.wear ?? null)}
								status={
									smartData === null
										? "—"
										: (smartData.wear ?? 0) > 80
											? "Warning"
											: "OK"
								}
							/>
							<SmartRow
								label="Read Errors Total"
								value={fmt(smartData?.readErrorsTotal ?? null)}
								status={
									smartData === null
										? "—"
										: (smartData.readErrorsTotal ?? 0) > 0
											? "Warning"
											: "OK"
								}
							/>
							<SmartRow
								label="Write Errors Total"
								value={fmt(smartData?.writeErrorsTotal ?? null)}
								status={
									smartData === null
										? "—"
										: (smartData.writeErrorsTotal ?? 0) > 0
											? "Warning"
											: "OK"
								}
							/>
							<SmartRow
								label="Power On Hours"
								value={fmt(smartData?.powerOnHours ?? null, " h")}
								status={smartData === null ? "—" : "OK"}
							/>
							<SmartRow
								label="Start/Stop Cycles"
								value={fmt(smartData?.startStopCycleCount ?? null)}
								status={smartData === null ? "—" : "OK"}
							/>
							<SmartRow
								label="Read Latency Max (ms)"
								value={fmt(smartData?.readLatencyMax ?? null)}
								status={smartData === null ? "—" : "OK"}
							/>
							<SmartRow
								label="Write Latency Max (ms)"
								value={fmt(smartData?.writeLatencyMax ?? null)}
								status={smartData === null ? "—" : "OK"}
							/>
						</tbody>
					</table>

					<div
						style={{
							marginTop: 10,
							padding: "6px 10px",
							background: "#090c10",
							border: "1px solid #1f2937",
							borderRadius: 5,
							fontFamily: ss.fontMono,
							fontSize: 9.5,
						}}
					>
						<span style={{ color: ss.accentBlue }}>PS&gt; </span>
						<span style={{ color: ss.badgeOk }}>
							Get-Disk | Select-Object -First 1 | Get-StorageReliabilityCounter | Select-Object *
						</span>
					</div>
				</Card>
			</div>
		</div>
	);
}
