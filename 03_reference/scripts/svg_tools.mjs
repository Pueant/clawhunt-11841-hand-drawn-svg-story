// Minimal tag-level SVG reader (no DOM): every <path> with its attributes, its parallax layer, whether it sits
// in a micro-motion group or a subject group, and the bounding box of its geometry. Shared by the check
// scripts and the tests. Lives in scripts/ so the test runner does not treat it as a test.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Repository root: the folder that holds 01_brief … 05_verification. */
export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const tokens = JSON.parse(readFileSync(join(ROOT, '02_inputs', 'tokens.json'), 'utf8'));
export const paperTexture = JSON.parse(readFileSync(join(ROOT, '02_inputs', 'paper_texture.json'), 'utf8'));

export const sceneFiles = ['scene_lichun.svg', 'scene_guyu.svg', 'scene_lixia.svg'];
export const sourceUrl = (file) => new URL(`../../02_inputs/scenes/${file}`, import.meta.url);
export const syncedUrl = (file) => new URL(`../public/scenes/${file}`, import.meta.url);
export const readScene = (file, synced = false) => readFileSync(synced ? syncedUrl(file) : sourceUrl(file), 'utf8');

const attrsOf = (raw) => Object.fromEntries([...raw.matchAll(/([\w:-]+)="([^"]*)"/g)].map((a) => [a[1], a[2]]));

/**
 * Every <path> of a scene.
 * @returns {Array<{ attrs: Record<string, string>, ancestors: Array<{tag: string, cls: string[], attrs: Record<string,string>}>,
 *   layer: string|null, inLoop: boolean, subject: string|null }>}
 */
export function paths(svgText) {
  const out = [];
  const stack = [];
  const tagRe = /<(\/?)([a-zA-Z][\w:-]*)\b([^>]*?)(\/?)>/g;
  let m;
  while ((m = tagRe.exec(svgText))) {
    const [, closing, name, raw, selfClose] = m;
    if (closing) {
      const i = stack.map((e) => e.tag).lastIndexOf(name);
      if (i >= 0) stack.splice(i, 1);
      continue;
    }
    if (name === 'path') {
      const attrs = attrsOf(raw);
      const layerGroup = stack.find((e) => e.attrs['data-layer']);
      const subjectGroup = stack.find((e) => e.attrs['data-subject']);
      out.push({
        attrs,
        ancestors: stack.slice(),
        layer: layerGroup?.attrs['data-layer'] ?? null,
        inLoop: stack.some((e) => e.cls.includes('loop')),
        subject: subjectGroup?.attrs['data-subject'] ?? null,
        dx: stack.reduce((s, e) => s + e.tx, 0),      // sum of the enclosing translate(x y) transforms
        dy: stack.reduce((s, e) => s + e.ty, 0),
      });
    }
    if (!selfClose && name !== 'path') {
      const tr = raw.match(/translate\(\s*(-?[\d.]+)[ ,]+(-?[\d.]+)\s*\)/);
      stack.push({
        tag: name, cls: (raw.match(/class="([^"]*)"/)?.[1] ?? '').split(/\s+/).filter(Boolean), attrs: attrsOf(raw),
        tx: tr ? Number(tr[1]) : 0, ty: tr ? Number(tr[2]) : 0,
      });
    }
  }
  return out;
}

const T = [0, 0.25, 0.5, 0.75, 1];
const cubic = (p0, p1, p2, p3, t) => (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t * t * p2 + t ** 3 * p3;
const quad = (p0, p1, p2, t) => (1 - t) ** 2 * p0 + 2 * (1 - t) * t * p1 + t * t * p2;

/** Bounding box of what a path actually draws (every Bézier sampled at five points): M/L/C/Q/Z, absolute or relative. */
export function bbox(d) {
  const tokens = d.match(/[A-Za-z]|-?\d*\.?\d+/g) ?? [];
  let x = 0, y = 0, sx = 0, sy = 0, cmd = '';
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const mark = (px, py) => { if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py; };
  for (let i = 0; i < tokens.length;) {
    const t = tokens[i];
    if (/^[A-Za-z]$/.test(t)) {
      i++;
      cmd = t;
      if (cmd === 'Z' || cmd === 'z') { x = sx; y = sy; }
      continue;
    }
    const rel = cmd === cmd.toLowerCase();
    const n = { M: 1, L: 1, C: 3, Q: 2 }[cmd.toUpperCase()] ?? 0;
    const pts = [];
    for (let k = 0; k < n; k++) pts.push([(rel ? x : 0) + Number(tokens[i++]), (rel ? y : 0) + Number(tokens[i++])]);
    if (n === 3) for (const t of T) mark(cubic(x, pts[0][0], pts[1][0], pts[2][0], t), cubic(y, pts[0][1], pts[1][1], pts[2][1], t));
    else if (n === 2) for (const t of T) mark(quad(x, pts[0][0], pts[1][0], t), quad(y, pts[0][1], pts[1][1], t));
    else mark(pts[0][0], pts[0][1]);
    x = pts[n - 1][0]; y = pts[n - 1][1];
    if (cmd === 'M' || cmd === 'm') { sx = x; sy = y; cmd = rel ? 'l' : 'L'; }
  }
  return { x0, y0, x1, y1 };
}

/** Union of boxes. */
export const union = (boxes) => boxes.reduce((u, b) => ({
  x0: Math.min(u.x0, b.x0), y0: Math.min(u.y0, b.y0), x1: Math.max(u.x1, b.x1), y1: Math.max(u.y1, b.y1),
}), { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });

/** Every colour used in fill / stroke / data-accent attributes, lower-case. */
export function colors(svgText) {
  const set = new Set();
  for (const m of svgText.matchAll(/\b(?:fill|stroke|data-accent)="([^"]*)"/g)) set.add(m[1].toLowerCase());
  return [...set];
}

/** Palette defined by tokens.json, lower-case. */
export const palette = () => [
  tokens.ink, tokens.paper, ...Object.values(tokens.neutral), ...Object.values(tokens.accent),
].map((c) => c.toLowerCase());
