// src/components/common/ScreenCaptureOverlay.tsx
//
// Native Screen Capture & Annotation Canvas Overlay.
// Captures monitors via xcap backend and opens an interactive drawing overlay.

import { useCallback, useEffect, useRef, useState } from "react";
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

export function ScreenCaptureOverlay() {
  const ss = useSs();
  const toast = useToast();

  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [screens, setScreens] = useState<string[]>([]);
  const [selectedScreenIndex, setSelectedScreenIndex] = useState(0);

  // Drawing States
  const [tool, setTool] = useState<"pen" | "arrow" | "rect" | "text">("pen");
  const [color, setColor] = useState("#f44336"); // default Red
  const [brushWidth, setBrushWidth] = useState(4);
  const [shapes, setShapes] = useState<Shape[]>([]);
  const [undoStack, setUndoStack] = useState<Shape[][]>([]);

  // Text inputs
  const [textInput, setTextInput] = useState<Point | null>(null);
  const [textVal, setTextInputVal] = useState("");

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgImageRef = useRef<HTMLImageElement | null>(null);
  const isDrawingRef = useRef(false);
  const currentShapeRef = useRef<Shape | null>(null);
  const shapesRef = useRef<Shape[]>([]);

  // Keep shapesRef synced with shapes state
  shapesRef.current = shapes;

  // Colors available
  const COLORS = [
    { name: "Red", hex: "#f44336" },
    { name: "Orange", hex: "#ff9800" },
    { name: "Yellow", hex: "#ffeb3b" },
    { name: "Green", hex: "#4caf50" },
    { name: "Blue", hex: "#2196f3" },
    { name: "Purple", hex: "#a371f7" },
    { name: "White", hex: "#ffffff" },
  ];

  // Map color to transparent filled version for highlights
  const getSemiTransparentColor = (hex: string) => {
    if (hex === "#f44336") return "rgba(244, 67, 54, 0.25)";
    if (hex === "#ff9800") return "rgba(255, 152, 0, 0.25)";
    if (hex === "#ffeb3b") return "rgba(255, 235, 59, 0.35)";
    if (hex === "#4caf50") return "rgba(76, 175, 80, 0.25)";
    if (hex === "#2196f3") return "rgba(33, 150, 243, 0.25)";
    if (hex === "#a371f7") return "rgba(163, 113, 247, 0.25)";
    return "rgba(255, 255, 255, 0.25)";
  };

  // Trigger Native Screen Capture
  const triggerCapture = async () => {
    setLoading(true);
    try {
      const captured = await captureAllScreens();
      if (captured.length === 0) {
        throw new Error("No screens detected by capture card");
      }
      setScreens(captured);
      setSelectedScreenIndex(0);
      setShapes([]);
      setUndoStack([]);
      setVisible(true);
      toast.info(`Captured ${captured.length} monitor(s) successfully!`);
    } catch (e) {
      console.error(e);
      toast.error(`Screen capture failed: ${String(e)}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const handleCaptureScreen = () => {
      triggerCapture();
    };
    document.addEventListener("ss:capture-screen", handleCaptureScreen);
    return () => {
      document.removeEventListener("ss:capture-screen", handleCaptureScreen);
    };
  }, []);

  // Redraw canvas whenever shapes list or selected screen changes
  useEffect(() => {
    if (!visible || screens.length === 0 || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const img = new Image();
    img.src = screens[selectedScreenIndex];
    img.onload = () => {
      canvas.width = img.width;
      canvas.height = img.height;
      bgImageRef.current = img;
      drawAll(ctx, canvas, img, shapes);
    };
  }, [visible, screens, selectedScreenIndex, shapes]);

  // Core Drawing Function
  const drawAll = (
    ctx: CanvasRenderingContext2D,
    canvas: HTMLCanvasElement,
    img: HTMLImageElement,
    currentShapes: Shape[]
  ) => {
    // 1. Clear & Draw Background
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0);

    // 2. Draw Shapes
    for (const shape of currentShapes) {
      drawShape(ctx, shape);
    }
  };

  const drawShape = (ctx: CanvasRenderingContext2D, shape: Shape) => {
    ctx.strokeStyle = shape.color;
    ctx.fillStyle = shape.color;
    if (shape.type === "pen" || shape.type === "arrow" || shape.type === "rect") {
      ctx.lineWidth = shape.width;
    }
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (shape.type === "pen") {
      if (shape.points.length < 2) return;
      ctx.beginPath();
      ctx.moveTo(shape.points[0].x, shape.points[0].y);
      for (let i = 1; i < shape.points.length; i++) {
        ctx.lineTo(shape.points[i].x, shape.points[i].y);
      }
      ctx.stroke();
    } else if (shape.type === "arrow") {
      ctx.beginPath();
      ctx.moveTo(shape.start.x, shape.start.y);
      ctx.lineTo(shape.end.x, shape.end.y);
      ctx.stroke();

      // Arrow head calculation
      const angle = Math.atan2(shape.end.y - shape.start.y, shape.end.x - shape.start.x);
      const headLen = Math.max(12, shape.width * 3.5);
      ctx.beginPath();
      ctx.moveTo(shape.end.x, shape.end.y);
      ctx.lineTo(
        shape.end.x - headLen * Math.cos(angle - Math.PI / 6),
        shape.end.y - headLen * Math.sin(angle - Math.PI / 6)
      );
      ctx.lineTo(
        shape.end.x - headLen * Math.cos(angle + Math.PI / 6),
        shape.end.y - headLen * Math.sin(angle + Math.PI / 6)
      );
      ctx.closePath();
      ctx.fill();
    } else if (shape.type === "rect") {
      ctx.fillStyle = getSemiTransparentColor(shape.color);
      ctx.beginPath();
      ctx.rect(
        shape.start.x,
        shape.start.y,
        shape.end.x - shape.start.x,
        shape.end.y - shape.start.y
      );
      ctx.stroke();
      ctx.fill();
    } else if (shape.type === "text") {
      ctx.fillStyle = shape.color;
      ctx.font = `bold ${shape.fontSize}px 'IBM Plex Sans', sans-serif`;
      ctx.fillText(shape.text, shape.pos.x, shape.pos.y);
    }
  };

  // Convert client cursor coordinate to high-res canvas coordinate
  const getCanvasCoords = (e: React.MouseEvent<HTMLCanvasElement>): Point => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  // Mouse Handlers — use useCallback to avoid stale closures on tool/color/brushWidth
  const handleMouseDown = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (tool === "text") {
      const coords = getCanvasCoords(e);
      setTextInput(coords);
      setTextInputVal("");
      return;
    }

    isDrawingRef.current = true;
    const coords = getCanvasCoords(e);

    if (tool === "pen") {
      currentShapeRef.current = {
        type: "pen",
        points: [coords],
        color,
        width: brushWidth,
      };
    } else if (tool === "arrow" || tool === "rect") {
      currentShapeRef.current = {
        type: tool,
        start: coords,
        end: coords,
        color,
        width: brushWidth,
      };
    }
  }, [tool, color, brushWidth]);

  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !currentShapeRef.current || !canvasRef.current) return;

    const ctx = canvasRef.current.getContext("2d");
    const img = bgImageRef.current;
    if (!ctx || !img) return;

    const coords = getCanvasCoords(e);

    if (currentShapeRef.current.type === "pen") {
      currentShapeRef.current.points.push(coords);
    } else if (currentShapeRef.current.type === "arrow" || currentShapeRef.current.type === "rect") {
      currentShapeRef.current.end = coords;
    }

    // Live render using shapesRef (avoids stale closure on shapes state)
    drawAll(ctx, canvasRef.current, img, [...shapesRef.current, currentShapeRef.current]);
  }, []); // No deps needed — everything accessed via refs

  const handleMouseUp = useCallback(() => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;

    if (currentShapeRef.current) {
      setUndoStack((prev) => [...prev, shapesRef.current]);
      setShapes((prev) => [...prev, currentShapeRef.current as Shape]);
      currentShapeRef.current = null;
    }
  }, []); // No deps — shapes read from shapesRef

  // Text Form Submission
  const handleAddText = () => {
    if (!textInput || !textVal.trim()) {
      setTextInput(null);
      return;
    }

    const textShape: Shape = {
      type: "text",
      pos: textInput,
      text: textVal,
      color,
      fontSize: brushWidth * 4 + 12, // scaled size
    };

    setUndoStack((prev) => [...prev, shapes]);
    setShapes((prev) => [...prev, textShape]);
    setTextInput(null);
    setTextInputVal("");
  };

  // Action Operations
  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setShapes(previous);
    setUndoStack((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    setUndoStack((prev) => [...prev, shapes]);
    setShapes([]);
  };

  const handleSaveDisk = async () => {
    if (!canvasRef.current) return;
    const dataUrl = canvasRef.current.toDataURL("image/png");
    try {
      const savedPath = await saveScreenshot(dataUrl);
      toast.success(`Annotated screenshot saved: ${savedPath}`);
      setVisible(false);
    } catch (e) {
      toast.error(`Save failed: ${String(e)}`);
    }
  };

  const handleAttachTicket = () => {
    if (!canvasRef.current) return;
    const dataUrl = canvasRef.current.toDataURL("image/png");

    // Copy to clipboard
    canvasRef.current.toBlob((blob) => {
      if (blob) {
        navigator.clipboard
          .write([new ClipboardItem({ "image/png": blob })])
          .then(() => toast.success("Screenshot copied to clipboard!"))
          .catch(() => {});
      }
    }, "image/png");

    // Dispatch custom event to tell TicketEditor/Integrations to auto-attach this screenshot dataUrl
    document.dispatchEvent(
      new CustomEvent("ss:attach-screenshot", { detail: dataUrl })
    );

    toast.info("Attached screenshot to Tickets draft! Opening Tickets panel...");
    setVisible(false);

    // Dispatch navigate event to open Tickets page
    document.dispatchEvent(new CustomEvent("ss:navigate", { detail: "/integrations/tickets" }));
  };

  if (!visible) {
    if (loading) {
      return (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            width: "100vw",
            height: "100vh",
            background: "rgba(0,0,0,0.55)",
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: ss.accentBlue,
            fontFamily: ss.fontUI,
            gap: 12,
          }}
        >
          <div
            style={{
              width: 18,
              height: 18,
              border: `2.5px solid ${ss.border}`,
              borderTopColor: ss.accentBlue,
              borderRadius: "50%",
              animation: "ss-spin 0.8s linear infinite",
            }}
          />
          <span style={{ fontWeight: 500, fontSize: 13 }}>Natively capturing display buffers...</span>
        </div>
      );
    }
    return null;
  }

  return (
    <div
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        width: "100vw",
        height: "100vh",
        background: "rgba(10, 15, 20, 0.85)",
        backdropFilter: "blur(20px)",
        WebkitBackdropFilter: "blur(20px)",
        zIndex: 9999,
        display: "flex",
        flexDirection: "column",
        fontFamily: ss.fontUI,
        overflow: "hidden",
      }}
    >
      {/* Visual Workspace Bar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "10px 18px",
          background: "rgba(22, 27, 34, 0.7)",
          borderBottom: "1px solid rgba(255,255,255,0.06)",
        }}
      >
        {/* Left: Monitor Selector & Brand */}
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <span style={{ fontWeight: 600, color: ss.textPrimary, fontSize: 13 }}>
            🖼️ Screen Annotator
          </span>
          {screens.length > 1 && (
            <div style={{ display: "flex", gap: 4 }}>
              {screens.map((_, idx) => (
                <button
                  key={idx}
                  onClick={() => setSelectedScreenIndex(idx)}
                  style={{
                    padding: "3px 10px",
                    borderRadius: 4,
                    fontSize: 11,
                    background: selectedScreenIndex === idx ? ss.accentBlueBg : ss.bgRaised,
                    border: `1px solid ${selectedScreenIndex === idx ? ss.accentBlueBorder : ss.border}`,
                    color: selectedScreenIndex === idx ? ss.accentBlue : ss.textSecondary,
                    cursor: "pointer",
                  }}
                >
                  Screen {idx + 1}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Center: Interactive Toolbar */}
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          {/* Tool select */}
          <div style={{ display: "flex", background: ss.bgRaised, padding: 2, borderRadius: 6, border: `1px solid ${ss.border}` }}>
            {(["pen", "arrow", "rect", "text"] as const).map((t) => (
              <button
                key={t}
                onClick={() => setTool(t)}
                title={`Use ${t} tool`}
                style={{
                  padding: "4px 10px",
                  borderRadius: 4,
                  fontSize: 11,
                  background: tool === t ? "rgba(255,255,255,0.06)" : "transparent",
                  border: "none",
                  color: tool === t ? ss.accentBlue : ss.textMuted,
                  cursor: "pointer",
                  fontWeight: tool === t ? 600 : "normal",
                  textTransform: "capitalize",
                }}
              >
                {t}
              </button>
            ))}
          </div>

          {/* Color select */}
          <div style={{ display: "flex", gap: 5 }}>
            {COLORS.map((c) => (
              <button
                key={c.hex}
                onClick={() => setColor(c.hex)}
                title={c.name}
                style={{
                  width: 18,
                  height: 18,
                  borderRadius: "50%",
                  background: c.hex,
                  border: color === c.hex ? "2px solid #58a6ff" : "1px solid rgba(0,0,0,0.3)",
                  cursor: "pointer",
                  padding: 0,
                  transform: color === c.hex ? "scale(1.15)" : "scale(1)",
                  transition: "transform 0.15s ease",
                }}
              />
            ))}
          </div>

          {/* Line Size select */}
          <div style={{ display: "flex", background: ss.bgRaised, padding: 2, borderRadius: 6, border: `1px solid ${ss.border}` }}>
            {([2, 4, 8] as const).map((size) => (
              <button
                key={size}
                onClick={() => setBrushWidth(size)}
                title={`Brush size ${size}px`}
                style={{
                  padding: "3px 8px",
                  borderRadius: 4,
                  fontSize: 10,
                  background: brushWidth === size ? "rgba(255,255,255,0.06)" : "transparent",
                  border: "none",
                  color: brushWidth === size ? ss.accentBlue : ss.textMuted,
                  cursor: "pointer",
                }}
              >
                {size}px
              </button>
            ))}
          </div>
        </div>

        {/* Right: Actions */}
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <button
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            style={{
              padding: "4px 10px",
              borderRadius: 6,
              fontSize: 11,
              background: ss.bgRaised,
              border: `1px solid ${ss.border}`,
              color: undoStack.length === 0 ? ss.textMuted : ss.textSecondary,
              cursor: undoStack.length === 0 ? "default" : "pointer",
            }}
            title="Undo stroke (Ctrl+Z)"
          >
            Undo
          </button>
          <button
            onClick={handleClear}
            disabled={shapes.length === 0}
            style={{
              padding: "4px 10px",
              borderRadius: 6,
              fontSize: 11,
              background: ss.bgRaised,
              border: `1px solid ${ss.border}`,
              color: shapes.length === 0 ? ss.textMuted : ss.textSecondary,
              cursor: shapes.length === 0 ? "default" : "pointer",
            }}
            title="Clear all annotations"
          >
            Clear
          </button>
          <button
            onClick={handleSaveDisk}
            style={{
              padding: "4px 12px",
              borderRadius: 6,
              fontSize: 11,
              background: ss.bgRaised,
              border: `1px solid ${ss.border}`,
              color: ss.textPrimary,
              cursor: "pointer",
              fontWeight: 500,
            }}
          >
            💾 Save to Disk
          </button>
          <button
            onClick={handleAttachTicket}
            style={{
              padding: "4px 12px",
              borderRadius: 6,
              fontSize: 11,
              background: ss.accentBlueBg,
              border: `1px solid ${ss.accentBlueBorder}`,
              color: ss.accentBlue,
              cursor: "pointer",
              fontWeight: 600,
            }}
          >
            🧩 Attach & Escalate
          </button>
          <button
            onClick={() => setVisible(false)}
            style={{
              padding: "4px 12px",
              borderRadius: 6,
              fontSize: 11,
              background: ss.badgeErrBg,
              border: `1px solid ${ss.badgeErr}`,
              color: ss.badgeErr,
              cursor: "pointer",
              fontWeight: 500,
            }}
          >
            Close
          </button>
        </div>
      </div>

      {/* Main Canvas Work View */}
      <div
        style={{
          flex: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
          position: "relative",
          overflow: "hidden",
        }}
      >
        <div style={{ position: "relative", maxWidth: "100%", maxHeight: "100%" }}>
          <canvas
            ref={canvasRef}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            style={{
              maxWidth: "92vw",
              maxHeight: "82vh",
              borderRadius: 8,
              boxShadow: "0 8px 32px rgba(0,0,0,0.5)",
              border: "1px solid rgba(255,255,255,0.08)",
              cursor: tool === "text" ? "text" : "crosshair",
              display: "block",
            }}
          />

          {/* Absolute typing input box overlay */}
          {textInput && (
            <div
              style={{
                position: "absolute",
                left: `${(textInput.x / (canvasRef.current?.width || 1)) * 100}%`,
                top: `${(textInput.y / (canvasRef.current?.height || 1)) * 100}%`,
                transform: "translate(-2px, -80%)",
                zIndex: 10,
                display: "flex",
                gap: 4,
              }}
            >
              <input
                autoFocus
                type="text"
                value={textVal}
                onChange={(e) => setTextInputVal(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleAddText();
                  if (e.key === "Escape") setTextInput(null);
                }}
                style={{
                  background: ss.bgRaised,
                  border: `1px solid ${ss.accentBlue}`,
                  color,
                  fontFamily: ss.fontUI,
                  fontSize: 13,
                  fontWeight: 600,
                  outline: "none",
                  padding: "4px 8px",
                  borderRadius: 4,
                  boxShadow: "0 2px 10px rgba(0,0,0,0.4)",
                  width: 180,
                }}
                placeholder="Type label... [Enter]"
              />
              <button
                onClick={handleAddText}
                style={{
                  padding: "2px 8px",
                  fontSize: 11,
                  background: ss.accentBlue,
                  border: "none",
                  borderRadius: 4,
                  color: "#000",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                Add
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
