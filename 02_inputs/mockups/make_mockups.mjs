// Layout reference images for 02_inputs/mockups/, rendered by headless Chromium from the real scene files and the
// storyboard — nothing is drawn by hand, so the images can never drift from the assets.
//
//   node make_mockups.mjs [browser]        # writes concept_*.png, scene_three.png, narrative.png next to this script
//
//   concept_<scene>.png  构图概念图: the scene with its parallax layers, subjects, safe area, 1:1 crop line and beats
//   scene_three.png      版式参考图: the 立夏 scene as a sketch (same annotations, wireframe weight)
//   narrative.png        版式参考图: the page flow — hero, three 400vh sections with their sticky stages, footer
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { SCENES } from "../../03_reference/src/timeline/storyboard.js";
import { findBrowser, launch } from "../../05_verification/scripts/cdp.mjs";
import { ROOT } from "../../03_reference/scripts/svg_tools.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const tokens = JSON.parse(readFileSync(join(HERE, "..", "tokens.json"), "utf8"));
const svgOf = (file) => readFileSync(join(HERE, "..", "scenes", file), "utf8").replace(/^<\?xml[^>]*>\n/, "");

const boardCss = (accent, sketch) => `
  * { box-sizing: border-box; }
  body { margin: 0; width: 1600px; height: 1000px; background: ${tokens.paper}; color: ${tokens.ink}; font-family: "Noto Serif SC", "Songti SC", "SimSun", serif; }
  .board { display: grid; grid-template-columns: 1180px 1fr; grid-template-rows: 104px 1fr; height: 100%; padding: 28px 40px; column-gap: 28px; }
  header { grid-column: 1 / -1; display: grid; grid-template-columns: 1fr auto; align-items: end; gap: 24px; border-bottom: 2px solid ${tokens.ink}; padding-bottom: 10px; }
  header .k { margin: 0 0 6px; font: 500 12px/1 system-ui, sans-serif; letter-spacing: .3em; color: #6a6152; }
  header h1 { margin: 0; font-size: 30px; letter-spacing: .04em; }
  header p { margin: 0; max-width: 820px; font-size: 15px; line-height: 1.55; color: #4a4438; }
  header b { font-family: system-ui, sans-serif; font-weight: 600; }
  .art { position: relative; width: 1180px; height: 664px; margin-top: 20px; border: 1.5px solid ${tokens.ink}; overflow: hidden; background: ${tokens.paper}; }
  .art svg { position: absolute; inset: 0; width: 100%; height: 100%; ${sketch ? "opacity: .28;" : ""} }
  .box { position: absolute; border: 1.5px dashed; font: 500 11px/1 system-ui, sans-serif; }
  .box span { position: absolute; left: -1px; top: -14px; padding: 2px 5px; background: ${tokens.paper}; white-space: nowrap; }
  .layer { border-color: rgba(43,43,43,.45); border-style: solid; ${sketch ? "border-width: 1px;" : ""} } .layer span { color: #6a6152; }
  .subject { border-color: ${accent}; border-width: 2px; } .subject span { color: ${tokens.ink}; font-weight: 700; }
  .safe { border: 2px dashed ${accent}; } .safe span { font-weight: 700; }
  .crop { border: 2px solid ${tokens.ink}; } .crop span { font-weight: 700; }
  .beat { position: absolute; width: 30px; height: 30px; margin: -15px 0 0 -15px; border-radius: 50%; background: ${accent}; color: ${tokens.ink}; font: 700 14px/30px system-ui, sans-serif; text-align: center; border: 2px solid ${tokens.ink}; }
  aside { padding-top: 22px; font-size: 13px; display: grid; gap: 16px; align-content: start; }
  aside h2 { margin: 0 0 7px; font: 500 12px/1 system-ui, sans-serif; letter-spacing: .25em; color: #6a6152; }
  aside ul { margin: 0; padding: 0; list-style: none; display: grid; gap: 5px; } aside li { display: grid; grid-template-columns: 36px 1fr; gap: 8px; align-items: baseline; line-height: 1.4; }
  aside .sw { width: 34px; height: 0; border-top: 4px solid ${tokens.ink}; align-self: center; } .sw.w2 { border-top-width: 2px; opacity: .5; } .sw.w3 { border-top-width: 3px; opacity: .78; }
  aside .n { font: 700 13px/1 system-ui, sans-serif; color: ${accent}; }
  aside .m { font: 400 12px/1.4 system-ui, sans-serif; color: #4a4438; }
  aside .sys { font-family: system-ui, sans-serif; }
`;

