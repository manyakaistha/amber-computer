// Liquid-metal marks: paper-design/liquid-logo's shader and its logo-to-bevel preprocessing, run on our own
// vector marks. The mask is drawn from Path2D (no <img>), so it works from file:// without tainting.
// parseMask() is a port of liquid-logo src/hero/parse-logo-image.ts (see ../vendor/liquid-logo): same
// inside/boundary masks, same Poisson solve (C = 0.01, 300 iterations) and the same pow(raw, 2) remap.
import { liquidFragSource } from "../vendor/liquid-logo/liquid-frag.js";

// Upstream vertex shader (liquid-logo src/hero/canvas.tsx).
const VS = `#version 300 es
precision mediump float;
in vec2 a_position;
out vec2 vUv;
void main() {
    vUv = .5 * (a_position + 1.);
    gl_Position = vec4(a_position, 0.0, 1.0);
}`;

// Upstream defaults (liquid-logo src/hero/params.ts).
export const METAL_DEFAULTS = { refraction: 0.015, edge: 0.4, patternBlur: 0.005, liquid: 0.07, speed: 0.3, patternScale: 2 };

// Our marks, as SVG path data in a 100 x 100 box. The Tern mark is the app's two swept wing pairs
// (apps/mission_control/src/brand/TernMark.tsx), drawn here without its tile.
export const MARKS = {
  tern: {
    paths: [
      "M50 70 C46 46 30 30 8 32 C24 42 34 56 50 70Z",
      "M50 70 C54 46 70 30 92 32 C76 42 66 56 50 70Z",
      "M50 82 C48 68 40 58 26 56 C36 64 42 72 50 82Z",
      "M50 82 C52 68 60 58 74 56 C64 64 58 72 50 82Z",
    ],
    stroke: 0,
    dy: -6,
  },
  // The app tile with the wings cut out of it: a chrome app icon.
  tile: { tile: true, paths: [], stroke: 0, dy: 0, holes: [
      "M50 70 C46 46 30 30 8 32 C24 42 34 56 50 70Z",
      "M50 70 C54 46 70 30 92 32 C76 42 66 56 50 70Z",
      "M50 82 C48 68 40 58 26 56 C36 64 42 72 50 82Z",
      "M50 82 C52 68 60 58 74 56 C64 64 58 72 50 82Z",
    ], holeStroke: 0.6, holeDy: -5 },
};
// Superellipse tile |x|^5 + |y|^5 = 1 in a 100 x 100 box, as in TernMark.tsx.
const TILE = (() => {
  const pts = [];
  for (let i = 0; i < 120; i++) {
    const t = (2 * Math.PI * i) / 120, c = Math.cos(t), s = Math.sin(t);
    pts.push(`${(50 + 50 * Math.sign(c) * Math.abs(c) ** 0.4).toFixed(2)} ${(50 + 50 * Math.sign(s) * Math.abs(s) ** 0.4).toFixed(2)}`);
  }
  return `M${pts.join(" L")}Z`;
})();

const maskCache = new Map();

