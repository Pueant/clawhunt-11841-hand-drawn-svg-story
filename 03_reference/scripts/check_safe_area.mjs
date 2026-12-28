// Safe area: every "subject" group (<g data-subject>) must fit inside tokens.json → safeArea, so the 1:1 centre
// crop plus the parallax travel never cuts a subject horizontally and nothing important hugs the top edge.
// Background layers may bleed to all four edges; subjects anchored at the bottom (stems, table legs, reeds) may run past 900.
import { bbox, paths, readScene, sceneFiles, tokens, union } from './svg_tools.mjs';

const [sx0, sx1] = tokens.safeArea.x;
const [sy0, sy1] = tokens.safeArea.y;
let ok = true;
let subjects = 0;
for (const file of sceneFiles) {
  const groups = new Map();
  for (const p of paths(readScene(file))) if (p.subject) {
    if (!groups.has(p.subject)) groups.set(p.subject, []);
    const b = bbox(p.attrs.d);
    groups.get(p.subject).push({ x0: b.x0 + p.dx, y0: b.y0 + p.dy, x1: b.x1 + p.dx, y1: b.y1 + p.dy });
  }
  subjects += groups.size;
  for (const [name, boxes] of groups) {
    const b = union(boxes);
    const inside = b.x0 >= sx0 && b.x1 <= sx1 && b.y0 >= sy0;
    ok &&= inside;
    console.log(`${inside ? 'ok  ' : 'FAIL'} ${file} ${name}: x ${Math.round(b.x0)}..${Math.round(b.x1)}, y ${Math.round(b.y0)}..${Math.round(b.y1)} (safe x ${sx0}..${sx1}, y ${sy0}..${sy1})`);
  }
  if (!groups.size) { ok = false; console.log(`FAIL ${file}: no subject group`); }
}
console.log(ok ? `${subjects} subjects inside the safe area` : 'a subject leaves the safe area');
process.exit(ok ? 0 : 1);
