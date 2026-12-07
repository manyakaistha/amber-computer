/* Brand helpers shared by the video pages (classic script; works from file://).
   ternMark mirrors apps/mission_control/src/brand/TernMark.tsx (variant B). Amber has no logo here:
   it is a text wordmark plus a neutral amber orb. */
(function () {
  "use strict";
  const TILE = (() => {
    const n = 5, pts = [];
    for (let i = 0; i < 120; i++) {
      const t = (2 * Math.PI * i) / 120, c = Math.cos(t), s = Math.sin(t);
      const x = 50 + 50 * Math.sign(c) * Math.abs(c) ** (2 / n);
      const y = 50 + 50 * Math.sign(s) * Math.abs(s) ** (2 / n);
      pts.push(`${x.toFixed(2)} ${y.toFixed(2)}`);
    }
    return `M${pts.join(" L")}Z`;
  })();
  const WINGS = [
    "M50 70 C46 46 30 30 8 32 C24 42 34 56 50 70Z",
    "M50 70 C54 46 70 30 92 32 C76 42 66 56 50 70Z",
    "M50 82 C48 68 40 58 26 56 C36 64 42 72 50 82Z",
    "M50 82 C52 68 60 58 74 56 C64 64 58 72 50 82Z",
  ];
  let uid = 0;

  function ternMark(size) {
    const u = "tm" + (++uid);
    const shadow = size >= 28;
    return `<span class="tern-mark" style="width:${size}px;height:${size}px"><svg viewBox="0 0 100 100" aria-hidden="true">
<defs>
<linearGradient id="${u}t" x1="0" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="#23777c"/><stop offset=".5" stop-color="#15545a"/><stop offset="1" stop-color="#0d4247"/></linearGradient>
<linearGradient id="${u}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".3"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/></linearGradient>
<linearGradient id="${u}m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#dbece6"/></linearGradient>
<linearGradient id="${u}e" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".25" stop-color="#fff" stop-opacity="0"/><stop offset=".8" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".28"/></linearGradient>
${shadow ? `<filter id="${u}s" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="1.6" stdDeviation="1.3" flood-color="#06292c" flood-opacity=".55"/></filter>` : ""}
</defs>
<path d="${TILE}" fill="url(#${u}t)"/><path d="${TILE}" fill="url(#${u}g)"/>
<path d="${TILE}" fill="none" stroke="url(#${u}e)" stroke-width="1.6" transform="translate(50 50) scale(.984) translate(-50 -50)"/>
<g fill="url(#${u}m)" stroke="url(#${u}m)" stroke-width="2.6" stroke-linejoin="round" ${shadow ? `filter="url(#${u}s)"` : ""} transform="translate(0 -5)">
${WINGS.map((d) => `<path d="${d}"/>`).join("")}
</g></svg></span>`;
  }

  function amberOrb(size) {
    return `<span class="amber-orb" style="width:${size}px;height:${size}px" aria-hidden="true"></span>`;
  }

  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const nextFrame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

  window.Brand = { ternMark, amberOrb, esc, wait, nextFrame, EASE: "cubic-bezier(.2,.7,.1,1)" };
})();
