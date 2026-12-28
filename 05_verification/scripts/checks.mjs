// Functional checks of the built page in headless Chromium — one yes/no result per item, each with the numbers it
// was judged on. Together with check:*/npm test (Node) and measure.mjs / capture.mjs (browser) these cover every
// functional and quantitative item of 04_rubric/rubric.md.
//
//   node checks.mjs <distDir> <outJson> [width=1440] [height=900]
import { writeFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { ROOT } from "../../03_reference/scripts/svg_tools.mjs";
import { launch, serveStatic } from "./cdp.mjs";

const args = process.argv.slice(2);
const distDir = resolve(args[0] ?? "../../03_reference/dist");
const outJson = resolve(args[1] ?? "../capture/checks.json");
const width = Number(args[2] ?? 1440);
const height = Number(args[3] ?? 900);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Per-path state of scene i: progress of the stroke (1 - dashoffset) and of the fill.
const DUMP = (i) => `(() => {
  const svg = document.querySelector('#scene-${i + 1} .frame svg');
  return [...svg.querySelectorAll('path[data-b]')].map((el) => {
    const cs = getComputedStyle(el);
    const fillTarget = el.getAttribute('fill') && el.getAttribute('fill') !== 'none' ? +(el.getAttribute('fill-opacity') || 1) : 0;
    return { beat: +el.dataset.b, stroked: el.getAttribute('stroke') !== 'none', hidden: cs.visibility === 'hidden',
      dash: el.style.strokeDashoffset === '' ? null : +el.style.strokeDashoffset, fill: el.style.fillOpacity === '' ? null : +el.style.fillOpacity, fillTarget, d: el.getAttribute('d'),
      layer: el.closest('[data-layer]').dataset.layer };
  });
})()`;
const progress = (p) => (p.stroked ? (p.dash === null ? 1 : 1 - p.dash) : p.fillTarget ? (p.fill === null ? 1 : p.fill / p.fillTarget) : 0);
const byBeat = (paths) => {
  const out = {};
  for (const p of paths) (out[p.beat] ??= []).push(progress(p));
  return out;
};

const results = [];
const record = (id, name, pass, detail) => { results.push({ id, name, pass: !!pass, detail }); console.log(`${pass ? "ok  " : "FAIL"} ${id} ${name}${detail ? ` — ${typeof detail === "string" ? detail : JSON.stringify(detail)}` : ""}`); };

const server = await serveStatic(distDir);
const browser = await launch({ width, height });
try {
  const page = await browser.newPage();
  await page.setViewport({ width, height });
  const scrollTo = async (i, p) => {
    const y = await page.eval(`(() => { const s = window.__narrative.scenes[${i}]; return Math.round(s.top + ${p} * (s.height - innerHeight) - window.__narrative.lead * innerHeight); })()`);
    await page.eval(`window.scrollTo(0, ${y})`);
    await page.frames(8);
    await sleep(380);
    return y;
  };
  const setProgress = async (i, p) => { await page.eval(`window.__narrative.setProgress(${i}, ${p})`); await page.frames(4); await sleep(60); };

  await page.goto(`${server.url}/index.html`);
  await page.eval("window.__narrative.ready()");
  await page.frames(4);
  const state0 = await page.eval("window.__narrative.state()");

  // ---- F01 strokes appear in storyboard order; partial strokes visible; fills follow their stroke ----------
  await scrollTo(0, 0.6);
  await setProgress(0, 0.1);
  const b1 = byBeat(await page.eval(DUMP(0)));
  await setProgress(0, 0.32);
  const b2paths = await page.eval(DUMP(0));
  const b2 = byBeat(b2paths);
  await setProgress(0, 0.55);
  const b3paths = await page.eval(DUMP(0));
  const b3 = byBeat(b3paths);
  const allEq = (arr, v) => arr.every((x) => Math.abs(x - v) < 1e-6);
  const orderOk = allEq(b1[1].filter((x) => x > 0), 1) === false && b1[1].some((x) => x > 0) && [...b1[2], ...b1[3], ...b1[4]].every((x) => x === 0)
    && allEq(b2[1], 1) && b2[2].some((x) => x > 0 && x < 1) && [...b2[3], ...b2[4]].every((x) => x === 0)
    && allEq(b3[1], 1) && allEq(b3[2], 1) && b3[3].some((x) => x > 0) && b3[4].every((x) => x === 0);
  record("F01", "strokes appear in storyboard order (beat 1 → 2 → 3, nothing of later beats)", orderOk,
    { p01: b1, p032: { beat1: b2[1], beat2partial: b2[2].filter((x) => x > 0 && x < 1).length }, p055: { beat4: b3[4] } });
  const partial = b2paths.filter((p) => p.stroked && !p.hidden && progress(p) > 0 && progress(p) < 1).length;
  record("F01b", "mid-beat, some strokes are partially drawn (eased, not popping)", partial >= 1, { partialStrokes: partial });
  const lateFill = b3paths.filter((p) => p.fillTarget > 0 && p.beat === 4).every((p) => (p.fill ?? 1) === 0);
  const hiddenLate = b3paths.filter((p) => p.stroked && p.beat === 4).every((p) => p.hidden);
  record("F01c", "strokes and washes of a later beat stay invisible until it starts", lateFill && hiddenLate, { lateFill, hiddenLate });
  await page.eval("window.__narrative.clearOverrides()");

  // ---- F02 scroll parallax: far layers trail near ones while the stage travels; drift grows with depth ------
  const enterY = await page.eval(`(() => { const s = window.__narrative.scenes[1]; return Math.round(s.top - innerHeight * 0.5); })()`);
  await page.eval(`window.scrollTo(0, ${enterY})`);
  await page.frames(8);
  const entering = await page.eval("window.__narrative.state().scenes[1].layers");
  await scrollTo(1, 0.5);
  const pinned = await page.eval("window.__narrative.state().scenes[1].layers");
  const far = entering.find((l) => l.layer === "far"), near = entering.find((l) => l.layer === "near"), front = entering.find((l) => l.layer === "front");
  record("F02", "while the stage travels in, the far layer trails behind the near one; nothing trails once pinned", far.y > near.y && near.y >= front.y && front.y === 0 && pinned.every((l) => l.y === 0),
    { entering: Object.fromEntries(entering.map((l) => [l.layer, l.y])), pinned: pinned.map((l) => l.y) });
  await scrollTo(1, 0.05);
  const driftA = await page.eval("window.__narrative.state().scenes[1].layers.map((l) => l.x)");
  await scrollTo(1, 0.95);
  const driftB = await page.eval("window.__narrative.state().scenes[1].layers.map((l) => l.x)");
  const depth = await page.eval("window.__narrative.state().scenes[1].layers.map((l) => l.depth)");
  const moves = driftA.map((a, i) => driftB[i] - a);
  record("F02b", "scrolling on moves near layers further right than far ones (depth-scaled drift)", moves.every((m, i) => m > 0 && (i === 0 || Math.abs(m) >= Math.abs(moves[i - 1]) - 1e-6)) && Math.abs(moves[3]) > Math.abs(moves[0]), { depth, dx: moves });
  await page.eval(`(() => { const st = document.querySelector('#scene-2 .stage'); st.dispatchEvent(new PointerEvent('pointermove', { clientX: 0, clientY: 450, bubbles: true })); })()`);
  await page.frames(3);
  const ptr = await page.eval("window.__narrative.state().scenes[1].layers.map((l) => l.x)");
  await page.eval(`document.querySelector('#scene-2 .stage').dispatchEvent(new PointerEvent('pointerleave'))`);
  const ptrDelta = ptr.map((x, i) => x - driftB[i]);
  record("F02c", "pointer parallax: pointer left of centre shifts far layers less than near ones, all negative", ptrDelta.every((d) => d < 0) && Math.abs(ptrDelta[0]) < Math.abs(ptrDelta[3]), { dx: ptrDelta });

  // ---- F03 micro-motion: ≥ 4 kinds, running only while the stage is on screen ------------------------------
  await scrollTo(1, 0.6);
  const anim = await page.eval(`(() => { const st = document.querySelector('#scene-2 .stage'); return [...new Set(st.getAnimations({ subtree: true }).filter((a) => a.playState === 'running' && a.effect && a.effect.target && a.effect.target.closest('.loop')).map((a) => a.animationName))]; })()`);
  record("F03", "at least four kinds of micro-motion run while the stage is on screen", anim.length >= 4, anim);
  await scrollTo(0, 0.5);
  const paused = await page.eval(`document.querySelector('#scene-2 .stage').getAnimations({ subtree: true }).filter((a) => a.playState === 'running' && a.effect && a.effect.target && a.effect.target.closest('.loop')).length`);
  record("F03b", "micro-motion is paused when the stage leaves the screen", paused === 0, { runningOffScreen: paused });

  // ---- F09 boil: three frames at 8 fps on near / front strokes, none on far ones --------------------------
  const samples = await page.eval(`(async () => { const svg = document.querySelector('#scene-1 .frame svg');
    const near = svg.querySelector('[data-layer="near"] path[data-b]'), far = svg.querySelector('[data-layer="far"] path[data-b]');
    const out = { near: new Set(), far: new Set(), changes: 0, last: null, t0: performance.now() };
    await new Promise((done) => { const step = (now) => { const d = near.getAttribute('d'); out.near.add(d); out.far.add(far.getAttribute('d')); if (out.last !== null && d !== out.last) out.changes++; out.last = d; if (now - out.t0 < 1000) requestAnimationFrame(step); else done(); }; requestAnimationFrame(step); });
    return { nearFrames: out.near.size, farFrames: out.far.size, changesIn1s: out.changes }; })()`);
  record("F09", "near strokes boil through three frames at 8 fps (7–9 changes per second); far strokes never move", samples.nearFrames === 3 && samples.changesIn1s >= 7 && samples.changesIn1s <= 9 && samples.farFrames === 1, samples);

  // ---- F04 replay: restarts from the first stroke and takes the storyboard's 4.3 s ---------------------------
  await scrollTo(0, 0.4);
  const t0 = Date.now();
  await page.eval(`document.querySelector('#scene-1 [data-replay]').click()`);
  await page.frames(2);
  const afterClick = byBeat(await page.eval(DUMP(0)));
  let replayDoneMs = null;
  for (let i = 0; i < 120 && replayDoneMs === null; i++) {
    await sleep(40);
    const done = await page.eval(`(() => { const s = window.__narrative.state().scenes[0]; return !s.replaying && s.progress >= 0.86 && s.complete === s.strokes; })()`);
    if (done) replayDoneMs = Date.now() - t0;
  }
  const allAfter = await page.eval(DUMP(0));
  const restarted = Object.values(afterClick).flat().every((x) => x < 0.05);
  record("F04", "replay restarts from an empty frame and completes every stroke in 4300 ms ± 60", restarted && replayDoneMs !== null && Math.abs(replayDoneMs - 4300) <= 60 && allAfter.every((p) => progress(p) >= 0.999),
    { maxProgressRightAfterClick: Math.max(...Object.values(afterClick).flat()).toFixed(3), replayDoneMs, complete: allAfter.filter((p) => progress(p) >= 0.999).length + "/" + allAfter.length });

  // ---- F05 skip: jumps to the finished picture --------------------------------------------------------------------
  await scrollTo(0, 0.35);
  const beforeSkip = await page.eval("window.__narrative.state().scenes[0].progress");
  await page.eval(`document.querySelector('#scene-1 [data-skip]').click()`);
  await page.waitFor("window.__narrative.state().scenes[0].progress === 1 && window.__narrative.state().scenes[0].complete === window.__narrative.state().scenes[0].strokes", { timeout: 8000 }).then(() => true).catch(() => false);
  const afterSkip = await page.eval("window.__narrative.state().scenes[0]");
  record("F05", "skip scrolls to the finished picture (progress 1, every stroke complete)", beforeSkip < 0.5 && afterSkip.progress === 1 && afterSkip.complete === afterSkip.strokes, { beforeSkip, afterSkip: { progress: afterSkip.progress, complete: afterSkip.complete, strokes: afterSkip.strokes } });

  // ---- F07 keyboard: Tab reaches the scene links, Enter jumps and moves focus to the scene -------------------
  await page.eval("window.scrollTo(0, 0); document.activeElement && document.activeElement.blur()");
  await page.frames(4);
  let focused = null;
  for (let i = 0; i < 12 && !focused; i++) {
    await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    focused = await page.eval("(() => { const a = document.activeElement; return a && a.matches('[data-go=\"2\"]') ? a.textContent.trim() : null; })()");
  }
  await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r" });
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  await page.waitFor("window.__narrative.state().scenes[2].progress === 1", { timeout: 8000 }).then(() => true).catch(() => false);
  const kb = await page.eval("({ focusedSection: document.activeElement && document.activeElement.id, hash: location.hash, progress: window.__narrative.state().scenes[2].progress, inView: document.querySelector('#scene-3 .stage').getBoundingClientRect().top === 0 })");
  record("F07", "Tab reaches the scene links; Enter on the third link jumps to scene 3, focuses it and updates the hash", focused !== null && kb.focusedSection === "scene-3" && kb.hash === "#scene=3" && kb.progress === 1 && kb.inView, { link: focused, ...kb });

  // ---- F08 URL hash opens a scene finished and in view -----------------------------------------------------------
  await page.goto(`${server.url}/index.html?case=hash#scene=2`);                 // new URL → a real load, not a fragment change
  await page.eval("window.__narrative.ready()");
  await page.waitFor("window.__narrative.state().scenes[1].mounted && window.__narrative.state().scenes[1].progress === 1", { timeout: 8000 }).then(() => true).catch(() => false);
  const hash = await page.eval("(() => { const s = window.__narrative.state().scenes[1]; return { progress: s.progress, complete: s.complete, strokes: s.strokes, top: document.querySelector('#scene-2 .stage').getBoundingClientRect().top, focused: document.activeElement && document.activeElement.id }; })()");
  record("F08", "a shared link #scene=2 opens with scene 2 finished, pinned and focused", hash.progress === 1 && hash.complete === hash.strokes && Math.abs(hash.top) < 1 && hash.focused === "scene-2", hash);

  // ---- F10 captions never overlap the illustration ---------------------------------------------------------------
  const layout = await page.eval(`['far','mid','near','front'].map((l) => parseFloat(getComputedStyle(document.querySelector('#scene-2 [data-layer="' + l + '"]')).strokeWidth))`);
  const bands = await page.eval(`[1, 2, 3].map((i) => { const f = document.querySelector('#scene-' + i + ' .frame').getBoundingClientRect(); const c = document.querySelector('#scene-' + i + ' .caption').getBoundingClientRect(); return { frameBottom: Math.round(f.bottom), captionTop: Math.round(c.top), captionFontSize: +getComputedStyle(document.querySelector('#scene-' + i + ' .beat-text')).fontSize.replace('px', '') }; })`);
  record("F10", "the caption band sits below the frame (no overlap) at a readable size in every scene", bands.every((b) => b.captionTop >= b.frameBottom && b.captionFontSize >= 16), bands);
  record("F13", "line weights in the page are the three token tiers (far / mid / near)", layout[0] < layout[1] && layout[1] < layout[2] && layout[2] === layout[3], { strokeWidthPx: layout });

  // ---- F11 1:1 frame: a true square, and every subject inside the visible centre ---------------------------
  await page.eval(`document.querySelector('[data-frame-btn="square"]').click()`);
  await page.frames(4);
  const square = await page.eval(`(() => { const f = document.querySelector('#scene-2 .frame'); const r = f.getBoundingClientRect();
    const svg = f.querySelector('svg'); const scale = r.width / 900; const visible = [800 - r.width / scale / 2, 800 + r.width / scale / 2];
    const subjects = [...svg.querySelectorAll('[data-subject]')].map((g) => { const b = g.getBBox(); return [g.dataset.subject, Math.round(b.x), Math.round(b.x + b.width)]; });
    return { width: Math.round(r.width), height: Math.round(r.height), pressed: document.querySelector('[data-frame-btn="square"]').getAttribute('aria-pressed'), visible, subjects,
      inside: subjects.every(([, x0, x1]) => x0 >= visible[0] && x1 <= visible[1]) }; })()`);
  record("F11", "1:1 mode renders a square frame and keeps every subject inside the visible centre (no crop)", square.width === square.height && square.pressed === "true" && square.inside, square);
  await page.eval(`document.querySelector('[data-frame-btn="wide"]').click()`);

  // ---- F12 paper grain is really painted --------------------------------------------------------------------------
  const grain = await page.eval(`(async () => { const bg = getComputedStyle(document.body, '::before').backgroundImage; const url = bg.slice(5, -2); const img = new Image(); img.src = url; await img.decode();
    const c = document.createElement('canvas'); c.width = 200; c.height = 200; const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0, 200, 200); const a = ctx.getImageData(0, 0, 200, 200).data;
    let sum = 0, sq = 0, n = 0; for (let i = 3; i < a.length; i += 4) { sum += a[i]; sq += a[i] * a[i]; n++; } const mean = sum / n; return { hasTurbulence: bg.includes('feTurbulence'), meanAlpha: +mean.toFixed(2), stdAlpha: +Math.sqrt(sq / n - mean * mean).toFixed(2) }; })()`);
  record("F12", "the page paints the feTurbulence paper grain (visible alpha variation)", grain.hasTurbulence && grain.stdAlpha > 1, grain);

  // ---- F06 reduced motion: nothing animates, everything drawn, static narrative list ------------------------------
  await page.goto(`${server.url}/index.html?case=reduced`);
  await page.eval("window.__narrative.ready()");
  await page.setReducedMotion("reduce");
  await page.frames(8);
  await sleep(200);
  const rm = await page.eval(`(async () => { const st = window.__narrative.state();
    const running = document.getAnimations().filter((a) => a.playState === 'running').length;
    const svg = document.querySelector('#scene-1 .frame svg'); const near = svg.querySelector('[data-layer="near"] path[data-b]'); const d1 = near.getAttribute('d'); await new Promise((r) => setTimeout(r, 400)); const d2 = near.getAttribute('d');
    return { reduced: st.reduced, running, dStable: d1 === d2, position: getComputedStyle(document.querySelector('#scene-1 .stage')).position,
      scenes: st.scenes.map((s) => ({ complete: s.complete + '/' + s.strokes, lists: document.querySelectorAll('#scene-' + (s && st.scenes.indexOf(s) + 1) + ' .beats li').length, transforms: s.layers.map((l) => l.x === 0 && l.y === 0) })),
      scrollHeight: document.documentElement.scrollHeight, viewport: innerHeight }; })()`);
  record("F06", "reduced motion: no running animation, strokes never boil, layers untransformed, stage not sticky", rm.reduced && rm.running === 0 && rm.dStable && rm.position === "static" && rm.scenes.every((s) => s.transforms.every(Boolean)), { running: rm.running, dStable: rm.dStable, position: rm.position, scrollHeight: rm.scrollHeight });
  record("F06b", "reduced motion: every scene is fully drawn without scrolling and lists its four beats as text", rm.scenes.every((s) => s.complete.split("/")[0] === s.complete.split("/")[1] && s.lists === 4), rm.scenes);
  await page.screenshot(resolve(outJson, "..", "..", "screenshots", "page_reduced_static.png")).catch(() => {});

  // ---- F15 counts --------------------------------------------------------------------------------------------------
  record("F15", "exactly three scenes with twelve beats between them", state0.scenes.length === 3 && (await page.eval("window.__narrative.scenes.reduce((n, s) => n + s.config.beats.length, 0)")) === 12, { scenes: state0.scenes.length });
  const external = page.requests.filter((u) => !u.startsWith(server.url) && !u.startsWith("data:"));
  record("Q05", "external requests: none", external.length === 0, { requests: page.requests.map((u) => u.replace(server.url, "")), external });
  record("LOG", "console errors / failed requests", page.consoleErrors.length === 0, page.consoleErrors);

  const out = { browser: browser.version, viewport: [width, height], distDir: relative(ROOT, distDir).split("\\").join("/"), passed: results.filter((r) => r.pass).length, total: results.length, results };
  writeFileSync(outJson, JSON.stringify(out, null, 2) + "\n");
  console.log(`${out.passed}/${out.total} checks passed → ${relative(ROOT, outJson).split("\\").join("/")}`);
  process.exitCode = out.passed === out.total ? 0 : 1;
} finally {
  await browser.close();
  await server.close();
}
