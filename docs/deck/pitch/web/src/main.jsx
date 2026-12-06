// Web version of the Tern deck. One spec (build/deck-spec.mjs) drives this page and pitch.pptx.
// Modes (query string):
//   (none)          live: animated ShaderGradient, live liquid glass over it, live liquid-metal marks
//   ?still=1        the baked still of each slide (also used for prefers-reduced-motion and when WebGL fails)
//   ?bake=N         slide N frozen, without native text or screenshots, for build/bake-shaders.mjs
//   ?gradient=NAME  one ShaderGradient family alone, frozen (raw gradient stills); &cfg=<json> overrides
//   ?metal=NAME     one liquid-metal mark alone (look development)
// Keys: arrows / PageUp / PageDown / Space / Home / End; click the right or left third to move.
import React, { useEffect, useLayoutEffect, useRef, useState, Component } from "react";
import { createRoot } from "react-dom/client";
import { useFrame } from "@react-three/fiber";
import { ShaderGradientCanvas, ShaderGradient } from "@shadergradient/react";
import { SLIDES, STAGE, PT, C, FONTS, GRADIENTS, FILL, GLASS, METAL, NATURAL_LINE } from "../../build/deck-spec.mjs";
import { GlassPanel } from "./glass.js";
import { MetalMark } from "./metal.js";

const q = new URLSearchParams(location.search);
const BAKE = q.has("bake") ? Number(q.get("bake")) : null;
const GRAD_ONLY = q.get("gradient");
const METAL_ONLY = q.get("metal");
const CFG = q.has("cfg") ? JSON.parse(q.get("cfg")) : {};
const FROZEN = BAKE !== null || !!GRAD_ONLY || !!METAL_ONLY;
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

function webglOk() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") && document.createElement("canvas").getContext("webgl"));
  } catch {
    return false;
  }
}
const START_STILL = !FROZEN && (q.has("still") || reduced || !webglOk());

const PAD = (n) => String(n).padStart(2, "0");
const ROOT = "..";
const stillSrc = (s) => `${ROOT}/art/bg/slide-${PAD(s.n)}.jpg`;
const charSrc = (name) => `${ROOT}/art/png/char-${name}.png`;
const shotSrc = (key) => `${ROOT}/assets/screens/crops/${key}.png`;
const col = (k) => "#" + (C[k] ?? k);

// ---------- text, from the same runs the pptx uses ----------
function runStyle(base, r) {
  const f = FONTS[r.font ?? base.font ?? "sans"];
  return {
    fontFamily: `"${f.face}"`,
    fontWeight: f.bold ? 700 : 400,
    fontStyle: f.italic ? "italic" : "normal",
    fontSize: (r.size ?? base.size ?? 18) * PT,
    color: col(r.color ?? base.color ?? "PAPER"),
    letterSpacing: (r.track ?? base.track) ? `${(r.track ?? base.track) * PT}px` : undefined,
  };
}
// PowerPoint keeps runs of spaces ("CALLER  ·  TERN"); HTML would collapse them. Make every space but the
// last of a run non-breaking, so the gap survives and lines still break as they do in the pptx.
const keepSpaces = (t) => t.replace(/ {2,}/g, (m) => "\u00a0".repeat(m.length - 1) + " ");

function TextBlock({ b }) {
  const line = (b.line ?? 1) * NATURAL_LINE;
  const box = {
    position: "absolute", left: b.x, top: b.y, width: b.w, height: b.h, display: "flex", flexDirection: "column",
    justifyContent: b.valign === "middle" ? "center" : b.valign === "bottom" ? "flex-end" : "flex-start",
    textAlign: b.align ?? "left", lineHeight: line, margin: 0,
  };
  return (
    <div className="tb" data-id={b.id} style={box}>
      {b.paras.map((p, i) => {
        const runs = typeof p === "string" ? [p] : p;
        return (
          <p key={i} style={{ margin: 0, marginBottom: i < b.paras.length - 1 ? (b.gap ?? 0) * PT : 0 }}>
            {runs.map((r, j) => {
              const run = typeof r === "string" ? { t: r } : r;
              return <span key={j} style={runStyle(b, run)}>{keepSpaces(run.t)}</span>;
            })}
          </p>
        );
      })}
    </div>
  );
}

