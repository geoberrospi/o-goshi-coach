// Tests for the tip pictures: which picture each coach tip gets, what it is cropped to, and when the app
// says it cannot draw one. Synthetic skeletons only (no video, no personal data).
// Run with: node --test tests/coach.test.mjs tests/visuals.test.mjs tests/sim.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { prepare, score, unpackFrame, mirrorFrame, yawOf } from '../coach.js';
import { buildReference } from '../reference.js';
import { cueVisual, cropBox, KIND_PLAN, loopFrame, keyMs, ASPECT, LOOP, sideIdx } from '../visuals.js';
import { drawTip } from '../tipviz.js';

const load = opts => { const r = buildReference(opts); return { fps: r.fps, dims: { w: r.video.width, h: r.video.height }, frames: r.frames.map(unpackFrame) }; };
const REF = load(), refPrep = prepare(REF.frames, REF.fps, REF.dims);
const circ = a => { let x = 0, y = 0; for (const d of a) { x += Math.cos(d * Math.PI / 180); y += Math.sin(d * Math.PI / 180); } return Math.atan2(y, x) * 180 / Math.PI; };
const yaw0 = (prep, fr) => { const c = prep.cal, ys = []; for (let f = c.start; f <= c.end; f++) if (fr[f] && fr[f].w) ys.push(yawOf(fr[f].w)); return circ(ys); };
// Scores a rep and makes the picture for every tip, the way the app does.
function tips(opts, { left = false, change } = {}) {
  let rep = load(opts); if (left) rep = { ...rep, frames: rep.frames.map(mirrorFrame) };
  if (change) rep = { ...rep, frames: change(rep.frames) };
  const u = prepare(rep.frames, rep.fps, rep.dims, { left }), res = score(u, refPrep);
  const refDisp = left ? REF.frames.map(mirrorFrame) : REF.frames;
  const ctx = { user: u, res, refDisp, yawU0: yaw0(u, u.display), yawR0: yaw0(refPrep, refDisp), HwR: refPrep.cal.Hw };
  return { u, res, specs: res.cues.map(c => ({ cue: c, spec: cueVisual(c, ctx) })) };
}
const byKind = (r, k) => r.specs.find(s => s.cue.kind === k);
const lowHand = { edit: K => { for (const k of K.slice(2)) k.lw[1] -= 0.25; } };
const leftFirst = { edit: (K, RF, LF, RY, LY) => { RF[1].t = 2.8; RF[2].t = 3.1; RY[1].t = 2.8; RY[2].t = 3.1; RY[3].t = 3.3; LF[1].t = 2.45; LF[2].t = 2.75; LY[1].t = 2.43; LY[2].t = 2.75; LY[3].t = 2.79; LY[4].t = 3.07; } };
const inBox = (b, p, slack = 1) => p[0] >= b.x - slack && p[0] <= b.x + b.w + slack && p[1] >= b.y - slack && p[1] <= b.y + b.h + slack;

test('every kind of coach tip has a picture plan', () => {
  const kinds = new Set();
  for (const o of [lowHand, leftFirst, { dropScale: 0 }, { pauseAt: 2.6, pauseSec: 1 }, { timeScale: 1.6 }, { edit: K => { K[4].yaw = 100; K[5].yaw = 100; K[6].yaw = 100; } }, { edit: K => { K[3].lean = 55; K[4].lean = 55; } }])
    for (const s of tips(o).specs) kinds.add(s.spec.kind);
  for (const k of kinds) assert.ok(KIND_PLAN[k], 'no plan for ' + k);
  for (const k of ['pullRise', 'hipDrop', 'hesitation', 'timing', 'angle']) assert.ok(kinds.has(k), 'synthetic reps should produce ' + k + ', got ' + [...kinds]);
});

test('a low pulling hand gets a camera crop of the pulling arm with an upward arrow, timed to the peak', () => {
  const r = tips(lowHand), s = byKind(r, 'pullRise');
  assert.ok(s, 'expected a pull-hand tip');
  const sp = s.spec;
  assert.equal(sp.view, 'camera');
  assert.deepEqual(sp.focus, [15], 'focus is the left wrist for a right-handed throw');
  assert.ok(sp.arrow.to[1] < sp.arrow.from[1], 'arrow points up');
  assert.equal(sp.key, s.cue.at); assert.equal(sp.jump, s.cue.at);
  assert.ok(sp.key >= sp.window[0] && sp.key <= sp.window[1]);
  const kf = sp.frames.find(o => o.f === sp.key);
  for (const j of sp.joints) assert.ok(inBox(sp.crop, kf.user[j]), 'joint ' + j + ' inside the crop');
  assert.ok(Math.abs(sp.crop.w / sp.crop.h - ASPECT) < 0.02, 'crop keeps the window shape');
  assert.ok(sp.crop.h >= 0.34 * r.u.cal.H - 1, 'crop is never zoomed in past a third of your height');
  assert.ok(kf.ghost, 'the gold reference is drawn in the same window');
});

