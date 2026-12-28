import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SCENES, STORY_END } from '../src/timeline/storyboard.js';
import {
  allBeats, beatAt, drawAt, lag, parallax, pointerOffset, sceneProgress, storyScroll, timelineSummary, validateStoryboard,
} from '../src/timeline/timeline.js';

const close = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

test('the storyboard is structurally valid: 3 scenes, 12 numbered beats, contiguous, ending at STORY_END', () => {
  const v = validateStoryboard(SCENES);
  assert.equal(v.ok, true, v.errors.join('; '));
  assert.deepEqual(timelineSummary(), { scenes: 3, beats: 12, storyEnd: STORY_END, hold: 1 - STORY_END });
  assert.deepEqual(allBeats().map((b) => b.beat), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  for (const scene of SCENES) {
    const last = scene.beats.at(-1);
    assert.ok(Math.abs(last.start + last.dur - STORY_END) < 1e-9);
    assert.equal(scene.beats.length, 4);
  }
});

test('validation reports gaps, wrong numbering, missing captions and the wrong scene count', () => {
  const clone = () => JSON.parse(JSON.stringify(SCENES));
  const gap = clone();
  gap[0].beats[1].start += 0.05;
  assert.ok(validateStoryboard(gap).errors.some((e) => e.includes('does not follow')));
  const numbered = clone();
  numbered[1].beats[0].beat = 6;
  assert.ok(validateStoryboard(numbered).errors.some((e) => e.includes('expected number 5')));
  const caption = clone();
  caption[2].beats[2].caption = '';
  assert.ok(validateStoryboard(caption).errors.some((e) => e.includes('caption missing')));
  assert.ok(validateStoryboard(SCENES.slice(0, 2)).errors.some((e) => e.includes('expected 3 scenes')));
});

test('draw progress is 0 before the beat, eases to 1 by its end, and respects the stagger', () => {
  assert.equal(drawAt(0.1, 0.215, 0.215), 0);
  assert.equal(drawAt(0.43, 0.215, 0.215), 1);
  assert.equal(drawAt(5, 0, 0.215), 1);
  assert.equal(drawAt(-1, 0, 0.215), 0);
  let prev = -1;
  for (let p = 0.215; p <= 0.43; p += 0.01) {
    const d = drawAt(p, 0.215, 0.215);
    assert.ok(d >= prev && d >= 0 && d <= 1);
    prev = d;
  }
  assert.ok(close(drawAt(0.215 + 0.1075, 0.215, 0.215), 0.875));   // ease-out cubic at t = 0.5
  // A delay of half the beat starts the path halfway through the beat.
  assert.equal(drawAt(0.215 + 0.1, 0.215, 0.215, 0.5), 0);
  assert.equal(drawAt(0.43, 0.215, 0.215, 0.5), 1);
  assert.equal(drawAt(0, 0, 0.2, 0, true), 1);                      // reduced motion: fully drawn
});

test('beatAt returns the beat on screen, its local progress, and clamps outside the story', () => {
  const scene = SCENES[0];
  assert.deepEqual(beatAt(scene, 0), { index: 0, beat: 1, local: 0, done: false });
  const mid = beatAt(scene, 0.5);
  assert.equal(mid.beat, 3);
  assert.ok(mid.local > 0.3 && mid.local < 0.4);
  const end = beatAt(scene, 0.95);
  assert.equal(end.beat, 4);
  assert.equal(end.done, true);
  assert.equal(end.local, 1);
  assert.equal(beatAt(scene, -3).beat, 1);
  assert.equal(beatAt(scene, 9).beat, 4);
  assert.equal(beatAt(scene, 0, true).done, true);
});

test('scroll drift is zero mid-scene, horizontal only, and moves near layers further than far ones', () => {
  assert.deepEqual(parallax(0.5, 1), { x: 0, y: 0 });
  const near = parallax(1, 1);
  const far = parallax(1, 0.2);
  assert.ok(close(near.x, 60) && close(far.x, 12) && near.x > far.x);
  assert.deepEqual(parallax(0, 1), { x: -60, y: 0 });               // opposite sign, still no vertical travel
  assert.deepEqual(parallax(1, 1, 60, true), { x: 0, y: 0 });
});

test('the enter / exit lag leaves far layers behind near ones and vanishes once the stage is pinned', () => {
  assert.equal(lag(0, 0.2), 0);
  assert.equal(lag(1, 0.2), 96);
  assert.equal(lag(1, 1), 0);
  assert.ok(close(lag(0.5, 0.5), 30));
  assert.ok(lag(1, 0.2) > lag(1, 0.85));
  assert.equal(lag(1, 0.2, 120, true), 0);
  assert.equal(lag(7, 0.5), 60);                                    // clamped
});

test('scene progress is 0 at the top of the section, 1 at its end, and clamped beyond', () => {
  assert.equal(sceneProgress(1000, 1000, 4000, 900), 0);
  assert.equal(sceneProgress(4100, 1000, 4000, 900), 1);              // section height minus one viewport
  assert.equal(sceneProgress(0, 1000, 4000, 900), 0);
  assert.equal(sceneProgress(9000, 1000, 4000, 900), 1);
  assert.ok(close(sceneProgress(2550, 1000, 4000, 900), 0.5));             // half of the 3100 px travel
  assert.equal(sceneProgress(1000, 1000, 900, 900), 0);             // degenerate section never divides by zero
});

test('pointer parallax scales with depth and is disabled under reduced motion', () => {
  const p = pointerOffset(1, -1, 0.5);
  assert.ok(close(p.x, 6) && close(p.y, -3.6));
  const q = pointerOffset(2, 2, 1);                                 // inputs clamp to -1..1
  assert.ok(close(q.x, 12) && close(q.y, 7.2));
  assert.deepEqual(pointerOffset(1, 1, 1, 12, true), { x: 0, y: 0 });
});

test('story progress runs half a viewport ahead of the section and travel is 1 before entry, 0 while pinned, 1 after exit', () => {
  const at = (y) => storyScroll(y, 1000, 4000, 900, 0.5);
  assert.deepEqual(at(0), { progress: 0, travel: 1 });                         // section still below the viewport
  assert.ok(close(at(600).progress, 0.0161, 1e-3) && close(at(600).travel, 400 / 900));   // drawing starts while sliding in
  assert.deepEqual(at(1000), { progress: 450 / 3100, travel: 0 });             // pinned
  assert.ok(close(at(1900).progress, 1350 / 3100) && at(1900).travel === 0);
  assert.deepEqual(at(3650), { progress: 1, travel: 0 });                      // story complete, half a viewport before unpinning
  assert.equal(at(4550).travel, 0.5);                                          // half way out
  assert.deepEqual(at(5500), { progress: 1, travel: 1 });
  assert.equal(storyScroll(1000, 1000, 4000, 900, 0).progress, 0);              // lead = 0: drawing starts exactly when pinned
});
