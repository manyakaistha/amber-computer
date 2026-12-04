import { PRODUCT_NAME } from "../brand";
import { useEffect, useRef, useState } from "react";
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
  transcribing: 1,
  "pending-send": 2,
  speaking: 3,
  error: 4,
  denied: 5,
  listening: 6,
};

const ATTACK_TAU_S = 0.035;
const RELEASE_TAU_S = 0.16;

function applyCssVars(
  button: HTMLElement | null,
  state: VoiceState,
  level: number,
  flowPhase: number,
  huePhase: number,
  shimmerPhase: number,
  speakPhase: number,
  reduced: boolean,
): void {
  if (!button) return;
  const s = button.style;
  const clamped = Math.max(0, Math.min(1, level));
  s.setProperty("--voice-level", state === "listening" ? clamped.toFixed(4) : "0");

  if (
    reduced ||
    state === "idle" ||
    state === "error" ||
    state === "denied"
  ) {
    s.setProperty("--voice-flow-x", "72%");
    s.setProperty("--voice-flow-y", "60%");
    s.setProperty("--voice-flow2-x", "26%");
    s.setProperty("--voice-flow2-y", "40%");
    s.setProperty("--voice-spec-x", "28%");
    s.setProperty("--voice-spec-y", "26%");
    s.setProperty("--voice-hue-shift", "0deg");
    s.setProperty("--voice-shimmer-x", "-50%");
    s.setProperty("--voice-speak-pulse", "0");
    return;
  }

  if (state === "listening") {
    s.setProperty(
      "--voice-flow-x",
      `${(50 + 36 * Math.sin(flowPhase * 0.82)).toFixed(2)}%`,
    );
    s.setProperty(
      "--voice-flow-y",
      `${(50 + 30 * Math.cos(flowPhase * 0.61)).toFixed(2)}%`,
    );
    s.setProperty(
      "--voice-flow2-x",
      `${(50 + 38 * Math.cos(flowPhase * 0.69 + 2.1)).toFixed(2)}%`,
    );
    s.setProperty(
      "--voice-flow2-y",
      `${(50 + 32 * Math.sin(flowPhase * 0.91 + 0.7)).toFixed(2)}%`,
    );
    s.setProperty(
      "--voice-spec-x",
      `${(50 + 36 * Math.sin(flowPhase * 0.68)).toFixed(2)}%`,
    );
    s.setProperty(
      "--voice-spec-y",
      `${(36 - 18 * Math.cos(flowPhase * 0.96)).toFixed(2)}%`,
    );
    s.setProperty(
      "--voice-hue-shift",
      `${(Math.sin(huePhase * 0.9) * (3 + clamped * 8)).toFixed(2)}deg`,
    );
  } else if (state === "transcribing" || state === "pending-send") {
    const sweep = (shimmerPhase % 1) * 220 - 60;
    s.setProperty("--voice-shimmer-x", `${sweep.toFixed(2)}%`);
  } else if (state === "speaking") {
    const pulse = 0.5 + 0.5 * Math.sin(speakPhase * 2.1);
    s.setProperty("--voice-speak-pulse", pulse.toFixed(4));
    s.setProperty(
      "--voice-flow-x",
      `${(50 + 24 * Math.sin(speakPhase * 1.05)).toFixed(2)}%`,
    );
    s.setProperty(
      "--voice-flow2-x",
      `${(50 - 24 * Math.sin(speakPhase * 1.05)).toFixed(2)}%`,
    );
  }
}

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
  const buttonRef = useRef<HTMLButtonElement>(null);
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
  const smoothedLevelRef = useRef(clampedLevel);
  const flowPhaseRef = useRef(0);
  const huePhaseRef = useRef(0);
  const shimmerPhaseRef = useRef(0);
  const speakPhaseRef = useRef(0);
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
    surface?.draw(
      stateRef.current === "listening" ? smoothedLevelRef.current : 0,
      {
        phase: flowPhaseRef.current,
        mode: STATE_MODES[stateRef.current],
        huePhase: huePhaseRef.current,
        shimmer: shimmerPhaseRef.current,
        reduced: reducedRef.current ? 1 : 0,
      },
    );
    return () => {
      surface?.dispose();
      surfaceRef.current = null;
    };
  }, [dims.width, dims.height]);

  useEffect(() => {
    const surface = surfaceRef.current;
    const mode = STATE_MODES[state];

    if (state === "idle" || state === "error" || state === "denied") {
      smoothedLevelRef.current = 0;
      surface?.draw(0, {
        phase: 0,
        mode,
        huePhase: 0,
        shimmer: 0,
        reduced: reducedMotion ? 1 : 0,
      });
      applyCssVars(buttonRef.current, state, 0, 0, 0, 0, 0, reducedMotion);
      return;
    }

    if (reducedMotion) {
      const target = state === "listening" ? levelRef.current : 0;
      if (state === "listening" && smoothedLevelRef.current === 0 && target > 0) {
        smoothedLevelRef.current = target;
      } else if (state !== "listening") {
        smoothedLevelRef.current = 0;
      }
      surface?.draw(smoothedLevelRef.current, {
        phase: 0,
        mode,
        huePhase: 0,
        shimmer: 0,
        reduced: 1,
      });
      applyCssVars(
        buttonRef.current,
        state,
        smoothedLevelRef.current,
        0,
        0,
        0,
        0,
        true,
      );
      return;
    }

    if (state === "listening" && smoothedLevelRef.current === 0 && levelRef.current > 0) {
      smoothedLevelRef.current = levelRef.current;
    }

    let raf = 0;
    let lastNow = performance.now();
    const render = (now: number) => {
      const dt = document.hidden
        ? 0
        : Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;

      const curState = stateRef.current;
      const curMode = STATE_MODES[curState];
      let drawLevel = 0;
      let phase = 0;

      if (curState === "listening") {
        const target = levelRef.current;
        const cur = smoothedLevelRef.current;
        const tau = target >= cur ? ATTACK_TAU_S : RELEASE_TAU_S;
        const alpha = dt > 0 ? 1 - Math.exp(-dt / tau) : 0;
        let next = cur + (target - cur) * alpha;
        if (target === 0 && next < 0.002) next = 0;
        smoothedLevelRef.current = next;
        drawLevel = next;
        flowPhaseRef.current += dt * (0.65 + next * 4.4);
        huePhaseRef.current += dt * (0.45 + next * 1.8);
        phase = flowPhaseRef.current;
      } else if (curState === "speaking") {
        speakPhaseRef.current += dt * 1.85;
        drawLevel = 0.25 + 0.15 * Math.sin(speakPhaseRef.current * 2.1);
        phase = speakPhaseRef.current;
      } else if (curState === "transcribing") {
        shimmerPhaseRef.current += dt * 0.55;
        drawLevel = 0.12;
      } else if (curState === "pending-send") {
        shimmerPhaseRef.current += dt * 0.42;
        drawLevel = 0.08;
      }

      surface?.draw(drawLevel, {
        phase,
        mode: curMode,
        huePhase: huePhaseRef.current,
        shimmer: shimmerPhaseRef.current,
        reduced: 0,
      });
      applyCssVars(
        buttonRef.current,
        curState,
        drawLevel,
        flowPhaseRef.current,
        huePhaseRef.current,
        shimmerPhaseRef.current,
        speakPhaseRef.current,
        false,
      );
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [state, reducedMotion, hasWebGL]);

  // Under reduced motion, smoothly track mic level into ring/brightness without travelling animation
  useEffect(() => {
    if (!reducedMotion || state !== "listening") return;
    const surface = surfaceRef.current;
    const mode = STATE_MODES.listening;

    if (Math.abs(smoothedLevelRef.current - clampedLevel) < 0.002) {
      smoothedLevelRef.current = clampedLevel;
      surface?.draw(clampedLevel, { phase: 0, mode, reduced: 1 });
      applyCssVars(buttonRef.current, "listening", clampedLevel, 0, 0, 0, 0, true);
      return;
    }

    let raf = 0;
    let lastNow = performance.now();
    const settle = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      const target = levelRef.current;
      const cur = smoothedLevelRef.current;
      const tau = target >= cur ? ATTACK_TAU_S : RELEASE_TAU_S;
      const alpha = 1 - Math.exp(-dt / tau);
      let next = cur + (target - cur) * alpha;
      const done = Math.abs(target - next) < 0.002;
      if (done) next = target;
      smoothedLevelRef.current = next;
      surface?.draw(next, { phase: 0, mode, reduced: 1 });
      applyCssVars(buttonRef.current, "listening", next, 0, 0, 0, 0, true);
      if (!done) raf = requestAnimationFrame(settle);
    };
    raf = requestAnimationFrame(settle);
    return () => cancelAnimationFrame(raf);
  }, [clampedLevel, state, reducedMotion, hasWebGL]);

  const accessibleName = ariaLabelProp ?? DEFAULT_ARIA_LABELS[state];

  return (
    <button
      ref={buttonRef}
      type="button"
      className={`voice-pill voice-pill--${size}${hasWebGL ? "" : " voice-pill--css-fallback"}`}
      data-state={state}
      data-size={size}
      data-level={clampedLevel.toFixed(4)}
      aria-label={accessibleName}
      title={size === "compact" ? accessibleName : undefined}
      aria-pressed={state === "listening" || state === "speaking"}
      aria-busy={state === "transcribing"}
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
