// Boot the narrative page: mount the scenes, drive them from the scroll, wire the controls, the URL hash and
// the reduced-motion switch. The "what and when" lives in src/timeline (pure); the "how" in scene.ts.
import '../styles.css';
import { SCENES } from '../timeline/storyboard.js';
import { storyScroll } from '../timeline/timeline.js';
import { paperBackground } from './paper.js';
import { BOIL_INTERVAL_MS, Scene, type SceneConfig } from './scene.js';

/** The story starts drawing half a viewport before its stage is pinned (see storyScroll). */
const LEAD = 0.5;

const configs = SCENES as SceneConfig[];
const sections = [...document.querySelectorAll<HTMLElement>('.scene')];
if (sections.length !== configs.length) throw new Error(`the page has ${sections.length} scenes, the storyboard has ${configs.length}`);

document.documentElement.style.setProperty('--grain', paperBackground());

const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
let reduced = motionQuery.matches;
const reflectMotion = () => { document.documentElement.dataset.motion = reduced ? 'reduced' : 'full'; };
reflectMotion();

const scenes = configs.map((config, i) => new Scene(i, config, sections[i]));
const base = import.meta.env.BASE_URL;

// ---- mounting: the first scene right away, the others when they come near the viewport ------------------
const mount = (s: Scene) => { s.mount(base).then(schedule).catch((err: unknown) => console.error(err)); };
mount(scenes[0]);
const approaching = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    approaching.unobserve(entry.target);
    mount(scenes[Number((entry.target as HTMLElement).dataset.index)]);
  }
}, { rootMargin: '150% 0px' });
for (const s of scenes.slice(1)) {
  s.section.dataset.index = String(s.index);
  approaching.observe(s.section);
}

// ---- on-screen state: micro-motion and the boil only run while a stage is visible ---------------------
const onScreen = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    const s = scenes[Number((entry.target as HTMLElement).dataset.index)];
    s.active = entry.isIntersecting;
    s.stage.classList.toggle('is-active', entry.isIntersecting && !reduced);
  }
});
for (const s of scenes) {
  s.section.dataset.index = String(s.index);
  onScreen.observe(s.section);
}

// ---- scroll → timeline ----------------------------------------------------------------------------
function measure(): void {
  for (const s of scenes) {
    s.top = s.section.offsetTop;
    s.height = s.section.offsetHeight;
  }
}
let scheduled = false;
function render(): void {
  scheduled = false;
  const y = window.scrollY;
  const vh = window.innerHeight;
  for (const s of scenes) {
    if (!s.mounted) continue;
    const { progress, travel } = storyScroll(y, s.top, s.height, vh, LEAD);
    s.update(progress, travel, reduced);
  }
}
function schedule(): void {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(render);
}
window.addEventListener('scroll', () => {
  for (const s of scenes) if (s.override !== null && !s.replaying) s.setOverride(null);   // the viewer took over again
  schedule();
}, { passive: true });
window.addEventListener('resize', () => { measure(); schedule(); });

// ---- pointer parallax -----------------------------------------------------------------------------
for (const s of scenes) {
  const local = (e: PointerEvent) => {
    const r = s.stage.getBoundingClientRect();
    s.setPointer(((e.clientX - r.left) / r.width) * 2 - 1, ((e.clientY - r.top) / r.height) * 2 - 1);
  };
  s.stage.addEventListener('pointermove', local, { passive: true });
  s.stage.addEventListener('pointerleave', () => s.setPointer(0, 0));
}

// ---- boil clock -----------------------------------------------------------------------------------
setInterval(() => { for (const s of scenes) s.tick(performance.now()); }, BOIL_INTERVAL_MS);

// ---- navigation: scene links, URL hash, replay / skip, frame switch ---------------------------------
function goTo(i: number, focus: boolean, smooth = !reduced): void {
  const s = scenes[i];
  if (!s) return;
  measure();
  const top = s.top + Math.max(0, s.height - window.innerHeight);       // story complete, stage still pinned
  window.scrollTo({ top, behavior: smooth ? 'smooth' : 'auto' });
  if (focus) s.section.focus({ preventScroll: true });
  history.replaceState(null, '', `#scene=${i + 1}`);
}
const fromHash = (): number | null => {
  const m = /^#scene=(\d)$/.exec(window.location.hash);
  return m ? Number(m[1]) - 1 : null;
};
for (const a of document.querySelectorAll<HTMLAnchorElement>('[data-go]')) {
  a.addEventListener('click', (e) => {
    e.preventDefault();
    goTo(Number(a.dataset.go), true);
  });
}
window.addEventListener('hashchange', () => { const i = fromHash(); if (i !== null) goTo(i, true); });
for (const s of scenes) {
  s.stage.querySelector('[data-replay]')!.addEventListener('click', () => s.replay());
  s.stage.querySelector('[data-skip]')!.addEventListener('click', () => goTo(s.index, false));
}
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-frame-btn]')) {
  b.addEventListener('click', () => {
    document.documentElement.dataset.frame = b.dataset.frameBtn ?? 'wide';
    for (const other of document.querySelectorAll<HTMLButtonElement>('[data-frame-btn]')) other.setAttribute('aria-pressed', String(other === b));
  });
}

// ---- reduced motion switch -------------------------------------------------------------------------
motionQuery.addEventListener?.('change', () => {
  reduced = motionQuery.matches;
  reflectMotion();
  for (const s of scenes) s.stage.classList.toggle('is-active', s.active && !reduced);
  measure();
  schedule();
});

// ---- start ----------------------------------------------------------------------------------------
measure();
render();
if (fromHash() !== null) goTo(fromHash()!, true, false);                 // a shared link opens instantly

// Verification hook (05_verification/scripts): read state, pin a progress for screenshots, drive the controls.
declare global {
  interface Window { __narrative: Record<string, unknown>; }
}
window.__narrative = {
  lead: LEAD,
  scenes,
  ready: () => Promise.all(scenes.map((s) => s.mount(base))).then(() => { measure(); render(); }),
  state: () => ({ reduced, scrollY: window.scrollY, viewport: [window.innerWidth, window.innerHeight], scenes: scenes.map((s) => s.describe()) }),
  setProgress: (i: number, p: number | null) => { scenes[i].setOverride(p); schedule(); },
  clearOverrides: () => { for (const s of scenes) s.setOverride(null); schedule(); },
  go: (i: number) => goTo(i, false),
  replay: (i: number) => scenes[i].replay(),
};
