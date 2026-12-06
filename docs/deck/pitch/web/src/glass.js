// Liquid glass panels: the WebGL pipeline of dashersw/liquid-glass-js `Container` (vendored shaders in
// ../vendor/liquid-glass-js), adapted for a deck stage. Differences from upstream, all deliberate:
//  - The refracted "page" is not an html2canvas snapshot taken once: it is the live gradient canvas,
//    re-uploaded as the texture on every frame (or once, for baked stills). No html2canvas, no CDN.
//  - Everything is measured in the source canvas's device pixels, so a panel inside a CSS-scaled 1600x900
//    stage samples the right place (upstream mixes CSS and canvas pixels and breaks under transforms).
//  - Edge, rim and blur distances scale with the stage, so a still at 3200 px and a live view at any size
//    look the same. The tint colours are parameters, so text panels can be smoked glass.
//  - destroy() releases the WebGL context, so only the visible slide holds GPU contexts.
import { vsSource, fsSource } from "../vendor/liquid-glass-js/glass-shaders.js";

// Upstream defaults (container.js setupShader), expressed per stage unit where they are pixel distances.
const DEFAULTS = {
  blurRadius: 5, edgeIntensity: 0.01, rimIntensity: 0.05, baseIntensity: 0.01, edgeDistance: 0.15,
  rimDistance: 0.8, baseDistance: 0.1, cornerBoost: 0.02, rippleEffect: 0.1, tintOpacity: 0.2, warp: false,
  tintTop: [1, 1, 1], tintBottom: [0.7, 0.7, 0.7],
};

export class GlassPanel {
  /** host: positioned element (the panel's box); source: the canvas being refracted; opts: overrides */
  constructor(host, source, opts = {}) {
    this.host = host;
    this.source = source;
    this.o = { ...DEFAULTS, ...opts };
    this.radius = opts.radius ?? 28; // stage units
    this.canvas = document.createElement("canvas");
    Object.assign(this.canvas.style, { position: "absolute", inset: "0", width: "100%", height: "100%", display: "block" });
    host.appendChild(this.canvas);
    this.gl = this.canvas.getContext("webgl", { preserveDrawingBuffer: true, premultipliedAlpha: false, alpha: true });
    if (!this.gl) throw new Error("glass: WebGL unavailable");
    this.#setup();
  }

  #compile(type, src) {
    const gl = this.gl, s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error("glass shader: " + gl.getShaderInfoLog(s));
    return s;
  }

  #setup() {
    const gl = this.gl;
    const p = gl.createProgram();
    gl.attachShader(p, this.#compile(gl.VERTEX_SHADER, vsSource));
    gl.attachShader(p, this.#compile(gl.FRAGMENT_SHADER, fsSource));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error("glass link: " + gl.getProgramInfoLog(p));
    gl.useProgram(p);
    // Geometry exactly as upstream.
    const pos = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, pos);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    const pl = gl.getAttribLocation(p, "a_position");
    gl.enableVertexAttribArray(pl);
    gl.vertexAttribPointer(pl, 2, gl.FLOAT, false, 0, 0);
    const tc = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, tc);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 0]), gl.STATIC_DRAW);
    const tl = gl.getAttribLocation(p, "a_texcoord");
    gl.enableVertexAttribArray(tl);
    gl.vertexAttribPointer(tl, 2, gl.FLOAT, false, 0, 0);
    this.u = {};
    for (const n of ["u_image", "u_resolution", "u_textureSize", "u_scrollY", "u_pageHeight", "u_viewportHeight", "u_blurRadius", "u_borderRadius", "u_containerPosition", "u_warp", "u_edgeIntensity", "u_rimIntensity", "u_baseIntensity", "u_edgeDistance", "u_rimDistance", "u_baseDistance", "u_cornerBoost", "u_rippleEffect", "u_tintOpacity", "u_tintTop", "u_tintBottom"]) {
      this.u[n] = gl.getUniformLocation(p, n);
    }
    this.tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(this.u.u_image, 0);
    gl.clearColor(0, 0, 0, 0);
  }

  /** Re-sample the source and draw. Call every frame for live glass, or once for a still. */
  render() {
    const gl = this.gl;
    if (!gl || gl.isContextLost()) return;
    const src = this.source.getBoundingClientRect();
    const r = this.host.getBoundingClientRect();
    if (!src.width || !r.width) return;
    const k = this.source.width / src.width; // source device px per CSS px
    const stagePx = r.width / this.host.offsetWidth; // CSS px per stage unit (stage transform)
    const s = stagePx * k; // source px per stage unit
    const w = Math.max(1, Math.round(r.width * k)), h = Math.max(1, Math.round(r.height * k));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.source);
    const o = this.o;
    gl.uniform2f(this.u.u_resolution, w, h);
    gl.uniform2f(this.u.u_textureSize, this.source.width, this.source.height);
    gl.uniform1f(this.u.u_scrollY, 0);
    gl.uniform1f(this.u.u_pageHeight, this.source.height);
    gl.uniform1f(this.u.u_viewportHeight, this.source.height);
    gl.uniform2f(this.u.u_containerPosition, (r.left - src.left + r.width / 2) * k, (r.top - src.top + r.height / 2) * k);
    gl.uniform1f(this.u.u_borderRadius, this.radius * s);
    gl.uniform1f(this.u.u_blurRadius, o.blurRadius * s);
    gl.uniform1f(this.u.u_warp, o.warp ? 1 : 0);
    gl.uniform1f(this.u.u_edgeIntensity, o.edgeIntensity);
    gl.uniform1f(this.u.u_rimIntensity, o.rimIntensity);
    gl.uniform1f(this.u.u_baseIntensity, o.baseIntensity);
    gl.uniform1f(this.u.u_edgeDistance, o.edgeDistance / s);
    gl.uniform1f(this.u.u_rimDistance, o.rimDistance / s);
    gl.uniform1f(this.u.u_baseDistance, o.baseDistance / s);
    gl.uniform1f(this.u.u_cornerBoost, o.cornerBoost);
    gl.uniform1f(this.u.u_rippleEffect, o.rippleEffect);
    gl.uniform1f(this.u.u_tintOpacity, o.tintOpacity);
    gl.uniform3fv(this.u.u_tintTop, o.tintTop);
    gl.uniform3fv(this.u.u_tintBottom, o.tintBottom);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  destroy() {
    this.gl?.getExtension("WEBGL_lose_context")?.loseContext();
    this.gl = null;
    this.canvas.remove();
  }
}