// ---------- live layers ----------
// Live motion is bounded. ShaderGradient's own clock sets uTime to the elapsed seconds, which starts away
// from the baked pose and wanders further every second (the light drifts under text and turns olive).
// Instead its clock stays off and uTime breathes around the baked value: +/-0.5 over 16 s, a range in
// which the light stays where the bake (and the contrast check) put it.
const BREATH = { amp: 0.5, period: 16 };
function Breathe({ base }) {
  useFrame(({ scene, clock }) => {
    const u = scene.getObjectByName("shadergradient-mesh")?.material?.userData?.uTime;
    if (u) u.value = base + BREATH.amp * Math.sin((2 * Math.PI * clock.getElapsedTime()) / BREATH.period);
  });
  return null;
}

function Gradient({ name, cfg, onCanvas }) {
  const ref = useRef(null);
  const g = { ...GRADIENTS[name], ...cfg, ...CFG };
  useEffect(() => {
    let raf, tries = 0;
    const find = () => {
      const c = ref.current?.querySelector("canvas");
      if (c && c.width > 0) onCanvas(c);
      else if (tries++ < 600) raf = requestAnimationFrame(find);
    };
    find();
    return () => cancelAnimationFrame(raf);
  }, [name]);
  const props = { ...g, animate: "off", enableTransition: false, control: "props" };
  return (
    <div ref={ref} style={{ position: "absolute", inset: 0 }}>
      <ShaderGradientCanvas style={{ position: "absolute", inset: 0 }} pixelDensity={FROZEN ? 1 : Math.min(devicePixelRatio, 1.5)} fov={45} lazyLoad={false} preserveDrawingBuffer pointerEvents="none">
        <ShaderGradient {...props} />
        {!FROZEN && <Breathe base={g.uTime} />}
      </ShaderGradientCanvas>
    </div>
  );
}

function LiveSlide({ s, onReady, onFail }) {
  const glassRefs = useRef([]);
  const metalRefs = useRef([]);
  const [source, setSource] = useState(null);
  useEffect(() => {
    if (!source) return;
    let panels = [], metals = [], raf, last = performance.now(), frames = 0, dead = false;
    try {
      panels = s.glass.map((g, i) => new GlassPanel(glassRefs.current[i], source, { ...GLASS[g.style ?? "smoke"], radius: g.r ?? 28 }));
      metals = s.metal.map((m, i) => new MetalMark(metalRefs.current[i], { mark: m.mark ?? "tern", params: METAL, color1: METAL.color1, color2: METAL.color2, time: METAL.time }));
    } catch (e) {
      console.warn("live layers failed, falling back to stills:", e);
      onFail();
      return;
    }
    const tick = (now) => {
      if (dead) return;
      const dt = FROZEN ? 0 : now - last;
      last = now;
      for (const p of panels) p.render();
      for (const m of metals) m.render(dt);
      frames++;
      if (frames === 45) onReady?.();
      if (!FROZEN || frames < 90) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      panels.forEach((p) => p.destroy());
      metals.forEach((m) => m.destroy());
    };
  }, [source]);
  return (
    <>
      <Gradient name={s.bg} cfg={s.bgCfg} onCanvas={setSource} />
      <Deco s={s} />
      {s.glass.map((g, i) => (
        <div key={"g" + i} ref={(el) => (glassRefs.current[i] = el)} className={`glass glass-${g.style ?? "smoke"}`} style={{ left: g.x, top: g.y, width: g.w, height: g.h, borderRadius: g.r ?? 28 }} />
      ))}
      {s.metal.map((m, i) => (
        <div key={"m" + i} ref={(el) => (metalRefs.current[i] = el)} className="metal" style={{ left: m.x, top: m.y, width: m.size, height: m.size }} />
      ))}
      {s.art.map((a, i) => <img key={"a" + i} className="art" alt="" src={charSrc(a.char)} style={{ left: a.x, top: a.y, height: a.h, width: a.h }} />)}
    </>
  );
}

function Deco({ s }) {
  if (!s.deco.length) return null;
  return (
    <svg className="deco" viewBox={`0 0 ${STAGE.w} ${STAGE.h}`} width={STAGE.w} height={STAGE.h}>
      {s.deco.map((d, i) => (
        <line key={i} x1={d.x1} y1={d.y1} x2={d.x2} y2={d.y2} stroke={col(d.color)} strokeOpacity={d.opacity} strokeWidth={d.width} strokeLinecap="round" />
      ))}
    </svg>
  );
}

class Boundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e) { console.warn("live slide error, using still:", e); this.props.onFail(); }
  render() { return this.state.failed ? null : this.props.children; }
}

