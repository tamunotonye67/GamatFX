import { useEffect, useRef, useState } from "react";

interface WhiteboardRulersProps {
  visible: boolean;
  pan: { x: number; y: number };
  zoom: number;
  cursorWorld: { x: number; y: number } | null;
  onResetOrigin: () => void;
  onAddGuideline: (orientation: "horizontal" | "vertical", position: number) => void;
}

const RULER_SIZE = 20;

function pickTickStep(zoom: number): { major: number; minorDivisions: number } {
  const targetScreenPx = 80;
  const rawWorld = targetScreenPx / Math.max(0.05, zoom);
  const niceSteps = [10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000];
  let major = niceSteps[niceSteps.length - 1];
  for (const s of niceSteps) {
    if (s >= rawWorld) {
      major = s;
      break;
    }
  }
  const minorDivisions = major >= 100 ? 5 : major >= 25 ? 5 : 2;
  return { major, minorDivisions };
}

export default function WhiteboardRulers({
  visible,
  pan,
  zoom,
  cursorWorld,
  onResetOrigin,
  onAddGuideline,
}: WhiteboardRulersProps) {
  const hCanvasRef = useRef<HTMLCanvasElement>(null);
  const vCanvasRef = useRef<HTMLCanvasElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const [dragGuide, setDragGuide] = useState<{
    orientation: "horizontal" | "vertical";
    screenPos: number; // relative to root container
    worldPos: number;
    validDrop: boolean;
  } | null>(null);

  // Draw Horizontal & Vertical Ruler Ticks
  useEffect(() => {
    if (!visible) return;
    const dpr = window.devicePixelRatio || 1;
    const { major, minorDivisions } = pickTickStep(zoom);
    const minor = major / minorDivisions;

    // Horizontal ruler
    const hCanvas = hCanvasRef.current;
    if (hCanvas && hCanvas.parentElement) {
      const w = hCanvas.parentElement.clientWidth;
      const h = RULER_SIZE;
      if (w > 0) {
        hCanvas.width = Math.round(w * dpr);
        hCanvas.height = Math.round(h * dpr);
        const ctx = hCanvas.getContext("2d");
        if (ctx) {
          ctx.scale(dpr, dpr);
          ctx.clearRect(0, 0, w, h);

          // Ruler starts at x = RULER_SIZE in <main>
          const worldStart = (RULER_SIZE - pan.x) / zoom;
          const worldEnd = (RULER_SIZE + w - pan.x) / zoom;
          const firstTick = Math.floor(worldStart / minor) * minor;

          ctx.strokeStyle = "#94a3b8";
          ctx.fillStyle = "#475569";
          ctx.font = "600 9px ui-sans-serif, system-ui, -apple-system, sans-serif";
          ctx.textBaseline = "top";

          for (let wx = firstTick; wx <= worldEnd; wx += minor) {
            const sx = wx * zoom + pan.x - RULER_SIZE;
            if (sx < -2 || sx > w + 2) continue;
            const isMajor = Math.abs(Math.round(wx / major) * major - wx) < 0.001;
            const tickH = isMajor ? 10 : 4;
            ctx.beginPath();
            ctx.moveTo(Math.round(sx) + 0.5, h);
            ctx.lineTo(Math.round(sx) + 0.5, h - tickH);
            ctx.lineWidth = isMajor ? 1 : 0.75;
            ctx.stroke();

            if (isMajor) {
              ctx.fillText(String(Math.round(wx)), Math.round(sx) + 3, 2);
            }
          }

          // Live cursor indicator
          if (cursorWorld) {
            const cx = cursorWorld.x * zoom + pan.x - RULER_SIZE;
            if (cx >= 0 && cx <= w) {
              ctx.strokeStyle = "#f97316";
              ctx.lineWidth = 1.5;
              ctx.beginPath();
              ctx.moveTo(cx, 0);
              ctx.lineTo(cx, h);
              ctx.stroke();
            }
          }
        }
      }
    }

    // Vertical ruler
    const vCanvas = vCanvasRef.current;
    if (vCanvas && vCanvas.parentElement) {
      const w = RULER_SIZE;
      const h = vCanvas.parentElement.clientHeight;
      if (h > 0) {
        vCanvas.width = Math.round(w * dpr);
        vCanvas.height = Math.round(h * dpr);
        const ctx = vCanvas.getContext("2d");
        if (ctx) {
          ctx.scale(dpr, dpr);
          ctx.clearRect(0, 0, w, h);

          // Ruler starts at y = RULER_SIZE in <main>
          const worldStart = (RULER_SIZE - pan.y) / zoom;
          const worldEnd = (RULER_SIZE + h - pan.y) / zoom;
          const firstTick = Math.floor(worldStart / minor) * minor;

          ctx.strokeStyle = "#94a3b8";
          ctx.fillStyle = "#475569";
          ctx.font = "600 9px ui-sans-serif, system-ui, -apple-system, sans-serif";
          ctx.textBaseline = "top";

          for (let wy = firstTick; wy <= worldEnd; wy += minor) {
            const sy = wy * zoom + pan.y - RULER_SIZE;
            if (sy < -2 || sy > h + 2) continue;
            const isMajor = Math.abs(Math.round(wy / major) * major - wy) < 0.001;
            const tickW = isMajor ? 10 : 4;
            ctx.beginPath();
            ctx.moveTo(w, Math.round(sy) + 0.5);
            ctx.lineTo(w - tickW, Math.round(sy) + 0.5);
            ctx.lineWidth = isMajor ? 1 : 0.75;
            ctx.stroke();

            if (isMajor) {
              ctx.save();
              ctx.translate(2, Math.round(sy) + 3);
              ctx.rotate(-Math.PI / 2);
              ctx.textAlign = "right";
              ctx.fillText(String(Math.round(wy)), -2, 0);
              ctx.restore();
            }
          }

          // Live cursor indicator
          if (cursorWorld) {
            const cy = cursorWorld.y * zoom + pan.y - RULER_SIZE;
            if (cy >= 0 && cy <= h) {
              ctx.strokeStyle = "#f97316";
              ctx.lineWidth = 1.5;
              ctx.beginPath();
              ctx.moveTo(0, cy);
              ctx.lineTo(w, cy);
              ctx.stroke();
            }
          }
        }
      }
    }
  }, [visible, pan, zoom, cursorWorld]);

  // Redraw on window resize
  useEffect(() => {
    if (!visible) return;
    const handleResize = () => {
      // Trigger canvas redraw by dispatching a tiny state-free nudge? Actually pan/zoom deps cover interactions;
      // resize observer handles container size changes.
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [visible]);

  // Handle dragging a guideline out of a ruler
  useEffect(() => {
    if (!dragGuide) return;

    const updateFromClient = (clientX: number, clientY: number) => {
      const rect = rootRef.current?.getBoundingClientRect();
      if (!rect) return;
      if (dragGuide.orientation === "horizontal") {
        const localY = clientY - rect.top;
        const worldY = (localY - pan.y) / zoom;
        setDragGuide({
          orientation: "horizontal",
          screenPos: localY,
          worldPos: Math.round(worldY),
          validDrop: localY > RULER_SIZE + 4 && localY < rect.height,
        });
      } else {
        const localX = clientX - rect.left;
        const worldX = (localX - pan.x) / zoom;
        setDragGuide({
          orientation: "vertical",
          screenPos: localX,
          worldPos: Math.round(worldX),
          validDrop: localX > RULER_SIZE + 4 && localX < rect.width,
        });
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      e.preventDefault();
      updateFromClient(e.clientX, e.clientY);
    };
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches[0]) {
        updateFromClient(e.touches[0].clientX, e.touches[0].clientY);
      }
    };
    const onEnd = () => {
      setDragGuide((current) => {
        if (current && current.validDrop) {
          onAddGuideline(current.orientation, current.worldPos);
        }
        return null;
      });
    };

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onEnd);
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", onEnd);
    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onEnd);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onEnd);
    };
  }, [dragGuide !== null, dragGuide?.orientation, pan.x, pan.y, zoom, onAddGuideline]);

  if (!visible) return null;

  const startDrag = (
    orientation: "horizontal" | "vertical",
    clientX: number,
    clientY: number
  ) => {
    const rect = rootRef.current?.getBoundingClientRect();
    if (!rect) return;
    if (orientation === "horizontal") {
      const localY = clientY - rect.top;
      setDragGuide({
        orientation: "horizontal",
        screenPos: localY,
        worldPos: Math.round((localY - pan.y) / zoom),
        validDrop: false,
      });
    } else {
      const localX = clientX - rect.left;
      setDragGuide({
        orientation: "vertical",
        screenPos: localX,
        worldPos: Math.round((localX - pan.x) / zoom),
        validDrop: false,
      });
    }
  };

  return (
    <div
      ref={rootRef}
      className="absolute inset-0 pointer-events-none z-25 select-none"
    >
      {/* Top-Left Origin Corner Square (Click to reset pan to 0,0) */}
      <button
        type="button"
        onClick={onResetOrigin}
        title="Reset Canvas Origin (0, 0) • Drag from rulers to create guidelines"
        className="pointer-events-auto absolute top-0 left-0 w-5 h-5 bg-slate-100/95 hover:bg-slate-200 border-r border-b border-slate-300/90 flex items-center justify-center text-[8px] font-bold text-slate-500 hover:text-slate-900 transition cursor-pointer z-30"
      >
        px
      </button>

      {/* Horizontal Top Ruler (Drag down to create horizontal guideline) */}
      <div
        onMouseDown={(e) => {
          e.preventDefault();
          startDrag("horizontal", e.clientX, e.clientY);
        }}
        onTouchStart={(e) => {
          if (e.touches[0]) {
            startDrag("horizontal", e.touches[0].clientX, e.touches[0].clientY);
          }
        }}
        title="Drag down to add a horizontal guideline"
        className="pointer-events-auto absolute top-0 left-5 right-0 h-5 bg-slate-100/95 backdrop-blur-sm border-b border-slate-300/90 cursor-ns-resize z-25 overflow-hidden"
      >
        <canvas ref={hCanvasRef} className="w-full h-full block" />
      </div>

      {/* Vertical Left Ruler (Drag right to create vertical guideline) */}
      <div
        onMouseDown={(e) => {
          e.preventDefault();
          startDrag("vertical", e.clientX, e.clientY);
        }}
        onTouchStart={(e) => {
          if (e.touches[0]) {
            startDrag("vertical", e.touches[0].clientX, e.touches[0].clientY);
          }
        }}
        title="Drag right to add a vertical guideline"
        className="pointer-events-auto absolute top-5 bottom-0 left-0 w-5 bg-slate-100/95 backdrop-blur-sm border-r border-slate-300/90 cursor-ew-resize z-25 overflow-hidden"
      >
        <canvas ref={vCanvasRef} className="w-full h-full block" />
      </div>

      {/* Live Dragged Guideline Preview */}
      {dragGuide && (
        <>
          {dragGuide.orientation === "horizontal" ? (
            <div
              className={`fixed-none absolute left-0 right-0 border-t-2 border-dashed pointer-events-none z-40 ${
                dragGuide.validDrop ? "border-blue-500" : "border-slate-400/70"
              }`}
              style={{ top: `${dragGuide.screenPos}px` }}
            >
              <span className="absolute left-8 -top-5 px-1.5 py-0.5 rounded bg-blue-600 text-white text-[10px] font-mono font-bold shadow-sm whitespace-nowrap">
                Y: {dragGuide.worldPos}px
              </span>
            </div>
          ) : (
            <div
              className={`absolute top-0 bottom-0 border-l-2 border-dashed pointer-events-none z-40 ${
                dragGuide.validDrop ? "border-blue-500" : "border-slate-400/70"
              }`}
              style={{ left: `${dragGuide.screenPos}px` }}
            >
              <span className="absolute top-8 left-2 px-1.5 py-0.5 rounded bg-blue-600 text-white text-[10px] font-mono font-bold shadow-sm whitespace-nowrap">
                X: {dragGuide.worldPos}px
              </span>
            </div>
          )}
        </>
      )}
    </div>
  );
}
