import { PRODUCT_NAME } from "../brand";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { type BeadSurface, setupBead } from "./VoiceBead";
import type { VoiceState } from "./useVoiceSession";
import "./VoicePill.css";

export type VoicePillSize = "gem" | "hero" | "compact";

export interface VoicePillProps {
  state: VoiceState;
  level: number;
  size?: VoicePillSize;
  covered?: boolean;
  disabled?: boolean;
  onActivate: () => void;
  onStop?: () => void;
  composerRef?: React.RefObject<HTMLElement | null>;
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
const GEM_SIZE = 48;
const GROW_DURATION_MS = 560;
const SHRINK_DURATION_MS = 500;
const REDUCED_FADE_MS = 140;

function dampedSpring(tSec: number, zeta: number, omegaN: number): number {
  const omegaD = omegaN * Math.sqrt(Math.max(0.0001, 1 - zeta * zeta));
  const decay = Math.exp(-zeta * omegaN * tSec);
  return (
    1 -
    decay *
      (Math.cos(omegaD * tSec) +
        (zeta / Math.sqrt(Math.max(0.0001, 1 - zeta * zeta))) *
          Math.sin(omegaD * tSec))
  );
}

function buildGrowKeyframes(
  compW: number,
  compH: number,
  compR: number,
  borderLeft: number,
  borderTop: number,
): Keyframe[] {
  const gemW = GEM_SIZE;
  const gemH = GEM_SIZE;
  const gemR = GEM_SIZE / 2;
  const gemCy = 0;
  const covCy = compH / 2;
  const steps = 30;
  const frames: Keyframe[] = [];
  const durationS = GROW_DURATION_MS / 1000;

  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const s = i === steps ? 1 : dampedSpring(u * durationS, 0.7, 19.6);
    let w: number;
    let h: number;
    let cy: number;
    let r: number;
    if (s <= 1) {
      w = gemW + (compW - gemW) * s;
      h = gemH + (compH - gemH) * s;
      cy = gemCy + (covCy - gemCy) * s;
      r = gemR + (compR - gemR) * s;
    } else {
      const over = s - 1;
      w = compW * (1 + over);
      h = compH * (1 + over);
      cy = covCy;
      r = compR * (1 + over * 0.45);
    }
    frames.push({
      left: `${(compW / 2 - w / 2 - borderLeft).toFixed(2)}px`,
      top: `${(cy - h / 2 - borderTop).toFixed(2)}px`,
      width: `${w.toFixed(2)}px`,
      height: `${h.toFixed(2)}px`,
      borderRadius: `${Math.max(gemR, r).toFixed(2)}px`,
    });
  }
  return frames;
}

function buildShrinkKeyframes(
  startW: number,
  startH: number,
  compW: number,
  compH: number,
  compR: number,
  borderLeft: number,
  borderTop: number,
): Keyframe[] {
  const gemW = GEM_SIZE;
  const gemH = GEM_SIZE;
  const gemR = GEM_SIZE / 2;
  const gemCy = 0;
  const startCy = startH / 2;
  const steps = 28;
  const frames: Keyframe[] = [];
  const durationS = SHRINK_DURATION_MS / 1000;
  const finalW = Math.max(compW, gemW);
  void compH;

  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const sRev = i === steps ? 0 : 1 - dampedSpring(u * durationS, 0.78, 21.0);
    let w: number;
    let h: number;
    let cy: number;
    let r: number;
    if (sRev >= 0) {
      w = gemW + (startW - gemW) * sRev;
      h = gemH + (startH - gemH) * sRev;
      cy = gemCy + (startCy - gemCy) * sRev;
      r = gemR + (compR - gemR) * sRev;
    } else {
      const bounce = sRev * 1.6;
      w = gemW * (1 + bounce);
      h = gemH * (1 + bounce);
      cy = gemCy;
      r = w / 2;
    }
    frames.push({
      left: `${(finalW / 2 - w / 2 - borderLeft).toFixed(2)}px`,
      top: `${(cy - h / 2 - borderTop).toFixed(2)}px`,
      width: `${w.toFixed(2)}px`,
      height: `${h.toFixed(2)}px`,
      borderRadius: `${Math.max(r, 12).toFixed(2)}px`,
    });
  }
  return frames;
}