/** Draw a mark to a size x size canvas and turn it into liquid-logo's bevel map (ImageData). */
export function parseMask(markName, size = 640) {
  const key = markName + size;
  if (maskCache.has(key)) return maskCache.get(key);
  const mark = MARKS[markName];
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, size, size);
  // Upstream pads logos by fitting them in the canvas; keep a margin so the bevel never touches the frame.
  const pad = 0.08, sc = (size * (1 - 2 * pad)) / 100;
  ctx.setTransform(sc, 0, 0, sc, size * pad, size * pad + (mark.dy ?? 0) * sc);
  ctx.fillStyle = ctx.strokeStyle = "#000";
  ctx.lineJoin = "round";
  ctx.lineWidth = mark.stroke ?? 0;
  for (const d of mark.paths) {
    const p = new Path2D(d);
    ctx.fill(p);
    if (mark.stroke) ctx.stroke(p);
  }
  if (mark.tile) {
    ctx.fill(new Path2D(TILE));
    ctx.translate(0, mark.holeDy ?? 0);
    ctx.fillStyle = ctx.strokeStyle = "#fff";
    ctx.lineWidth = mark.holeStroke ?? 0;
    for (const d of mark.holes) {
      const p = new Path2D(d);
      ctx.fill(p);
      if (mark.holeStroke) ctx.stroke(p);
    }
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const width = size, height = size;
  const data = ctx.getImageData(0, 0, width, height).data;
  // 1) inside/outside: pure white or transparent is outside (upstream rule; we draw opaque, so test < 250)
  const shape = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i++) shape[i] = data[i * 4] < 250 ? 1 : 0;
  const inside = (x, y) => x >= 0 && x < width && y >= 0 && y < height && shape[y * width + x] === 1;
  // 2) boundary pixels
  const boundary = new Uint8Array(width * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (!shape[idx]) continue;
      let b = false;
      for (let ny = y - 1; ny <= y + 1 && !b; ny++) for (let nx = x - 1; nx <= x + 1 && !b; nx++) if (!inside(nx, ny)) b = true;
      if (b) boundary[idx] = 1;
    }
  // 3) Poisson solve, u = 0 on the boundary
  let u = new Float32Array(width * height), nu = new Float32Array(width * height);
  const C = 0.01, ITER = 300;
  for (let it = 0; it < ITER; it++) {
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        if (!shape[idx] || boundary[idx]) { nu[idx] = 0; continue; }
        const g = (xx, yy) => (xx < 0 || xx >= width || yy < 0 || yy >= height || !shape[yy * width + xx] ? 0 : u[yy * width + xx]);
        nu[idx] = (C + g(x + 1, y) + g(x - 1, y) + g(x, y + 1) + g(x, y - 1)) / 4;
      }
    [u, nu] = [nu, u];
  }
  // 4) normalise and remap
  let max = 0;
  for (let i = 0; i < u.length; i++) if (u[i] > max) max = u[i];
  const out = new ImageData(width, height);
  for (let i = 0; i < width * height; i++) {
    const px = i * 4;
    if (!shape[i]) { out.data[px] = out.data[px + 1] = out.data[px + 2] = out.data[px + 3] = 255; continue; }
    const gray = 255 * (1 - Math.pow(u[i] / max, 2.0));
    out.data[px] = out.data[px + 1] = out.data[px + 2] = gray;
    out.data[px + 3] = 255;
  }
  maskCache.set(key, out);
  return out;
}

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

export class MetalMark {
  /** host: positioned square element; opts: { mark, params, color1, color2, time } */
  constructor(host, opts = {}) {
    this.host = host;
    this.params = { ...METAL_DEFAULTS, ...(opts.params ?? {}) };
    this.time = opts.time ?? 0;
    this.canvas = document.createElement("canvas");
    Object.assign(this.canvas.style, { position: "absolute", inset: "0", width: "100%", height: "100%", display: "block" });
    host.appendChild(this.canvas);
    const gl = (this.gl = this.canvas.getContext("webgl2", { antialias: true, alpha: true, preserveDrawingBuffer: true }));
    if (!gl) throw new Error("metal: WebGL2 unavailable");
    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error("metal shader: " + gl.getShaderInfoLog(s));
      return s;
    };
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, liquidFragSource));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error("metal link: " + gl.getProgramInfoLog(p));
    gl.useProgram(p);
    this.u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const name = gl.getActiveUniform(p, i).name;
      this.u[name] = gl.getUniformLocation(p, name);
    }
    const vb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(p, "a_position");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const img = parseMask(opts.mark ?? "tern");
    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, img.width, img.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, img.data);
    gl.uniform1i(this.u.u_image_texture, 0);
    gl.uniform1f(this.u.u_ratio, 1);
    gl.uniform1f(this.u.u_img_ratio, img.width / img.height);
    gl.uniform3fv(this.u.u_color1, hex(opts.color1 ?? "#FAFAFF"));
    gl.uniform3fv(this.u.u_color2, hex(opts.color2 ?? "#1A1A1A"));
    for (const k of ["edge", "patternBlur", "patternScale", "refraction", "liquid"]) gl.uniform1f(this.u["u_" + k], this.params[k]);
  }

  /** dt in ms of wall time; upstream advances u_time by dt * speed. */
  render(dt = 0) {
    const gl = this.gl;
    if (!gl || gl.isContextLost()) return;
    const r = this.host.getBoundingClientRect();
    const side = Math.max(2, Math.round(r.width * devicePixelRatio));
    if (this.canvas.width !== side) {
      this.canvas.width = this.canvas.height = side;
      gl.viewport(0, 0, side, side);
    }
    this.time += dt * this.params.speed;
    gl.uniform1f(this.u.u_time, this.time);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  destroy() {
    this.gl?.getExtension("WEBGL_lose_context")?.loseContext();
    this.gl = null;
    this.canvas.remove();
  }
}