function Slide({ s, still, onFail, onReady }) {
  const showContent = BAKE === null;
  return (
    <section className="slide" aria-label={`Slide ${s.n}`} style={{ background: "#" + (FILL[s.bg] ?? C.NIGHT) }}>
      {still ? (
        <img className="still" alt="" src={stillSrc(s)} onLoad={onReady} />
      ) : (
        <Boundary onFail={onFail}><LiveSlide s={s} onReady={onReady} onFail={onFail} /></Boundary>
      )}
      {showContent && s.shots.map((sh) => <img key={sh.key} className="shot" alt={sh.alt} src={shotSrc(sh.key)} style={{ left: sh.x, top: sh.y, width: sh.w, height: sh.h }} />)}
      {showContent && s.text.map((b) => <TextBlock key={b.id} b={b} />)}
    </section>
  );
}

// ---------- stage ----------
function useFit() {
  const [k, setK] = useState(1);
  useLayoutEffect(() => {
    const fit = () => setK(FROZEN ? innerWidth / STAGE.w : Math.min(innerWidth / STAGE.w, innerHeight / STAGE.h));
    fit();
    addEventListener("resize", fit);
    return () => removeEventListener("resize", fit);
  }, []);
  return k;
}

function GradientOnly({ name }) {
  return (
    <div style={{ position: "fixed", inset: 0 }}>
      <Gradient name={name} onCanvas={() => setTimeout(() => (window.__deckReady = true), 1500)} />
    </div>
  );
}

function MetalOnly({ name }) {
  const ref = useRef(null);
  useEffect(() => {
    const m = new MetalMark(ref.current, { mark: name, params: { ...METAL, ...CFG }, color1: CFG.color1 ?? METAL.color1, color2: CFG.color2 ?? METAL.color2, time: CFG.time ?? METAL.time });
    m.render(0);
    setTimeout(() => { m.render(0); window.__deckReady = true; }, 300);
  }, []);
  const side = Math.min(innerWidth, innerHeight) * 0.8;
  return <div style={{ position: "fixed", inset: 0, background: CFG.bg ?? "#0a2a2d" }}><div ref={ref} style={{ position: "absolute", left: (innerWidth - side) / 2, top: (innerHeight - side) / 2, width: side, height: side }} /></div>;
}

function Deck() {
  const k = useFit();
  const initial = BAKE ?? (Number(location.hash.slice(1)) || 1);
  const [i, setI] = useState(Math.min(Math.max(initial, 1), SLIDES.length) - 1);
  const [still, setStill] = useState(START_STILL);
  useEffect(() => {
    if (BAKE !== null) return;
    history.replaceState(null, "", "#" + (i + 1));
    document.title = `Tern — ${i + 1} / ${SLIDES.length}`;
  }, [i]);
  useEffect(() => {
    if (BAKE !== null) return;
    const go = (d) => setI((v) => Math.min(Math.max(v + d, 0), SLIDES.length - 1));
    const key = (e) => {
      if (["ArrowRight", "PageDown", " ", "ArrowDown"].includes(e.key)) { e.preventDefault(); go(1); }
      if (["ArrowLeft", "PageUp", "ArrowUp"].includes(e.key)) { e.preventDefault(); go(-1); }
      if (e.key === "Home") setI(0);
      if (e.key === "End") setI(SLIDES.length - 1);
    };
    const click = (e) => {
      if (e.target.closest("a,button")) return;
      if (e.clientX > innerWidth * 0.66) go(1);
      else if (e.clientX < innerWidth * 0.33) go(-1);
    };
    const hash = () => { const n = Number(location.hash.slice(1)); if (n >= 1 && n <= SLIDES.length) setI(n - 1); };
    addEventListener("keydown", key);
    addEventListener("click", click);
    addEventListener("hashchange", hash);
    return () => { removeEventListener("keydown", key); removeEventListener("click", click); removeEventListener("hashchange", hash); };
  }, []);
  const s = SLIDES[i];
  const ready = () => { if (BAKE !== null) setTimeout(() => (window.__deckReady = true), 400); window.__slideReady = s.n; };
  return (
    <main className="viewport" data-mode={still ? "still" : "live"}>
      <div className="stage" style={{ transform: `translate(-50%, -50%) scale(${k})` }}>
        <Slide key={s.n + (still ? "s" : "l")} s={s} still={still} onFail={() => setStill(true)} onReady={ready} />
      </div>
      {BAKE === null && <p className="sr-only" aria-live="polite">Slide {i + 1} of {SLIDES.length}</p>}
    </main>
  );
}

createRoot(document.getElementById("root")).render(GRAD_ONLY ? <GradientOnly name={GRAD_ONLY} /> : METAL_ONLY ? <MetalOnly name={METAL_ONLY} /> : <Deck />);
