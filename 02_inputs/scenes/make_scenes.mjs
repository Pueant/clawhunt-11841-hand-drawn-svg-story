// Generate the three hand-drawn-style SVG scenes for the 春山茶事 narrative page.
//
//   node make_scenes.mjs        # rewrites scene_lichun.svg / scene_guyu.svg / scene_lixia.svg next to this script
//
// Every line is authored here in code (seeded jitter gives the hand-drawn wobble, Catmull-Rom curves keep
// strokes smooth): no bitmaps, no third-party artwork, byte-identical output on every run. Colours and
// stroke widths come from ../tokens.json, the paper grain from ../paper_texture.json.
//
// Structure of a scene file — the page and the check scripts rely on it:
//   <g data-layer="far|mid|near|front" data-depth="0.2…1">     one parallax layer; stroke width and opacity live here
//     <path data-b="beat 1-12" data-d="stagger" pathLength="1" stroke-dasharray="1"/>   a stroke the page draws on scroll
//     <g class="loop <name>"> … </g>                          micro-motion group (CSS keyframes live in the page)
// Near and front layers are "subjects": they stay inside the safe area of tokens.json.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const TOKENS = JSON.parse(readFileSync(join(HERE, "..", "tokens.json"), "utf8"));
const GRAIN = JSON.parse(readFileSync(join(HERE, "..", "paper_texture.json"), "utf8"));
const W = 1600;
const H = 900;
const LAYERS = ["far", "mid", "near", "front"];
const INK = TOKENS.ink;
const PAPER = TOKENS.paper;
const MIST = TOKENS.neutral.mist;
const STONE = TOKENS.neutral.stone;
const GREEN = TOKENS.accent.lichun;
const BLUE = TOKENS.accent.guyu;
const CORAL = TOKENS.accent.lixia;

