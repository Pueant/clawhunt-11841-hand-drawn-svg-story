import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SCENES } from '../src/timeline/storyboard.js';
import {
  bbox, colors, palette, paperTexture, paths, readScene, ROOT, sceneFiles, syncedUrl, tokens, union,
} from '../scripts/svg_tools.mjs';

const texts = Object.fromEntries(sceneFiles.map((f) => [f, readScene(f)]));
const scenePaths = Object.fromEntries(sceneFiles.map((f) => [f, paths(texts[f])]));
const LAYERS = ['far', 'mid', 'near', 'front'];

test('each scene is at most 40 KB and the copy shipped with the site is byte-identical', () => {
  for (const f of sceneFiles) {
    const bytes = Buffer.byteLength(texts[f], 'utf8');
    assert.ok(bytes <= 40 * 1024, `${f}: ${bytes} bytes`);
    assert.equal(readFileSync(syncedUrl(f), 'utf8'), texts[f], `${f}: public/scenes copy differs from 02_inputs; run npm run sync:scenes`);
  }
});

test('scenes are reproducible: running the generator again writes byte-identical files', () => {
  const dir = mkdtempSync(join(tmpdir(), 'chunshan-'));
  try {
    const scenes = join(dir, '02_inputs', 'scenes');
    mkdirSync(scenes, { recursive: true });
    copyFileSync(join(ROOT, '02_inputs', 'scenes', 'make_scenes.mjs'), join(scenes, 'make_scenes.mjs'));
    copyFileSync(join(ROOT, '02_inputs', 'tokens.json'), join(dir, '02_inputs', 'tokens.json'));
    copyFileSync(join(ROOT, '02_inputs', 'paper_texture.json'), join(dir, '02_inputs', 'paper_texture.json'));
    execFileSync(process.execPath, ['make_scenes.mjs'], { cwd: scenes, stdio: 'ignore' });
    for (const f of sceneFiles) assert.ok(readFileSync(join(scenes, f)).equals(readFileSync(join(ROOT, '02_inputs', 'scenes', f))), `${f} differs after regeneration`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('each scene declares the shared canvas, a title, a description, its seasonal accent and the paper grain', () => {
  sceneFiles.forEach((f, i) => {
    assert.ok(texts[f].includes('viewBox="0 0 1600 900"'), f);
    assert.match(texts[f], /<title id="t">[^<]+<\/title>/);
    assert.match(texts[f], /<desc id="d">[^<]+<\/desc>/);
    assert.equal(texts[f].match(/data-accent="(#[0-9A-F]{6})"/)?.[1], SCENES[i].accent, f);
    assert.ok(texts[f].includes(`<feTurbulence type="${paperTexture.type}" baseFrequency="${paperTexture.baseFrequency}" numOctaves="${paperTexture.numOctaves}" seed="${paperTexture.seed}"/>`), `${f}: paper filter must follow paper_texture.json`);
    assert.equal((texts[f].match(/<rect class="paper"/g) ?? []).length, 2, `${f}: paper background rects`);
  });
});

test('each scene has the four parallax layers in order, with the depth, ink and stroke width of the tokens', () => {
  for (const f of sceneFiles) {
    const groups = [...texts[f].matchAll(/<g data-layer="(\w+)" data-depth="([\d.]+)" stroke="(#[0-9A-F]{6})" stroke-width="(\d)" stroke-opacity="([\d.]+)"/g)];
    assert.deepEqual(groups.map((g) => g[1]), LAYERS, f);
    for (const [, layer, depth, ink, width, opacity] of groups) {
      assert.equal(depth, String(tokens.depth[layer]), `${f} ${layer}: depth`);
      assert.equal(ink, tokens.ink, `${f} ${layer}: ink`);
      assert.equal(width, String(tokens.stroke[layer]), `${f} ${layer}: stroke width`);
      assert.equal(opacity, String(tokens.strokeOpacity[layer]), `${f} ${layer}: stroke opacity`);
    }
  }
});

test('every path takes part in the stroke drawing: beat 1-12, pathLength 1, dasharray 1, width from the three tiers', () => {
  const widths = new Set(Object.values(tokens.stroke).map(String));
  for (const f of sceneFiles) {
    assert.ok(scenePaths[f].length >= 40, `${f}: ${scenePaths[f].length} paths`);
    for (const p of scenePaths[f]) {
      const beat = Number(p.attrs['data-b']);
      assert.ok(Number.isInteger(beat) && beat >= 1 && beat <= 12, `${f}: beat ${p.attrs['data-b']}`);
      assert.equal(p.attrs.pathLength, '1', f);
      assert.equal(p.attrs['stroke-dasharray'], '1', f);
      assert.ok(LAYERS.includes(p.layer), `${f}: path outside a layer group`);
      if (p.attrs['stroke-width']) assert.ok(widths.has(p.attrs['stroke-width']), `${f}: width ${p.attrs['stroke-width']}`);
      if (p.attrs.fill && p.attrs.fill !== 'none') assert.ok(Number(p.attrs['fill-opacity']) > 0 && Number(p.attrs['fill-opacity']) <= 1, `${f}: fill-opacity`);
    }
    const used = new Set(scenePaths[f].map((p) => p.attrs['stroke-width'] ?? String(tokens.stroke[p.layer])));
    assert.deepEqual([...used].sort(), ['2', '3', '4'], `${f}: all three line weights appear`);
  }
});

test('each scene draws exactly its own four beats, and all 12 beats are used', () => {
  const used = new Set();
  sceneFiles.forEach((f, si) => {
    const beats = new Set(scenePaths[f].map((p) => Number(p.attrs['data-b'])));
    assert.deepEqual([...beats].sort((a, b) => a - b), SCENES[si].beats.map((b) => b.beat), f);
    beats.forEach((b) => used.add(b));
  });
  assert.equal(used.size, 12);
});

test('the micro-motion vocabulary covers at least eight kinds, every loop group is named', () => {
  const kinds = new Set();
  for (const f of sceneFiles) {
    const loops = [...texts[f].matchAll(/<g class="loop ([\w -]+)" role="img" aria-label="([^"]+)"/g)];
    assert.ok(loops.length >= 2, `${f}: loop groups`);
    for (const [, name] of loops) name.split(' ').forEach((k) => kinds.add(k));
  }
  for (const k of ['drift', 'rain', 'steam', 'ripple', 'wave', 'sway', 'fly', 'drip', 'dart']) assert.ok(kinds.has(k), `loop kind ${k}`);
});

test('every subject stays inside the safe area (x range and top edge) so the 1:1 crop never cuts it', () => {
  const [sx0, sx1] = tokens.safeArea.x;
  const [sy0] = tokens.safeArea.y;
  let subjects = 0;
  for (const f of sceneFiles) {
    const groups = new Map();
    for (const p of scenePaths[f]) if (p.subject) {
      if (!groups.has(p.subject)) groups.set(p.subject, []);
      const b = bbox(p.attrs.d);
      groups.get(p.subject).push({ x0: b.x0 + p.dx, y0: b.y0 + p.dy, x1: b.x1 + p.dx, y1: b.y1 + p.dy });
    }
    assert.ok(groups.size >= 2, `${f}: subjects`);
    for (const [name, boxes] of groups) {
      const b = union(boxes);
      assert.ok(b.x0 >= sx0 && b.x1 <= sx1, `${f} ${name}: x ${b.x0}..${b.x1}`);
      assert.ok(b.y0 >= sy0, `${f} ${name}: top ${b.y0}`);
      subjects++;
    }
  }
  assert.equal(subjects, 12);
});

test('only token colours appear in the scenes', () => {
  const allowed = new Set([...palette(), 'none']);
  for (const f of sceneFiles) {
    const used = colors(texts[f]);
    assert.deepEqual(used.filter((c) => !allowed.has(c)), [], f);
    assert.ok(used.includes(tokens.ink.toLowerCase()) && used.includes(tokens.paper.toLowerCase()), `${f}: ink and paper`);
  }
});

test('bbox follows Béziers and relative commands, and translate() groups', () => {
  const b = bbox('M100 100C150 100 200 150 200 200q-50 0 -100 0z');
  assert.ok(Math.abs(b.x0 - 100) < 1e-9 && Math.abs(b.x1 - 200) < 1e-9 && Math.abs(b.y0 - 100) < 1e-9 && Math.abs(b.y1 - 200) < 1e-9);
  const c = bbox('M100 100C100 180 140 180 140 100C140 60 180 60 180 100');
  assert.ok(c.y0 < 100 && c.y0 > 60 && c.y1 > 100 && c.y1 < 180, `control points must not count as geometry: ${JSON.stringify(c)}`);
  const bird = paths('<svg><g data-layer="far"><g transform="translate(800 236)"><path d="M-30 6L30 6"/></g></g></svg>')[0];
  const bb = bbox(bird.attrs.d);
  assert.ok(bb.x0 + bird.dx === 770 && bb.x1 + bird.dx === 830 && bb.y0 + bird.dy === 242, 'translate offsets are summed');
});
