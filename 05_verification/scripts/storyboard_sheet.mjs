// Storyboard contact sheet: every one of the twelve beats captured from the real page (headless Chromium, 1440×900)
// at 92 % of its own duration, laid out as 3 scenes × 4 beats with the beat number, title and caption.
// Also writes a side-by-side of the two frame shapes and the reduced-motion version.
//
//   node storyboard_sheet.mjs <distDir> <captureDir> <outPng> [width=1440] [height=900]
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { ROOT } from "../../03_reference/scripts/svg_tools.mjs";
import { SCENES } from "../../03_reference/src/timeline/storyboard.js";
import { launch, serveStatic } from "./cdp.mjs";

const args = process.argv.slice(2);
const distDir = resolve(args[0] ?? "../../03_reference/dist");
const captureDir = resolve(args[1] ?? "../capture");
const outPng = resolve(args[2] ?? "../screenshots/storyboard_12_beats.png");
const width = Number(args[3] ?? 1440);
const height = Number(args[4] ?? 900);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const css = `
  body { margin: 0; background: #F6F1E7; color: #2B2B2B; font-family: "Noto Serif SC", "Songti SC", "SimSun", serif; }
  .sheet { padding: 40px 48px 48px; }
  h1 { margin: 0 0 6px; font-size: 30px; letter-spacing: .04em; }
  .sub { margin: 0 0 28px; font: 400 15px/1.6 system-ui, sans-serif; color: #6a6152; }
  h2 { margin: 26px 0 12px; font-size: 22px; display: flex; align-items: center; gap: 12px; }
  h2 i { width: 14px; height: 14px; border-radius: 50%; display: inline-block; }
  .row { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; }
  figure { margin: 0; border: 1.5px solid #2B2B2B; background: #F6F1E7; }
  figure img { display: block; width: 100%; height: auto; }
  figcaption { padding: 10px 12px 12px; border-top: 1.5px solid #2B2B2B; min-height: 86px; }
  .n { font: 700 13px/1 system-ui, sans-serif; letter-spacing: .12em; color: #6a6152; }
  .t { font: 700 19px/1.3 "Noto Serif SC", "Songti SC", "SimSun", serif; margin: 4px 0 2px; }
  .c { font: 400 14px/1.55 "Noto Serif SC", "Songti SC", "SimSun", serif; color: #4a4438; }
  .cmp { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; margin-top: 10px; }
  .cmp figure img { aspect-ratio: 16/10; object-fit: cover; object-position: top; }
`;

const server = await serveStatic(distDir);
const browser = await launch({ width, height });
try {
  const page = await browser.newPage();
  await page.setViewport({ width, height });
  await page.goto(`${server.url}/index.html?sheet=1`);
  await page.eval("window.__narrative.ready()");
  const cells = [];
  for (let i = 0; i < SCENES.length; i++) {
    for (const beat of SCENES[i].beats) {
      const p = +(beat.start + beat.dur * 0.92).toFixed(4);
      const y = await page.eval(`(() => { const s = window.__narrative.scenes[${i}]; return Math.round(s.top + ${p} * (s.height - innerHeight) - window.__narrative.lead * innerHeight); })()`);
      await page.eval(`window.scrollTo(0, ${y})`);
      await page.frames(8);
      await sleep(420);
      const clip = await page.eval(`(() => { const f = document.querySelector('#scene-${i + 1} .frame').getBoundingClientRect(); return { x: Math.round(f.left), y: Math.round(f.top + scrollY), width: Math.round(f.width), height: Math.round(f.height) }; })()`);
      const shot = await page.send("Page.captureScreenshot", { format: "png", clip: { ...clip, scale: 0.5 }, optimizeForSpeed: true });
      const state = await page.eval(`(() => { const s = window.__narrative.state().scenes[${i}]; return { beat: s.beat, drawn: s.drawn, complete: s.complete, strokes: s.strokes }; })()`);
      if (state.beat !== beat.beat) throw new Error(`scene ${i}: wanted beat ${beat.beat} at p=${p}, page shows beat ${state.beat}`);
      cells.push({ scene: i, beat, png: shot.data, state });
    }
  }
  const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>${css}</style></head><body><div class="sheet">
    <h1>分镜 12 拍 · 每拍画到 92% 时的画面</h1>
    <p class="sub">无头 Chromium（${browser.version}）在 ${width}×${height} 视口下对参考成品实际滚动截图；每格是真实页面在“该拍进度 92%”时的画面，缩放 50%。</p>
    ${SCENES.map((s, i) => `<h2><i style="background:${s.accent}"></i>${s.name}<span style="font:400 14px/1 system-ui,sans-serif;color:#6a6152">beats ${s.beats[0].beat}–${s.beats.at(-1).beat}</span></h2>
      <div class="row">${cells.filter((c) => c.scene === i).map((c) => `<figure><img src="data:image/png;base64,${c.png}"><figcaption><div class="n">BEAT ${String(c.beat.beat).padStart(2, "0")} / 12 · 已画 ${c.state.complete}/${c.state.strokes} 笔</div><div class="t">${c.beat.title}</div><div class="c">${c.beat.caption}</div></figcaption></figure>`).join("")}</div>`).join("")}
    <h2 style="margin-top:34px"><i style="background:#2B2B2B"></i>两种画幅与静态叙事版（立夏 · 画完）</h2>
    <div class="cmp">
      ${["page_scene3_done", "page_scene3_done_square", "page_scene3_done_reduced"].map((n, k) => `<figure><img src="data:image/png;base64,${readFileSync(join(captureDir, `${n}.png`)).toString("base64")}"><figcaption><div class="n">${["16 : 9 画幅（桌面默认）", "1 : 1 画幅（页面右上角切换；竖屏默认）", "减少动态效果：静态叙事版（画完 + 四拍文字）"][k]}</div></figcaption></figure>`).join("")}
    </div>
  </div></body></html>`;
  const board = await browser.newPage();
  await board.eval(`document.open(); document.write(${JSON.stringify(html)}); document.close(); true`);
  await board.eval(`Promise.all([...document.images].map((i) => i.decode().catch(() => {})))`);
  const docHeight = await board.eval("document.documentElement.scrollHeight");
  await board.setViewport({ width: 1560, height: docHeight });
  await board.frames(4);
  await board.screenshot(outPng);
  console.log(JSON.stringify({ outPng: relative(ROOT, outPng).split("\\").join("/"), cells: cells.map((c) => `${c.beat.beat}:${c.state.complete}/${c.state.strokes}`), board: [1560, docHeight] }));
  if (!existsSync(outPng)) throw new Error("sheet not written");
} finally {
  await browser.close();
  await server.close();
}
