// Tests for the "Proper throw simulation": the motion rebuilt from the reference's landmarks,
// phase labels, the mirror for a left-handed throw, and the scene the 3D view draws.
import test from 'node:test';
import assert from 'node:assert/strict';
import { prepare, unpackFrame, mirrorFrame } from '../coach.js';
import { buildReference } from '../reference.js';
import { buildMotion, phaseAt, phaseStarts, playRange, stageMotion, bodyParts, basisAlong, profile, COLORS } from '../mannequin.js';
import { sceneFor, project, capsuleMesh, capsuleVertex } from '../sim3d.js';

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
    if (p.type === 'ball') assert.ok(p.r.every(x => x > 0.005 && x < 0.3));
    else {
      assert.equal(p.type, 'tube');
      assert.ok(p.K.every(x => x > 0.004 && x < 0.25), 'radii ' + p.K);
      assert.ok(p.caps.every(c => c >= 0 && c <= 1) && p.mat.length === 2);
    }
  }
  const B = basisAlong([0, 2, 0], [1, 0, 0]);
  assert.deepEqual(B[1], [0, 1, 0]); assert.ok(Math.abs(B[0][0] - 1) < 1e-9);
});

test('the mannequin reads as a judoka: smooth limbs, white gi, dark belt, no ball joints', () => {
  const m = buildMotion(FR, r.fps, { startFrame: prep.cal.start }), parts = bodyParts(m.J[prep.ph.turnMid], m.height);
  const near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  const J = m.J[prep.ph.turnMid];
  // elbows and knees are covered by two overlapping capsules, never by a separate ball
  for (const j of [13, 14, 25, 26]) {
    assert.ok(!parts.some(p => p.type === 'ball' && near(p.at, J[j]) < 0.03), 'no ball at joint ' + j);
    assert.ok(parts.filter(p => p.type === 'tube' && (near(p.a, J[j]) < 1e-6 || near(p.b, J[j]) < 1e-6)).length >= 2, 'limb meets at ' + j);
  }
  const by = c => parts.filter(p => p.color === c).length;
  assert.ok(by(COLORS.gi) >= 9, 'jacket, sleeves and trousers');
  assert.ok(by(COLORS.lapel) >= 6, 'collar and lapels');
  assert.ok(by(COLORS.belt) >= 4, 'belt, knot and tails');
  assert.ok(by(COLORS.skin) >= 15 && by(COLORS.hair) === 1, 'head, hands and feet');
  // the lapels lie on the jacket's front, not inside it or floating off it
  const jacket = parts[0], up = basisAlong(jacket.b.map((x, i) => x - jacket.a[i]), jacket.hint);
  const lapels = parts.filter(q => q.color === COLORS.lapel);
  for (const p of [lapels[3], lapels[5], lapels[6]]) {
    const d = [0, 1, 2].map(i => (p.a[i] + p.b[i]) / 2 - jacket.a[i]), along = d[0] * up[1][0] + d[1] * up[1][1] + d[2] * up[1][2];
    const L = Math.hypot(...[0, 1, 2].map(i => jacket.b[i] - jacket.a[i])), rz = profile(jacket.K, jacket.B, jacket.W, along / L)[1];
    const fwd = d[0] * up[2][0] + d[1] * up[2][1] + d[2] * up[2][2];
    assert.ok(fwd > rz * 0.75 && fwd < rz + 0.04, 'lapel ' + fwd.toFixed(3) + ' vs jacket front ' + rz.toFixed(3));
  }
});

test('the capsule mesh is closed, shaped like its profile and fits 16-bit indices', () => {
  const C = capsuleMesh();
  assert.ok(C.P.length / 3 < 65536 && C.I.every(i => i < C.P.length / 3));
  const u = { K: [0.08, 0.06, 0.05, 0.04], B: [0.2, 0.4, -0.1, 0.8], W: [0.2, 0.2], caps: [1, 0.5], L: 0.4 };
  let top = -1, bot = 1;
  for (let i = 0; i < C.P.length / 3; i++) {
    const ap = C.P.slice(i * 3, i * 3 + 3), an = C.N.slice(i * 3, i * 3 + 3), v = capsuleVertex(u, ap, an);
    if (an[2] > 0.5) { const [rx, rz] = profile(u.K, u.B, u.W, ap[1]); assert.ok(Math.abs(v.l[0] - ap[0] * rx) < 1e-9 && Math.abs(v.l[2] - ap[2] * rz) < 1e-9); }
    top = Math.max(top, v.l[1]); bot = Math.min(bot, v.l[1]);
    const n = v.n, nl = Math.hypot(...n), out = (v.l[0] * n[0] + (v.l[1] - u.L / 2) * n[1] + v.l[2] * n[2]) / nl;
    assert.ok(out > -1e-6, 'normals point outwards');
  }
  // the rounded ends add caps x the end radius beyond a and b
  const e0 = profile(u.K, u.B, u.W, 0), e1 = profile(u.K, u.B, u.W, 1);
  assert.ok(Math.abs(bot + (e0[0] + e0[1]) / 2) < 1e-9 && Math.abs(top - (u.L + 0.5 * (e1[0] + e1[1]) / 2)) < 1e-9, bot + ' ' + top);
});
