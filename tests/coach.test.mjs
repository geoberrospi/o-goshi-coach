// Unit tests for the analysis code, on synthetic skeletons (no video, no personal data).
// Run with: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { prepare, score, fillGaps, fixSwaps, swapFrame, mirrorFrame, dtw, packFrame, unpackFrame, validateSkeleton, FORMAT } from '../coach.js';
import { buildReference } from '../reference.js';

const load = opts => { const r = buildReference(opts); return { fps: r.fps, dims: { w: r.video.width, h: r.video.height }, frames: r.frames.map(unpackFrame), json: r }; };
const REF = load();
const refPrep = prepare(REF.frames, REF.fps, REF.dims);
const run = (rep, opts) => score(prepare(rep.frames, rep.fps, rep.dims, opts), refPrep);
const color = (s, k) => s.phases.find(p => p.key === k).color;
const check = (s, name) => s.phases.flatMap(p => p.checks).find(c => c.name === name);

test('reference compared with itself is all green with no cues', () => {
  assert.ok(refPrep.ok && refPrep.ph.found);
  const s = score(refPrep, refPrep);
  assert.ok(s.ok);
  for (const k of ['kuzushi', 'entry', 'turn']) assert.equal(color(s, k), 'green', k);
  assert.equal(color(s, 'kake'), 'gray');
  assert.deepEqual(s.cues, []);
  assert.equal(s.hesitation, null);
});

test('phases come in order and the turn is close to 180 degrees', () => {
  const ph = refPrep.ph;
  assert.ok(ph.onset < ph.entry && ph.entry < ph.turnMid && ph.turnMid <= ph.turnDone && ph.turnDone <= ph.kakeEnd);
  assert.ok(ph.maxTurn > 170 && ph.maxTurn < 200, String(ph.maxTurn));
  assert.equal(ph.firstFoot, 'right');
  assert.ok(ph.kakeEnd / REF.fps > 3.4, 'kake lasts until the lean finishes');
});

test('fillGaps fills one missed frame, marks it, and leaves long or open-ended gaps alone', () => {
  const fr = REF.frames.slice();
  const a = fr[40], b = fr[42];
  fr[41] = null;                                  // isolated miss, like frame 396
  for (let f = 60; f < 66; f++) fr[f] = null;     // 6 frames = 0.2 s at 30 fps: too long
  fr[0] = null;                                   // no tracked frame before it
  const r = fillGaps(fr, 30);
  assert.deepEqual(r.filled, [41]);
  assert.ok(r.frames[41].interp);
  assert.ok(Math.abs(r.frames[41].p[23][0] - (a.p[23][0] + b.p[23][0]) / 2) < 1e-9);
  assert.deepEqual(r.missing, [0, 60, 61, 62, 63, 64, 65]);
  assert.equal(r.frames[60], null);
  const und = REF.frames.slice(); und[10] = undefined;
  assert.equal(fillGaps(und, 30).frames[10], undefined, 'frames not tracked yet are never filled');
});

test('a deliberate 2 s pause between step-in and turn shows as hesitation and turns the phase red', () => {
  const s = run(load({ pauseAt: 2.6, pauseSec: 2 }));
  assert.ok(s.ok);
  assert.ok(s.hesitation, 'hesitation found');
  assert.ok(s.hesitation.sec >= 1.5, String(s.hesitation.sec));
  assert.equal(color(s, s.hesitation.phase), 'red');
  assert.ok(s.cues.some(c => /paused/.test(c.text)));
});

test('a rep with no hip drop shows red on Hips drop', () => {
  const s = run(load({ dropScale: 0 }));
  const c = check(s, 'Hips drop');
  assert.equal(c.color, 'red');
  assert.equal(color(s, 'entry'), 'red');
  assert.match(c.cue, /hips dropped/);
});

test('a slower rep is aligned by DTW and flagged on timing, not on shape', () => {
  const s = run(load({ timeScale: 1.6 }));
  assert.ok(s.ok);
  const k = s.phases.find(p => p.key === 'turn');
  assert.ok(k.ratio > 0.3, String(k.ratio));
  assert.notEqual(k.timeColor, 'green');
  for (let f = 1; f < s.map.length; f++) assert.ok(s.map[f] >= s.map[f - 1], 'alignment never goes backwards');
  for (const p of s.phases.filter(p => p.angle)) assert.ok(p.angle.abs < 10, p.key + ' ' + p.angle.abs);
});

test('left/right label swaps during the turn are detected and fixed', () => {
  const fr = REF.frames.slice();
  for (let f = 86; f <= 90; f++) fr[f] = swapFrame(fr[f]);
  const r = fixSwaps(fr, 30);
  assert.deepEqual(r.swapped, [86, 87, 88, 89, 90]);
  assert.ok(Math.abs(r.frames[88].w[15][0] - REF.frames[88].w[15][0]) < 1e-9);
  const s = run({ ...REF, frames: fr });
  for (const k of ['kuzushi', 'entry', 'turn']) assert.equal(color(s, k), 'green', k);
});

test('a left-handed rep scores like the right-handed reference when Throwing side is Left', () => {
  const s = run({ ...REF, frames: REF.frames.map(mirrorFrame) }, { left: true });
  for (const k of ['kuzushi', 'entry', 'turn']) assert.equal(color(s, k), 'green', k);
});

test('a still start that is not still produces a note instead of fake confidence', () => {
  const fr = REF.frames.map((x, f) => { if (f > 60) return x; const j = (f % 2 ? 1 : -1) * 0.01; return { ...x, p: x.p.map(q => [q[0] + j, q[1], q[2], q[3]]) }; });
  const s = run({ ...REF, frames: fr });
  assert.ok(s.notes.some(n => /No fully still start/.test(n)));
});

test('dtw aligns a stretched sequence monotonically', () => {
  const A = [[0], [1], [2], [3]], B = [[0], [0], [1], [1], [2], [3], [3]];
  const { path, cost } = dtw(A, B);
  assert.equal(cost, 0);
  assert.deepEqual(path[0], [0, 0]); assert.deepEqual(path.at(-1), [3, 6]);
});

test('pack and unpack keep landmarks to storage precision', () => {
  const f = REF.frames[90], g = unpackFrame(packFrame({ ...f, interp: true }));
  assert.ok(g.interp);
  for (let i = 0; i < 33; i++) { assert.ok(Math.abs(g.p[i][0] - f.p[i][0]) < 1e-4); assert.ok(Math.abs(g.w[i][2] - f.w[i][2]) < 1e-3); }
  assert.equal(unpackFrame(packFrame(null)), null);
});

test('validateSkeleton accepts the app format and rejects bad files', () => {
  const ok = validateSkeleton(JSON.parse(JSON.stringify(REF.json)));
  assert.equal(ok.kind, 'reference'); assert.equal(ok.frames.length, REF.frames.length);
  assert.throws(() => validateSkeleton({ format: 'x' }), /not an O-Goshi/);
  assert.throws(() => validateSkeleton({ format: FORMAT, version: 1, fps: 30, frames: [{ p: [1, 2] }] }), /Frame 1/);
  const noLic = JSON.parse(JSON.stringify(REF.json)); noLic.source.license = '';
  assert.throws(() => validateSkeleton(noLic), /license/);
  const rep = validateSkeleton({ format: FORMAT, version: 1, kind: 'rep', fps: 30, frames: [null, REF.json.frames[0]], notes: 'x'.repeat(5000) });
  assert.equal(rep.notes.length, 2000);
});
