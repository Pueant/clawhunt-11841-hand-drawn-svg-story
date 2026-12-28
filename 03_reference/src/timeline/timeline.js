// Pure timeline maths for the scroll-driven narrative. No DOM, no rendering: everything here is
// testable in Node. Plain ES module shared by the page and the tests.

import { BEATS_PER_SCENE, SCENES, STORY_END } from './storyboard.js';

export const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
export const easeOutCubic = (t) => 1 - (1 - clamp(t)) ** 3;

/**
 * Structural check of a storyboard: 3 scenes, 4 beats each, numbered 1..12 without gaps, beats
 * contiguous inside a scene and ending exactly at STORY_END, every beat captioned.
 * @returns {{ ok: boolean, errors: string[] }}
 */
export function validateStoryboard(scenes = SCENES) {
  const errors = [];
  if (scenes.length !== 3) errors.push(`expected 3 scenes, got ${scenes.length}`);
  let expected = 1;
  scenes.forEach((scene, si) => {
    if (scene.beats.length !== BEATS_PER_SCENE) errors.push(`scene ${si}: expected ${BEATS_PER_SCENE} beats, got ${scene.beats.length}`);
    if (!scene.name || !scene.file || !scene.accent) errors.push(`scene ${si}: name, file and accent are required`);
    let cursor = 0;
    scene.beats.forEach((b, bi) => {
      if (b.beat !== expected) errors.push(`scene ${si} beat ${bi}: expected number ${expected}, got ${b.beat}`);
      expected++;
      if (Math.abs(b.start - cursor) > 1e-9) errors.push(`beat ${b.beat}: start ${b.start} does not follow ${cursor}`);
      if (!(b.dur > 0)) errors.push(`beat ${b.beat}: duration must be positive`);
      if (!b.title) errors.push(`beat ${b.beat}: title missing`);
      if (!b.caption) errors.push(`beat ${b.beat}: caption missing`);
      cursor = b.start + b.dur;
    });
    if (Math.abs(cursor - STORY_END) > 1e-9) errors.push(`scene ${si}: beats end at ${cursor}, expected ${STORY_END}`);
  });
  return { ok: errors.length === 0, errors };
}

/** Flat list of beats with their scene index. */
export function allBeats(scenes = SCENES) {
  return scenes.flatMap((scene, sceneIndex) => scene.beats.map((b) => ({ ...b, sceneIndex })));
}

/** Scene-local scroll progress of a section whose top is `sectionTop` and height `sectionHeight`. */
export function sceneProgress(scrollY, sectionTop, sectionHeight, viewportHeight) {
  const span = Math.max(1, sectionHeight - viewportHeight);
  return clamp((scrollY - sectionTop) / span);
}

/**
 * Scene-local story progress and enter / exit travel derived from the page scroll. The story starts drawing
 * while the sticky stage is still sliding in (`lead` = the share of a viewport by which drawing runs ahead), so
 * the frame is never empty when it arrives, and it finishes `lead` viewports before the stage unpins.
 * @returns {{ progress: number, travel: number }}  travel 0..1: how much of a viewport the stage still has to travel
 */
export function storyScroll(scrollY, sectionTop, sectionHeight, viewportHeight, lead = 0.5) {
  const progress = sceneProgress(scrollY + lead * viewportHeight, sectionTop, sectionHeight, viewportHeight);
  const enter = clamp((sectionTop - scrollY) / viewportHeight);
  const exit = clamp(1 - (sectionTop + sectionHeight - scrollY) / viewportHeight);
  return { progress, travel: Math.max(enter, exit) };
}

/**
 * Which beat is on screen at scene-local progress `p`.
 * `local` is the progress inside that beat (0..1); before the story starts / after it ends the beat is clamped.
 */
export function beatAt(scene, p, reduced = false) {
  if (reduced) return { index: scene.beats.length - 1, beat: scene.beats.at(-1).beat, local: 1, done: true };
  const q = clamp(p);
  let index = scene.beats.findIndex((b) => q < b.start + b.dur);
  if (index === -1) index = scene.beats.length - 1;
  const b = scene.beats[index];
  const local = clamp((q - b.start) / b.dur);
  return { index, beat: b.beat, local, done: q >= STORY_END };
}

/**
 * Draw progress (0..1) of a path that belongs to a beat starting at `start` (scene-local progress)
 * with beat duration `dur`; `delay` is a stagger expressed as a fraction of `dur`.
 */
export function drawAt(p, start, dur, delay = 0, reduced = false) {
  if (reduced) return 1;
  const span = dur * (1 - clamp(delay, 0, 0.9));
  return easeOutCubic((clamp(p) - start - delay * dur) / span);
}

/**
 * Scroll drift for a layer at `depth` (0..1): horizontal only (nothing anchored to the bottom edge may lift
 * off it), zero at the middle of the scene, the near layer moving further than the far one. User-unit offsets.
 */
export function parallax(p, depth, amount = 60, reduced = false) {
  if (reduced) return { x: 0, y: 0 };
  const k = (clamp(p) - 0.5) * 2;             // -1 .. 1 across the scene
  return { x: k * clamp(depth) * amount, y: 0 };
}

/**
 * Enter / exit lag while the sticky stage travels in or out of the viewport (`travel` 0..1 = the share of the
 * viewport height it still has to travel): far layers stay behind (move down relative to the stage) while near
 * layers overtake them — the classic scroll parallax. Zero once the stage is pinned.
 */
export function lag(travel, depth, amount = 120, reduced = false) {
  if (reduced) return 0;
  return clamp(travel) * (1 - clamp(depth)) * amount;
}

/** Pointer parallax: `mx` / `my` in -1..1. */
export function pointerOffset(mx, my, depth, amount = 12, reduced = false) {
  if (reduced) return { x: 0, y: 0 };
  const d = clamp(depth);
  return { x: clamp(mx, -1, 1) * d * amount, y: clamp(my, -1, 1) * d * amount * 0.6 };
}

/** Overall counts, used by the page header and the tests. */
export function timelineSummary(scenes = SCENES) {
  const beats = allBeats(scenes);
  return { scenes: scenes.length, beats: beats.length, storyEnd: STORY_END, hold: 1 - STORY_END };
}