/** mulberry32 PRNG — seeded per scene so every run writes the same bytes. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let random = rng(1);
const jit = (a) => (random() - 0.5) * 2 * a;
const f = (v) => String(Math.round(v));
const pt = ([x, y]) => `${f(x)} ${f(y)}`;

/** Catmull-Rom spline through the points, emitted as cubic Béziers (smooth, compact). */
function curve(points, closed = false) {
  const n = points.length;
  const at = (i) => (closed ? points[(i + n) % n] : points[Math.min(n - 1, Math.max(0, i))]);
  let d = `M${pt(points[0])}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    d += `C${pt([p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6])} ${pt([p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6])} ${pt(p2)}`;
  }
  return d + (closed ? "Z" : "");
}
/** Hand-drawn straight-ish line: resampled and jittered so it is never ruler-straight. */
const line = (x0, y0, x1, y1, amp = 1.2, n = 4) =>
  curve(Array.from({ length: n + 1 }, (_, i) => [x0 + ((x1 - x0) * i) / n + jit(amp), y0 + ((y1 - y0) * i) / n + jit(amp)]));
const tick = (x0, y0, x1, y1) => `M${f(x0)} ${f(y0)}L${f(x1)} ${f(y1)}`;
/** Turn a path into a continuation of the previous one (its first M becomes L). */
const cont = (d) => d.replace(/^M/, "L");

/** Elliptical arc from angle a0 to a1 (radians) as cubic Béziers; `wob` adds hand-drawn wobble. */
function arc(cx, cy, rx, ry, a0 = 0, a1 = Math.PI * 2, wob = 0) {
  if (wob) {
    const n = Math.max(8, Math.round((Math.abs(a1 - a0) * 8) / Math.PI));
    const pts = Array.from({ length: n + 1 }, (_, i) => {
      const a = a0 + ((a1 - a0) * i) / n;
      return [cx + rx * Math.cos(a) + jit(wob), cy + ry * Math.sin(a) + jit(wob)];
    });
    return curve(pts);
  }
  const n = Math.max(1, Math.ceil(Math.abs(a1 - a0) / (Math.PI / 4)));
  const dt = (a1 - a0) / n;
  const k = (4 / 3) * Math.tan(dt / 4);
  const on = (a) => [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
  const dir = (a) => [-rx * Math.sin(a), ry * Math.cos(a)];
  let d = `M${pt(on(a0))}`;
  for (let i = 0; i < n; i++) {
    const s = a0 + i * dt, e = s + dt;
    const ps = on(s), pe = on(e), ds = dir(s), de = dir(e);
    d += `C${pt([ps[0] + k * ds[0], ps[1] + k * ds[1]])} ${pt([pe[0] - k * de[0], pe[1] - k * de[1]])} ${pt(pe)}`;
  }
  return d;
}
const ellipse = (cx, cy, rx, ry, wob = 0) => arc(cx, cy, rx, ry, 0, Math.PI * 2, wob) + (wob ? "" : "Z");

/** Pointed leaf from base (bx,by) to tip (tx,ty), half-width `wid`. */
function leaf(bx, by, tx, ty, wid) {
  const dx = tx - bx, dy = ty - by, len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  const c = (t, s) => pt([bx + dx * t + nx * wid * s, by + dy * t + ny * wid * s]);
  return `M${f(bx)} ${f(by)}C${c(0.28, 1.1)} ${c(0.72, 0.7)} ${f(tx)} ${f(ty)}C${c(0.72, -0.7)} ${c(0.28, -1.1)} ${f(bx)} ${f(by)}Z`;
}

/** Stylised cloud: two or three soft lobes over a flat base; closed so it can be filled with paper. */
function cloud(cx, cy, w, h, lobes = 2) {
  const x0 = cx - w / 2, x1 = cx + w / 2;
  const pts = [[x0 + jit(3), cy + jit(1.5)]];
  for (let i = 0; i < lobes; i++) {
    const t0 = i / lobes, t1 = (i + 1) / lobes, tm = (t0 + t1) / 2;
    const lh = h * (i === Math.floor(lobes / 2) ? 1 : 0.72);
    pts.push([x0 + w * (t0 + (t1 - t0) * 0.18), cy - lh * 0.42], [x0 + w * tm + jit(4), cy - lh + jit(2)], [x0 + w * (t1 - (t1 - t0) * 0.16), cy - lh * 0.36]);
  }
  pts.push([x1 + jit(3), cy + jit(1.5)], [x0 + w * 0.82, cy + h * 0.1], [x0 + w * 0.36, cy + h * 0.12]);
  return curve(pts, true);
}

/** A mountain range: rounded, slightly asymmetric peaks (piecewise Gaussians) with a slow hand wobble.
 *  Returns { pts: points every `step` px, y: ridge height at any x } so folds and hatching can follow the slope. */
function ridge(peaks, base, step = 32) {
  const phases = [random() * 6.28, random() * 6.28];
  const y = (x) => {
    let v = base;
    for (const [px, h, wl, wr] of peaks) v -= h * Math.exp(-(((x - px) / (x < px ? wl : wr)) ** 2));
    return v + Math.sin(x / 173 + phases[0]) * 3 + Math.sin(x / 61 + phases[1]) * 1.5;
  };
  const pts = [];
  for (let x = -80; x <= 1680.01; x += step) pts.push([x, y(x)]);
  return { pts, y };
}
/** Closed to the bottom, for a fill-only wash under a ridge. */
const ridgeWash = (pts, base) => curve(pts) + `L1680 ${base + 80}L-80 ${base + 80}Z`;

/** A builder collects paths per layer and stamps out the SVG. */
function builder(seed, { title, desc, accent }) {
  random = rng(seed);
  const layers = Object.fromEntries(LAYERS.map((l) => [l, []]));
  const path = (d, { b, d: delay = 0, fill, fo = 1, sw, stroke = true, style } = {}) =>
    `<path d="${d}" data-b="${b}"${delay ? ` data-d="${delay}"` : ""} pathLength="1" stroke-dasharray="1"${sw ? ` stroke-width="${sw}"` : ""}` +
    `${fill ? ` fill="${fill}" fill-opacity="${fo}"` : ""}${stroke ? "" : ' stroke="none"'}${style ? ` style="${style}"` : ""}/>`;
  let current = null;                       // open subject group (see begin / end)
  const buffer = [];
  const target = (layer) => (current && current.layer === layer ? buffer : layers[layer]);
  const add = (layer, d, opts) => {
    const markup = path(d, opts);
    target(layer).push(markup);
    return markup;
  };
  const loop = (layer, name, label, inner, style) => {
    target(layer).push(`<g class="loop ${name}" role="img" aria-label="${label}"${style ? ` style="${style}"` : ""}>${inner}</g>`);
  };
  /** Group the following paths of one layer as a subject: check:safe keeps subjects inside the safe area. */
  const begin = (layer, label) => { current = { layer, label }; buffer.length = 0; };
  const end = () => {
    layers[current.layer].push(`<g data-subject="${current.label}" role="img" aria-label="${current.label}">${buffer.join("")}</g>`);
    current = null;
  };
  return {
    layers, path, add, loop, begin, end,
    svg() {
      const hex = GRAIN.grain;
      const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
      const matrix = `0 0 0 0 ${rgb[0].toFixed(3)} 0 0 0 0 ${rgb[1].toFixed(3)} 0 0 0 0 ${rgb[2].toFixed(3)} 0 0 0 ${GRAIN.alpha} 0`;
      const body = LAYERS.map((l) => {
        const g = `<g data-layer="${l}" data-depth="${TOKENS.depth[l]}" stroke="${INK}" stroke-width="${TOKENS.stroke[l]}" stroke-opacity="${TOKENS.strokeOpacity[l]}" fill="none" stroke-linecap="round" stroke-linejoin="round">`;
        return `<!-- ${l}: ${layers[l].length} -->\n${g}\n${layers[l].join("")}\n</g>`;
      }).join("\n");
      return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="t d" data-accent="${accent}">
<title id="t">${title}</title><desc id="d">${desc}</desc>
<defs><filter id="paper" x="0" y="0" width="100%" height="100%"><feTurbulence type="${GRAIN.type}" baseFrequency="${GRAIN.baseFrequency}" numOctaves="${GRAIN.numOctaves}" seed="${GRAIN.seed}"/><feColorMatrix type="matrix" values="${matrix}"/></filter></defs>
<rect class="paper" width="${W}" height="${H}" fill="${PAPER}"/><rect class="paper" width="${W}" height="${H}" filter="url(#paper)"/>
${body}
</svg>
`;
    },
  };
}

