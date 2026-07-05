// src/components/common/ScreenCaptureOverlay.tsx
//
// Native Screen Capture & Annotation Canvas Overlay.
// Captures monitors via xcap backend and opens an interactive drawing overlay.

import { useEffect, useRef, useState } from "react";
import { useSs } from "@/features/shell/theme";
import { captureAllScreens, saveScreenshot } from "@/lib/tauri-commands";
import { useToast } from "@/components/notifications/useToast";

interface Point {
  x: number;
  y: number;
}

type Shape =
  | { type: "pen"; points: Point[]; color: string; width: number }
  | { type: "arrow"; start: Point; end: Point; color: string; width: number }
  | { type: "rect"; start: Point; end: Point; color: string; width: number }
  | { type: "text"; pos: Point; text: string; color: string; fontSize: number };

// ── helpers (no state, no hooks) ─────────────────────────────
const SEMI: Record<string, string> = {
  "#f44336": "rgba(244, 67, 54, 0.25)",
  "#ff9800": "rgba(255, 152, 0, 0.25)",
  "#ffeb3b": "rgba(255, 235, 59, 0.35)",
  "#4caf50": "rgba(76, 175, 80, 0.25)",
  "#2196f3": "rgba(33, 150, 243, 0.25)",
  "#a371f7": "rgba(163, 113, 247, 0.25)",
};

function semi(hex: string): string {
  return SEMI[hex] ?? "rgba(255, 255, 255, 0.25)";
}

const COLORS = [
  { name: "Red", hex: "#f44336" },
  { name: "Orange", hex: "#ff9800" },
  { name: "Yellow", hex: "#ffeb3b" },
  { name: "Green", hex: "#4caf50" },
  { name: "Blue", hex: "#2196f3" },
  { name: "Purple", hex: "#a371f7" },
  { name: "White", hex: "#ffffff" },
];

function drawShape(ctx: CanvasRenderingContext2D, shape: Shape) {
  ctx.save();
  ctx.strokeStyle = shape.color;
  ctx.fillStyle = shape.color;
  if (shape.type === "pen" || shape.type === "arrow" || shape.type === "rect") {
    ctx.lineWidth = shape.width;
  }
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (shape.type === "pen") {
    if (shape.points.length < 2) { ctx.restore(); return; }
    ctx.beginPath();
    ctx.moveTo(shape.points[0].x, shape.points[0].y);
    for (let i = 1; i < shape.points.length; i++) ctx.lineTo(shape.points[i].x, shape.points[i].y);
    ctx.stroke();
  } else if (shape.type === "arrow") {
    ctx.beginPath();
    ctx.moveTo(shape.start.x, shape.start.y);
    ctx.lineTo(shape.end.x, shape.end.y);
    ctx.stroke();
    const a = Math.atan2(shape.end.y - shape.start.y, shape.end.x - shape.start.x);
    const hl = Math.max(12, shape.width * 3.5);
    ctx.beginPath();
    ctx.moveTo(shape.end.x, shape.end.y);
    ctx.lineTo(shape.end.x - hl * Math.cos(a - Math.PI / 6), shape.end.y - hl * Math.sin(a - Math.PI / 6));
    ctx.lineTo(shape.end.x - hl * Math.cos(a + Math.PI / 6), shape.end.y - hl * Math.sin(a + Math.PI / 6));
    ctx.closePath();
    ctx.fill();
  } else if (shape.type === "rect") {
    ctx.fillStyle = semi(shape.color);
    ctx.beginPath();
    ctx.rect(shape.start.x, shape.start.y, shape.end.x - shape.start.x, shape.end.y - shape.start.y);
    ctx.stroke();
    ctx.fill();
  } else if (shape.type === "text") {
    ctx.font = "bold " + shape.fontSize + "px 'IBM Plex Sans', sans-serif";
    ctx.fillText(shape.text, shape.pos.x, shape.pos.y);
  }
  ctx.restore();
}

function redraw(ctx: CanvasRenderingContext2D, img: HTMLImageElement, shapes: Shape[]) {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.drawImage(img, 0, 0);
  for (const s of shapes) drawShape(ctx, s);
}