const board = ({ scene, index, svgText, kind }) => `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>${boardCss(scene.accent, kind === "sketch")}</style></head><body><div class="board">
  <header><div><p class="k">${kind === "sketch" ? "版式参考图 · LAYOUT" : "构图概念图 · CONCEPT"} 0${index} / 03 · 春山茶事 节气叙事页</p><h1>${scene.name}</h1></div>
  <p>${scene.summary}<br><b>${scene.product}</b></p></header>
  <div class="art" id="art">${svgText}</div>
  <aside id="aside"></aside>
</div></body></html>`;

// Overlays and legend for a board page that is already in the DOM (run through page.eval, so it also works when
// the page was written several times).
const BUILD = (scene, safe) => `(() => {
  const art = document.getElementById('art'), svg = art.querySelector('svg'), aside = document.getElementById('aside');
  const pct = (v, n) => (v / n * 100) + '%';
  const box = (b, cls, label) => { const d = document.createElement('div'); d.className = 'box ' + cls;
    d.style.cssText = 'left:' + pct(b.x, 1600) + ';top:' + pct(b.y, 900) + ';width:' + pct(b.width, 1600) + ';height:' + pct(b.height, 900); d.innerHTML = '<span>' + label + '</span>'; art.append(d); };
  const NAME = { far: '远景', mid: '中景', near: '近景', front: '前景' };
  const layers = [...svg.querySelectorAll('[data-layer]')], subjects = [...svg.querySelectorAll('[data-subject]')], loops = [...svg.querySelectorAll('.loop')];
  for (const g of layers) box(g.getBBox(), 'layer', g.dataset.layer + ' · depth ' + g.dataset.depth + ' · ' + g.getAttribute('stroke-width') + ' px');
  for (const g of subjects) box(g.getBBox(), 'subject', g.dataset.subject);
  box({ x: ${tokens.safeArea.x[0]}, y: ${tokens.safeArea.y[0]}, width: ${tokens.safeArea.x[1] - tokens.safeArea.x[0]}, height: ${tokens.safeArea.y[1] - tokens.safeArea.y[0]} }, 'safe', '主体安全区 x ${tokens.safeArea.x.join("–")}（1:1 画幅 + 视差余量）');
  box({ x: 350, y: 0, width: 900, height: 900 }, 'crop', '1:1 画幅裁切线 x 350–1250');
  const beatInfo = ${JSON.stringify(safe.beats)};
  for (const n of [...new Set([...svg.querySelectorAll('path[data-b]')].map((p) => +p.dataset.b))]) {
    const b = svg.querySelector('path[data-b="' + n + '"]:not([stroke="none"])').getBBox();
    const d = document.createElement('div'); d.className = 'beat'; d.style.left = pct(b.x + b.width / 2, 1600); d.style.top = pct(b.y + b.height / 2, 900); d.textContent = n; art.append(d);
  }
  aside.innerHTML =
    '<div><h2>视差层 · 描边 2 / 3 / 4 px</h2><ul>' + layers.map((g) => '<li><i class="sw w' + g.getAttribute('stroke-width') + '"></i><span class="sys">' + NAME[g.dataset.layer] + ' ' + g.dataset.layer + ' · depth ' + g.dataset.depth + '</span></li>').join('') + '</ul></div>'
    + '<div><h2>主体 · 1:1 画幅不裁切</h2><ul>' + subjects.map((g) => '<li><span class="n">■</span><span>' + g.dataset.subject + '</span></li>').join('') + '</ul></div>'
    + '<div><h2>分镜 · 圆点 = 该拍第一笔</h2><ul>' + beatInfo.map((b) => '<li><span class="n">' + String(b.beat).padStart(2, '0') + '</span><span><b>' + b.title + '</b>　<span class="m">' + b.caption + '</span></span></li>').join('') + '</ul></div>'
    + '<div><h2>循环微动 · CSS keyframes</h2><ul>' + loops.map((g) => '<li><span class="n">' + (g.getAttribute('class') || '').replace('loop ', '') + '</span><span class="m">' + g.getAttribute('aria-label') + '</span></li>').join('') + '</ul></div>';
  svg.setAttribute('aria-hidden', 'true');
})()`;


