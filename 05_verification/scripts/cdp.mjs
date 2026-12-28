// Minimal Chrome DevTools Protocol driver for the verification scripts.
// Uses only Node built-ins (WebSocket, fetch, http) so 05_verification has no npm dependencies.
//
//   import { launch, serveStatic, findBrowser } from "./cdp.mjs";
//   const browser = await launch();                 // headless Chromium (Chrome, else Edge); set CHROME_PATH to override
//   const page = await browser.newPage();
//   await page.goto(url); await page.eval("1 + 1"); await page.screenshot("out.png");
//   await browser.close();
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createReadStream } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, resolve, sep } from "node:path";

const CANDIDATES = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  `${process.env.LOCALAPPDATA}/Google/Chrome/Application/chrome.exe`,
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].filter(Boolean);

/** First installed Chromium-based browser, or null. */
export const findBrowser = () => CANDIDATES.find((p) => existsSync(p)) ?? null;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Static file server bound to 127.0.0.1 on a free port: { url, close } */
export async function serveStatic(root) {
  const base = resolve(root);
  const mime = {
    ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".json": "application/json", ".png": "image/png",
    ".txt": "text/plain; charset=utf-8", ".map": "application/json", ".woff2": "font/woff2",
  };
  const server = createServer((req, res) => {
    const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    let file = resolve(join(base, pathname));
    if (file !== base && !file.startsWith(base + sep)) { res.writeHead(403); res.end(); return; }
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
    if (!existsSync(file)) { res.writeHead(404, { "content-type": "text/plain" }); res.end("not found"); return; }
    res.writeHead(200, { "content-type": mime[extname(file)] ?? "application/octet-stream", "cache-control": "no-store" });
    createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    close: () => new Promise((r) => server.close(r)),
  };
}

/** Launch headless Chromium. Returns { browser, version, newPage(), close() }. */
export async function launch({ browser = findBrowser(), width = 1440, height = 900, args = [] } = {}) {
  if (!browser) throw new Error("no Chromium browser found — set CHROME_PATH to chrome.exe / msedge.exe");
  const port = 9500 + Math.floor(Math.random() * 400);
  const profile = mkdtempSync(join(tmpdir(), "narr-chrome-"));
  const proc = spawn(browser, [
    "--headless=new", "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", "--disable-extensions",
    "--disable-background-networking", "--disable-component-update", "--disable-sync", "--no-proxy-server",
    `--window-size=${width},${height}`, `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, ...args, "about:blank",
  ], { stdio: "ignore" });

  let info = null;
  for (let i = 0; i < 80 && !info; i++) {
    try { info = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch { await sleep(250); }
  }
  if (!info) { proc.kill(); throw new Error(`DevTools endpoint of ${browser} did not come up`); }
  const ws = new WebSocket(info.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });

  let nextId = 0;
  const pending = new Map();
  const pages = new Map();                 // sessionId -> message listener
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); return; }
    if (msg.sessionId && pages.has(msg.sessionId)) pages.get(msg.sessionId)(msg);
  };
  const send = (method, params = {}, sessionId) => new Promise((resolvePromise, reject) => {
    const id = ++nextId;
    pending.set(id, (msg) => (msg.error ? reject(new Error(`${method}: ${msg.error.message}`)) : resolvePromise(msg.result)));
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });

  async function newPage() {
    const { targetId } = await send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    const requests = [];
    const consoleErrors = [];
    const listeners = new Set();
    pages.set(sessionId, (msg) => {
      if (msg.method === "Network.requestWillBeSent") requests.push(msg.params.request.url);
      if (msg.method === "Runtime.exceptionThrown") consoleErrors.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
      if (msg.method === "Network.loadingFailed" && !msg.params.canceled) consoleErrors.push(`request failed: ${msg.params.errorText}`);
      for (const l of listeners) l(msg);
    });
    for (const d of ["Page.enable", "Network.enable", "Runtime.enable"]) await send(d, {}, sessionId);

    const page = {
      sessionId,
      requests,
      consoleErrors,
      on: (fn) => listeners.add(fn),
      send: (method, params) => send(method, params, sessionId),
      async setViewport({ width: w = 1440, height: h = 900, mobile = false, scale = 1 } = {}) {
        await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: scale, mobile }, sessionId);
      },
      /** Emulate prefers-reduced-motion ("reduce" | "no-preference"). */
      async setReducedMotion(value) {
        await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value }] }, sessionId);
        await sleep(120);
      },
      async goto(url) {
        await send("Page.navigate", { url }, sessionId);
        for (let i = 0; i < 100; i++) {
          if (await page.eval("document.readyState === 'complete' && location.href !== 'about:blank'").catch(() => false)) return;
          await sleep(100);
        }
        throw new Error(`page did not finish loading: ${url}`);
      },
      /** Evaluate an expression (async functions are awaited); returns its JSON value. */
      async eval(expression) {
        const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, sessionId);
        if (r.exceptionDetails) {
          const d = r.exceptionDetails;
          throw new Error(`page error: ${d.exception?.description ?? d.text}`);
        }
        return r.result.value;
      },
      /** Poll an expression until it is truthy. */
      async waitFor(expression, { timeout = 15000, interval = 100 } = {}) {
        const until = Date.now() + timeout;
        let last;
        while (Date.now() < until) {
          try { last = await page.eval(expression); } catch (e) { last = String(e.message); }
          if (last) return last;
          await sleep(interval);
        }
        throw new Error(`timed out waiting for: ${expression.slice(0, 120)} (last: ${JSON.stringify(last)})`);
      },
      /** Wait for n animation frames inside the page. */
      async frames(n = 4) {
        await page.eval(`new Promise((r) => { let i = 0; const step = () => (++i >= ${n} ? r() : requestAnimationFrame(step)); requestAnimationFrame(step); })`);
      },
      async screenshot(file, { clip } = {}) {
        const shot = await send("Page.captureScreenshot", { format: "png", ...(clip ? { clip: { ...clip, scale: 1 } } : {}) }, sessionId);
        writeFileSync(file, Buffer.from(shot.data, "base64"));
        return file;
      },
      async close() {
        pages.delete(sessionId);
        await send("Target.closeTarget", { targetId }).catch(() => {});
      },
    };
    return page;
  }

  return {
    browser,
    version: info.Browser,
    newPage,
    close: async () => {
      try { ws.close(); } catch {}
      proc.kill();
      await sleep(300);
      try { rmSync(profile, { recursive: true, force: true }); } catch {}
    },
  };
}
