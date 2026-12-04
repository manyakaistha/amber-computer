import { useCallback, useEffect, useRef, useState } from "react";
import { authHeaders } from "../api";
import "./VoiceBead.css";

type Phase = "idle" | "permission" | "listening" | "transcribing" | "error";
export interface VoiceBeadProps {
  onTranscript(text: string): void;
  available: boolean;
  provider?: string | null;
  disabled?: boolean;
  onActiveChange?(active: boolean): void;
}

const MAX_BYTES = 8 * 1024 * 1024;
const MAX_MS = 90_000;

export interface BeadDrawOptions {
  phase?: number;
  mode?: number;
  huePhase?: number;
  shimmer?: number;
  reduced?: number;
  cornerRatio?: number;
}

export interface BeadSurface {
  draw: (level: number, options?: BeadDrawOptions) => void;
  dispose: () => void;
}

/** An optional WebGL surface. A CSS bead remains visible when WebGL is unavailable. */
export function setupBead(canvas: HTMLCanvasElement): BeadSurface | null {
  const gl = canvas.getContext("webgl", { alpha: true, antialias: true });
  if (!gl) return null;
  const shader = (kind: number, source: string) => {
    const result = gl.createShader(kind);
    if (!result) return null;
    gl.shaderSource(result, source);
    gl.compileShader(result);
    if (!gl.getShaderParameter(result, gl.COMPILE_STATUS)) {
      gl.deleteShader(result);
      return null;
    }
    return result;
  };
  const vertex = shader(
    gl.VERTEX_SHADER,
    "attribute vec2 p; void main(){gl_Position=vec4(p,0.,1.);}",
  );
  const fragment = shader(
    gl.FRAGMENT_SHADER,
    `precision mediump float;
    uniform float level;
    uniform vec2 resolution;
    uniform float phase;
    uniform float stateMode;
    uniform float huePhase;
    uniform float shimmer;
    uniform float reduced;
    uniform float cornerRatio;

    float blobField(vec2 p, vec2 center, vec2 radii) {
      vec2 d = (p - center) / radii;
      return exp(-dot(d, d));
    }

    void main(){
      vec2 uv = (gl_FragCoord.xy / resolution) * 2.0 - 1.0;
      float aspect = resolution.x / max(resolution.y, 1.0);
      vec2 p = vec2(uv.x * aspect, uv.y);
      float span = max(0.0, aspect - 1.0);
      float rc = clamp(cornerRatio, 0.08, 1.0);
      float r = 0.0;
      float edge = 1.0;
      if (rc > 0.985) {
        vec2 q = vec2(p.x - clamp(p.x, -span, span), p.y);
        r = length(q);
        float angle = atan(q.y, q.x);
        float activeListen = (stateMode > 5.5) ? 1.0 : 0.0;
        float radius = 0.965 + (1.0 - reduced) * activeListen * level *
          (0.024 * sin(angle * 3.0 + phase * 1.4) + 0.012 * cos(angle * 5.0 - phase * 0.9));
        edge = 1.0 - smoothstep(radius - 0.05, radius + 0.01, r);
      } else {
        vec2 halfBox = vec2(max(aspect, 0.01), 1.0);
        float effRc = min(rc, min(halfBox.x, halfBox.y) * 0.98);
        vec2 qBox = abs(p) - (halfBox - vec2(effRc));
        float sdf = length(max(qBox, 0.0)) + min(max(qBox.x, qBox.y), 0.0) - effRc;
        r = clamp(1.0 + sdf, 0.0, 1.2);
        edge = 1.0;
      }

      float xNorm = p.x / max(aspect, 1.0);
      vec2 np = vec2(xNorm, p.y);
      float baseW = clamp((xNorm - p.y) * 0.34 + 0.46, 0.0, 1.0);
      vec3 lavender = vec3(0.66, 0.45, 0.76);
      vec3 amber = vec3(0.95, 0.64, 0.31);
      vec3 c = mix(lavender, amber, baseW);

      vec2 restSpecPos = vec2(-span * 0.55 - 0.30, 0.37);
      vec2 restSpecDelta = p - restSpecPos;
      restSpecDelta.x /= (1.0 + span * 0.35);
      float restSpec = pow(max(0.0, 1.0 - length(restSpecDelta) * 1.55), 3.0) * 0.75;

      if (stateMode > 5.5) {
        if (reduced < 0.5) {
          float energy = clamp(level, 0.0, 1.0);
          float warpAmp = 0.06 + energy * 0.36;
          vec2 wp = np + vec2(
            warpAmp * sin(np.y * 2.6 + phase * 1.15) + warpAmp * 0.45 * cos(np.x * 3.1 - phase * 0.8),
            warpAmp * 0.70 * cos(np.x * 2.8 - phase * 1.05)
          );

          vec2 c1 = vec2(sin(phase * 0.82) * 0.76, cos(phase * 0.61) * 0.46);
          vec2 c2 = vec2(cos(phase * 0.69 + 2.1) * 0.78, sin(phase * 0.91 + 0.7) * 0.48);
          vec2 c3 = vec2(sin(phase * 1.17 + 4.0) * 0.68, cos(phase * 0.85 + 2.5) * 0.42);

          float rScale = mix(0.96, 0.62, energy);
          float w1 = blobField(wp, c1, vec2(0.75 * rScale, 0.85 * rScale)) * (0.65 + energy * 1.10);
          float w2 = blobField(wp, c2, vec2(0.78 * rScale, 0.88 * rScale)) * (0.65 + energy * 0.95);
          float w3 = blobField(wp, c3, vec2(0.62 * rScale, 0.74 * rScale)) * (0.35 + energy * 1.45);
          float wBase = 0.45;
          float wSum = w1 + w2 + w3 + wBase;

          float h1 = 0.5 + 0.5 * sin(huePhase * 0.9);
          float h2 = 0.5 + 0.5 * cos(huePhase * 0.7 + 1.4);
          vec3 col1 = mix(vec3(0.95, 0.62, 0.26), vec3(1.00, 0.80, 0.36), clamp(h1 * 0.5 + energy * 0.6, 0.0, 1.0));
          vec3 col2 = mix(vec3(0.64, 0.43, 0.80), vec3(0.88, 0.44, 0.68), clamp(h2 * 0.55 + energy * 0.45, 0.0, 1.0));
          vec3 col3 = mix(vec3(0.96, 0.48, 0.38), vec3(1.00, 0.72, 0.42), energy);
          vec3 colBase = mix(lavender, amber, 0.5 + 0.35 * sin(wp.x * 1.4 + phase * 0.5));

          c = (col1 * w1 + col2 * w2 + col3 * w3 + colBase * wBase) / max(wSum, 0.001);

          vec2 specPos = vec2(sin(phase * 0.68) * (span * 0.82 + 0.48), 0.24 + 0.26 * cos(phase * 0.96));
          vec2 specDelta = p - specPos;
          specDelta.x /= (1.0 + span * 0.35);
          float travelSpec = pow(max(0.0, 1.0 - length(specDelta) * mix(1.55, 1.10, energy)), 2.6) * (0.32 + energy * 0.72);

          float ribbon = exp(-pow(sin(xNorm * 2.2 - phase * 1.25 + p.y * 0.9), 2.0) * 5.0) * (0.04 + energy * 0.32);
          c = mix(c, vec3(1.0, 0.96, 0.84), clamp(travelSpec + ribbon, 0.0, 0.92));

          float rimGlow = smoothstep(0.55, 0.97, r) * energy * 0.30;
          c = c * (0.96 + energy * 0.22) + vec3(1.0, 0.84, 0.50) * rimGlow;
        } else {
          c = mix(c, vec3(1.0, 0.91, 0.72), restSpec);
          c = mix(c, vec3(1.0, 0.84, 0.50), level * 0.14);
          c *= (1.0 + level * 0.07);
          float ringBand = smoothstep(0.72, 0.86, r) * (1.0 - smoothstep(0.93, 0.99, r));
          c = mix(c, vec3(1.0, 0.92, 0.68), ringBand * (0.12 + level * 0.78));
        }
      } else if (stateMode > 2.5 && stateMode < 3.5) {
        vec3 tealDeep = vec3(0.14, 0.44, 0.52);
        vec3 tealBright = vec3(0.30, 0.68, 0.74);
        vec3 goldWarm = vec3(0.96, 0.68, 0.34);
        if (reduced < 0.5) {
          float cadence = 0.5 + 0.5 * sin(phase * 2.1);
          float harmonic = 0.5 + 0.5 * cos(phase * 4.2 + 0.6);
          float wave = cos(xNorm * 3.14159 * (1.1 + 0.2 * cadence) - phase * 0.4) * 0.5 + 0.5;
          float radialPulse = exp(-dot(np * vec2(1.0 - 0.25 * cadence, 1.1), np) * (1.8 - 0.6 * cadence));
          c = mix(tealDeep, goldWarm, clamp(baseW * 0.65 + wave * 0.35, 0.0, 1.0));
          c = mix(c, tealBright, radialPulse * (0.35 + 0.35 * cadence));
          c = mix(c, vec3(0.86, 0.97, 0.96), pow(radialPulse, 2.0) * (0.18 + 0.26 * harmonic));
          c = mix(c, vec3(1.0, 0.94, 0.84), restSpec * (0.65 + 0.25 * cadence));
        } else {
          c = mix(tealDeep, goldWarm, clamp(baseW * 0.7 + 0.15, 0.0, 1.0));
          c = mix(c, vec3(1.0, 0.92, 0.80), restSpec * 0.8);
        }
      } else if (stateMode > 0.5 && stateMode < 1.5) {
        vec3 misty = mix(vec3(0.62, 0.57, 0.75), vec3(0.88, 0.70, 0.53), baseW);
        c = mix(misty, vec3(1.0, 0.94, 0.84), restSpec * 0.75);
        if (reduced < 0.5) {
          float sweepPos = fract(shimmer) * 2.6 - 1.3;
          float dSweep = (xNorm - p.y * 0.25) - sweepPos;
          float band = exp(-dSweep * dSweep * 8.5);
          c = mix(c, vec3(0.92, 0.97, 0.98), band * 0.42);
        }
      } else if (stateMode > 1.5 && stateMode < 2.5) {
        vec3 settled = mix(vec3(0.68, 0.56, 0.74), vec3(0.96, 0.74, 0.44), baseW);
        c = mix(settled, vec3(1.0, 0.93, 0.80), restSpec * 0.8);
        if (reduced < 0.5) {
          float sweepPos = fract(shimmer) * 2.6 - 1.3;
          float dSweep = (xNorm - p.y * 0.20) - sweepPos;
          float band = exp(-dSweep * dSweep * 6.5);
          c = mix(c, vec3(1.0, 0.96, 0.86), band * 0.32);
        }
      } else if (stateMode > 3.5 && stateMode < 4.5) {
        c = mix(c, vec3(0.72, 0.31, 0.32), 0.50);
        c = mix(c, vec3(1.0, 0.91, 0.76), restSpec * 0.75);
      } else if (stateMode > 4.5) {
        float lum = dot(c, vec3(0.299, 0.587, 0.114));
        c = mix(vec3(lum), vec3(0.55, 0.58, 0.61), 0.55);
        c = mix(c, vec3(0.95, 0.96, 0.96), restSpec * 0.65);
      } else {
        c = mix(c, vec3(1.0, 0.91, 0.76), restSpec);
      }

      c *= 0.84 + 0.16 * sqrt(max(0.0, 1.0 - min(1.0, r * r)));
      gl_FragColor = vec4(c * edge, edge);
    }`,
  );
  if (!vertex || !fragment) {
    if (vertex) gl.deleteShader(vertex);
    if (fragment) gl.deleteShader(fragment);
    return null;
  }
  const program = gl.createProgram();
  const buffer = gl.createBuffer();
  if (!program || !buffer) {
    if (program) gl.deleteProgram(program);
    if (buffer) gl.deleteBuffer(buffer);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    return null;
  }
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteBuffer(buffer);
    gl.deleteProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    return null;
  }
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW,
  );
  const position = gl.getAttribLocation(program, "p");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  const levelUniform = gl.getUniformLocation(program, "level");
  const resolutionUniform = gl.getUniformLocation(program, "resolution");
  const phaseUniform = gl.getUniformLocation(program, "phase");
  const modeUniform = gl.getUniformLocation(program, "stateMode");
  const huePhaseUniform = gl.getUniformLocation(program, "huePhase");
  const shimmerUniform = gl.getUniformLocation(program, "shimmer");
  const reducedUniform = gl.getUniformLocation(program, "reduced");
  const cornerRatioUniform = gl.getUniformLocation(program, "cornerRatio");
  const w = canvas.width || 64;
  const h = canvas.height || 64;
  gl.viewport(0, 0, w, h);
  gl.uniform2f(resolutionUniform, w, h);
  return {
    draw: (level: number, options?: BeadDrawOptions) => {
      const cw = canvas.width || 64;
      const ch = canvas.height || 64;
      gl.viewport(0, 0, cw, ch);
      gl.uniform2f(resolutionUniform, cw, ch);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(levelUniform, level);
      gl.uniform1f(phaseUniform, options?.phase ?? 0);
      gl.uniform1f(modeUniform, options?.mode ?? 0);
      gl.uniform1f(huePhaseUniform, options?.huePhase ?? 0);
      gl.uniform1f(shimmerUniform, options?.shimmer ?? 0);
      gl.uniform1f(reducedUniform, options?.reduced ?? 0);
      gl.uniform1f(cornerRatioUniform, options?.cornerRatio ?? 1.0);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    },
    dispose: () => {
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vertex);
      gl.deleteShader(fragment);
    },
  };
}