const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)).join(",");
const narrativeCss = `
  * { box-sizing: border-box; }
  body { margin: 0; width: 1600px; height: 1000px; background: ${tokens.paper}; color: ${tokens.ink}; font-family: system-ui, "PingFang SC", "Microsoft YaHei", sans-serif; }
  .page { padding: 28px 40px; height: 100%; display: grid; grid-template-rows: 92px 1fr; }
  header { display: grid; grid-template-columns: 1fr auto; align-items: end; gap: 24px; border-bottom: 2px solid ${tokens.ink}; padding-bottom: 10px; }
  header .k { margin: 0 0 6px; font: 500 12px/1 system-ui, sans-serif; letter-spacing: .3em; color: #6a6152; }
  header h1 { margin: 0; font: 700 30px/1 "Noto Serif SC", "Songti SC", "SimSun", serif; }
  header p { margin: 0; max-width: 860px; font-size: 15px; line-height: 1.55; color: #4a4438; }
  .flow { display: grid; grid-template-columns: 150px repeat(3, 300px) 150px 1fr; gap: 18px; margin-top: 56px; align-items: start; }
  .col { position: relative; border: 1.5px solid ${tokens.ink}; background: ${tokens.paper}; }
  .col .t { position: absolute; left: 0; top: -46px; font: 700 13px/1 system-ui, sans-serif; }
  .col .s { position: absolute; left: 0; top: -30px; font: 400 11px/1.3 system-ui, sans-serif; color: #6a6152; white-space: nowrap; }
  .hero { height: 300px; padding: 14px; font-size: 12px; line-height: 1.5; }
  .hero b { display: block; margin-bottom: 6px; }
  .hero .box, .foot .box { border: 1px dashed #6a6152; padding: 6px; margin-top: 6px; }
  .section { height: 760px; }
  .zone { position: absolute; left: 0; right: 0; border-bottom: 1px dashed #6a6152; font: 500 11px/1 system-ui, sans-serif; color: #6a6152; padding: 6px 8px; }
  .z-enter { top: 0; height: 160px; background: rgba(43,43,43,.04); overflow: hidden; }
  .z-pin { top: 160px; height: 520px; }
  .z-exit { top: 680px; height: 80px; background: rgba(43,43,43,.04); border-bottom: 0; }
  .stage { position: absolute; left: 10px; right: 10px; border: 2px solid ${tokens.ink}; background: ${tokens.paper}; }
  .stage .frame { height: 150px; position: relative; overflow: hidden; }
  .stage .cap { border-top: 2px solid ${tokens.ink}; height: 44px; padding: 4px 8px; font: 500 11px/1.4 system-ui, sans-serif; }
  .stage.enter { top: 64px; opacity: .5; }
  .stage.pinned { top: 230px; }
  .stage.pinned .frame { background: linear-gradient(180deg, var(--sky, rgba(43,43,43,.08)), rgba(43,43,43,.06) 60%, rgba(43,43,43,.14)); }
  .bar { position: absolute; left: 10px; right: 10px; height: 10px; border: 1.5px solid ${tokens.ink}; }
  .bar i { display: block; height: 100%; background: ${tokens.ink}; opacity: .85; }
  .arrow { position: absolute; right: -14px; top: 0; bottom: 0; width: 0; border-left: 1.5px solid ${tokens.ink}; }
  .foot { height: 300px; padding: 14px; font-size: 12px; }
  .notes { font-size: 13px; line-height: 1.55; display: grid; gap: 10px; align-content: start; }
  .notes h2 { margin: 0; font: 500 12px/1 system-ui, sans-serif; letter-spacing: .25em; color: #6a6152; }
  .notes ul { margin: 0; padding: 0 0 0 16px; } .notes li { margin-bottom: 4px; }
  .notes .tag { display: inline-block; padding: 1px 6px; border: 1px solid ${tokens.ink}; border-radius: 999px; font-size: 11px; margin-right: 4px; }
`;

