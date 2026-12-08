import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";

export type RulerUnit = "px" | "in" | "cm" | "mm" | "pt" | "pc";

export const RULER_UNIT_META: Record<
  RulerUnit,
  { label: string; short: string; pxPerUnit: number; decimals: number; steps: number[] }
> = {
  px: {
    label: "Pixels",
    short: "px",
    pxPerUnit: 1,
    decimals: 0,
    steps: [10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000],
  },
  in: {
    label: "Inches",
    short: "in",
    pxPerUnit: 96,
    decimals: 2,
    steps: [0.1, 0.25, 0.5, 1, 2, 5, 10, 20, 50],
  },
  cm: {
    label: "Centimeters",
    short: "cm",
    pxPerUnit: 96 / 2.54,
    decimals: 1,
    steps: [0.2, 0.5, 1, 2, 5, 10, 20, 50, 100],
  },
  mm: {
    label: "Millimeters",
    short: "mm",
    pxPerUnit: 96 / 25.4,
    decimals: 0,
    steps: [2, 5, 10, 20, 50, 100, 200, 500, 1000],
  },
  pt: {
    label: "Points",
    short: "pt",
    pxPerUnit: 96 / 72,
    decimals: 0,
    steps: [12, 24, 36, 72, 144, 288, 720, 1440],
  },
  pc: {
    label: "Picas",
    short: "pc",
    pxPerUnit: 16,
    decimals: 1,
    steps: [1, 2, 5, 10, 20, 50, 100],
  },
};

export function pxToRulerUnit(px: number, unit: RulerUnit): number {
  return px / RULER_UNIT_META[unit].pxPerUnit;
}

export function rulerUnitToPx(val: number, unit: RulerUnit): number {
  return val * RULER_UNIT_META[unit].pxPerUnit;
}

export function formatRulerValue(px: number, unit: RulerUnit): string {
  const meta = RULER_UNIT_META[unit];
  const val = px / meta.pxPerUnit;
  const rounded = Number(val.toFixed(meta.decimals));
  return `${rounded}${meta.short}`;
}

interface WhiteboardRulersProps {
  showHorizontal: boolean;
  showVertical: boolean;
  unit: RulerUnit;
  onUnitChange: (unit: RulerUnit) => void;
  onToggleHorizontal: () => void;
  onToggleVertical: () => void;
  pan: { x: number; y: number };
  zoom: number;
  cursorWorld: { x: number; y: number } | null;
  onResetOrigin: () => void;
  onAddGuideline: (orientation: "horizontal" | "vertical", positionPx: number) => void;
}

const RULER_SIZE = 20;

function pickTickStep(zoom: number, unit: RulerUnit): { major: number; minorDivisions: number } {
  const meta = RULER_UNIT_META[unit];
  const targetScreenPx = 80;
  const rawUnits = targetScreenPx / Math.max(0.05, zoom * meta.pxPerUnit);
  let major = meta.steps[meta.steps.length - 1];
  for (const s of meta.steps) {
    if (s >= rawUnits) {
      major = s;
      break;
    }
  }
  const minorDivisions = major >= 100 || major === 10 || major === 1 || major === 0.5 ? 5 : 4;
  return { major, minorDivisions };
}

function formatTickLabel(val: number, decimals: number): string {
  const clean = Number(val.toFixed(Math.min(2, decimals + 1)));
  return Object.is(clean, -0) ? "0" : String(clean);
}