// ---- Scene 1: 立春 · 山峦茶园 ----------------------------------------------------------------------------
function sceneLichun() {
  const B = builder(20260204, {
    title: "立春 · 山峦茶园",
    desc: "立春时节的茶园：朝阳从山脊后升起，云慢慢飘过；三层远山由淡到浓，雾带缠在山腰；梯田一层层铺开，茶寮立在半坡；近处一枝新茶抽芽，两只鸟掠过。",
    accent: GREEN,
  });
  const { add, loop, path, begin, end } = B;

  // beat 1 日出 — the sun rises behind the second range (drawn later, so it sits behind the ridge)
  add("far", ellipse(1190, 322, 84, 84), { b: 1, fill: CORAL, fo: 0.9 });
  loop("far", "drift", "两朵云",
    path(cloud(310, 176, 330, 78), { b: 1, d: 0.25, fill: PAPER }) + path(cloud(600, 236, 200, 52), { b: 1, d: 0.55, fill: PAPER }));
  loop("far", "drift slow", "一朵云", path(cloud(960, 118, 270, 64), { b: 1, d: 0.4, fill: PAPER }));

  // beat 2 远山 — three rounded ranges, light to dark; each is a stroke plus a fill-only wash, then folds and hatching
  const ranges = [
    { layer: "far", base: 440, fo: 0.14, d: 0, peaks: [[90, 150, 260, 230], [430, 108, 220, 250], [840, 206, 260, 230], [1230, 130, 260, 230], [1560, 178, 230, 260]] },
    { layer: "mid", base: 520, fo: 0.24, d: 0.3, peaks: [[40, 118, 250, 230], [380, 226, 260, 250], [760, 108, 220, 230], [1120, 198, 250, 240], [1500, 128, 250, 260]] },
    { layer: "mid", base: 604, fo: 0.36, d: 0.55, peaks: [[200, 108, 260, 240], [660, 168, 260, 250], [1050, 90, 220, 230], [1400, 148, 260, 250]] },
  ];
  for (const r of ranges) {
    const line = ridge(r.peaks, r.base, 32);
    add(r.layer, ridgeWash(ridge(r.peaks, r.base, 64).pts, r.base), { b: 2, d: r.d, fill: MIST, fo: r.fo, stroke: false });
    add(r.layer, curve(line.pts), { b: 2, d: r.d });
    for (const [px, h, , wr] of r.peaks.filter((p) => p[1] > 140)) {
      add(r.layer, curve([0.03, 0.1, 0.2, 0.32].map((t) => [px + wr * t, line.y(px + wr * t) + 12])), { b: 2, d: r.d + 0.12, sw: 2 });
      if (h > 140) add(r.layer, Array.from({ length: 7 }, (_, i) => { const x = px + wr * (0.08 + i * 0.045), y = line.y(x) + 20; return tick(x, y, x + 14, y + 28); }).join(""), { b: 2, d: r.d + 0.2, sw: 2 });
    }
  }
  // mist: three broken bands across the waist of the nearest range
  for (const [y, d] of [[572, 0.82], [600, 0.9]]) {
    add("mid", [[110, 480], [580, 930], [1010, 1440]].map(([a, b]) => curve(Array.from({ length: 4 }, (_, i) => [a + ((b - a) * i) / 3, y + Math.sin(i * 1.9) * 5 + jit(2)]))).join(""), { b: 2, d, sw: 2, style: "stroke-opacity:.3" });
  }

  // beat 3 梯田 — five bowed terrace bands with scalloped tea rows, the tea hut on the third band
  const rows = [650, 694, 746, 806, 876];
  const bows = [16, 20, 24, 28, 32];
  const ty = (r, x) => rows[r] - bows[r] * (1 - ((x - 800) / 880) ** 2) + Math.sin(x / 150 + r) * 5;
  const xs = Array.from({ length: 9 }, (_, i) => -80 + i * 220);
  for (let r = 0; r < 4; r++) {
    const top = xs.map((x) => [x, ty(r, x) + jit(1.5)]);
    const bottom = xs.map((x) => [x, ty(r + 1, x) + jit(1.5)]).reverse();
    add("near", curve([...top, ...bottom]) + "Z", { b: 3, d: r * 0.14, fill: GREEN, fo: 0.1 + r * 0.045, stroke: false });
    add("near", curve(top), { b: 3, d: r * 0.14 });
    const bw = 12 + r * 2;
    let scallops = "";
    for (let x = -70; x < 1680; x += bw + 14) scallops += `M${f(x)} ${f(ty(r, x) + 1)}q${bw / 2} ${-(bw * 0.7)} ${bw} 0`;
    add("near", scallops, { b: 3, d: r * 0.14 + 0.08, sw: 3 });
  }
  add("near", curve(xs.map((x) => [x, ty(4, x) + jit(1.5)])), { b: 3, d: 0.6 });
  // hut: curved roof with a wash, posts, a noren curtain, a round window, a bench and a step
  begin("near", "茶寮");
  const hx = 1050, base = 788, w = 150, h = 92;
  const roofTop = [[hx - w / 2 - 28, base - h + 4], [hx - w / 2 + 12, base - h - 24], [hx - w * 0.16, base - h - 50], [hx, base - h - 56], [hx + w * 0.16, base - h - 50], [hx + w / 2 - 12, base - h - 24], [hx + w / 2 + 28, base - h + 4]];
  const roofUnder = [[hx - w / 2 - 24, base - h + 18], [hx, base - h + 26], [hx + w / 2 + 24, base - h + 18]];
  add("near", curve(roofTop) + cont(curve(roofUnder.slice().reverse())) + "Z", { b: 3, d: 0.68, fill: STONE, fo: 0.5 });
  add("near", tick(hx - w * 0.16, base - h - 50, hx + w * 0.16, base - h - 50) + curve(roofUnder), { b: 3, d: 0.74, sw: 3 });
  add("near", tick(hx - w / 2 + 8, base - h + 24, hx - w / 2 + 4, base) + tick(hx + w / 2 - 8, base - h + 24, hx + w / 2 - 4, base) +
    tick(hx - w * 0.13, base - h + 26, hx - w * 0.13, base) + tick(hx + w * 0.13, base - h + 26, hx + w * 0.13, base), { b: 3, d: 0.78, sw: 3 });
  add("near", tick(hx - w / 2 + 8, base - h + 42, hx + w / 2 - 8, base - h + 42), { b: 3, d: 0.82, sw: 3 });
  add("near", curve([[hx - w / 2 + 10, base - h + 46], [hx - w * 0.14, base - h + 46], [hx - w * 0.14, base - 20], [hx - w / 2 + 10, base - 20]], true), { b: 3, d: 0.86, fill: BLUE, fo: 0.45, sw: 3 });
  add("near", tick(hx - w / 2 + 10, base - h + 72, hx - w * 0.14, base - h + 72), { b: 3, d: 0.88, sw: 3 });
  add("near", ellipse(hx + w * 0.31, base - h * 0.5, 12, 12), { b: 3, d: 0.9, fill: PAPER, fo: 1, sw: 3 });
  add("near", tick(hx + w * 0.04, base - 34, hx + w * 0.42, base - 34) + tick(hx + w * 0.08, base - 34, hx + w * 0.08, base) + tick(hx + w * 0.38, base - 34, hx + w * 0.38, base) +
    line(hx - 36, base + 8, hx + 36, base + 8, 0.8, 2), { b: 3, d: 0.92, sw: 3 });
  end();

  // beat 4 新芽 — a sprig of new tea in the foreground, grass, two birds
  begin("front", "新茶枝");
  add("front", curve([[580, 960], [626, 830], [700, 716], [790, 654], [884, 612]]), { b: 4 });
  add("front", curve([[738, 692], [676, 662], [620, 630]]), { b: 4, d: 0.12, sw: 3 });
  const leaves = [
    [672, 738, 566, 704, 20, 0.1], [628, 816, 538, 856, 22, 0.2], [736, 696, 690, 596, 21, 0.3], [790, 654, 838, 556, 20, 0.4],
    [620, 630, 574, 548, 18, 0.5], [846, 626, 946, 654, 20, 0.55], [884, 612, 920, 518, 19, 0.62],
  ];
  leaves.forEach(([bx, by, tx, ty, wid, d], i) => add("front", leaf(bx, by, tx, ty, wid), { b: 4, d, fill: GREEN, fo: i > 4 ? 0.92 : 0.78 }));
  add("front", leaf(884, 612, 934, 572, 9) + leaf(920, 518, 966, 546, 8), { b: 4, d: 0.72, fill: GREEN, fo: 1, sw: 3 });
  add("front", [520, 556, 590, 650, 690].map((x, i) => curve([[x, 960], [x + 4 + jit(6), 872], [x + 14 + jit(10), 838 + i * 6]])).join(""), { b: 4, d: 0.8, sw: 3 });
  end();
  begin("front", "两只飞鸟");
  loop("front", "fly", "两只飞鸟",
    `<g transform="translate(800 236)">${path(curve([[-30, 6], [-14, -12], [0, 1], [14, -12], [30, 6]]), { b: 4, d: 0.85, sw: 3 })}</g>` +
    `<g transform="translate(900 198)">${path(curve([[-22, 4], [-10, -9], [0, 1], [10, -9], [22, 4]]), { b: 4, d: 0.9, sw: 3 })}</g>`);
  end();
  return B;
}