// ── Component ────────────────────────────────────────────────
export function ScreenCaptureOverlay() {
  const ss = useSs();
  const toast = useToast();

  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [screens, setScreens] = useState<string[]>([]);
  const [selectedScreenIndex, setSelectedScreenIndex] = useState(0);
  const [tool, setTool] = useState<"pen" | "arrow" | "rect" | "text">("pen");
  const [color, setColor] = useState("#f44336");
  const [brushWidth, setBrushWidth] = useState(4);
  const [textInput, setTextInput] = useState<Point | null>(null);
  const [textVal, setTextInputVal] = useState("");

  // ── Refs ──
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const bgRef = useRef<HTMLImageElement | null>(null);
  const drawingRef = useRef(false);
  const currentRef = useRef<Shape | null>(null);
  const shapesRef = useRef<Shape[]>([]);
  const undosRef = useRef<Shape[][]>([]);

  // ── Full redraw helper (also exposed so handlers can call it) ──
  const redrawAll = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    const img = bgRef.current;
    if (!ctx || !img || !canvas) return;
    redraw(ctx, img, shapesRef.current);
  };

  // ── Load image onto canvas when screens change ──
  useEffect(() => {
    if (!visible || screens.length === 0) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!ctx || !canvas) return;

    const img = new Image();
    img.src = screens[selectedScreenIndex];
    img.onload = () => {
      canvas.width = img.width;
      canvas.height = img.height;
      bgRef.current = img;
      redraw(ctx, img, shapesRef.current);
    };
  }, [visible, screens, selectedScreenIndex]);

  // ── Capture ──
  const triggerCapture = async () => {
    setLoading(true);
    try {
      const captured = await captureAllScreens();
      if (captured.length === 0) throw new Error("No screens detected");
      setScreens(captured);
      setSelectedScreenIndex(0);
      shapesRef.current = [];
      undosRef.current = [];
      currentRef.current = null;
      bgRef.current = null;
      setVisible(true);
      toast.info("Captured " + captured.length + " monitor(s)!");
    } catch (e) {
      toast.error("Screen capture failed: " + String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const h = () => triggerCapture();
    document.addEventListener("ss:capture-screen", h);
    return () => document.removeEventListener("ss:capture-screen", h);
  }, []);

  // ── Coordinates ──
  const coords = (e: React.MouseEvent<HTMLCanvasElement>): Point => {
    const c = canvasRef.current;
    if (!c) return { x: 0, y: 0 };
    const r = c.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (c.width / r.width), y: (e.clientY - r.top) * (c.height / r.height) };
  };

  // ── Mouse handlers ──
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (tool === "text") {
      setTextInput(coords(e));
      setTextInputVal("");
      return;
    }
    drawingRef.current = true;
    const p = coords(e);
    if (tool === "pen") {
      currentRef.current = { type: "pen", points: [p], color, width: brushWidth };
    } else {
      currentRef.current = { type: tool as "arrow" | "rect", start: p, end: p, color, width: brushWidth };
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !currentRef.current) return;
    const ctx = canvasRef.current?.getContext("2d");
    const img = bgRef.current;
    if (!ctx || !img) return;

    const p = coords(e);
    const cur = currentRef.current;
    if (cur.type === "pen") {
      cur.points.push(p);
    } else if (cur.type === "arrow" || cur.type === "rect") {
      cur.end = p;
    }

    // Live preview: background + committed shapes + in-progress shape
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.drawImage(img, 0, 0);
    for (const s of shapesRef.current) drawShape(ctx, s);
    drawShape(ctx, cur);
  };

  const handleMouseUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const cur = currentRef.current;
    if (!cur) return;

    undosRef.current.push([...shapesRef.current]);
    shapesRef.current = [...shapesRef.current, cur];
    currentRef.current = null;

    // Redraw immediately (synchronous)
    redrawAll();
  };

  // ── Text ──
  const handleAddText = () => {
    if (!textInput || !textVal.trim()) { setTextInput(null); return; }
    undosRef.current.push([...shapesRef.current]);
    shapesRef.current = [...shapesRef.current, {
      type: "text",
      pos: textInput,
      text: textVal,
      color,
      fontSize: brushWidth * 4 + 12,
    }];
    redrawAll();
    setTextInput(null);
    setTextInputVal("");
  };

  const handleUndo = () => {
    if (undosRef.current.length === 0) return;
    shapesRef.current = undosRef.current.pop()!;
    redrawAll();
  };

  const handleClear = () => {
    undosRef.current.push([...shapesRef.current]);
    shapesRef.current = [];
    redrawAll();
  };

  const handleSaveDisk = async () => {
    if (!canvasRef.current) return;
    try {
      const path = await saveScreenshot(canvasRef.current.toDataURL("image/png"));
      toast.success("Annotated screenshot saved: " + path);
      setVisible(false);
    } catch (e) {
      toast.error("Save failed: " + String(e));
    }
  };

  const handleAttachTicket = () => {
    if (!canvasRef.current) return;
    const dataUrl = canvasRef.current.toDataURL("image/png");
    canvasRef.current.toBlob((blob) => {
      if (blob) navigator.clipboard.write([new ClipboardItem({ "image/png": blob })])
        .then(() => toast.success("Screenshot copied to clipboard!"))
        .catch(() => {});
    }, "image/png");
    document.dispatchEvent(new CustomEvent("ss:attach-screenshot", { detail: dataUrl }));
    toast.info("Attached screenshot to Tickets draft!");
    setVisible(false);
    document.dispatchEvent(new CustomEvent("ss:navigate", { detail: "/integrations/tickets" }));
  };

  // ── Render ──
  if (!visible) {
    if (loading) {
      return (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.55)", zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center", color: ss.accentBlue, fontFamily: ss.fontUI, gap: 12 }}>
          <div style={{ width: 18, height: 18, border: "2.5px solid " + ss.border, borderTopColor: ss.accentBlue, borderRadius: "50%", animation: "ss-spin 0.8s linear infinite" }} />
          <span style={{ fontWeight: 500, fontSize: 13 }}>Natively capturing display buffers...</span>
        </div>
      );
    }
    return null;
  }

  const bt = (c: string) => "1px solid " + c;
  const u = { userSelect: "none" as const };

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(10, 15, 20, 0.85)", backdropFilter: "blur(20px)", WebkitBackdropFilter: "blur(20px)", zIndex: 9999, display: "flex", flexDirection: "column", fontFamily: ss.fontUI, overflow: "hidden", ...u }}>
      {/* Toolbar */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "10px 18px", background: "rgba(22, 27, 34, 0.7)", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <span style={{ fontWeight: 600, color: ss.textPrimary, fontSize: 13 }}>&#x1F5BC; Screen Annotator</span>
          {screens.length > 1 && (
            <div style={{ display: "flex", gap: 4 }}>
              {screens.map((_, idx) => (
                <button key={idx} onClick={() => setSelectedScreenIndex(idx)}
                  style={{ padding: "3px 10px", borderRadius: 4, fontSize: 11, background: selectedScreenIndex === idx ? ss.accentBlueBg : ss.bgRaised, border: bt(selectedScreenIndex === idx ? ss.accentBlueBorder : ss.border), color: selectedScreenIndex === idx ? ss.accentBlue : ss.textSecondary, cursor: "pointer" }}>
                  Screen {idx + 1}
                </button>
              ))}
            </div>
          )}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div style={{ display: "flex", background: ss.bgRaised, padding: 2, borderRadius: 6, border: bt(ss.border) }}>
            {(["pen", "arrow", "rect", "text"] as const).map((t) => (
              <button key={t} onClick={() => setTool(t)} title={"Use " + t + " tool"}
                style={{ padding: "4px 10px", borderRadius: 4, fontSize: 11, background: tool === t ? "rgba(255,255,255,0.06)" : "transparent", border: "none", color: tool === t ? ss.accentBlue : ss.textMuted, cursor: "pointer", fontWeight: tool === t ? 600 : "normal", textTransform: "capitalize" }}>
                {t}
              </button>
            ))}
          </div>

          <div style={{ display: "flex", gap: 5 }}>
            {COLORS.map((c) => (
              <button key={c.hex} onClick={() => setColor(c.hex)} title={c.name}
                style={{ width: 18, height: 18, borderRadius: "50%", background: c.hex, padding: 0, border: color === c.hex ? "2px solid #58a6ff" : "1px solid rgba(0,0,0,0.3)", cursor: "pointer", transform: color === c.hex ? "scale(1.15)" : "scale(1)", transition: "transform 0.15s ease" }} />
            ))}
          </div>

          <div style={{ display: "flex", background: ss.bgRaised, padding: 2, borderRadius: 6, border: bt(ss.border) }}>
            {([2, 4, 8] as const).map((s) => (
              <button key={s} onClick={() => setBrushWidth(s)} title={"Brush size " + s + "px"}
                style={{ padding: "3px 8px", borderRadius: 4, fontSize: 10, background: brushWidth === s ? "rgba(255,255,255,0.06)" : "transparent", border: "none", color: brushWidth === s ? ss.accentBlue : ss.textMuted, cursor: "pointer" }}>
                {s}px
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button onClick={handleUndo} disabled={undosRef.current.length === 0}
            style={{ padding: "4px 10px", borderRadius: 6, fontSize: 11, background: ss.bgRaised, border: bt(ss.border), color: undosRef.current.length === 0 ? ss.textMuted : ss.textSecondary, cursor: undosRef.current.length === 0 ? "default" : "pointer" }}>
            Undo
          </button>
          <button onClick={handleClear} disabled={shapesRef.current.length === 0}
            style={{ padding: "4px 10px", borderRadius: 6, fontSize: 11, background: ss.bgRaised, border: bt(ss.border), color: shapesRef.current.length === 0 ? ss.textMuted : ss.textSecondary, cursor: shapesRef.current.length === 0 ? "default" : "pointer" }}>
            Clear
          </button>
          <button onClick={handleSaveDisk}
            style={{ padding: "4px 12px", borderRadius: 6, fontSize: 11, background: ss.bgRaised, border: bt(ss.border), color: ss.textPrimary, cursor: "pointer", fontWeight: 500 }}>
            &#x1F4BE; Save to Disk
          </button>
          <button onClick={handleAttachTicket}
            style={{ padding: "4px 12px", borderRadius: 6, fontSize: 11, background: ss.accentBlueBg, border: bt(ss.accentBlueBorder), color: ss.accentBlue, cursor: "pointer", fontWeight: 600 }}>
            &#x1F9E9; Attach &amp; Escalate
          </button>
          <button onClick={() => setVisible(false)}
            style={{ padding: "4px 12px", borderRadius: 6, fontSize: 11, background: ss.badgeErrBg, border: bt(ss.badgeErr), color: ss.badgeErr, cursor: "pointer", fontWeight: 500 }}>
            Close
          </button>
        </div>
      </div>

      {/* Canvas */}
      <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: 24, position: "relative", overflow: "hidden" }}>
        <div style={{ position: "relative", maxWidth: "100%", maxHeight: "100%" }}>
          <canvas
            ref={canvasRef}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            style={{ maxWidth: "92vw", maxHeight: "82vh", borderRadius: 8, boxShadow: "0 8px 32px rgba(0,0,0,0.5)", border: "1px solid rgba(255,255,255,0.08)", cursor: tool === "text" ? "text" : "crosshair", display: "block" }}
          />
          {textInput && (
            <div style={{ position: "absolute", left: ((textInput.x / (canvasRef.current?.width || 1)) * 100) + "%", top: ((textInput.y / (canvasRef.current?.height || 1)) * 100) + "%", transform: "translate(-2px, -80%)", zIndex: 10, display: "flex", gap: 4 }}>
              <input autoFocus type="text" value={textVal}
                onChange={(e) => setTextInputVal(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") handleAddText(); if (e.key === "Escape") setTextInput(null); }}
                style={{ background: ss.bgRaised, border: "1px solid " + ss.accentBlue, color, fontFamily: ss.fontUI, fontSize: 13, fontWeight: 600, outline: "none", padding: "4px 8px", borderRadius: 4, boxShadow: "0 2px 10px rgba(0,0,0,0.4)", width: 180 }}
                placeholder="Type label... [Enter]"
              />
              <button onClick={handleAddText}
                style={{ padding: "2px 8px", fontSize: 11, background: ss.accentBlue, border: "none", borderRadius: 4, color: "#000", fontWeight: 600, cursor: "pointer" }}>
                Add
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
