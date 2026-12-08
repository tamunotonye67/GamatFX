import { useEffect, useState, useCallback } from "react";
import { createPortal } from "react-dom";
import {
  ArrowRight,
  Calculator,
  ChevronLeft,
  ChevronRight,
  Compass,
  Download,
  Eraser,
  Globe,
  Grid,
  Layers,
  MousePointer,
  Pencil,
  SlidersHorizontal,
  Square,
  TrendingUp,
  Type,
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
      "Take a quick 4-step tour of your drawing tools, canvas, inspector, and export controls.",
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

const STREAM_ICONS = [
  // Top-left & mid-left & bottom-left (Tools)
  { Icon: MousePointer, color: "text-amber-300", sx: "-42vw", sy: "-34vh", rot: "-16deg", delay: "0s" },
  { Icon: Pencil, color: "text-orange-300", sx: "-46vw", sy: "-4vh", rot: "-10deg", delay: "0.8s" },
  { Icon: Square, color: "text-sky-300", sx: "-40vw", sy: "32vh", rot: "14deg", delay: "1.6s" },
  { Icon: TrendingUp, color: "text-emerald-300", sx: "-22vw", sy: "-42vh", rot: "-12deg", delay: "2.4s" },
  { Icon: Type, color: "text-violet-300", sx: "-24vw", sy: "38vh", rot: "10deg", delay: "3.2s" },
  { Icon: Eraser, color: "text-rose-300", sx: "-44vw", sy: "16vh", rot: "-14deg", delay: "4.0s" },
  // Top-right & mid-right & bottom-right (Panels & Export)
  { Icon: SlidersHorizontal, color: "text-sky-300", sx: "42vw", sy: "-34vh", rot: "16deg", delay: "0.4s" },
  { Icon: Layers, color: "text-indigo-300", sx: "46vw", sy: "-4vh", rot: "10deg", delay: "1.2s" },
  { Icon: Grid, color: "text-teal-300", sx: "40vw", sy: "32vh", rot: "-14deg", delay: "2.0s" },
  { Icon: Calculator, color: "text-amber-300", sx: "22vw", sy: "-42vh", rot: "12deg", delay: "2.8s" },
  { Icon: Globe, color: "text-emerald-300", sx: "24vw", sy: "38vh", rot: "-10deg", delay: "3.6s" },
  { Icon: Download, color: "text-rose-300", sx: "44vw", sy: "16vh", rot: "14deg", delay: "4.4s" },
];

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

  return createPortal(
    <div
      className="fixed inset-0 z-[320] pointer-events-auto select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Whiteboard onboarding tour"
    >
      <style>{`
        @keyframes wbTourConverge {
          0% {
            transform: translate(var(--sx), var(--sy)) scale(0.8) rotate(var(--rot));
            opacity: 0;
          }
          18% {
            opacity: 0.95;
          }
          68% {
            transform: translate(calc(var(--sx) * 0.22), calc(var(--sy) * 0.22 - 58px)) scale(0.95) rotate(0deg);
            opacity: 0.9;
          }
          92% {
            transform: translate(0px, -74px) scale(0.3) rotate(0deg);
            opacity: 0;
          }
          100% {
            transform: translate(0px, -74px) scale(0.3) rotate(0deg);
            opacity: 0;
          }
        }
        @keyframes wbMascotFloat {
          0%, 100% {
            transform: translateY(0px) rotate(-1deg);
          }
          50% {
            transform: translateY(-7px) rotate(1.5deg);
          }
        }
        @keyframes wbMascotThumbLeft {
          0%, 100% {
            transform: rotate(-6deg) translateY(0px);
          }
          50% {
            transform: rotate(8deg) translateY(-4px);
          }
        }
        @keyframes wbMascotThumbRight {
          0%, 100% {
            transform: rotate(6deg) translateY(0px);
          }
          50% {
            transform: rotate(-8deg) translateY(-4px);
          }
        }
        @keyframes wbMascotBlink {
          0%, 44%, 48%, 92%, 96%, 100% {
            transform: scaleY(1);
          }
          46%, 94% {
            transform: scaleY(0.12);
          }
        }
      `}</style>

      {/* 4-Panel Blurred Backdrop + Native SVG Rounded-Corner Dim Cutout */}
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
              fill="rgba(2, 6, 23, 0.72)"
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
        <div className="fixed inset-0 bg-slate-950/82 backdrop-blur-[8px] pointer-events-auto transition-opacity duration-300" />
      )}

      {/* STEP 0: UNBOXED OPEN-STAGE WELCOME WITH STREAMING TOOL & PANEL ICONS HIDING BEHIND THE TOUR ICON */}
      {isWelcomeStep ? (
        <>
          {/* Top-right close button */}
          <button
            type="button"
            onClick={onClose}
            className="fixed top-5 right-5 z-30 h-9 w-9 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-slate-300 hover:text-white flex items-center justify-center transition cursor-pointer backdrop-blur-md"
            title="Skip tour (Esc)"
            aria-label="Skip tour"
          >
            <X className="h-4 w-4" />
          </button>

          {/* Streaming Icons from all around the screen tucking behind the Tour Icon */}
          <div className="fixed inset-0 pointer-events-none flex items-center justify-center overflow-hidden z-10">
            {STREAM_ICONS.map(({ Icon, color, sx, sy, rot, delay }, idx) => (
              <div
                key={`stream-${idx}`}
                className={`absolute h-10 w-10 rounded-2xl bg-white/12 border border-white/25 backdrop-blur-md shadow-lg flex items-center justify-center ${color}`}
                style={{
                  ["--sx" as any]: sx,
                  ["--sy" as any]: sy,
                  ["--rot" as any]: rot,
                  animation: `wbTourConverge 4.8s cubic-bezier(0.22, 1, 0.36, 1) ${delay} infinite`,
                  opacity: 0,
                }}
              >
                <Icon className="h-4.5 w-4.5" />
              </div>
            ))}
          </div>

          {/* Center Floating Tour Hub & Typography (No Card Box) */}
          <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-20 w-[min(calc(100vw-32px),440px)] flex flex-col items-center text-center pointer-events-auto animate-in fade-in zoom-in-95 duration-300">
            {/* Animated Greeting Mascot (z-20 so streaming icons tuck cleanly behind it) */}
            <div className="relative mb-4 flex items-center justify-center">
              <div className="absolute -inset-4 rounded-full bg-sky-400/20 blur-2xl pointer-events-none" />
              <svg
                viewBox="0 0 220 155"
                className="relative z-10 w-44 h-32 drop-shadow-[0_12px_28px_rgba(15,23,42,0.45)] overflow-visible"
                style={{ animation: "wbMascotFloat 3.2s ease-in-out infinite" }}
                aria-hidden="true"
              >
                {/* Left Thumbs-Up Hand */}
                <g
                  style={{
                    transformOrigin: "72px 86px",
                    animation: "wbMascotThumbLeft 1.9s ease-in-out infinite",
                  }}
                >
                  <path
                    d="M78 72 L55 56 C55 56 54 30 43 24 C34 19 30 33 34 46 C22 48 18 62 24 72 C17 80 18 96 28 103 C24 114 33 124 47 121 C57 119 68 105 76 102 Z"
                    fill="#cfe5ff"
                    stroke="#0f172a"
                    strokeWidth="4.2"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                  {/* Knuckle creases */}
                  <path
                    d="M34 55 C41 55 46 59 46 65 M27 74 C35 74 42 78 42 84 M31 94 C39 94 45 98 44 104"
                    fill="none"
                    stroke="#0f172a"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                </g>

                {/* Right Thumbs-Up Hand */}
                <g
                  style={{
                    transformOrigin: "148px 86px",
                    animation: "wbMascotThumbRight 1.9s ease-in-out infinite",
                  }}
                >
                  <path
                    d="M142 78 L166 64 C166 64 171 38 182 34 C191 31 193 45 188 57 C199 61 201 75 194 84 C200 93 197 109 187 114 C189 125 179 134 166 129 C156 125 147 111 140 107 Z"
                    fill="#cfe5ff"
                    stroke="#0f172a"
                    strokeWidth="4.2"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                  {/* Knuckle creases */}
                  <path
                    d="M186 67 C179 66 174 70 173 75 M191 86 C183 85 177 89 176 94 M185 105 C177 104 172 108 172 113"
                    fill="none"
                    stroke="#0f172a"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                </g>

                {/* Puffy Cloud Body */}
                <path
                  d="M72 78 C64 64 76 47 91 52 C95 36 116 34 124 47 C139 39 156 53 148 69 C158 80 150 99 135 99 C130 113 110 116 101 106 C86 114 68 100 72 78 Z"
                  fill="#cfe5ff"
                  stroke="#0f172a"
                  strokeWidth="4.2"
                  strokeLinejoin="round"
                />

                {/* Expressive Eyebrows */}
                <path
                  d="M92 55 Q99 50 106 54 M121 53 Q128 49 134 54"
                  fill="none"
                  stroke="#0f172a"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />

                {/* Blinking Expressive Eyes */}
                <g
                  style={{
                    transformOrigin: "112px 72px",
                    animation: "wbMascotBlink 4.2s ease-in-out infinite",
                  }}
                >
                  {/* Left Eye */}
                  <ellipse cx="99" cy="72" rx="8.5" ry="11" fill="#ffffff" stroke="#0f172a" strokeWidth="3" />
                  <path d="M90.8 70 Q99 63 107.2 70 L107.2 66 Q99 59 90.8 66 Z" fill="#93c5fd" stroke="#0f172a" strokeWidth="2.2" />
                  <ellipse cx="101" cy="73" rx="3.4" ry="4.5" fill="#0f172a" />
                  <circle cx="102.3" cy="71.2" r="1.2" fill="#ffffff" />

                  {/* Right Eye */}
                  <ellipse cx="122" cy="71" rx="8.5" ry="11" fill="#ffffff" stroke="#0f172a" strokeWidth="3" />
                  <path d="M113.8 69 Q122 62 130.2 69 L130.2 65 Q122 58 113.8 65 Z" fill="#93c5fd" stroke="#0f172a" strokeWidth="2.2" />
                  <ellipse cx="123" cy="72" rx="3.4" ry="4.5" fill="#0f172a" />
                  <circle cx="124.3" cy="70.2" r="1.2" fill="#ffffff" />
                </g>

                {/* Cheerful Smile */}
                <path
                  d="M101 91 Q113 98 126 89"
                  fill="none"
                  stroke="#0f172a"
                  strokeWidth="3.2"
                  strokeLinecap="round"
                />
              </svg>
            </div>

            <h2 className="text-2xl sm:text-[26px] font-extrabold text-white tracking-tight drop-shadow-sm">
              Welcome to Whiteboard
            </h2>
            <p className="mt-2.5 text-xs sm:text-sm text-slate-300 leading-relaxed max-w-sm">
              {currentStep.description}
            </p>

            <div className="mt-7 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-white/20 bg-white/10 hover:bg-white/20 px-6 py-2.5 text-xs font-semibold text-white backdrop-blur-md transition cursor-pointer"
              >
                Skip
              </button>
              <button
                type="button"
                onClick={() => onStepChange(1)}
                className="inline-flex items-center gap-2 rounded-full bg-brand hover:bg-brand/90 px-7 py-2.5 text-xs font-bold text-white shadow-[0_0_32px_rgba(249,115,22,0.45)] transition cursor-pointer group"
              >
                Start Tour
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </button>
            </div>
          </div>
        </>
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
    </div>,
    document.body
  );
}
