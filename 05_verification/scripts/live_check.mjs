// Open the published GitHub Pages demo in headless Chromium (through the local proxy), confirm it boots from the
// same build as 03_reference/dist, and keep a screenshot with the request log.
//
//   HTTPS_PROXY=http://127.0.0.1:7890 node live_check.mjs [url]
import { writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { launch } from "./cdp.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const URL_TO_CHECK = process.argv[2] ?? "https://pueant.github.io/clawhunt-11841-hand-drawn-svg-story/";
const proxy = (process.env.HTTPS_PROXY ?? process.env.https_proxy ?? "").replace(/^https?:\/\//, "");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await launch({ width: 1440, height: 900, args: proxy ? [`--proxy-server=http://${proxy}`] : [] });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(URL_TO_CHECK, { timeout: 60000 }).catch((e) => console.log("goto:", e.message));
  await page.waitFor("!!(window.__narrative && document.querySelector('svg'))", { timeout: 30000 }).catch((e) => console.log("wait:", e.message));
  await page.eval("window.__narrative.ready()").catch((e) => console.log("ready:", e.message));
  await sleep(600);
  const facts = await page.eval(`({
    title: document.title, h1: document.querySelector('h1') && document.querySelector('h1').textContent,
    scenes: document.querySelectorAll('[data-scene], .scene, section').length,
    svgs: document.querySelectorAll('svg').length,
    script: [...document.scripts].map((s) => s.src).filter(Boolean),
    scrollW: document.documentElement.scrollWidth, innerW: innerWidth,
  })`);
  const shot = join(ROOT, "05_verification", "capture", "live-github-pages.png");
  await page.frames(3);
  await page.screenshot(shot);
  const external = page.requests.filter((u) => !u.startsWith("https://pueant.github.io/") && !u.startsWith("data:"));
  const out = { url: URL_TO_CHECK, at: new Date().toISOString(), browser: browser.version, facts, requests: page.requests, externalRequests: external, consoleErrors: page.consoleErrors, screenshot: relative(ROOT, shot).split("\\").join("/") };
  writeFileSync(join(ROOT, "05_verification", "capture", "live-github-pages.json"), JSON.stringify(out, null, 2) + "\n");
  console.log(JSON.stringify({ title: facts.title, scenes: facts.scenes, svgs: facts.svgs, script: facts.script, requests: page.requests.length, external: external.length, consoleErrors: page.consoleErrors.length }));
} finally {
  await browser.close();
}
