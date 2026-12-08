import { useEffect, useState, useCallback } from "react";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Compass,
  Download,
  Layers,
  MousePointer,
  Pencil,
  SlidersHorizontal,
  TrendingUp,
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
      "Map market structure, mark Order Blocks & FVGs, align with rulers and guides, and export crisp chart breakdowns.",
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
    inset: 32,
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

type CaretSide = "top" | "bottom" | "left" | "right" | "none";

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
  const isWelcomeStep = step === 0;
  const spotlightStepIndex = step; // 1..4
  const spotlightTotal = totalSteps - 1; // 4
  const isLastStep = step >= totalSteps - 1;
  const progressPct = Math.round((spotlightStepIndex / spotlightTotal) * 100);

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
    const inset = currentStep.inset
      ? vw < 640
        ? Math.min(18, currentStep.inset)
        : currentStep.inset
      : 0;

    const top = Math.max(4, raw.top - pad + inset);
    const left = Math.max(4, raw.left - pad + inset);
    const right = Math.min(vw - 4, raw.right + pad - inset);
    const bottom = Math.min(vh - 4, raw.bottom + pad - inset);

    setTargetRect({
      top,
      left,
      width: Math.max(28, right - left),
      height: Math.max(28, bottom - top),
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
        e.stopPropagation();
        e.stopImmediatePropagation();
        onClose();
      } else if (e.key === "ArrowRight" || e.key === "Enter") {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (isLastStep) onClose();
        else onStepChange(step + 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        if (step > 0) onStepChange(step - 1);
      }
    };
    window.addEventListener("keydown", handleKey, { capture: true });
    return () => window.removeEventListener("keydown", handleKey, { capture: true });
  }, [isOpen, step, isLastStep, onClose, onStepChange]);

  if (!isOpen) return null;

  const isMobile = viewport.w < 640;
  const cardWidth = isMobile ? Math.min(viewport.w - 24, 368) : 376;
  const estimatedCardHeight = 260;
  const margin = 14;

  // Compute floating card position + directional caret pointing to the spotlighted element
  let cardStyle: React.CSSProperties;
  let caretSide: CaretSide = "none";
  let caretOffset = 24;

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

    if (!isMobile && spaceRight >= cardWidth + 28) {
      left = targetRect.left + targetRect.width + 18;
      top = Math.min(
        Math.max(margin, targetRect.top + 8),
        viewport.h - estimatedCardHeight - margin
      );
      caretSide = "left";
      caretOffset = Math.min(
        Math.max(24, targetRect.top + Math.min(36, targetRect.height / 2) - top),
        estimatedCardHeight - 32
      );
    } else if (!isMobile && spaceLeft >= cardWidth + 28) {
      left = targetRect.left - cardWidth - 18;
      top = Math.min(
        Math.max(margin, targetRect.top + 8),
        viewport.h - estimatedCardHeight - margin
      );
      caretSide = "right";
      caretOffset = Math.min(
        Math.max(24, targetRect.top + Math.min(36, targetRect.height / 2) - top),
        estimatedCardHeight - 32
      );
    } else if (spaceBelow >= estimatedCardHeight + 22) {
      top = targetRect.top + targetRect.height + 16;
      left = Math.min(
        Math.max(margin, targetRect.left + targetRect.width / 2 - cardWidth / 2),
        viewport.w - cardWidth - margin
      );
      caretSide = "top";
      caretOffset = Math.min(
        Math.max(28, targetRect.left + targetRect.width / 2 - left),
        cardWidth - 28
      );
    } else if (spaceAbove >= estimatedCardHeight + 22) {
      top = Math.max(margin, targetRect.top - estimatedCardHeight - 16);
      left = Math.min(
        Math.max(margin, targetRect.left + targetRect.width / 2 - cardWidth / 2),
        viewport.w - cardWidth - margin
      );
      caretSide = "bottom";
      caretOffset = Math.min(
        Math.max(28, targetRect.left + targetRect.width / 2 - left),
        cardWidth - 28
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

  const glideStyle: React.CSSProperties = {
    transition: "all 320ms cubic-bezier(0.22, 1, 0.36, 1)",
  };

  return (
    <div
      className="fixed inset-0 z-[320] pointer-events-auto select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Whiteboard onboarding tour"
    >
      {/* 4-Panel Blurred Backdrop + Native SVG Rounded-Corner Dim Cutout (eliminates pointed corner edges) */}
      {targetRect ? (
        <>
          <div
            className="fixed left-0 right-0 top-0 backdrop-blur-[4px] pointer-events-auto"
            style={{ height: `${targetRect.top}px`, ...glideStyle }}
          />
          <div
            className="fixed left-0 right-0 bottom-0 backdrop-blur-[4px] pointer-events-auto"
            style={{ top: `${targetRect.top + targetRect.height}px`, ...glideStyle }}
          />
          <div
            className="fixed left-0 backdrop-blur-[4px] pointer-events-auto"
            style={{
              top: `${targetRect.top}px`,
              width: `${targetRect.left}px`,
              height: `${targetRect.height}px`,
              ...glideStyle,
            }}
          />
          <div
            className="fixed right-0 backdrop-blur-[4px] pointer-events-auto"
            style={{
              top: `${targetRect.top}px`,
              left: `${targetRect.left + targetRect.width}px`,
              height: `${targetRect.height}px`,
              ...glideStyle,
            }}
          />

          <svg
            className="fixed inset-0 w-full h-full pointer-events-none"
            aria-hidden="true"
          >
            <defs>
              <mask id="wb-tour-dim-mask">
                <rect x="0" y="0" width="100%" height="100%" fill="white" />
                <rect
                  x={targetRect.left}
                  y={targetRect.top}
                  width={targetRect.width}
                  height={targetRect.height}
                  rx={12}
                  ry={12}
                  fill="black"
                  style={glideStyle}
                />
              </mask>
            </defs>
            <rect
              x="0"
              y="0"
              width="100%"
              height="100%"
              fill="rgba(2, 6, 23, 0.60)"
              mask="url(#wb-tour-dim-mask)"
            />
          </svg>

          {/* Gliding Spotlight Ring + Click Shield */}
          <div
            className="fixed rounded-xl ring-2 ring-white/95 shadow-[0_0_0_4px_rgba(249,115,22,0.35),0_20px_50px_rgba(15,23,42,0.45)] pointer-events-auto cursor-default"
            style={{
              top: `${targetRect.top}px`,
              left: `${targetRect.left}px`,
              width: `${targetRect.width}px`,
              height: `${targetRect.height}px`,
              ...glideStyle,
            }}
          >
            <span className="absolute -top-1.5 -right-1.5 flex h-3.5 w-3.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-brand opacity-75" />
              <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-brand ring-2 ring-white shadow-sm" />
            </span>
          </div>
        </>
      ) : (
        <div className="fixed inset-0 bg-slate-950/65 backdrop-blur-[6px] pointer-events-auto transition-opacity duration-300" />
      )}

      {/* STEP 0: DISTINCT MODERN ANIMATED WELCOME HERO CARD */}
      {isWelcomeStep ? (
        <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(calc(100vw-24px),430px)] pointer-events-auto rounded-3xl border border-slate-200/80 bg-white shadow-[0_32px_80px_-16px_rgba(15,23,42,0.55)] ring-1 ring-slate-900/10 overflow-hidden animate-in fade-in zoom-in-95 duration-300">
          {/* Top Animated Circular Orbital Stage */}
          <div className="relative h-48 bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center overflow-hidden">
            {/* Subtle blueprint dot grid */}
            <div
              className="absolute inset-0 opacity-20"
              style={{
                backgroundImage:
                  "radial-gradient(circle, rgba(148,163,184,0.65) 1px, transparent 1px)",
                backgroundSize: "18px 18px",
              }}
            />
            {/* Soft warm radial glow */}
            <div className="absolute w-44 h-44 rounded-full bg-brand/20 blur-2xl pointer-events-none" />

            {/* Close button */}
            <button
              type="button"
              onClick={onClose}
              className="absolute top-3.5 right-3.5 z-20 h-8 w-8 rounded-full bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white flex items-center justify-center transition cursor-pointer backdrop-blur-sm"
              title="Skip tour (Esc)"
              aria-label="Skip tour"
            >
              <X className="h-4 w-4" />
            </button>

            {/* Top-left pill */}
            <div className="absolute top-3.5 left-4 z-20 inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-200 backdrop-blur-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Interactive Studio
            </div>

            {/* Revolving Outer Orbital Ring with 4 Floating Tool Nodes */}
            <div className="relative w-36 h-36 flex items-center justify-center">
              <div
                className="absolute inset-0 rounded-full border border-dashed border-slate-600/70"
                style={{ animation: "spin 20s linear infinite" }}
              >
                {/* Top orbiting node: Pen */}
                <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 h-7 w-7 rounded-full bg-slate-800 border border-slate-600/80 text-amber-400 flex items-center justify-center shadow-lg">
                  <Pencil className="h-3.5 w-3.5" />
                </div>
                {/* Right orbiting node: Chart */}
                <div className="absolute top-1/2 -right-3.5 -translate-y-1/2 h-7 w-7 rounded-full bg-slate-800 border border-slate-600/80 text-emerald-400 flex items-center justify-center shadow-lg">
                  <TrendingUp className="h-3.5 w-3.5" />
                </div>
                {/* Bottom orbiting node: Layers */}
                <div className="absolute -bottom-3.5 left-1/2 -translate-x-1/2 h-7 w-7 rounded-full bg-slate-800 border border-slate-600/80 text-sky-400 flex items-center justify-center shadow-lg">
                  <Layers className="h-3.5 w-3.5" />
                </div>
                {/* Left orbiting node: Export */}
                <div className="absolute top-1/2 -left-3.5 -translate-y-1/2 h-7 w-7 rounded-full bg-slate-800 border border-slate-600/80 text-rose-400 flex items-center justify-center shadow-lg">
                  <Download className="h-3.5 w-3.5" />
                </div>
              </div>

              {/* Inner Counter-Rotating Gradient Ring */}
              <div
                className="absolute inset-4 rounded-full border-2 border-transparent border-t-brand border-r-amber-400/70"
                style={{ animation: "spin 8s linear infinite reverse" }}
              />

              {/* Center Glowing Hub Icon */}
              <div className="relative z-10 h-16 w-16 rounded-full bg-gradient-to-br from-brand to-amber-500 p-[2px] shadow-[0_0_28px_rgba(249,115,22,0.5)]">
                <div className="h-full w-full rounded-full bg-slate-950 flex items-center justify-center text-white">
                  <Compass className="h-7 w-7 text-brand animate-pulse" />
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Editorial Content */}
          <div className="p-5 sm:p-6 text-center">
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">
              Welcome to your Trading Whiteboard
            </h2>
            <p className="mt-2 text-xs sm:text-[13px] text-slate-600 leading-relaxed max-w-sm mx-auto">
              {currentStep.description}
            </p>

            {/* 3 Quick Highlight Pills */}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[10.5px] font-bold text-slate-700">
                <Pencil className="h-3 w-3 text-brand" /> Forex & Drawing Tools
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[10.5px] font-bold text-slate-700">
                <SlidersHorizontal className="h-3 w-3 text-sky-600" /> Rulers & Guides
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[10.5px] font-bold text-slate-700">
                <Download className="h-3 w-3 text-emerald-600" /> HD Export
              </span>
            </div>

            {/* CTA Buttons */}
            <div className="mt-5 flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 rounded-xl border border-slate-200 bg-white py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition cursor-pointer"
              >
                Skip for now
              </button>
              <button
                type="button"
                onClick={() => onStepChange(1)}
                className="flex-[1.5] inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 py-2.5 px-4 text-xs font-bold text-white hover:bg-slate-800 shadow-lg shadow-slate-900/20 transition cursor-pointer group"
              >
                Start 4-Step Tour
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </button>
            </div>

            <p className="mt-3 text-[10.5px] text-slate-400 font-medium">
              Replay anytime from your profile menu • Press <span className="font-mono text-slate-500">Enter</span> to start
            </p>
          </div>
        </div>
      ) : (
        /* STEPS 1..4: CLASSIC SPOTLIGHT TOOLTIP CARD WITH DIRECTIONAL CARET */
        <div
          className="fixed pointer-events-auto rounded-2xl border border-slate-200/90 bg-white shadow-[0_24px_64px_-12px_rgba(15,23,42,0.38)] ring-1 ring-slate-900/5 animate-in fade-in zoom-in-95"
          style={{
            ...cardStyle,
            transition:
              "top 320ms cubic-bezier(0.22, 1, 0.36, 1), left 320ms cubic-bezier(0.22, 1, 0.36, 1)",
          }}
        >
          {/* Directional Caret Pointer */}
          {caretSide === "left" && (
            <div
              className="absolute -left-2 w-4 h-4 rotate-45 bg-white border-l border-b border-slate-200/90"
              style={{ top: `${caretOffset}px` }}
            />
          )}
          {caretSide === "right" && (
            <div
              className="absolute -right-2 w-4 h-4 rotate-45 bg-white border-r border-t border-slate-200/90"
              style={{ top: `${caretOffset}px` }}
            />
          )}
          {caretSide === "top" && (
            <div
              className="absolute -top-2 w-4 h-4 rotate-45 bg-white border-l border-t border-slate-200/90"
              style={{ left: `${caretOffset - 8}px` }}
            />
          )}
          {caretSide === "bottom" && (
            <div
              className="absolute -bottom-2 w-4 h-4 rotate-45 bg-white border-r border-b border-slate-200/90"
              style={{ left: `${caretOffset - 8}px` }}
            />
          )}

          <div className="relative z-10 rounded-2xl bg-white p-4 sm:p-5">
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-9 w-9 rounded-xl bg-brand/10 text-brand flex items-center justify-center shrink-0 ring-1 ring-brand/20">
                  <StepIcon icon={currentStep.icon} />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                      Step {spotlightStepIndex} of {spotlightTotal}
                    </span>
                  </div>
                  <h3 className="mt-1 text-[14px] sm:text-[15px] font-extrabold text-slate-900 leading-snug tracking-tight">
                    {currentStep.title}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="h-7 w-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition cursor-pointer shrink-0"
                title="Skip tour (Esc)"
                aria-label="Skip tour"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Sleek inline progress bar */}
            <div className="mt-3 h-1 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-brand to-amber-500 transition-all duration-300 ease-out"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            {/* Body */}
            <p className="mt-3 text-xs sm:text-[13px] text-slate-600 leading-relaxed">
              {currentStep.description}
            </p>

            {currentStep.tip && (
              <div className="mt-3 rounded-xl bg-slate-50 border border-slate-200/70 px-3 py-2 text-[11px] font-medium text-slate-600 leading-snug">
                <span className="font-bold text-slate-800">Pro tip: </span>
                {currentStep.tip}
              </div>
            )}

            {/* Footer: Step Dots + Navigation */}
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {WHITEBOARD_TOUR_STEPS.slice(1).map((s, idx) => {
                  const targetIdx = idx + 1;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => onStepChange(targetIdx)}
                      aria-label={`Go to step ${targetIdx}`}
                      className={`h-1.5 rounded-full transition-all duration-200 cursor-pointer ${
                        targetIdx === step
                          ? "w-5 bg-brand"
                          : targetIdx < step
                          ? "w-1.5 bg-brand/45 hover:bg-brand/70"
                          : "w-1.5 bg-slate-200 hover:bg-slate-300"
                      }`}
                    />
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onStepChange(step - 1)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Back
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (isLastStep) onClose();
                    else onStepChange(step + 1);
                  }}
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 shadow-sm transition cursor-pointer"
                >
                  {isLastStep ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      Finish
                    </>
                  ) : (
                    <>
                      Next
                      <ChevronRight className="h-3.5 w-3.5" />
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Subtle keyboard hint on desktop */}
            <div className="hidden sm:flex items-center justify-between mt-2.5 text-[10px] text-slate-400 font-medium">
              <span>Use ← / → keys to navigate</span>
              <span>Esc to close</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