test('left-handed throwers get the same picture on the other side of the body, with words to match', () => {
  const r = tips(lowHand, { left: true }), s = byKind(r, 'pullRise');
  assert.ok(s, 'expected a pull-hand tip');
  assert.deepEqual(s.spec.focus, [16], 'focus moves to the right wrist');
  assert.match(s.cue.text, /right hand/);
  assert.equal(sideIdx(15, true), 16); assert.equal(sideIdx(0, true), 0);
});

test('no hip drop gets a hip crop with a downward arrow and an aim line below the standing hip line', () => {
  const sp = byKind(tips({ dropScale: 0 }), 'hipDrop')?.spec;
  assert.ok(sp, 'expected a hip-drop tip');
  assert.equal(sp.view, 'camera');
  assert.ok(sp.arrow.to[1] > sp.arrow.from[1], 'arrow points down');
  assert.equal(sp.lines.length, 2);
  assert.ok(sp.lines.find(l => l.good).y > sp.lines.find(l => !l.good).y, 'aim line is lower than the standing line');
});

test('stepping with the wrong foot rings the foot that moved first', () => {
  const r = tips(leftFirst), s = r.specs.find(x => x.spec.kind === 'stepOrder');
  assert.ok(s, 'expected a step-order tip, got ' + r.specs.map(x => x.spec.kind));
  assert.ok(s.spec.rings.some(g => g.bad), 'the wrong foot is marked');
});

test('timing tips show time, not a body part; a pause is shown where it happens', () => {
  const t = byKind(tips({ timeScale: 1.6 }), 'timing');
  assert.ok(t); assert.equal(t.spec.view, 'time');
  const h = byKind(tips({ pauseAt: 2.6, pauseSec: 1 }), 'hesitation');
  assert.ok(h); assert.ok(h.spec.pause && h.spec.pause[1] > h.spec.pause[0]);
  assert.equal(h.spec.jump, h.cue.at);
});

test('when the body part is not seen clearly the tip says so instead of drawing a guess', () => {
  const r = tips(lowHand, { change: fr => fr.map(x => x && { ...x, p: x.p.map((q, i) => i === 15 || i === 17 || i === 19 ? [q[0], q[1], q[2], 0.1] : q) }) });
  const sp = byKind(r, 'pullRise')?.spec;
  assert.ok(sp); assert.equal(sp.view, 'none'); assert.match(sp.why, /did not see/);
  const gone = tips(lowHand, { change: fr => fr.map((x, f) => f > 60 && f < 100 ? null : x) });
  for (const s of gone.specs) if (s.spec.view === 'none') assert.ok(s.spec.why.length > 10);
});

test('cropBox keeps the shape, pads the part and respects the minimum height', () => {
  const b = cropBox([[100, 100], [140, 120]], { aspect: 1.6, pad: 0.2, minH: 200 });
  assert.ok(Math.abs(b.w / b.h - 1.6) < 1e-9);
  assert.ok(b.h >= 200 - 1e-9);
  assert.ok(inBox(b, [100, 100], 0) && inBox(b, [140, 120], 0));
  assert.equal(cropBox([], {}), null);
});

test('the loop holds on the key moment and Reduce Motion shows that moment', () => {
  const sp = { view: 'camera', window: [10, 40], key: 22 };
  const at = loopFrame(sp, keyMs(sp, 30), 30);
  assert.equal(at.f, 22); assert.equal(at.hold, true);
  const late = loopFrame(sp, (12 / 30 / LOOP.speed + LOOP.holdSec + 0.3) * 1000, 30);
  assert.equal(late.hold, false); assert.ok(late.f > 22);
});

test('every picture draws without errors on a 2D canvas', () => {
  const calls = new Set();
  const c = new Proxy({}, { get: (o, k) => k in o ? o[k] : (k === 'measureText' ? () => ({ width: 40 }) : (...a) => { calls.add(k); }), set: (o, k, v) => { o[k] = v; return true; } });
  for (const o of [lowHand, leftFirst, { dropScale: 0 }, { pauseAt: 2.6, pauseSec: 1 }, { timeScale: 1.6 }])
    for (const { spec } of tips(o).specs) if (spec.view !== 'none') for (const ms of [0, 500, 1500, 4000]) drawTip(c, 640, 400, spec, ms, 30, 2);
  assert.ok(calls.has('stroke') && calls.has('fillText'));
});
