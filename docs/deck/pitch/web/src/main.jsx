// Interactive WebGL deck + GPU bake mode + Print/PDF multi-page mode for Tern (v3 "Mineral & Abyss").
// Modes (query string):
//   (none)          live: animated ShaderGradient, live liquid-glass-js refraction, live liquid-logo titanium
//   ?still=1        3200x1800 GPU-baked backgrounds + live vector HTML/SVG/screenshots (also reduced-motion & no-WebGL)
//   ?bake=N         slide N GPU layers ONLY (ShaderGradient + liquid-glass + liquid-logo), frozen, for bake-shaders.mjs
//   ?print=1        all 10 slides stacked as exact 1600x900 @page sheets (baked GPU backgrounds + live vector text/SVG)
//   ?gradient=NAME  one ShaderGradient family alone, frozen
//   ?metal=NAME     one liquid-logo mark alone
// Keys: ArrowRight/Left, PageDown/Up, Space, Home, End, N (toggle presenter notes).
import React, { useEffect, useLayoutEffect, useRef, useState, Component } from "react";
import { createRoot } from "react-dom/client";
import { useFrame } from "@react-three/fiber";
import { ShaderGradientCanvas, ShaderGradient } from "@shadergradient/react";
import { SLIDES, STAGE, C, GRADIENTS, FILL, GLASS, METAL } from "../../build/deck-spec.mjs";
import { GlassPanel } from "./glass.js";
import { MetalMark } from "./metal.js";
import { SlideContent } from "./slides.jsx";

const q = new URLSearchParams(location.search);
const BAKE = q.has("bake") ? Number(q.get("bake")) : null;
const PRINT = q.has("print");
const GRAD_ONLY = q.get("gradient");
const METAL_ONLY = q.get("metal");
const CFG = q.has("cfg") ? JSON.parse(q.get("cfg")) : {};
const FROZEN = BAKE !== null || PRINT || !!GRAD_ONLY || !!METAL_ONLY;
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

// Bounded ShaderGradient breathing so contrast stays locked to the baked pose.
const BREATH = { amp: 0.45, period: 16 };
function Breathe({ base }) {
  useFrame(({ scene, clock }) => {
    const u = scene.getObjectByName("shadergradient-mesh")?.material?.userData?.uTime;
    if (u) u.value = base + BREATH.amp * Math.sin((2 * Math.PI * clock.getElapsedTime()) / BREATH.period);
  });
  return null;
}

