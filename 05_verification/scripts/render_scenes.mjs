// Render the three scene SVG files on their own (no page, no animation) at 1600×900.
//
//   node render_scenes.mjs [outDir=../screenshots] [browser]
//
// Writes scene_<name>_static.png per scene. These are the standalone files exactly as a browser shows
// them when they are used through <img> or opened directly.
import { dirname, join, relative, resolve } from "node:path";
import { ROOT } from "../../03_reference/scripts/svg_tools.mjs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { findBrowser, launch } from "./cdp.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(process.argv[2] ?? join(HERE, "..", "screenshots"));
const browser = await launch({ browser: process.argv[3] ?? findBrowser(), width: 1600, height: 900 });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 900 });
  for (const name of ["lichun", "guyu", "lixia"]) {
    const url = pathToFileURL(join(HERE, "..", "..", "02_inputs", "scenes", `scene_${name}.svg`)).href;
    await page.goto(url);
    await page.frames(3);
    const file = await page.screenshot(join(outDir, `scene_${name}_static.png`));
    console.log(`rendered ${name} -> ${relative(ROOT, file).split("\\").join("/")}`);
  }
  console.log(`browser: ${browser.version}`);
} finally {
  await browser.close();
}