export default function WhiteboardRulers({
  showHorizontal,
  showVertical,
  unit,
  onUnitChange,
  onToggleHorizontal,
  onToggleVertical,
  pan,
  zoom,
  cursorWorld,
  onResetOrigin,
  onAddGuideline,
}: WhiteboardRulersProps) {
  const hCanvasRef = useRef<HTMLCanvasElement>(null);
  const vCanvasRef = useRef<HTMLCanvasElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const [contextMenuPos, setContextMenuPos] = useState<{ x: number; y: number } | null>(null);
  const [dragGuide, setDragGuide] = useState<{
    orientation: "horizontal" | "vertical";
    screenPos: number;
    worldPosPx: number;
    validDrop: boolean;
  } | null>(null);

  const visible = showHorizontal || showVertical;
  const hOffset = showVertical ? RULER_SIZE : 0;
  const vOffset = showHorizontal ? RULER_SIZE : 0;
  const meta = RULER_UNIT_META[unit];

  // Close unit context menu on outside click or Esc
  useEffect(() => {
    if (!contextMenuPos) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setContextMenuPos(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setContextMenuPos(null);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [contextMenuPos]);

  // Draw Horizontal & Vertical Ruler Ticks
  useEffect(() => {
    if (!visible) return;
    const dpr = window.devicePixelRatio || 1;
    const { major, minorDivisions } = pickTickStep(zoom, unit);
    const minor = major / minorDivisions;

    // Horizontal ruler
    const hCanvas = hCanvasRef.current;
    if (showHorizontal && hCanvas && hCanvas.parentElement) {
      const w = hCanvas.parentElement.clientWidth;
      const h = RULER_SIZE;
      if (w > 0) {
        hCanvas.width = Math.round(w * dpr);
        hCanvas.height = Math.round(h * dpr);
        const ctx = hCanvas.getContext("2d");
        if (ctx) {
          ctx.scale(dpr, dpr);
          ctx.clearRect(0, 0, w, h);

          const unitStart = (hOffset - pan.x) / (zoom * meta.pxPerUnit);
          const unitEnd = (hOffset + w - pan.x) / (zoom * meta.pxPerUnit);
          const firstTick = Math.floor(unitStart / minor) * minor;

          ctx.strokeStyle = "#94a3b8";
          ctx.fillStyle = "#475569";
          ctx.font = "600 9px ui-sans-serif, system-ui, -apple-system, sans-serif";
          ctx.textBaseline = "top";

          for (let u = firstTick; u <= unitEnd + minor * 0.5; u += minor) {
            const wx = u * meta.pxPerUnit;
            const sx = wx * zoom + pan.x - hOffset;
            if (sx < -2 || sx > w + 2) continue;
            const isMajor = Math.abs(Math.round(u / major) * major - u) < minor * 0.05;
            const tickH = isMajor ? 10 : 4;
            ctx.beginPath();
            ctx.moveTo(Math.round(sx) + 0.5, h);
            ctx.lineTo(Math.round(sx) + 0.5, h - tickH);
            ctx.lineWidth = isMajor ? 1 : 0.75;
            ctx.stroke();

            if (isMajor) {
              ctx.fillText(formatTickLabel(u, meta.decimals), Math.round(sx) + 3, 2);
            }
          }

          if (cursorWorld) {
            const cx = cursorWorld.x * zoom + pan.x - hOffset;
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
    if (showVertical && vCanvas && vCanvas.parentElement) {
      const w = RULER_SIZE;
      const h = vCanvas.parentElement.clientHeight;
      if (h > 0) {
        vCanvas.width = Math.round(w * dpr);
        vCanvas.height = Math.round(h * dpr);
        const ctx = vCanvas.getContext("2d");
        if (ctx) {
          ctx.scale(dpr, dpr);
          ctx.clearRect(0, 0, w, h);

          const unitStart = (vOffset - pan.y) / (zoom * meta.pxPerUnit);
          const unitEnd = (vOffset + h - pan.y) / (zoom * meta.pxPerUnit);
          const firstTick = Math.floor(unitStart / minor) * minor;

          ctx.strokeStyle = "#94a3b8";
          ctx.fillStyle = "#475569";
          ctx.font = "600 9px ui-sans-serif, system-ui, -apple-system, sans-serif";
          ctx.textBaseline = "top";

          for (let u = firstTick; u <= unitEnd + minor * 0.5; u += minor) {
            const wy = u * meta.pxPerUnit;
            const sy = wy * zoom + pan.y - vOffset;
            if (sy < -2 || sy > h + 2) continue;
            const isMajor = Math.abs(Math.round(u / major) * major - u) < minor * 0.05;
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
              ctx.fillText(formatTickLabel(u, meta.decimals), -2, 0);
              ctx.restore();
            }
          }

          if (cursorWorld) {
            const cy = cursorWorld.y * zoom + pan.y - vOffset;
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
  }, [visible, showHorizontal, showVertical, unit, meta, hOffset, vOffset, pan, zoom, cursorWorld]);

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
          worldPosPx: Math.round(worldY),
          validDrop: localY > RULER_SIZE + 4 && localY < rect.height,
        });
      } else {
        const localX = clientX - rect.left;
        const worldX = (localX - pan.x) / zoom;
        setDragGuide({
          orientation: "vertical",
          screenPos: localX,
          worldPosPx: Math.round(worldX),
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
          onAddGuideline(current.orientation, current.worldPosPx);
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
    setContextMenuPos(null);
    const rect = rootRef.current?.getBoundingClientRect();
    if (!rect) return;
    if (orientation === "horizontal") {
      const localY = clientY - rect.top;
      setDragGuide({
        orientation: "horizontal",
        screenPos: localY,
        worldPosPx: Math.round((localY - pan.y) / zoom),
        validDrop: false,
      });
    } else {
      const localX = clientX - rect.left;
      setDragGuide({
        orientation: "vertical",
        screenPos: localX,
        worldPosPx: Math.round((localX - pan.x) / zoom),
        validDrop: false,
      });
    }
  };

  const handleRulerContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = rootRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = Math.min(Math.max(8, e.clientX - rect.left), Math.max(8, rect.width - 196));
    const y = Math.min(Math.max(8, e.clientY - rect.top), Math.max(8, rect.height - 260));
    setContextMenuPos({ x, y });
  };

  return (
    <div
      ref={rootRef}
      className="hidden sm:block absolute inset-0 pointer-events-none z-25 select-none"
    >
      {/* Top-Left Origin Corner Square (only when both rulers are visible) */}
      {showHorizontal && showVertical && (
        <button
          type="button"
          onClick={onResetOrigin}
          onContextMenu={handleRulerContextMenu}
          title={`Origin (0, 0) • Unit: ${meta.label} (Right-click for units)`}
          className="pointer-events-auto absolute top-0 left-0 w-5 h-5 bg-slate-100/95 hover:bg-slate-200 border-r border-b border-slate-300/90 flex items-center justify-center text-[8px] font-bold text-slate-600 hover:text-slate-900 transition cursor-pointer z-30"
        >
          {meta.short}
        </button>
      )}

      {/* Horizontal Top Ruler */}
      {showHorizontal && (
        <div
          onMouseDown={(e) => {
            if (e.button !== 0) return;
            e.preventDefault();
            startDrag("horizontal", e.clientX, e.clientY);
          }}
          onTouchStart={(e) => {
            if (e.touches[0]) {
              startDrag("horizontal", e.touches[0].clientX, e.touches[0].clientY);
            }
          }}
          onContextMenu={handleRulerContextMenu}
          title="Drag down to add a horizontal guideline • Right-click to change units"
          style={{ left: `${hOffset}px` }}
          className="pointer-events-auto absolute top-0 right-0 h-5 bg-slate-100/95 backdrop-blur-sm border-b border-slate-300/90 cursor-ns-resize z-25 overflow-hidden"
        >
          <canvas ref={hCanvasRef} className="w-full h-full block" />
        </div>
      )}

      {/* Vertical Left Ruler */}
      {showVertical && (
        <div
          onMouseDown={(e) => {
            if (e.button !== 0) return;
            e.preventDefault();
            startDrag("vertical", e.clientX, e.clientY);
          }}
          onTouchStart={(e) => {
            if (e.touches[0]) {
              startDrag("vertical", e.touches[0].clientX, e.touches[0].clientY);
            }
          }}
          onContextMenu={handleRulerContextMenu}
          title="Drag right to add a vertical guideline • Right-click to change units"
          style={{ top: `${vOffset}px` }}
          className="pointer-events-auto absolute bottom-0 left-0 w-5 bg-slate-100/95 backdrop-blur-sm border-r border-slate-300/90 cursor-ew-resize z-25 overflow-hidden"
        >
          <canvas ref={vCanvasRef} className="w-full h-full block" />
        </div>
      )}

      {/* Right-Click Unit & Ruler Context Menu */}
      {contextMenuPos && (
        <div
          ref={menuRef}
          style={{ left: `${contextMenuPos.x}px`, top: `${contextMenuPos.y}px` }}
          className="pointer-events-auto absolute z-50 w-48 rounded-xl border border-slate-200/95 bg-white/98 backdrop-blur-md p-1.5 shadow-2xl ring-1 ring-slate-900/5 text-slate-800 animate-in fade-in duration-100"
        >
          <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Ruler Units
          </p>
          {(Object.keys(RULER_UNIT_META) as RulerUnit[]).map((u) => {
            const info = RULER_UNIT_META[u];
            const active = unit === u;
            return (
              <button
                key={u}
                type="button"
                onClick={() => {
                  onUnitChange(u);
                  setContextMenuPos(null);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition cursor-pointer ${
                  active
                    ? "bg-brand/10 text-brand font-bold"
                    : "hover:bg-slate-100 text-slate-700"
                }`}
              >
                <span>
                  {info.label} <span className="text-[10px] text-slate-400 font-mono">({info.short})</span>
                </span>
                {active && <Check className="h-3.5 w-3.5 text-brand" />}
              </button>
            );
          })}

          <div className="my-1 h-px bg-slate-200/80" />

          <button
            type="button"
            onClick={() => {
              onToggleHorizontal();
              setContextMenuPos(null);
            }}
            className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[11px] font-medium hover:bg-slate-100 text-slate-700 transition cursor-pointer"
          >
            <span>Horizontal Ruler</span>
            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${showHorizontal ? "bg-slate-200 text-slate-900" : "bg-slate-100 text-slate-400"}`}>
              {showHorizontal ? "ON" : "OFF"}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              onToggleVertical();
              setContextMenuPos(null);
            }}
            className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-[11px] font-medium hover:bg-slate-100 text-slate-700 transition cursor-pointer"
          >
            <span>Vertical Ruler</span>
            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${showVertical ? "bg-slate-200 text-slate-900" : "bg-slate-100 text-slate-400"}`}>
              {showVertical ? "ON" : "OFF"}
            </span>
          </button>
        </div>
      )}

      {/* Live Dragged Guideline Preview */}
      {dragGuide && (
        <>
          {dragGuide.orientation === "horizontal" ? (
            <div
              className={`absolute left-0 right-0 border-t-2 border-dashed pointer-events-none z-40 ${
                dragGuide.validDrop ? "border-blue-500" : "border-slate-400/70"
              }`}
              style={{ top: `${dragGuide.screenPos}px` }}
            >
              <span className="absolute left-8 -top-5 px-1.5 py-0.5 rounded bg-blue-600 text-white text-[10px] font-mono font-bold shadow-sm whitespace-nowrap">
                Y: {formatRulerValue(dragGuide.worldPosPx, unit)}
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
                X: {formatRulerValue(dragGuide.worldPosPx, unit)}
              </span>
            </div>
          )}
        </>
      )}
    </div>
  );
}
