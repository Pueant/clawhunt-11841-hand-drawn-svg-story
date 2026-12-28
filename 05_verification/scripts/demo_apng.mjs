// Record a real replay of one scene in headless Chromium and assemble the screenshots into a looping animated PNG
// (APNG — a normal PNG whose first frame is the opening picture; it animates in browsers and on GitHub).
//
//   node demo_apng.mjs <distDir> <outPng> [scene=0] [width=800] [height=500] [maxFrames=60]
//
// Each frame keeps the interval at which it was actually captured, so the animation runs at the page's real pace.
// The paper grain is switched off for the recording (--grain keeps it): it is incompressible noise that would
// multiply the file size by six; the still screenshots in ../screenshots show the real grain.
import { mkdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { ROOT } from "../../03_reference/scripts/svg_tools.mjs";
import { decodePng, encodeApng } from "./apng.mjs";
import { launch, serveStatic } from "./cdp.mjs";

const args = process.argv.slice(2);
const distDir = resolve(args[0] ?? "../../03_reference/dist");
const outPng = resolve(args[1] ?? "../demo/demo_scene1_replay.png");
const scene = Number(args[2] ?? 0);
const width = Number(args[3] ?? 800);
const height = Number(args[4] ?? 500);
const maxFrames = Number(args[5] ?? 60);
const grain = args.includes("--grain");
mkdirSync(dirname(outPng), { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = await serveStatic(distDir);
const browser = await launch({ width, height });
try {
  const page = await browser.newPage();
  await page.setViewport({ width, height });
  await page.goto(`${server.url}/index.html?demo=1`);
  await page.eval("window.__narrative.ready()");
  if (!grain) await page.eval("document.documentElement.style.setProperty('--grain', 'none')");
  // Pin the stage (story complete), let the loops settle, then replay from the first stroke.
  await page.eval(`(() => { const s = window.__narrative.scenes[${scene}]; window.scrollTo(0, s.top + s.height - innerHeight); })()`);
  await page.frames(10);
  await sleep(600);
  await page.eval(`window.__narrative.replay(${scene})`);
  const frames = [], delays = [];
  let t0 = null, last = 0;
  const minInterval = 80;                                                      // ≈ 12 fps: enough for the eye, half the bytes
  while (frames.length < maxFrames) {
    const wait = minInterval - (Date.now() - last);
    if (wait > 0) await sleep(wait);
    const shot = await page.send("Page.captureScreenshot", { format: "png", optimizeForSpeed: true });
    const now = Date.now();
    if (t0 === null) t0 = now;
    frames.push(decodePng(Buffer.from(shot.data, "base64")));
    delays.push(frames.length === 1 ? 0 : now - last);
    last = now;
    const state = await page.eval(`(() => { const s = window.__narrative.state().scenes[${scene}]; return { replaying: s.replaying, progress: s.progress }; })()`);
    if (!state.replaying && state.progress >= 0.86 && now - t0 > 4300 + 900) break;     // replay finished + a short hold on the complete picture
  }
  delays[0] = delays[1] ?? 125;
  // Hold the finished picture a little longer before the loop restarts.
  delays[delays.length - 1] += 600;
  const png = encodeApng(frames, delays);
  writeFileSync(outPng, png);
  console.log(JSON.stringify({ outPng: relative(ROOT, outPng).split("\\").join("/"), frames: frames.length, size: `${width}x${height}`, grain, bytes: statSync(outPng).size, avgDelayMs: Math.round(delays.slice(1).reduce((a, b) => a + b, 0) / (delays.length - 1)) }));
} finally {
  await browser.close();
  await server.close();
}