const narrative = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>${narrativeCss}</style></head><body><div class="page">
  <header><div><p class="k">版式参考图 · LAYOUT · NARRATIVE</p><h1>叙事页整体流程</h1></div>
    <p>页面 = 首屏 + 3 个 400vh 的场景段 + 页脚。每个场景段里是一个 100vh 的粘性舞台（画幅 + 字幕带）。故事进度由滚动位置决定，领先入场半屏（lead 0.5），在离场前半屏画完。</p></header>
  <div class="flow">
    <div class="col hero"><span class="t">首屏 Hero</span><span class="s">62vh</span><b>标题 / 导语 / 场景链接 / 画幅切换</b>场景链接：Tab + 回车直达，焦点移到场景段，更新 <code>#scene=N</code><div class="box">画幅切换 16:9 / 1:1（竖屏默认 1:1）</div></div>
    ${SCENES.map((s, i) => `<div class="col section"><span class="t">场景 ${i + 1} · ${s.name}</span><span class="s">400vh = 入场 1vh + 钉住 3vh + 离场 1vh</span>
      <div class="zone z-enter">入场 1vh · 舞台随页面上移 · 远层滞后 far +96px → 0 · 描边已开始（lead 0.5）<div class="stage enter"><div class="frame"></div></div></div>
      <div class="zone z-pin">钉住 3vh · 故事进度 0 → 1 · 每拍 0.215 · 0.86 画完，其余留白</div>
      <div class="zone z-exit">离场 1vh</div>
      <div class="stage pinned"><div class="frame" style="--sky: rgba(${rgb(s.accent)},.28)"></div><div class="cap">拍号 n/12　拍题　文案　[重播本幅] [跳到画完]<div class="bar" style="left:8px;right:8px;bottom:-18px"><i style="width:${i === 0 ? 48 : i === 1 ? 72 : 100}%"></i></div></div></div>
    </div>`).join("")}
    <div class="col foot"><span class="t">页脚</span><span class="s">来源说明</span><b>素材与代码来源</b>三幅插画由代码绘制；虚构品牌声明。</div>
    <div class="notes">
      <div><h2>滚动与时间轴</h2><ul><li><span class="tag">lead 0.5</span>段落顶到视口中线时开始画第一笔</li><li><span class="tag">12 拍</span>每拍 0.215 段落进度；重播时 1.075 s/拍，整幅 4.3 s</li><li><span class="tag">留白 0.14</span>画完后仍钉住，最后一拍文案可读完</li></ul></div>
      <div><h2>视差</h2><ul><li>4 层 depth 0.2 / 0.5 / 0.85 / 1，描边 2 / 3 / 4 / 4 px</li><li>入场/离场：远层向下滞后 (1 − depth) × 120px</li><li>滚动漂移：近层 ±60px，指针视差近层 ±12px</li></ul></div>
      <div><h2>控制与可达性</h2><ul><li>重播本幅 / 跳到画完；<code>#scene=N</code> 打开即画完并聚焦</li><li>减少动态效果：舞台不再粘性，段落收起，画完 + 四拍文字列表，动画全部停止</li></ul></div>
      <div><h2>预算</h2><ul><li>每个场景 SVG ≤ 40 KB；外部请求 0；LCP &lt; 2.5 s；滚动 ≥ 55 fps</li></ul></div>
    </div>
  </div>
</div></body></html>`;

const browser = await launch({ browser: process.argv[2] ?? findBrowser(), width: 1600, height: 1000 });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 1000 });
  const render = async (html, file, build) => {
    await page.eval(`document.open(); document.write(${JSON.stringify(html)}); document.close(); true`);
    if (build) await page.eval(build);
    await page.frames(6);
    await new Promise((r) => setTimeout(r, 600));                       // let the paper-grain filter finish
    writeFileSync(join(HERE, file), Buffer.from((await page.send("Page.captureScreenshot", { format: "png" })).data, "base64"));
    console.log(`wrote ${relative(ROOT, join(HERE, file)).split("\\").join("/")}`);
  };
  for (const [i, scene] of SCENES.entries()) {
    const data = { beats: scene.beats.map((b) => ({ beat: b.beat, title: b.title, caption: b.caption })) };
    await render(board({ scene, index: i + 1, svgText: svgOf(scene.file), kind: "concept" }), `concept_${scene.id}.png`, BUILD(scene, data));
    if (i === 2) await render(board({ scene, index: 3, svgText: svgOf(scene.file), kind: "sketch" }), "scene_three.png", BUILD(scene, data));
  }
  await render(narrative, "narrative.png");
  console.log(`browser: ${browser.version}`);
} finally {
  await browser.close();
}
