import { useEffect, useState, useCallback } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Compass,
  Download,
  MousePointer,
  Pencil,
  SlidersHorizontal,
  X,
  Check,
} from "lucide-react";

export interface WhiteboardTourStep {
  id: string;
  title: string;
  description: string;
  tip?: string;
  selectors: string[];
  padding?: number;
  inset?: number;
  icon: "welcome" | "tools" | "canvas" | "inspector" | "topbar";
}

export const WHITEBOARD_TOUR_STEPS: WhiteboardTourStep[] = [
  {
    id: "welcome",
    title: "Welcome to Technical Analysis Whiteboard",
    description:
      "Take a quick 4-step tour to see how to draw market structures, customize styles, and export your chart breakdowns.",
    tip: "You can skip anytime or replay this tour later from your profile menu.",
    selectors: [],
    icon: "welcome",
  },
  {
    id: "tools",
    title: "Drawing & Trading Tools",
    description:
      "Pick pens, shapes, sticky notes, or Forex tools like Order Blocks, FVG, BOS, and Candlesticks. On desktop, click the small arrow or right-click a tool for more variants.",
    tip: "On mobile, swipe horizontally along the bottom dock or tap + for all tools.",
    selectors: ['[data-tour="wb-tools-desktop"]', '[data-tour="wb-tools-mobile"]'],
    padding: 6,
    icon: "tools",
  },
  {
    id: "canvas",
    title: "Your Infinite Canvas",
    description:
      "Drag to draw or annotate freely. Switch to Pan (or hold Space) to move around, and pinch or Ctrl+Scroll to zoom in on fine price action.",
    tip: "Tap any drawn shape with Select to move, resize, or edit its properties.",
    selectors: ['[data-tour="wb-canvas"]'],
    inset: 24,
    icon: "canvas",
  },
  {
    id: "inspector",
    title: "Inspector, Layers & Trading Panels",
    description:
      "Adjust colors, stroke width, and opacity, reorder Layers, or open Session Clocks, Risk Calculator, and Grid Guides.",
    tip: "On mobile, tap the Layers or Sliders icon on the bottom-right dock.",
    selectors: ['[data-tour="wb-inspector-desktop"]', '[data-tour="wb-inspector-mobile"]'],
    padding: 6,
    icon: "inspector",
  },
  {
    id: "topbar",
    title: "Undo, Save & Export",
    description:
      "Undo or redo changes, switch canvas backgrounds, save your board to your account, or export crisp PNG, JPEG, and SVG images.",
    tip: "Press ? anytime on desktop to view all keyboard shortcuts.",
    selectors: ['[data-tour="wb-topbar"]'],
    padding: 4,
    icon: "topbar",
  },
];

interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface WhiteboardTourOverlayProps {
  isOpen: boolean;
  step: number;
  onStepChange: (nextStep: number) => void;
  onClose: () => void;
}

function StepIcon({ icon }: { icon: WhiteboardTourStep["icon"] }) {
  switch (icon) {
    case "tools":
      return <Pencil className="h-4 w-4" />;
    case "canvas":
      return <MousePointer className="h-4 w-4" />;
    case "inspector":
      return <SlidersHorizontal className="h-4 w-4" />;
    case "topbar":
      return <Download className="h-4 w-4" />;
    default:
      return <Compass className="h-4 w-4" />;
  }
}

