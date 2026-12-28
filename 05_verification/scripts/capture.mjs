// Load the built page in headless Chromium, measure LCP and first render, log every network request, scroll to
// fixed positions and take screenshots. Writes one JSON line and PNGs.
//
//   node capture.mjs <distDir> <outDir> [width=1440] [height=900] [--reduced] [--frame=square]
//
// Output: <outDir>/capture_<width>[_reduced|_square].json + page_<name>.png per position.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { ROOT } from "../../03_reference/scripts/svg_tools.mjs";
import { launch, serveStatic } from "./cdp.mjs";

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const distDir = resolve(args[0] ?? "../../03_reference/dist");
const outDir = resolve(args[1] ?? "../capture");
const width = Number(args[2] ?? 1440);
const height = Number(args[3] ?? 900);
const reduced = flag("reduced");
const square = flag("frame=square") || flag("square");
mkdirSync(outDir, { recursive: true });
const tag = `${width}${reduced ? "_reduced" : ""}${square ? "_square" : ""}`;

const server = await serveStatic(distDir);
const browser = await launch({ width, height });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  const page = await browser.newPage();
  await page.setViewport({ width, height });
  if (reduced) await page.setReducedMotion("reduce");
  // Observe LCP and first paint from before the page scripts run.
  await page.send("Page.addScriptToEvaluateOnNewDocument", {
    source: `window.__lcp = []; window.__paint = {};
      new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp.push({ ms: Math.round(e.startTime), size: e.size, element: e.element ? e.element.tagName.toLowerCase() + (e.element.className && typeof e.element.className === 'string' ? '.' + e.element.className.split(' ')[0] : '') : null, url: e.url || null }); })
        .observe({ type: 'largest-contentful-paint', buffered: true });
      new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__paint[e.name] = Math.round(e.startTime); }).observe({ type: 'paint', buffered: true });`,
  });
  await page.goto(`${server.url}/index.html${square ? "#frame=square" : ""}`);
  await page.waitFor("!!(window.__narrative && window.__narrative.state().scenes[0].mounted)");
  if (square) await page.eval(`document.querySelector('[data-frame-btn="square"]').click()`);
  const firstRenderMs = await page.eval("Math.round(performance.now())");
  await sleep(1200);                                        // let LCP settle before any input
  const paint = await page.eval("({ lcp: window.__lcp.at(-1) ?? null, paint: window.__paint })");

  // Scroll positions: one representative story progress per scene, all reached by real scrolling.
  const positions = [
    ["hero", 0],
    ["scene1_beat2", { scene: 0, p: 0.32 }],
    ["scene1_beat3", { scene: 0, p: 0.55 }],
    ["scene1_done", { scene: 0, p: 1 }],
    ["scene2_beat6", { scene: 1, p: 0.32 }],
    ["scene2_beat7", { scene: 1, p: 0.55 }],
    ["scene2_done", { scene: 1, p: 1 }],
    ["scene3_beat10", { scene: 2, p: 0.32 }],
    ["scene3_beat11", { scene: 2, p: 0.55 }],
    ["scene3_done", { scene: 2, p: 1 }],
  ];
  const results = [];
  for (const [name, target] of positions) {
    let y = 0;
    if (typeof target === "object") {
      // Story progress p (see storyScroll): scrollY = top + p * (height - vh) - lead * vh.
      // Reduced motion has no sticky stages: each scene is shown from its top with its static list below.
      y = reduced
        ? await page.eval(`Math.round(window.__narrative.scenes[${target.scene}].top - 12)`)
        : await page.eval(`(() => { const s = window.__narrative.scenes[${target.scene}]; const lead = window.__narrative.lead;
            return Math.round(s.top + ${target.p} * (s.height - innerHeight) - lead * innerHeight); })()`);
    }
    await page.eval(`window.scrollTo(0, ${y})`);
    await page.waitFor(`(() => { const st = window.__narrative.state(); const s = st.scenes[${typeof target === "object" ? target.scene : 0}]; return document.querySelectorAll('[data-mounted]').length === 3 && (window.scrollY === ${Math.min(1, y)} ? true : Math.abs(s.progress - ${typeof target === "object" ? target.p : 0}) < 0.03 || s.progress === null || s.progress >= ${typeof target === "object" ? target.p : 0}); })()`, { timeout: 8000 }).catch(() => {});
    await page.frames(6);
    await sleep(450);                                       // caption transition (320 ms) and a few boil frames
    const file = await page.screenshot(join(outDir, `page_${name}${reduced ? "_reduced" : ""}${square ? "_square" : ""}.png`));
    const state = await page.eval(`(() => { const st = window.__narrative.state(); const s = st.scenes[${typeof target === "object" ? target.scene : 0}];
      return { scrollY: st.scrollY, progress: s.progress, beat: s.beat, beatTitle: s.beatTitle, drawn: s.drawn, complete: s.complete, partial: s.partial, travel: s.travel, layers: s.layers, animations: s.animations, caption: document.querySelector('#scene-${(typeof target === "object" ? target.scene : 0) + 1} [data-beat-text]').textContent }; })()`);
    results.push({ name, target, file: relative(ROOT, file).split("\\").join("/"), ...state });
  }
  const external = page.requests.filter((u) => !u.startsWith(server.url) && !u.startsWith("data:"));
  const out = {
    browser: browser.version, viewport: [width, height], reduced, square, url: `${server.url}/index.html`, firstRenderMs,
    lcp: paint.lcp, paint: paint.paint, requests: page.requests.map((u) => u.replace(server.url, "")), externalRequests: external.length,
    consoleErrors: page.consoleErrors, positions: results,
  };
  writeFileSync(join(outDir, `capture_${tag}.json`), JSON.stringify(out, null, 2) + "\n");
  console.log(`capture ${tag}: browser ${browser.version}, first render ${firstRenderMs} ms, LCP ${paint.lcp?.ms} ms (${paint.lcp?.element}, ${paint.lcp?.size} px²), FCP ${paint.paint['first-contentful-paint']} ms, requests ${page.requests.length} (external ${external.length}), console errors ${page.consoleErrors.length}`);
  for (const r of results) console.log(`  ${r.name.padEnd(15)} scrollY ${String(r.scrollY).padStart(5)}  progress ${r.progress}  beat ${r.beat} ${r.beatTitle}  strokes ${r.complete}/${r.drawn ? r.drawn : 0} drawn… ${r.complete} complete  loops ${r.animations}`);
} finally {
  await browser.close();
  await server.close();
}
