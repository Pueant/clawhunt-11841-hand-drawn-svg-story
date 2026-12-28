// Frame rate of the built page in headless Chromium while the story is scrolled through: every requestAnimationFrame
// interval is recorded during a steady 1200 px/s scroll from the first stroke of scene 1 to the end of scene 3, and
// again while scene 2 sits pinned with all its micro-motion running.
//
//   node measure.mjs <distDir> <outJson> [width=1440] [height=900] [speed=1200]
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { launch, serveStatic } from "./cdp.mjs";

const args = process.argv.slice(2);
const distDir = resolve(args[0] ?? "../../03_reference/dist");
const outJson = resolve(args[1] ?? "../capture/fps.json");
const width = Number(args[2] ?? 1440);
const height = Number(args[3] ?? 900);
const speed = Number(args[4] ?? 1200);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const summarize = (frames) => {
  const sorted = [...frames].sort((a, b) => a - b);
  const q = (p) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
  const total = frames.reduce((a, b) => a + b, 0);
  return {
    frames: frames.length, durationMs: Math.round(total), fps: +((frames.length * 1000) / total).toFixed(1),
    medianMs: +q(0.5).toFixed(1), p95Ms: +q(0.95).toFixed(1), longestMs: +sorted.at(-1).toFixed(1),
    framesOver25ms: frames.filter((f) => f > 25).length, framesOver50ms: frames.filter((f) => f > 50).length,
  };
};

const server = await serveStatic(distDir);
const browser = await launch({ width, height });
try {
  const page = await browser.newPage();
  await page.setViewport({ width, height });
  await page.goto(`${server.url}/index.html`);
  await page.eval("window.__narrative.ready()");
  await page.frames(10);
  await sleep(300);

  const scroll = await page.eval(`(async () => {
    const n = window.__narrative; const first = n.scenes[0], last = n.scenes[2];
    const start = first.top - innerHeight * n.lead;                       // scene 1 begins to draw
    const end = last.top + last.height - innerHeight * (1 + n.lead);      // scene 3 story complete
    window.scrollTo(0, start); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const frames = []; let lastT = performance.now(); const t0 = lastT;
    await new Promise((done) => { const step = (now) => { frames.push(now - lastT); lastT = now; const y = start + ((now - t0) / 1000) * ${speed};
      if (y >= end) return done(); window.scrollTo(0, y); requestAnimationFrame(step); }; requestAnimationFrame(step); });
    return { frames, span: Math.round(end - start) };
  })()`);

  // Idle: scene 2 pinned with its micro-motion running, no scrolling.
  await page.eval(`(() => { const s = window.__narrative.scenes[1]; window.scrollTo(0, s.top + 0.5 * (s.height - innerHeight) - innerHeight * window.__narrative.lead); })()`);
  await page.frames(10);
  const idle = await page.eval(`(async () => { const frames = []; let lastT = performance.now(); const t0 = lastT;
    await new Promise((done) => { const step = (now) => { frames.push(now - lastT); lastT = now; if (now - t0 > 2000) return done(); requestAnimationFrame(step); }; requestAnimationFrame(step); });
    return frames; })()`);

  const out = {
    browser: browser.version, viewport: [width, height], speedPxPerSec: speed, scrollSpanPx: scroll.span,
    scrolling: summarize(scroll.frames.slice(1)), idleScene2: summarize(idle.slice(1)),
    pass: { scrollingAtLeast55fps: summarize(scroll.frames.slice(1)).fps >= 55 },
  };
  writeFileSync(outJson, JSON.stringify(out, null, 2) + "\n");
  console.log(JSON.stringify(out));
  process.exitCode = out.pass.scrollingAtLeast55fps ? 0 : 1;
} finally {
  await browser.close();
  await server.close();
}