// ---- Scene 2: 谷雨 · 屋檐听雨 ----------------------------------------------------------------------------
function sceneGuyu() {
  const B = builder(20260420, {
    title: "谷雨 · 屋檐听雨",
    desc: "谷雨时节，坐在屋檐下听雨：瓦当沿着檐口排开，雨丝斜斜落下，远山退成淡影；檐下竹叶被雨压低，红灯笼轻轻摇；桌上一杯茶冒着热气，檐水滴进石钵，涟漪一圈圈散开。",
    accent: BLUE,
  });
  const { add, loop, path, begin, end } = B;
  const eaveY = (x) => 123 + 0.135 * x;

  // beat 5 落雨 — misty hills, the eave with its tile ends, slanted rain
  const hills = [
    { base: 486, fo: 0.2, d: 0, peaks: [[60, 150, 250, 230], [420, 100, 220, 250], [820, 176, 250, 240], [1240, 118, 240, 240], [1580, 160, 230, 250]] },
    { base: 540, fo: 0.3, d: 0.2, peaks: [[220, 76, 260, 250], [640, 60, 230, 250], [1060, 92, 260, 240], [1480, 68, 240, 230]] },
  ];
  for (const h of hills) {
    add("far", ridgeWash(ridge(h.peaks, h.base, 64).pts, h.base), { b: 5, d: h.d, fill: MIST, fo: h.fo, stroke: false });
    add("far", curve(ridge(h.peaks, h.base, 36).pts), { b: 5, d: h.d });
  }
  add("far", [[110, 520], [640, 1000], [1120, 1480]].map(([a, b]) => curve(Array.from({ length: 4 }, (_, i) => [a + ((b - a) * i) / 3, 448 + Math.sin(i * 1.9) * 5 + jit(2)]))).join(""), { b: 5, d: 0.3, style: "stroke-opacity:.3" });
  // eave: main line with an upturned end, three tile rows above it, the roof's right edge, tile ends below
  const eave = curve([[-80, 112], [240, 156], [560, 199], [860, 240], [1004, 259], [1048, 238]]);
  const under = cont(curve([[1040, 250], [1000, 272], [860, 254], [560, 213], [240, 170], [-80, 126]]));
  add("mid", eave + under + "Z", { b: 5, d: 0.25, fill: STONE, fo: 0.5 });
  let rows = "";
  for (let k = 1; k <= 3; k++) {
    const end = (953.5 - 24.6 * k) / 0.889;
    rows += line(-80, eaveY(-80) - 30 * k, end, eaveY(end) - 30 * k, 1.2, 5);
  }
  add("mid", rows, { b: 5, d: 0.4 });
  add("mid", curve([[1048, 238], [1000, 150], [900, 56], [836, -20]]), { b: 5, d: 0.5 });
  let caps = "";
  for (let x = -60; x <= 1000; x += 40) caps += `M${f(x - 8)} ${f(eaveY(x) + 16)}q0 -8 8 -8q8 0 8 8q0 8 -8 8q-8 0 -8 -8`;
  add("mid", caps, { b: 5, d: 0.55, sw: 2 });
  // rain: 4 groups so neighbours never fall together; positions are scattered by the scene seed
  const drops = [[], [], [], []];
  let n = 0;
  const scatter = (count, fx, fy) => {
    for (let i = 0; i < count; i++) {
      const x = fx(), y = fy(x), len = 150 + random() * 80;
      drops[n++ % 4].push(tick(x, y, x - (len * 22) / 150, y + len));
    }
  };
  scatter(34, () => 1110 + random() * 560, () => 30 + random() * 220);
  scatter(40, () => 290 + random() * 740, (x) => eaveY(x) + 70 + random() * 130);
  loop("far", "rain", "雨丝", drops.map((g) => path(g.join(""), { b: 5, d: 0.6, sw: 2, style: "stroke-opacity:.45" })).join(""));

  // beat 6 檐下 — bamboo on the right, a red lantern under the eave
  const stalks = [[[1250, 912], [1240, 700], [1228, 480], [1216, 260], [1206, 40]], [[1342, 912], [1336, 720], [1330, 520], [1322, 300], [1312, 80]]];
  stalks.forEach((s, i) => {
    add("mid", curve(s), { b: 6, d: i * 0.12 });
    const x = (y) => s[0][0] + (s.at(-1)[0] - s[0][0]) * ((y - 912) / (40 - 912));
    add("mid", Array.from({ length: 9 }, (_, k) => { const y = 830 - k * 92; return `${tick(x(y) - 11, y, x(y) + 11, y)}${tick(x(y) - 10, y + 6, x(y) + 10, y + 6)}`; }).join(""), { b: 6, d: 0.15 + i * 0.12, sw: 2 });
  });
  const cluster = (cx, cy, dir, count, d) => {
    let s = "";
    for (let i = 0; i < count; i++) {
      const a = (dir > 0 ? 0.3 : Math.PI - 0.3) + jit(0.45) + (i - count / 2) * 0.32;
      const len = 96 + random() * 48;
      s += path(leaf(cx, cy, cx + Math.cos(a) * len, cy + Math.sin(a) * len, 13), { b: 6, d, fill: GREEN, fo: 0.55, sw: 2 });
    }
    return s;
  };
  add("mid", curve([[1228, 470], [1176, 436], [1146, 424]]) + curve([[1234, 330], [1176, 316]]) + curve([[1332, 560], [1384, 548], [1428, 554]]), { b: 6, d: 0.35, sw: 2 });
  loop("mid", "sway", "竹叶", cluster(1146, 424, -1, 5, 0.45) + cluster(1176, 316, -1, 4, 0.55) + cluster(1428, 554, 1, 5, 0.5), "transform-origin:1300px 700px");
  begin("front", "红灯笼");
  loop("front", "sway slow", "红灯笼", `<g transform="translate(944 0)">${path(tick(0, 266, 0, 330), { b: 6, d: 0.6, sw: 3 })}` +
    path(ellipse(0, 382, 40, 52, 1.4), { b: 6, d: 0.62, fill: CORAL, fo: 0.8 }) +
    path(arc(0, 382, 24, 52, Math.PI / 2, (3 * Math.PI) / 2) + arc(0, 382, 24, 52, -Math.PI / 2, Math.PI / 2), { b: 6, d: 0.75, sw: 2 }) +
    path(tick(-18, 331, 18, 331) + tick(-14, 433, 14, 433) + tick(0, 434, 0, 468) + tick(-6, 434, -10, 470) + tick(6, 434, 10, 470), { b: 6, d: 0.8, sw: 3 }) +
    `</g>`, "transform-origin:944px 266px");
  end();

  // beat 7 一杯茶 — low table, cup with saucer, teapot
  begin("near", "茶桌");
  add("near", curve([[772, 714], [1070, 714], [1104, 744], [740, 744]], true), { b: 7, fill: STONE, fo: 0.4, stroke: false });
  add("near", curve([[772, 714], [1070, 714], [1104, 744], [740, 744]], true), { b: 7, d: 0.05 });
  add("near", line(740, 744, 740, 754, 0.4, 1) + line(740, 754, 1104, 754, 0.8, 4) + line(1104, 744, 1104, 754, 0.4, 1), { b: 7, d: 0.12 });
  add("near", line(760, 754, 750, 940, 0.8, 3) + line(1086, 754, 1096, 940, 0.8, 3) + line(864, 754, 862, 850, 0.8, 3) + line(984, 754, 988, 850, 0.8, 3) + line(752, 832, 1094, 832, 1, 4), { b: 7, d: 0.2, sw: 3 });
  add("near", ellipse(862, 714, 48, 9), { b: 7, d: 0.35, fill: PAPER, fo: 1, sw: 3 });
  add("near", curve([[834, 682], [836, 700], [848, 710], [862, 710], [876, 710], [888, 700], [890, 682]]) + cont(ellipse(862, 682, 28, 7)) + "Z", { b: 7, d: 0.4, fill: PAPER, fo: 1, sw: 3 });
  add("near", ellipse(862, 682, 28, 7, 0.6), { b: 7, d: 0.55, sw: 3 });
  add("near", ellipse(862, 682, 21, 4.6), { b: 7, d: 0.6, fill: BLUE, fo: 0.7, sw: 2 });
  add("near", ellipse(990, 684, 42, 33, 1.4), { b: 7, d: 0.45, fill: STONE, fo: 0.35 });
  add("near", ellipse(990, 652, 15, 5) + ellipse(990, 646, 5, 4) + curve([[1030, 676], [1050, 668], [1056, 650], [1060, 640]]) + curve([[950, 672], [926, 672], [926, 702], [952, 704]]), { b: 7, d: 0.6, sw: 3 });
  end();
  begin("front", "茶的热气");
  const steam = [852, 864, 876].map((x, i) => path(curve(Array.from({ length: 6 }, (_, k) => [x + Math.sin(k * 1.4 + i) * 7, 668 - k * 22])), { b: 7, d: 0.7 + i * 0.05, sw: 2, style: `animation-delay:${i * 0.9}s` })).join("");
  loop("front", "steam", "茶的热气", steam);
  end();

  // beat 8 涟漪 — stone basin with ripples; water drips from the eave, one lands in the basin
  begin("near", "石钵");
  add("near", curve([[700, 742], [696, 800], [660, 834], [600, 834], [540, 834], [504, 800], [500, 742]]) + cont(ellipse(600, 742, 100, 17)) + "Z", { b: 8, d: 0.1, fill: STONE, fo: 0.3 });
  add("near", tick(574, 834, 570, 864) + tick(630, 834, 634, 864) + tick(570, 864, 634, 864), { b: 8, d: 0.25, sw: 3 });
  add("near", ellipse(600, 742, 100, 17, 1.2), { b: 8, fill: PAPER, fo: 1 });
  add("near", ellipse(600, 742, 84, 12, 1), { b: 8, d: 0.3, fill: BLUE, fo: 0.45, sw: 3 });
  const ripples = [10, 22, 34].map((r, i) => path(ellipse(600, 742, r, r * 0.14), { b: 8, d: 0.5, sw: 2, style: `animation-delay:${i * 0.9}s` })).join("");
  loop("near", "ripple", "涟漪", ripples);
  end();
  begin("front", "檐水");
  const drip = (x, y, fall, i) => path(`M${f(x)} ${f(y)}C${f(x - 5)} ${f(y + 9)} ${f(x - 4)} ${f(y + 14)} ${f(x)} ${f(y + 14)}C${f(x + 4)} ${f(y + 14)} ${f(x + 5)} ${f(y + 9)} ${f(x)} ${f(y)}Z`, { b: 8, d: 0.6 + i * 0.05, fill: BLUE, fo: 0.8, sw: 2, style: `--fall:${fall}px;animation-delay:${i * 0.75}s` });
  loop("front", "drip", "檐水", drip(600, eaveY(600) + 36, 500, 0) + drip(440, eaveY(440) + 36, 660, 1) + drip(1000, eaveY(1000) + 36, 410, 2));
  end();
  return B;
}