function applyCssVars(
  container: HTMLElement | null,
  state: VoiceState,
  level: number,
  flowPhase: number,
  huePhase: number,
  shimmerPhase: number,
  speakPhase: number,
  reduced: boolean,
): void {
  if (!container) return;
  const s = container.style;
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

function StateCue({ state }: { state: VoiceState }) {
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
            strokeWidth="1.9"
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
  size = "gem",
  covered: coveredProp,
  disabled = false,
  onActivate,
  onStop,
  composerRef,
  "aria-label": ariaLabelProp,
}: VoicePillProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const beadRef = useRef<HTMLSpanElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gemButtonRef = useRef<HTMLButtonElement>(null);
  const stopButtonRef = useRef<HTMLButtonElement>(null);
  const surfaceRef = useRef<BeadSurface | null>(null);
  const animRef = useRef<Animation | null>(null);

  const isCovered =
    coveredProp ??
    (size === "gem" && (state === "listening" || state === "transcribing"));

  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false,
  );
  const [hasWebGL, setHasWebGL] = useState(true);
  const [liveStatus, setLiveStatus] = useState("");
  const [morphUntil, setMorphUntil] = useState(0);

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
  const prevCoveredRef = useRef(isCovered);
  const prevStateRef = useRef<VoiceState>(state);
  const coveredRectRef = useRef<{ width: number; height: number } | null>(null);
  const hadCoverFocusRef = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function")
      return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const syncCanvasGeometry = useCallback((): number => {
    const bead = beadRef.current;
    const canvas = canvasRef.current;
    if (!bead || !canvas) return 1.0;
    const rect = bead.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return 1.0;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const targetW = Math.max(48, Math.round(rect.width * dpr));
    const targetH = Math.max(48, Math.round(rect.height * dpr));
    if (Math.abs(canvas.width - targetW) > 1 || Math.abs(canvas.height - targetH) > 1) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const radiusPx =
      parseFloat(getComputedStyle(bead).borderTopLeftRadius) ||
      rect.height * 0.5;
    const halfMin = Math.max(1, Math.min(rect.width, rect.height) * 0.5);
    return Math.max(0.1, Math.min(1.0, radiusPx / halfMin));
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const surface = setupBead(canvas);
    surfaceRef.current = surface;
    setHasWebGL(Boolean(surface));
    const cornerRatio = syncCanvasGeometry();
    surface?.draw(
      stateRef.current === "listening" ? smoothedLevelRef.current : 0,
      {
        phase: flowPhaseRef.current,
        mode: STATE_MODES[stateRef.current],
        huePhase: huePhaseRef.current,
        shimmer: shimmerPhaseRef.current,
        reduced: reducedRef.current ? 1 : 0,
        cornerRatio,
      },
    );
    return () => {
      surface?.dispose();
      surfaceRef.current = null;
    };
  }, [syncCanvasGeometry]);

  // Announce voice state changes cleanly for screen readers.
  useEffect(() => {
    const prev = prevStateRef.current;
    prevStateRef.current = state;
    if (prev === state) return;
    if (state === "listening") {
      setLiveStatus("Listening started");
    } else if (state === "transcribing") {
      setLiveStatus("Transcribing speech");
    } else if (state === "speaking") {
      setLiveStatus(`${PRODUCT_NAME} is speaking`);
    } else if (state === "denied") {
      setLiveStatus("Microphone access denied");
    } else if (state === "error") {
      setLiveStatus("Voice unavailable");
    } else if (state === "pending-send") {
      setLiveStatus("");
    } else if (
      state === "idle" &&
      (prev === "listening" || prev === "transcribing" || prev === "speaking")
    ) {
      setLiveStatus("Voice stopped");
    } else {
      setLiveStatus("");
    }
  }, [state]);

  // Track covered composer dimensions while covered so shrink starts seamlessly.
  useEffect(() => {
    if (!isCovered) return;
    const container = containerRef.current;
    const composer =
      composerRef?.current ??
      container?.closest<HTMLElement>(".chat-composer") ??
      container?.parentElement;
    if (!composer) return;
    const record = () => {
      const r = composer.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        coveredRectRef.current = { width: r.width, height: r.height };
      }
    };
    record();
    const ro = new ResizeObserver(record);
    ro.observe(composer);
    return () => ro.disconnect();
  }, [isCovered, composerRef]);

  // Morph animation & focus handoff between gem and covered composer surface.
  useLayoutEffect(() => {
    const wasCovered = prevCoveredRef.current;
    prevCoveredRef.current = isCovered;
    if (wasCovered === isCovered) return;

    const container = containerRef.current;
    const composer =
      composerRef?.current ??
      container?.closest<HTMLElement>(".chat-composer") ??
      container?.parentElement;

    if (isCovered) {
      hadCoverFocusRef.current = true;
      stopButtonRef.current?.focus({ preventScroll: true });
    } else {
      if (hadCoverFocusRef.current) {
        hadCoverFocusRef.current = false;
        gemButtonRef.current?.focus({ preventScroll: true });
      }
    }

    if (!container || !composer) return;
    animRef.current?.cancel();
    animRef.current = null;

    if (reducedMotion) {
      if (isCovered) {
        animRef.current = container.animate(
          [{ opacity: 0.25 }, { opacity: 1 }],
          { duration: REDUCED_FADE_MS, easing: "ease-out" },
        );
      } else {
        animRef.current = container.animate(
          [{ opacity: 0.65 }, { opacity: 1 }],
          { duration: REDUCED_FADE_MS, easing: "ease-out" },
        );
      }
      return;
    }

    const compRect = composer.getBoundingClientRect();
    const cs = getComputedStyle(composer);
    const compR = parseFloat(cs.borderTopLeftRadius) || 30;
    const borderLeft = parseFloat(cs.borderLeftWidth) || 0;
    const borderTop = parseFloat(cs.borderTopWidth) || 0;

    if (isCovered) {
      coveredRectRef.current = { width: compRect.width, height: compRect.height };
      const keyframes = buildGrowKeyframes(
        compRect.width,
        compRect.height,
        compR,
        borderLeft,
        borderTop,
      );
      const anim = container.animate(keyframes, {
        duration: GROW_DURATION_MS,
        easing: "linear",
      });
      animRef.current = anim;
      setMorphUntil(performance.now() + GROW_DURATION_MS + 40);
    } else {
      const prev = coveredRectRef.current ?? {
        width: compRect.width,
        height: compRect.height,
      };
      const keyframes = buildShrinkKeyframes(
        prev.width,
        prev.height,
        compRect.width,
        compRect.height,
        compR,
        borderLeft,
        borderTop,
      );
      const anim = container.animate(keyframes, {
        duration: SHRINK_DURATION_MS,
        easing: "linear",
      });
      animRef.current = anim;
      setMorphUntil(performance.now() + SHRINK_DURATION_MS + 40);
    }
  }, [isCovered, reducedMotion, composerRef]);

  useEffect(() => {
    const surface = surfaceRef.current;
    const mode = STATE_MODES[state];
    const now = performance.now();
    const morphActive = !reducedMotion && morphUntil > now;

    if (
      !morphActive &&
      (state === "idle" || state === "error" || state === "denied")
    ) {
      smoothedLevelRef.current = 0;
      const cornerRatio = syncCanvasGeometry();
      surface?.draw(0, {
        phase: 0,
        mode,
        huePhase: 0,
        shimmer: 0,
        reduced: reducedMotion ? 1 : 0,
        cornerRatio,
      });
      applyCssVars(containerRef.current, state, 0, 0, 0, 0, 0, reducedMotion);
      return;
    }

    if (reducedMotion) {
      const target = state === "listening" ? levelRef.current : 0;
      if (state === "listening" && smoothedLevelRef.current === 0 && target > 0) {
        smoothedLevelRef.current = target;
      } else if (state !== "listening") {
        smoothedLevelRef.current = 0;
      }
      const cornerRatio = syncCanvasGeometry();
      surface?.draw(smoothedLevelRef.current, {
        phase: 0,
        mode,
        huePhase: 0,
        shimmer: 0,
        reduced: 1,
        cornerRatio,
      });
      applyCssVars(
        containerRef.current,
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
    const render = (tickNow: number) => {
      const dt = document.hidden
        ? 0
        : Math.min(0.05, Math.max(0.001, (tickNow - lastNow) / 1000));
      lastNow = tickNow;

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
        flowPhaseRef.current += dt * (0.45 + next * 5.2);
        huePhaseRef.current += dt * (0.4 + next * 2.0);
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
      } else {
        smoothedLevelRef.current = 0;
      }

      const cornerRatio = syncCanvasGeometry();
      surface?.draw(drawLevel, {
        phase,
        mode: curMode,
        huePhase: huePhaseRef.current,
        shimmer: shimmerPhaseRef.current,
        reduced: 0,
        cornerRatio,
      });
      applyCssVars(
        containerRef.current,
        curState,
        drawLevel,
        flowPhaseRef.current,
        huePhaseRef.current,
        shimmerPhaseRef.current,
        speakPhaseRef.current,
        false,
      );

      const staticResting =
        curState === "idle" || curState === "error" || curState === "denied";
      if (staticResting && tickNow >= morphUntil) {
        return;
      }
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [state, reducedMotion, hasWebGL, morphUntil, syncCanvasGeometry]);

  // Under reduced motion, smoothly track mic level into ring/brightness without travelling animation
  useEffect(() => {
    if (!reducedMotion || state !== "listening") return;
    const surface = surfaceRef.current;
    const mode = STATE_MODES.listening;

    if (Math.abs(smoothedLevelRef.current - clampedLevel) < 0.002) {
      smoothedLevelRef.current = clampedLevel;
      const cornerRatio = syncCanvasGeometry();
      surface?.draw(clampedLevel, { phase: 0, mode, reduced: 1, cornerRatio });
      applyCssVars(containerRef.current, "listening", clampedLevel, 0, 0, 0, 0, true);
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
      const cornerRatio = syncCanvasGeometry();
      surface?.draw(next, { phase: 0, mode, reduced: 1, cornerRatio });
      applyCssVars(containerRef.current, "listening", next, 0, 0, 0, 0, true);
      if (!done) raf = requestAnimationFrame(settle);
    };
    raf = requestAnimationFrame(settle);
    return () => cancelAnimationFrame(raf);
  }, [clampedLevel, state, reducedMotion, hasWebGL, syncCanvasGeometry]);

  // Keep canvas geometry crisp when composer resizes under reduced motion or idle
  useEffect(() => {
    const bead = beadRef.current;
    if (!bead) return;
    const ro = new ResizeObserver(() => {
      const cornerRatio = syncCanvasGeometry();
      const cur = stateRef.current;
      surfaceRef.current?.draw(
        cur === "listening" ? smoothedLevelRef.current : 0,
        {
          phase: flowPhaseRef.current,
          mode: STATE_MODES[cur],
          huePhase: huePhaseRef.current,
          shimmer: shimmerPhaseRef.current,
          reduced: reducedRef.current ? 1 : 0,
          cornerRatio,
        },
      );
    });
    ro.observe(bead);
    return () => ro.disconnect();
  }, [syncCanvasGeometry]);

  const accessibleName = ariaLabelProp ?? DEFAULT_ARIA_LABELS[state];
  const handleStop = onStop ?? onActivate;

  return (
    <div
      ref={containerRef}
      className={`voice-pill voice-pill--${size}${isCovered ? " voice-pill--covered" : ""}${hasWebGL ? "" : " voice-pill--css-fallback"}`}
      data-state={state}
      data-size={size}
      data-covered={isCovered ? "true" : "false"}
      data-level={clampedLevel.toFixed(4)}
      onFocus={() => {
        if (isCovered) hadCoverFocusRef.current = true;
      }}
      onBlur={(event) => {
        if (
          isCovered &&
          event.relatedTarget &&
          !event.currentTarget.contains(event.relatedTarget as Node)
        ) {
          hadCoverFocusRef.current = false;
        }
      }}
    >
      <span className="voice-pill-bezel" aria-hidden="true">
        <span ref={beadRef} className="voice-pill-bead">
          <canvas
            ref={canvasRef}
            width={96}
            height={96}
            aria-hidden="true"
          />
          <span className="voice-pill-sheen" />
          {!isCovered && <StateCue state={state} />}
        </span>
      </span>

      {!isCovered ? (
        <button
          ref={gemButtonRef}
          type="button"
          className="voice-gem-button"
          disabled={disabled}
          aria-label={accessibleName}
          title={accessibleName}
          aria-pressed={state === "speaking"}
          aria-busy={false}
          onClick={onActivate}
        />
      ) : (
        <div className="voice-cover-ui">
          <div className="voice-cover-status">
            {state === "listening" ? (
              <>
                <span className="voice-cover-pulse" aria-hidden="true" />
                <span>Listening — speak now</span>
              </>
            ) : (
              <>
                <span className="voice-pill-cue-transcribing voice-cover-dots" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
                <span>Transcribing…</span>
              </>
            )}
          </div>
          <div className="voice-cover-actions">
            <button
              ref={stopButtonRef}
              type="button"
              className="voice-cover-stop"
              aria-label={state === "transcribing" ? "Cancel" : "Stop"}
              onClick={handleStop}
            >
              <span>{state === "transcribing" ? "Cancel" : "Stop"}</span>
              <kbd className="voice-cover-esc" aria-hidden="true">Esc</kbd>
            </button>
          </div>
        </div>
      )}

      <span className="sr" role="status" aria-live="polite" aria-atomic="true" data-voice-announcement>
        {liveStatus}
      </span>
    </div>
  );
}