export default function WhiteboardTourOverlay({
  isOpen,
  step,
  onStepChange,
  onClose,
}: WhiteboardTourOverlayProps) {
  const [targetRect, setTargetRect] = useState<RectBox | null>(null);
  const [viewport, setViewport] = useState<{ w: number; h: number }>({
    w: typeof window !== "undefined" ? window.innerWidth : 1280,
    h: typeof window !== "undefined" ? window.innerHeight : 720,
  });

  const currentStep = WHITEBOARD_TOUR_STEPS[step] ?? WHITEBOARD_TOUR_STEPS[0];
  const totalSteps = WHITEBOARD_TOUR_STEPS.length;
  const isLastStep = step >= totalSteps - 1;

  const measureTarget = useCallback(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    setViewport({ w: vw, h: vh });

    if (!currentStep || currentStep.selectors.length === 0) {
      setTargetRect(null);
      return;
    }

    let foundEl: HTMLElement | null = null;
    for (const sel of currentStep.selectors) {
      const el = document.querySelector<HTMLElement>(sel);
      if (el) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          foundEl = el;
          break;
        }
      }
    }

    if (!foundEl) {
      setTargetRect(null);
      return;
    }

    const raw = foundEl.getBoundingClientRect();
    const pad = currentStep.padding ?? 0;
    const inset = currentStep.inset ? (vw < 640 ? Math.min(14, currentStep.inset) : currentStep.inset) : 0;

    const top = Math.max(0, raw.top - pad + inset);
    const left = Math.max(0, raw.left - pad + inset);
    const right = Math.min(vw, raw.right + pad - inset);
    const bottom = Math.min(vh, raw.bottom + pad - inset);

    setTargetRect({
      top,
      left,
      width: Math.max(24, right - left),
      height: Math.max(24, bottom - top),
    });
  }, [currentStep]);

  useEffect(() => {
    if (!isOpen) return;
    measureTarget();
    const raf = requestAnimationFrame(measureTarget);
    window.addEventListener("resize", measureTarget);
    window.addEventListener("scroll", measureTarget, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", measureTarget);
      window.removeEventListener("scroll", measureTarget, true);
    };
  }, [isOpen, step, measureTarget]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowRight" || e.key === "Enter") {
        e.preventDefault();
        if (isLastStep) onClose();
        else onStepChange(step + 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (step > 0) onStepChange(step - 1);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, step, isLastStep, onClose, onStepChange]);

  if (!isOpen) return null;

  const isMobile = viewport.w < 640;
  const cardWidth = isMobile ? Math.min(viewport.w - 24, 360) : 360;
  const estimatedCardHeight = 235;
  const margin = 14;

  // Compute floating card position so it never goes off-screen and avoids covering the spotlight when possible
  let cardStyle: React.CSSProperties;
  if (!targetRect || currentStep.id === "canvas") {
    cardStyle = {
      top: "50%",
      left: "50%",
      transform: "translate(-50%, -50%)",
      width: `${cardWidth}px`,
    };
  } else {
    const spaceBelow = viewport.h - (targetRect.top + targetRect.height);
    const spaceAbove = targetRect.top;
    const spaceRight = viewport.w - (targetRect.left + targetRect.width);
    const spaceLeft = targetRect.left;

    let top = viewport.h / 2 - estimatedCardHeight / 2;
    let left = viewport.w / 2 - cardWidth / 2;

    if (!isMobile && spaceRight >= cardWidth + 24) {
      // Place to the right of target (e.g., left tools rail)
      left = targetRect.left + targetRect.width + 16;
      top = Math.min(
        Math.max(margin, targetRect.top + 12),
        viewport.h - estimatedCardHeight - margin
      );
    } else if (!isMobile && spaceLeft >= cardWidth + 24) {
      // Place to the left of target (e.g., right inspector rail)
      left = targetRect.left - cardWidth - 16;
      top = Math.min(
        Math.max(margin, targetRect.top + 12),
        viewport.h - estimatedCardHeight - margin
      );
    } else if (spaceBelow >= estimatedCardHeight + 20) {
      // Place below target (e.g., top bar)
      top = targetRect.top + targetRect.height + 14;
      left = Math.min(
        Math.max(margin, targetRect.left + targetRect.width / 2 - cardWidth / 2),
        viewport.w - cardWidth - margin
      );
    } else if (spaceAbove >= estimatedCardHeight + 20) {
      // Place above target (e.g., mobile bottom dock)
      top = Math.max(margin, targetRect.top - estimatedCardHeight - 14);
      left = Math.min(
        Math.max(margin, targetRect.left + targetRect.width / 2 - cardWidth / 2),
        viewport.w - cardWidth - margin
      );
    } else {
      left = Math.max(margin, (viewport.w - cardWidth) / 2);
      top = Math.max(margin, (viewport.h - estimatedCardHeight) / 2);
    }

    cardStyle = {
      top: `${Math.round(top)}px`,
      left: `${Math.round(left)}px`,
      width: `${cardWidth}px`,
    };
  }

  return (
    <div
      className="fixed inset-0 z-[320] pointer-events-none select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Whiteboard onboarding tour"
    >
      {/* Blurred & dimmed backdrop panels around spotlight cutout */}
      {targetRect ? (
        <>
          {/* Top panel */}
          <div
            className="fixed left-0 right-0 top-0 bg-slate-950/60 backdrop-blur-[3px] pointer-events-auto transition-all duration-300"
            style={{ height: `${targetRect.top}px` }}
          />
          {/* Bottom panel */}
          <div
            className="fixed left-0 right-0 bottom-0 bg-slate-950/60 backdrop-blur-[3px] pointer-events-auto transition-all duration-300"
            style={{ top: `${targetRect.top + targetRect.height}px` }}
          />
          {/* Left panel */}
          <div
            className="fixed left-0 bg-slate-950/60 backdrop-blur-[3px] pointer-events-auto transition-all duration-300"
            style={{
              top: `${targetRect.top}px`,
              width: `${targetRect.left}px`,
              height: `${targetRect.height}px`,
            }}
          />
          {/* Right panel */}
          <div
            className="fixed right-0 bg-slate-950/60 backdrop-blur-[3px] pointer-events-auto transition-all duration-300"
            style={{
              top: `${targetRect.top}px`,
              left: `${targetRect.left + targetRect.width}px`,
              height: `${targetRect.height}px`,
            }}
          />
          {/* Crisp spotlight ring */}
          <div
            className="fixed rounded-2xl ring-2 ring-brand shadow-[0_0_0_4px_rgba(249,115,22,0.22),0_0_32px_rgba(15,23,42,0.35)] pointer-events-none transition-all duration-300"
            style={{
              top: `${targetRect.top}px`,
              left: `${targetRect.left}px`,
              width: `${targetRect.width}px`,
              height: `${targetRect.height}px`,
            }}
          />
        </>
      ) : (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-[3px] pointer-events-auto transition-opacity duration-300" />
      )}

      {/* Floating Explanation Card */}
      <div
        className="fixed pointer-events-auto rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-2xl ring-1 ring-slate-900/10 transition-all duration-300 animate-in fade-in zoom-in-95"
        style={cardStyle}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-brand-light text-brand flex items-center justify-center shrink-0 border border-brand/20">
              <StepIcon icon={currentStep.icon} />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-brand">
                Step {step + 1} of {totalSteps}
              </p>
              <h3 className="text-sm font-extrabold text-slate-900 leading-snug">
                {currentStep.title}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-7 w-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition cursor-pointer shrink-0"
            title="Skip tour"
            aria-label="Skip tour"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <p className="mt-3 text-xs sm:text-[13px] text-slate-600 leading-relaxed">
          {currentStep.description}
        </p>

        {currentStep.tip && (
          <div className="mt-2.5 rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2 text-[11px] font-medium text-slate-600">
            <span className="font-bold text-slate-800">Tip: </span>
            {currentStep.tip}
          </div>
        )}

        {/* Footer: Step Dots + Navigation Buttons */}
        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
          {/* Progress dots */}
          <div className="flex items-center gap-1.5">
            {WHITEBOARD_TOUR_STEPS.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onStepChange(idx)}
                aria-label={`Go to step ${idx + 1}`}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  idx === step
                    ? "w-5 bg-brand"
                    : idx < step
                    ? "w-1.5 bg-brand/45 hover:bg-brand/70"
                    : "w-1.5 bg-slate-200 hover:bg-slate-300"
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {step === 0 ? (
              <button
                type="button"
                onClick={onClose}
                className="px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition cursor-pointer"
              >
                Skip
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onStepChange(step - 1)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Back
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (isLastStep) onClose();
                else onStepChange(step + 1);
              }}
              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-brand text-white text-xs font-bold hover:bg-brand/90 shadow-xs transition cursor-pointer"
            >
              {isLastStep ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  Got it
                </>
              ) : (
                <>
                  {step === 0 ? "Start Tour" : "Next"}
                  <ChevronRight className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