function Gradient({ name, cfg, onCanvas, masked }) {
  const ref = useRef(null);
  const g = { ...GRADIENTS[name], ...cfg, ...CFG };
  useEffect(() => {
    let raf;
    let tries = 0;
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
    <div ref={ref} className={masked ? "orb-mask" : undefined} style={{ position: "absolute", inset: 0 }}>
      <ShaderGradientCanvas
        style={{ position: "absolute", inset: 0 }}
        pixelDensity={FROZEN ? 1 : Math.min(devicePixelRatio, 1.5)}
        fov={45}
        lazyLoad={false}
        preserveDrawingBuffer
        pointerEvents="none"
      >
        <ShaderGradient {...props} />
        {!FROZEN && <Breathe base={g.uTime} />}
      </ShaderGradientCanvas>
    </div>
  );
}

function LiveGpuLayer({ s, onReady, onFail }) {
  const glassRefs = useRef([]);
  const metalRefs = useRef([]);
  const [source, setSource] = useState(null);

  useEffect(() => {
    if (!source) return;
    let panels = [];
    let metals = [];
    let raf;
    let last = performance.now();
    let frames = 0;
    let dead = false;
    try {
      panels = s.glass.map((g, i) => new GlassPanel(glassRefs.current[i], source, { ...GLASS[g.style ?? "ember"], radius: g.r ?? 24 }));
      metals = s.metal.map((m, i) => new MetalMark(metalRefs.current[i], { mark: m.mark ?? "tern", params: METAL, color1: METAL.color1, color2: METAL.color2, time: METAL.time }));
    } catch (e) {
      console.warn("live GPU layers failed, falling back to stills:", e);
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
      <Gradient name={s.bg} cfg={s.bgCfg} onCanvas={setSource} masked={s.bg === "acoustic"} />
      {s.theme === "dark" && s.bg !== "acoustic" && (
        <div className={s.n === 1 ? "read-scrim" : s.n === 10 ? "read-scrim close" : "read-scrim soft"} />
      )}
      <div className={s.theme === "light" ? "grain-layer light" : "grain-layer"} />
      {s.glass.map((g, i) => (
        <div
          key={"g" + i}
          ref={(el) => (glassRefs.current[i] = el)}
          className={`glass glass-${g.style ?? "ember"}`}
          style={{ left: g.x, top: g.y, width: g.w, height: g.h, borderRadius: g.r ?? 24 }}
        />
      ))}
      {s.metal.map((m, i) => (
        <div
          key={"m" + i}
          ref={(el) => (metalRefs.current[i] = el)}
          className="metal"
          style={{ left: m.x, top: m.y, width: m.size, height: m.size }}
        />
      ))}
    </>
  );
}

class Boundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(e) {
    console.warn("live slide error, using still:", e);
    this.props.onFail();
  }
  render() { return this.state.failed ? null : this.props.children; }
}

function Slide({ s, still, onFail, onReady }) {
  const showForeground = BAKE === null;
  return (
    <section
      className="slide"
      data-slide={s.n}
      aria-label={`Slide ${s.n}`}
      style={{ background: "#" + (FILL[s.bg] ?? C.ABYSS) }}
    >
      {still ? (
        <img className="still" alt="" src={stillSrc(s)} onLoad={onReady} />
      ) : (
        <Boundary onFail={onFail}>
          <LiveGpuLayer s={s} onReady={onReady} onFail={onFail} />
        </Boundary>
      )}
      {showForeground && <SlideContent n={s.n} live={!still && !FROZEN} />}
    </section>
  );
}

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
    <div style={{ position: "fixed", inset: 0, background: "#" + (FILL[name] ?? C.ABYSS) }}>
      <Gradient name={name} masked={name === "acoustic"} onCanvas={() => setTimeout(() => (window.__deckReady = true), 1500)} />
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
  return (
    <div style={{ position: "fixed", inset: 0, background: CFG.bg ?? "#060D0F" }}>
      <div ref={ref} style={{ position: "absolute", left: (innerWidth - side) / 2, top: (innerHeight - side) / 2, width: side, height: side }} />
    </div>
  );
}

function PrintDeck() {
  useEffect(() => {
    document.body.classList.add("print-mode");
    Promise.all([
      document.fonts.ready,
      ...Array.from(document.images).map((img) =>
        img.complete ? Promise.resolve() : new Promise((r) => { img.onload = img.onerror = r; })
      ),
    ]).then(() => setTimeout(() => (window.__printReady = true), 250));
  }, []);

  return (
    <main className="print-root">
      {SLIDES.map((s) => (
        <div key={s.n} className="print-sheet">
          <Slide s={s} still={true} onFail={() => {}} />
        </div>
      ))}
    </main>
  );
}

function Deck() {
  const k = useFit();
  const initial = BAKE ?? (Number(location.hash.slice(1)) || 1);
  const [i, setI] = useState(Math.min(Math.max(initial, 1), SLIDES.length) - 1);
  const [still, setStill] = useState(START_STILL);
  const [showNotes, setShowNotes] = useState(false);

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
      if (e.key === "n" || e.key === "N") setShowNotes((v) => !v);
      if (e.key === "Escape") setShowNotes(false);
    };
    const click = (e) => {
      if (e.target.closest("a,button,.notes-drawer")) return;
      if (e.clientX > innerWidth * 0.66) go(1);
      else if (e.clientX < innerWidth * 0.33) go(-1);
    };
    const hash = () => {
      const n = Number(location.hash.slice(1));
      if (n >= 1 && n <= SLIDES.length) setI(n - 1);
    };
    addEventListener("keydown", key);
    addEventListener("click", click);
    addEventListener("hashchange", hash);
    return () => {
      removeEventListener("keydown", key);
      removeEventListener("click", click);
      removeEventListener("hashchange", hash);
    };
  }, []);

  const s = SLIDES[i];
  const ready = () => {
    if (BAKE !== null) setTimeout(() => (window.__deckReady = true), 400);
    window.__slideReady = s.n;
  };

  return (
    <main className="viewport" data-mode={still ? "still" : "live"}>
      <div className="stage" style={{ transform: `translate(-50%, -50%) scale(${k})` }}>
        <Slide key={s.n + (still ? "s" : "l")} s={s} still={still} onFail={() => setStill(true)} onReady={ready} />
      </div>
      {BAKE === null && (
        <>
          <div className="hud" aria-label="Deck navigation">
            <button type="button" onClick={() => setI((v) => Math.max(v - 1, 0))} aria-label="Previous slide">←</button>
            <span className="hud-count">{PAD(i + 1)} / {PAD(SLIDES.length)}</span>
            <button type="button" onClick={() => setI((v) => Math.min(v + 1, SLIDES.length - 1))} aria-label="Next slide">→</button>
            <button type="button" onClick={() => setShowNotes((v) => !v)} aria-pressed={showNotes}>Notes (N)</button>
          </div>
          {showNotes && (
            <aside className="notes-drawer" role="region" aria-label={`Speaker notes for slide ${s.n}`}>
              <div className="notes-drawer-head">Speaker Notes &amp; Sources — Slide {s.n}</div>
              {s.notes}
            </aside>
          )}
          <p className="sr-only" aria-live="polite">Slide {i + 1} of {SLIDES.length}</p>
        </>
      )}
    </main>
  );
}

const app = PRINT ? (
  <PrintDeck />
) : GRAD_ONLY ? (
  <GradientOnly name={GRAD_ONLY} />
) : METAL_ONLY ? (
  <MetalOnly name={METAL_ONLY} />
) : (
  <Deck />
);

createRoot(document.getElementById("root")).render(app);