// ---- Scene 3: 立夏 · 溪桥荷风 ----------------------------------------------------------------------------
function sceneLixia() {
  const B = builder(20260505, {
    title: "立夏 · 溪桥荷风",
    desc: "立夏时节的溪上：天放晴，蜻蜓掠过；一座单孔石拱桥横跨溪水，桥石一圈圈砌上来，栏板沿着桥面起伏；溪水从桥下过，倒影碎在水纹里；荷叶田田，荷花初开，芦苇轻摇。",
    accent: CORAL,
  });
  const { add, loop, path, begin, end } = B;

  // beat 9 初晴 — sun, two clouds, two ranges of hills
  add("far", ellipse(600, 154, 60, 60), { b: 9, fill: CORAL, fo: 0.9 });
  loop("far", "drift", "两朵云", path(cloud(1080, 136, 250, 60), { b: 9, d: 0.2, fill: PAPER }) + path(cloud(390, 250, 170, 42), { b: 9, d: 0.5, fill: PAPER }));
  const hills = [
    { base: 440, fo: 0.16, d: 0.25, peaks: [[120, 150, 250, 240], [520, 104, 220, 260], [900, 184, 260, 250], [1300, 122, 250, 240], [1600, 168, 230, 250]] },
    { base: 492, fo: 0.26, d: 0.5, peaks: [[300, 84, 260, 260], [760, 64, 230, 250], [1200, 104, 260, 240], [1560, 72, 240, 230]] },
  ];
  for (const h of hills) {
    add("mid", ridgeWash(ridge(h.peaks, h.base, 64).pts, h.base), { b: 9, d: h.d, fill: MIST, fo: h.fo, stroke: false });
    add("mid", curve(ridge(h.peaks, h.base, 36).pts), { b: 9, d: h.d });
  }

  // beat 10 石桥 — fill-only body, deck and abutments, arch ring with voussoirs, three courses of stones, railing
  const deck = [[470, 572], [600, 496], [800, 468], [1000, 496], [1130, 572]];
  const deckY = (x) => 468 + ((x - 800) / 330) ** 2 * 104;
  const archTop = (x) => (Math.abs(x - 800) < 150 ? 672 - 166 * Math.sqrt(1 - ((x - 800) / 150) ** 2) : 1e9);
  const arch = (rx = 150, ry = 166) => arc(800, 672, rx, ry, Math.PI, Math.PI * 2);
  add("mid", curve(deck) + `L1130 672L950 672${cont(arch())}L650 672L470 672Z`, { b: 10, fill: STONE, fo: 0.4, stroke: false });
  add("mid", arch() + curve(deck) + tick(470, 572, 470, 672) + tick(1130, 572, 1130, 672), { b: 10, d: 0.12 });
  add("mid", arch(128, 144) +
    Array.from({ length: 9 }, (_, i) => { const a = Math.PI + (i + 1) * (Math.PI / 10); return tick(800 + 129 * Math.cos(a), 672 + 145 * Math.sin(a), 800 + 149 * Math.cos(a), 672 + 165 * Math.sin(a)); }).join(""), { b: 10, d: 0.35, sw: 2 });
  for (const [k, d] of [[1, 0.5], [2, 0.6], [3, 0.7]]) {
    const span = 330 - k * 52;
    add("mid", curve([[800 - span, deckY(800 - span) + k * 26], [800 - span * 0.55, deckY(800 - span * 0.55) + k * 26], [800, 468 + k * 32], [800 + span * 0.55, deckY(800 + span * 0.55) + k * 26], [800 + span, deckY(800 + span) + k * 26]]), { b: 10, d, sw: 2 });
  }
  add("mid", Array.from({ length: 8 }, (_, i) => { const x = 560 + i * 68; return tick(x, deckY(x) + 10, x, Math.min(deckY(x) + 92, archTop(x) - 4)); }).join(""), { b: 10, d: 0.78, sw: 2 });
  add("mid", curve(deck.map(([x, y]) => [x, y - 26])) + Array.from({ length: 9 }, (_, i) => { const x = 480 + (i / 8) * 640; return tick(x, deckY(x) - 1, x, deckY(x) - 26); }).join(""), { b: 10, d: 0.85, sw: 3 });

  // beat 11 溪水 — six stream lines drifting sideways, the broken reflection of the arch
  const waves = Array.from({ length: 6 }, (_, r) => path(curve(Array.from({ length: 11 }, (_, i) => [-80 + i * 176, 706 + r * 33 + Math.sin(i * 1.7 + r) * 5 + jit(2)])), { b: 11, d: r * 0.1, sw: r < 2 ? 2 : 3, style: `animation-delay:${-r * 0.7}s` })).join("");
  loop("mid", "wave", "六道溪水", waves);
  add("mid", [0, 1, 2].map((k) => arc(800, 690 + k * 4, 150 - k * 34, 64 - k * 18, 0.5, Math.PI - 0.5)).join(""), { b: 11, d: 0.5, sw: 2, style: "stroke-opacity:.35" });

  // beat 12 荷风 — lotus leaves, a lotus in bloom, reeds, a dragonfly
  begin("near", "荷叶");
  add("near", ellipse(722, 856, 72, 40, 1.5), { b: 12, fill: GREEN, fo: 0.45, sw: 3 });
  add("near", arc(566, 782, 130, 78, -1.25, (3 * Math.PI) / 2 - 0.75, 1.6) + "L566 782Z", { b: 12, d: 0.15, fill: GREEN, fo: 0.6 });
  add("near", [0.2, 0.75, 1.3, 1.9, 2.5, 3.1, 3.7, 4.3].map((a) => tick(566 + 6 * Math.cos(a), 782 + 4 * Math.sin(a), 566 + 116 * Math.cos(a), 782 + 68 * Math.sin(a))).join(""), { b: 12, d: 0.35, sw: 2 });
  add("near", curve([[566, 782], [562, 840], [558, 960]]), { b: 12, d: 0.4, sw: 3 });
  end();
  begin("near", "荷花");
  add("near", curve([[948, 700], [952, 780], [962, 850], [976, 960]]), { b: 12, d: 0.3, sw: 3 });
  const petals = [[-150, 92], [-118, 100], [-90, 104], [-62, 100], [-30, 92]].map(([deg, len], i) => path(leaf(948, 700, 948 + Math.cos((deg * Math.PI) / 180) * len, 700 + Math.sin((deg * Math.PI) / 180) * len, 20), { b: 12, d: 0.45 + i * 0.04, fill: CORAL, fo: 0.8 })).join("");
  loop("near", "sway", "荷花", petals + path(ellipse(948, 676, 10, 12) + [-4, 0, 4].map((dx) => tick(948 + dx, 672, 948 + dx, 676)).join(""), { b: 12, d: 0.7, fill: PAPER, fo: 1, sw: 3 }), "transform-origin:948px 700px");
  end();
  begin("front", "芦苇");
  let reeds = "";
  [[1022, 560], [1054, 500], [1086, 590], [1118, 530], [1064, 640]].forEach(([x, top], i) => {
    const lean = (x - 1070) * 0.12;
    reeds += path(curve([[x, 960], [x + lean * 0.3, 780], [x + lean * 0.7, (top + 760) / 2], [x + lean, top]]), { b: 12, d: 0.5 + i * 0.03, sw: 3 });
    reeds += path(leaf(x + lean, top + 8, x + lean + lean * 0.15, top - 54, 7), { b: 12, d: 0.62 + i * 0.03, fill: STONE, fo: 0.7, sw: 2 });
  });
  reeds += path(curve([[1064, 790], [1110, 720], [1160, 690]]) + curve([[1076, 840], [1120, 800], [1162, 776]]), { b: 12, d: 0.72, sw: 2 });
  loop("front", "sway slow", "芦苇", reeds, "transform-origin:1070px 912px");
  end();
  begin("front", "蜻蜓");
  loop("front", "dart", "蜻蜓", `<g transform="translate(700 400)">${path(curve([[-30, 0], [22, 0]]) + ellipse(28, 0, 6, 5) + tick(-30, 0, -40, 2), { b: 12, d: 0.8, sw: 3 })}` +
    path(leaf(-6, -3, -52, -40, 7) + leaf(6, -3, 52, -40, 7) + leaf(-14, 0, -66, -14, 6) + leaf(14, 0, 66, -14, 6), { b: 12, d: 0.9, fill: PAPER, fo: 0.7, sw: 2 }) + `</g>`);
  end();
  return B;
}

const scenes = [
  ["scene_lichun.svg", sceneLichun()],
  ["scene_guyu.svg", sceneGuyu()],
  ["scene_lixia.svg", sceneLixia()],
];
for (const [name, B] of scenes) {
  const svg = B.svg();
  writeFileSync(join(HERE, name), svg, "utf8");
  const bytes = Buffer.byteLength(svg, "utf8");
  console.log(`${name}: ${bytes} bytes${bytes > 40 * 1024 ? "  — OVER 40 KB" : ""}`);
}
