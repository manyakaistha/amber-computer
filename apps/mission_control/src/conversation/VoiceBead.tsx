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

export interface BeadSurface {
  draw: (level: number, options?: { phase?: number; mode?: number }) => void;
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
    void main(){
      vec2 uv=(gl_FragCoord.xy/resolution)*2.0-1.0;
      float aspect=resolution.x/max(resolution.y,1.0);
      vec2 p=vec2(uv.x*aspect,uv.y);
      float span=max(0.0,aspect-1.0);
      vec2 q=vec2(p.x-clamp(p.x,-span,span),p.y);
      float r=length(q);
      float angle=atan(q.y,q.x);
      float radius=.96+level*(.03*sin(angle*3.0+level*4.0+phase)+.015*cos(angle*5.0-phase*.7));
      float edge=1.0-smoothstep(radius-.05,radius+.01,r);
      float xNorm=p.x/max(aspect,1.0);
      float w=clamp((xNorm-p.y)*.33+.43+level*.16+.05*sin(phase*.8),0.0,1.0);
      vec3 c=mix(vec3(.68,.46,.76),vec3(.96,.64,.31),w);
      vec2 specPos=vec2(-span*.55-.30,.37);
      vec2 specDelta=p-specPos;
      specDelta.x/=(1.0+span*.35);
      c=mix(c,vec3(1.0,.91,.76),pow(max(0.0,1.0-length(specDelta)*1.55),3.0)*.8);
      if(stateMode>2.5&&stateMode<3.5){
        c=mix(c,vec3(.16,.44,.52),(1.0-w)*.36);
      }else if(stateMode>0.5&&stateMode<1.5){
        c=mix(c,vec3(.78,.86,.88),.24+.06*sin(phase*1.6));
      }else if(stateMode>1.5&&stateMode<2.5){
        c=mix(c,vec3(.98,.82,.56),.20);
      }else if(stateMode>3.5&&stateMode<4.5){
        c=mix(c,vec3(.72,.31,.32),.50);
      }else if(stateMode>4.5){
        float lum=dot(c,vec3(.299,.587,.114));
        c=mix(vec3(lum),vec3(.55,.58,.61),.55);
      }
      c*=.82+.18*sqrt(max(0.0,1.0-min(1.0,r*r)));
      gl_FragColor=vec4(c*edge,edge);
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
  const w = canvas.width || 64;
  const h = canvas.height || 64;
  gl.viewport(0, 0, w, h);
  gl.uniform2f(resolutionUniform, w, h);
  return {
    draw: (level: number, options?: { phase?: number; mode?: number }) => {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(levelUniform, level);
      gl.uniform1f(phaseUniform, options?.phase ?? 0);
      gl.uniform1f(modeUniform, options?.mode ?? 0);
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
  const drawRef = useRef<((level: number) => void) | null>(null);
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
        const render = () => {
          if (
            run !== generation.current ||
            phaseRef.current !== "listening" ||
            document.hidden
          )
            return;
          analyser.getByteTimeDomainData(samples);
          let sum = 0;
          for (const sample of samples) sum += ((sample - 128) / 128) ** 2;
          const rms = Math.sqrt(sum / samples.length);
          if (buttonRef.current)
            buttonRef.current.dataset.level = rms.toFixed(4);
          drawRef.current?.(reduced ? 0 : Math.min(1, rms * 6));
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
