import { PRODUCT_NAME } from "../brand";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { type BeadSurface, setupBead } from "./VoiceBead";
import type { VoiceState } from "./useVoiceSession";
import "./VoicePill.css";

export type VoicePillSize = "hero" | "compact";

export interface VoicePillProps {
  state: VoiceState;
  level: number;
  size: VoicePillSize;
  onActivate: () => void;
  "aria-label"?: string;
}

const DEFAULT_ARIA_LABELS: Record<VoiceState, string> = {
  idle: `Talk to ${PRODUCT_NAME}`,
  listening: "Cancel listening",
  transcribing: "Transcribing speech",
  "pending-send": "Sending voice message",
  speaking: `${PRODUCT_NAME} is speaking — tap to stop`,
  error: "Voice unavailable — tap to try again",
  denied: "Microphone access denied",
};

const STATE_MODES: Record<VoiceState, number> = {
  idle: 0,
  listening: 0,
  transcribing: 1,
  "pending-send": 2,
  speaking: 3,
  error: 4,
  denied: 5,
};

function canvasDimensions(size: VoicePillSize): {
  width: number;
  height: number;
} {
  return size === "hero"
    ? { width: 276, height: 108 }
    : { width: 72, height: 72 };
}

function StateCue({ state }: { state: VoiceState }) {
  if (state === "transcribing") {
    return (
      <span className="voice-pill-cue voice-pill-cue-transcribing" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
    );
  }
  if (state === "speaking") {
    return (
      <span className="voice-pill-cue voice-pill-cue-speaking" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
    );
  }
  if (state === "pending-send") {
    return (
      <span className="voice-pill-cue voice-pill-cue-pending" aria-hidden="true">
        <svg viewBox="0 0 16 16" width="14" height="14" fill="none">
          <path
            d="M3.5 8.5L6.5 11.5L12.5 5"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    );
  }
  if (state === "error") {
    return (
      <span className="voice-pill-cue voice-pill-cue-error" aria-hidden="true">
        <svg viewBox="0 0 16 16" width="14" height="14" fill="none">
          <path
            d="M8 4.2V8.7M8 11.4H8.01"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </svg>
      </span>
    );
  }
  if (state === "denied") {
    return (
      <span className="voice-pill-cue voice-pill-cue-denied" aria-hidden="true">
        <svg viewBox="0 0 16 16" width="14" height="14" fill="none">
          <path
            d="M3.2 3.2L12.8 12.8M6.5 6.5V8a1.5 1.5 0 0 0 2.55 1.06M9.5 6.8V4.8a1.5 1.5 0 0 0-2.96-.33M5 8a3 3 0 0 0 5.12 2.12M8 11v2"
            stroke="currentColor"
            strokeWidth="1.45"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    );
  }
  return null;
}

export function VoicePill({
  state,
  level,
  size,
  onActivate,
  "aria-label": ariaLabelProp,
}: VoicePillProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const surfaceRef = useRef<BeadSurface | null>(null);
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false,
  );
  const [hasWebGL, setHasWebGL] = useState(true);

  const clampedLevel = Number.isFinite(level)
    ? Math.max(0, Math.min(1, level))
    : 0;
  const levelRef = useRef(clampedLevel);
  levelRef.current = clampedLevel;
  const stateRef = useRef(state);
  stateRef.current = state;
  const reducedRef = useRef(reducedMotion);
  reducedRef.current = reducedMotion;

  const dims = canvasDimensions(size);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function")
      return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const surface = setupBead(canvas);
    surfaceRef.current = surface;
    setHasWebGL(Boolean(surface));
    surface?.draw(0, { phase: 0, mode: STATE_MODES[stateRef.current] });
    return () => {
      surface?.dispose();
      surfaceRef.current = null;
    };
  }, [dims.width, dims.height]);

  useEffect(() => {
    const surface = surfaceRef.current;
    if (!surface) return;
    const mode = STATE_MODES[state];

    if (
      reducedMotion ||
      state === "idle" ||
      state === "error" ||
      state === "denied"
    ) {
      surface.draw(reducedMotion ? 0 : clampedLevel, { phase: 0, mode });
      return;
    }

    let raf = 0;
    const startAt = performance.now();
    const render = (now: number) => {
      const elapsed = (now - startAt) / 1000;
      const syntheticLevel =
        state === "speaking"
          ? 0.24 + 0.14 * Math.sin(elapsed * 3.1)
          : state === "transcribing"
            ? 0.12
            : state === "pending-send"
              ? 0.08
              : levelRef.current;
      surface.draw(reducedRef.current ? 0 : syntheticLevel, {
        phase: elapsed * 1.4,
        mode: STATE_MODES[stateRef.current],
      });
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [state, clampedLevel, reducedMotion]);

  const visualLevel = reducedMotion ? 0 : clampedLevel;
  const accessibleName = ariaLabelProp ?? DEFAULT_ARIA_LABELS[state];

  return (
    <button
      type="button"
      className={`voice-pill voice-pill--${size}${hasWebGL ? "" : " voice-pill--css-fallback"}`}
      data-state={state}
      data-size={size}
      data-level={clampedLevel.toFixed(4)}
      aria-label={accessibleName}
      title={size === "compact" ? accessibleName : undefined}
      aria-pressed={state === "listening" || state === "speaking"}
      aria-busy={state === "transcribing"}
      style={{ "--voice-level": visualLevel.toFixed(4) } as CSSProperties}
      onClick={onActivate}
    >
      <span className="voice-pill-bezel" aria-hidden="true">
        <span className="voice-pill-bead">
          <canvas
            ref={canvasRef}
            width={dims.width}
            height={dims.height}
            aria-hidden="true"
          />
          <span className="voice-pill-sheen" />
          <StateCue state={state} />
        </span>
      </span>
      {size === "hero" && <span className="voice-pill-label" aria-hidden="true">
        {state === "listening"
          ? "Listening… · Cancel"
          : state === "transcribing"
            ? "Transcribing…"
            : state === "denied"
              ? "Microphone denied"
              : state === "error"
                ? "Voice unavailable"
                : `Talk to ${PRODUCT_NAME}`}
      </span>}
    </button>
  );
}