export function VoiceBead({
  onTranscript,
  onActiveChange,
  available,
  provider,
  disabled = false,
}: VoiceBeadProps) {
  const [phase, setPhaseState] = useState<Phase>("idle");
  const [error, setError] = useState("");
  const phaseRef = useRef<Phase>("idle");
  const onTranscriptRef = useRef(onTranscript);
  onTranscriptRef.current = onTranscript;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const onActiveChangeRef = useRef(onActiveChange);
  onActiveChangeRef.current = onActiveChange;
  const drawRef = useRef<BeadSurface["draw"] | null>(null);
  const generation = useRef(0);
  const stream = useRef<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const audio = useRef<AudioContext | null>(null);
  const animation = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const held = useRef(false);
  const suppressClick = useRef(false);
  const stopAfterPermission = useRef(false);
  const abort = useRef<AbortController | null>(null);

  const setPhase = useCallback((value: Phase) => {
    phaseRef.current = value;
    setPhaseState(value);
    onActiveChangeRef.current?.(
      value === "permission" ||
        value === "listening" ||
        value === "transcribing",
    );
  }, []);
  const releaseCapture = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    cancelAnimationFrame(animation.current);
    animation.current = 0;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    if (audio.current) void audio.current.close().catch(() => {});
    audio.current = null;
    drawRef.current?.(0);
    if (buttonRef.current) buttonRef.current.dataset.level = "0";
  }, []);
  const cancel = useCallback(
    (update = true) => {
      if (holdTimer.current || held.current) suppressClick.current = true;
      if (holdTimer.current) clearTimeout(holdTimer.current);
      holdTimer.current = null;
      held.current = false;
      generation.current++;
      abort.current?.abort();
      abort.current = null;
      const active = recorder.current;
      recorder.current = null;
      if (active && active.state !== "inactive") {
        active.ondataavailable = null;
        active.onstop = null;
        active.stop();
      }
      releaseCapture();
      stopAfterPermission.current = false;
      if (update) {
        setError("");
        setPhase("idle");
      } else onActiveChangeRef.current?.(false);
    },
    [releaseCapture, setPhase],
  );
  const stop = useCallback(() => {
    if (phaseRef.current === "permission") {
      stopAfterPermission.current = true;
      return;
    }
    if (phaseRef.current !== "listening") return;
    setPhase("transcribing");
    const active = recorder.current;
    if (active && active.state !== "inactive") active.stop();
    releaseCapture();
  }, [releaseCapture, setPhase]);
  const start = useCallback(async () => {
    if (
      document.hidden ||
      !available ||
      disabled ||
      (phaseRef.current !== "idle" && phaseRef.current !== "error")
    )
      return;
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setError("Microphone recording is not supported here.");
      setPhase("error");
      return;
    }
    const run = ++generation.current;
    setError("");
    setPhase("permission");
    stopAfterPermission.current = false;
    try {
      const input = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (run !== generation.current) {
        input.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = input;
      const type = [
        "audio/webm;codecs=opus",
        "audio/ogg;codecs=opus",
        "audio/mp4",
      ].find((t) => MediaRecorder.isTypeSupported(t));
      const recording = type
        ? new MediaRecorder(input, { mimeType: type })
        : new MediaRecorder(input);
      recorder.current = recording;
      const chunks: Blob[] = [];
      let size = 0;
      recording.ondataavailable = (event) => {
        if (run !== generation.current || !event.data.size) return;
        size += event.data.size;
        if (size > MAX_BYTES) {
          cancel();
          setError("Recording exceeded 8 MB. Please try a shorter message.");
          setPhase("error");
          return;
        }
        chunks.push(event.data);
      };
      recording.onerror = () => {
        if (run !== generation.current) return;
        cancel();
        setError("Recording failed. Please try again.");
        setPhase("error");
      };
      recording.onstop = async () => {
        if (run !== generation.current) return;
        recorder.current = null;
        if (!chunks.length) {
          setError("No audio was recorded. Please try again.");
          setPhase("error");
          return;
        }
        const mime = recording.mimeType.split(";")[0] || "audio/webm";
        const form = new FormData();
        form.append(
          "file",
          new Blob(chunks, { type: mime }),
          "voice." +
            (mime.includes("ogg")
              ? "ogg"
              : mime.includes("mp4")
                ? "mp4"
                : "webm"),
        );
        const controller = new AbortController();
        abort.current = controller;
        try {
          const response = await fetch("/api/assistant/transcribe", {
            method: "POST",
            headers: authHeaders({ Accept: "application/json" }),
            body: form,
            signal: controller.signal,
          });
          const result: unknown = await response.json();
          if (
            !response.ok ||
            !result ||
            typeof result !== "object" ||
            !("text" in result) ||
            typeof result.text !== "string"
          )
            throw new Error("transcription failed");
          if (run !== generation.current) return;
          onTranscriptRef.current(result.text);
          setPhase("idle");
        } catch {
          if (run !== generation.current || controller.signal.aborted) return;
          setError("Could not transcribe that recording. Please try again.");
          setPhase("error");
        } finally {
          if (abort.current === controller) abort.current = null;
        }
      };
      recording.start(250);
      setPhase("listening");
      timer.current = setTimeout(stop, MAX_MS);
      try {
        const context = new AudioContext();
        audio.current = context;
        const analyser = context.createAnalyser();
        analyser.fftSize = 256;
        context.createMediaStreamSource(input).connect(analyser);
        const samples = new Uint8Array(analyser.fftSize);
        const reduced = window.matchMedia(
          "(prefers-reduced-motion: reduce)",
        ).matches;
        let smoothed = 0;
        let flowPhase = 0;
        let huePhase = 0;
        let lastAt = performance.now();
        const render = () => {
          if (
            run !== generation.current ||
            phaseRef.current !== "listening" ||
            document.hidden
          )
            return;
          const now = performance.now();
          const dt = Math.min(0.05, Math.max(0.001, (now - lastAt) / 1000));
          lastAt = now;
          analyser.getByteTimeDomainData(samples);
          let sum = 0;
          for (const sample of samples) sum += ((sample - 128) / 128) ** 2;
          const rms = Math.sqrt(sum / samples.length);
          const scaled = Math.min(1, rms * 6.5);
          const tau = scaled >= smoothed ? 0.035 : 0.16;
          smoothed += (scaled - smoothed) * (1 - Math.exp(-dt / tau));
          if (!reduced) {
            flowPhase += dt * (0.65 + smoothed * 4.4);
            huePhase += dt * (0.45 + smoothed * 1.8);
          }
          if (buttonRef.current)
            buttonRef.current.dataset.level = rms.toFixed(4);
          drawRef.current?.(smoothed, {
            phase: flowPhase,
            mode: 6,
            huePhase,
            reduced: reduced ? 1 : 0,
          });
          animation.current = requestAnimationFrame(render);
        };
        render();
      } catch {
        /* Recording is still usable without a visual analyser. */
      }
      if (stopAfterPermission.current) stop();
    } catch {
      if (run !== generation.current) return;
      cancel();
      setError("Microphone access failed. Check your browser permissions.");
      setPhase("error");
    }
  }, [available, cancel, disabled, releaseCapture, setPhase, stop]);

  useEffect(() => {
    const surface = canvasRef.current ? setupBead(canvasRef.current) : null;
    drawRef.current = surface?.draw ?? null;
    drawRef.current?.(0);
    const visibility = () => {
      if (
        document.hidden &&
        (holdTimer.current ||
          (phaseRef.current !== "idle" && phaseRef.current !== "error"))
      )
        cancel();
    };
    const keyboard = (event: KeyboardEvent) => {
      if (
        event.key === "Escape" &&
        (holdTimer.current ||
          (phaseRef.current !== "idle" && phaseRef.current !== "error"))
      ) {
        event.preventDefault();
        cancel();
      }
    };
    document.addEventListener("visibilitychange", visibility);
    document.addEventListener("keydown", keyboard);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      document.removeEventListener("keydown", keyboard);
      cancel(false);
      surface?.dispose();
      drawRef.current = null;
    };
  }, [cancel]);
  useEffect(() => {
    if (
      (disabled || !available) &&
      phaseRef.current !== "idle" &&
      phaseRef.current !== "error"
    )
      cancel();
  }, [available, disabled, cancel]);

  const active = phase === "listening" || phase === "permission";
  const label =
    phase === "permission"
      ? "Allow microphone access"
      : phase === "listening"
        ? "Stop dictation"
        : phase === "transcribing"
          ? "Transcribing…"
          : "Dictate";
  return (
    <div className="voice-bead-control" data-phase={phase}>
      <button
        ref={buttonRef}
        data-level="0"
        className="voice-bead-button"
        type="button"
        disabled={!available || disabled || phase === "transcribing"}
        aria-label={label}
        aria-pressed={active}
        title={
          !available
            ? "Dictation unavailable"
            : `${label}${provider ? ` · ${provider}` : ""}`
        }
        onPointerDown={(event) => {
          if (event.button !== 0 || active) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          suppressClick.current = false;
          held.current = false;
          holdTimer.current = setTimeout(() => {
            held.current = true;
            void start();
          }, 350);
        }}
        onPointerUp={() => {
          if (holdTimer.current) clearTimeout(holdTimer.current);
          holdTimer.current = null;
          if (held.current) stop();
        }}
        onPointerCancel={() => {
          if (holdTimer.current) clearTimeout(holdTimer.current);
          holdTimer.current = null;
          if (held.current) cancel();
        }}
        onClick={() => {
          if (suppressClick.current) {
            suppressClick.current = false;
            return;
          }
          if (held.current) {
            held.current = false;
            return;
          }
          if (active) stop();
          else void start();
        }}
      >
        <span className="voice-bead-orb">
          <canvas ref={canvasRef} width={64} height={64} aria-hidden="true" />
        </span>
        <span className="voice-bead-label">
          {phase === "listening" ? "Listening · Stop" : label}
        </span>
      </button>
      {(active || phase === "transcribing") && (
        <button
          className="voice-bead-cancel"
          type="button"
          onClick={() => cancel()}
        >
          Cancel
        </button>
      )}
      <span className="voice-bead-status" role="status" aria-live="polite">
        {phase === "listening"
          ? "Listening"
          : phase === "permission"
            ? "Waiting for microphone"
            : phase === "transcribing"
              ? "Transcribing"
              : phase === "error"
                ? error
                : ""}
      </span>
    </div>
  );
}
