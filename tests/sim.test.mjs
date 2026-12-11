// Tests for the "Proper throw simulation": the motion rebuilt from the reference's landmarks,
// phase labels, the mirror for a left-handed throw, and the scene the 3D view draws.
import test from 'node:test';
import assert from 'node:assert/strict';
import { prepare, unpackFrame, mirrorFrame } from '../coach.js';
import { buildReference } from '../reference.js';
import { buildMotion, phaseAt, phaseStarts, playRange, stageMotion, bodyParts, basisAlong } from '../mannequin.js';
import { sceneFor, project } from '../sim3d.js';

const r = buildReference(), FR = r.frames.map(unpackFrame);
const prep = prepare(FR, r.fps, { w: r.video.width, h: r.video.height });
const hip = (m, f) => [(m.J[f][23][0] + m.J[f][24][0]) / 2, (m.J[f][23][2] + m.J[f][24][2]) / 2];

test('the hips travel forward again, though the landmarks are centred on the hips', () => {
  const m = buildMotion(FR, r.fps, { startFrame: prep.cal.start });
  const a = hip(m, 0), b = hip(m, m.n - 1);
  // the built-in reference steps in about 0.36 of 1.75 m forward and 0.055 of it to the right
  const want = Math.hypot(0.36 * 1.75, 0.055 * 1.75), got = Math.hypot(b[0] - a[0], b[1] - a[1]);
  assert.ok(Math.abs(got - want) / want < 0.25, 'travel ' + got.toFixed(2) + ' m, expected about ' + want.toFixed(2));
  assert.ok(b[1] - a[1] > 0.4, 'forward is +z, the way you face at the start');
  assert.ok(b[0] < a[0], 'and a little to your right (-x)');
});

test('the body stands on the floor and starts facing +z with its left along +x', () => {
  const m = buildMotion(FR, r.fps, { startFrame: prep.cal.start });
  for (const fr of m.J) assert.ok(Math.min(fr[29][1], fr[30][1], fr[31][1], fr[32][1]) > -1e-9);
  const s = m.J[prep.cal.start];
  assert.ok(s[23][0] > s[24][0], 'left hip on +x');
  assert.ok(s[0][2] > (s[7][2] + s[8][2]) / 2, 'nose in front of the ears');
  assert.ok(m.height > 1.5 && m.height < 1.9, 'height ' + m.height);
});

test('phase labels follow the reference phases, and play covers the whole throw', () => {
  const ph = prep.ph;
  assert.equal(phaseAt(ph.onset - 1, ph), 'Ready');
  assert.equal(phaseAt(ph.onset, ph), 'Kuzushi');
  assert.equal(phaseAt(ph.entry, ph), 'Entry');
  assert.equal(phaseAt(ph.turnMid, ph), 'Turn');
  assert.equal(phaseAt(ph.turnDone + 1, ph), 'Kake');
  assert.deepEqual(phaseStarts(ph).map(p => p.name), ['Kuzushi', 'Entry', 'Turn', 'Kake']);
  const [a, b] = playRange(ph, FR.length, r.fps);
  assert.ok(a < ph.onset && b >= ph.kakeEnd);
  assert.equal(phaseAt(10, { found: false }), null);
});

test('a left-handed throw is the mirror image: it turns the other way and steps to the other side', () => {
  const R = buildMotion(FR, r.fps, { startFrame: prep.cal.start }), L = buildMotion(FR.map(mirrorFrame), r.fps, { startFrame: prep.cal.start });
  const f = prep.ph.turnDone;
  const dR = hip(R, f), dL = hip(L, f);
  assert.ok(Math.abs(dR[0] + dL[0]) < 0.05 && Math.abs(dR[1] - dL[1]) < 0.05, 'hips mirror across the centre line');
  // halfway through the turn a right-handed thrower faces its left (+x); the mirror image faces -x
  const m = prep.ph.turnMid, face = M => M.J[m][0][0] - (M.J[m][7][0] + M.J[m][8][0]) / 2;
  assert.ok(face(R) > 0.03 && face(L) < -0.03, face(R) + ' ' + face(L));
});

test('the scene has a full body of parts, in view of the camera, at every view', () => {
  const m = stageMotion(buildMotion(FR, r.fps, { startFrame: prep.cal.start }), playRange(prep.ph, FR.length, r.fps));
  for (const [yaw, pitch] of [[45, 14], [90, 8], [0, 8], [30, 62]]) for (const f of [prep.ph.onset, prep.ph.turnMid, prep.ph.kakeEnd]) {
    const sc = sceneFor(m, f + 0.5, { aspect: 4 / 3, yaw, pitch });
    assert.ok(sc.parts.length >= 30);
    for (const i of [0, 15, 16, 29, 30, 31, 32]) { const q = project(sc.VP, sc.J[i]); assert.ok(Math.abs(q[0]) < 1 && Math.abs(q[1]) < 1 && q[2] > 0, 'joint ' + i + ' on screen at yaw ' + yaw); }
  }
  // a left-handed view looks from the front-right instead
  const a = sceneFor(m, 70, { yaw: 45 }), b = sceneFor(m, 70, { yaw: 45, left: true });
  assert.ok(a.eye[0] > m.cen[0] && b.eye[0] < m.cen[0]);
});

test('body parts are sized and pointed sensibly', () => {
  const m = buildMotion(FR, r.fps, { startFrame: prep.cal.start }), parts = bodyParts(m.J[0], m.height);
  for (const p of parts) {
    if (p.type === 'ball') assert.ok(p.r.every(x => x > 0.01 && x < 0.3));
    else if (p.type === 'limb') assert.ok(p.r0 > 0.01 && p.r0 < 0.12 && p.r1 > 0.01);
    else assert.ok(p.rx0 > 0.08 && p.rx1 > 0.08 && p.rz0 > 0.05);
  }
  const B = basisAlong([0, 2, 0], [1, 0, 0]);
  assert.deepEqual(B[1], [0, 1, 0]); assert.ok(Math.abs(B[0][0] - 1) < 1e-9);
});
