// Tests for the foot-placement map and Side by side: the beats line up with the reference, Right and Left
// mirror each other, your feet are inside uke's stance and staggered at Drop, the reference compared with
// itself is on target everywhere, a moved foot turns yellow then red, and the limb drift used for the
// Side by side tint is zero for the same pose and grows with a bent limb. Built-in reference only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { prepare, score, unpackFrame, mirrorFrame, T } from '../coach.js';
import { buildReference } from '../reference.js';
import { footModel, footState, beatSummary, beatIndex, insideStance, stagger, feetAt, compareFoot, footColor, FT, mapTransform, drawFootMap } from '../footmap.js';
import { limbDrift, driftColor, refFrameAt, tintFor, driftWords, TINT, LIMBS } from '../compare.js';

const r = buildReference();
const size = { w: r.video.width, h: r.video.height };
function spec(left) {
  let fr = r.frames.map(unpackFrame), uk = r.partner.frames.map(unpackFrame);
  if (left) { fr = fr.map(mirrorFrame); uk = uk.map(mirrorFrame); }
  const p = prepare(fr, r.fps, size, { left });
  return { spec: { frames: fr, fps: r.fps, ph: p.ph, start: p.cal.start, partner: uk, beats: r.beats }, prep: p, frames: fr };
}
const SIDES = [false, true].map(left => { const s = spec(left); return { left, ...s, m: footModel(s.spec) }; });
const NAMES = ['Grips', 'Pull', 'Turn in', 'Drop', 'Lift', 'Throw', 'Finish'];

test('the map has the seven beats at the reference frames, in order, for both sides', () => {
  for (const { m } of SIDES) {
    assert.equal(m.mode, 'ref');
    assert.deepEqual(m.beats.map(b => b.name), NAMES);
    for (const b of m.beats) assert.equal(b.rf, r.beats.find(x => x.name === b.name).f);
    for (let k = 0; k < m.beats.length; k++) assert.equal(beatIndex(m, m.beats[k].rf), k, 'tap on ' + m.beats[k].name + ' lands in that beat');
  }
});

test('Left mirrors Right: same foot distances, the pivot foot swaps', () => {
  const [R, L] = SIDES;
  for (let k = 0; k < R.m.beats.length; k++) {
    const a = R.m.targets[k], b = L.m.targets[k];
    assert.ok(Math.abs(a.R.c[0] + b.L.c[0]) < 0.01 && Math.abs(a.R.c[1] - b.L.c[1]) < 0.01, 'Right foot mirrors Left foot at ' + R.m.beats[k].name);
  }
  const side = m => m.moves.filter(x => x.kind === 'pivot').map(x => x.side).join('');
  assert.ok(side(R.m).length > 0, 'the turn shows a pivot');
  assert.equal(side(L.m), side(R.m).replace(/[LR]/g, s => (s === 'L' ? 'R' : 'L')));
});

test('at Drop both your feet are inside uke\'s stance, staggered, with the throwing-side foot ahead', () => {
  for (const { m, left } of SIDES) {
    const k = m.beats.findIndex(b => b.name === 'Drop'), J = m.ref.J[m.beats[k].rf], f = feetAt(J), uk = m.ukeAt[k];
    const hip = [(J[23][0] + J[24][0]) / 2, (J[23][2] + J[24][2]) / 2];
    for (const s of ['L', 'R']) assert.ok(insideStance(f[s].c, uk, hip).inside, (left ? 'Left' : 'Right') + ': ' + s + ' foot outside uke\'s stance at Drop');
    const st = stagger(J);
    assert.ok(Math.abs(st) > 0.06, 'feet staggered at Drop');
    assert.equal(st > 0, !left, 'the throwing-side foot is ahead');
    assert.match(beatSummary(m, k), /both feet inside uke’s stance/);
  }
});

test('your hips are below uke\'s belt at Drop and rise under uke into the Throw', () => {
  for (const { m } of SIDES) {
    const b = Object.fromEntries(m.beats.map(x => [x.name, x.rf])), hip = J => (J[23][1] + J[24][1]) / 2;
    assert.ok(hip(m.ref.J[b.Drop]) < hip(m.ref.U[b.Drop]) - 0.05, 'hips below uke\'s belt at Drop');
    assert.ok(hip(m.ref.J[b.Throw]) > hip(m.ref.J[b.Drop]), 'hips rise into the throw');
  }
});

test('the reference against itself is on target at every beat (Side by side, pair mode)', () => {
  for (const { left, spec: s, prep, frames } of SIDES) {
    const u = prepare(frames, r.fps, size, { left }), res = score(u, prep);
    assert.ok(res.ok && res.map, 'scored');
    const pm = footModel(s, { frames: u.display, fps: u.fps, start: u.cal.start, ph: u.ph, map: res.map });
    assert.equal(pm.mode, 'pair');
    for (const mk of pm.marks) for (const f of ['L', 'R']) assert.equal(mk[f].color, 'green', 'foot ' + f + ' ' + mk[f].cm + ' cm off');
    for (let k = 0; k < pm.beats.length; k++) { const st = footState(pm, pm.beats[k].uf); assert.equal(st.beat, k); }
  }
});

test('a foot placed off target turns yellow, then red', () => {
  const H = SIDES[0].m.H, t = SIDES[0].m.targets[3].R;
  const moved = d => ({ ...t, c: [t.c[0] + d * H, t.c[1]], heel: [t.heel[0] + d * H, t.heel[1]], toe: [t.toe[0] + d * H, t.toe[1]] });
  assert.equal(compareFoot(moved(0), t, H).color, 'green');
  assert.equal(compareFoot(moved((FT.green + FT.yellow) / 2), t, H).color, 'yellow');
  assert.equal(compareFoot(moved(FT.yellow * 1.5), t, H).color, 'red');
  assert.equal(footColor(0.01, 70), 'red', 'a foot turned far round is red even in place');
});

test('the map draws every beat on a phone-size canvas with finite coordinates', () => {
  for (const { m } of SIDES) {
    const tr = mapTransform(m, 340, 340);
    for (const t of m.targets) for (const s of ['L', 'R']) { const p = [tr.X(t[s].c), tr.Y(t[s].c)]; assert.ok(p.every(Number.isFinite) && p[0] >= 0 && p[0] <= 340 && p[1] >= 0 && p[1] <= 340, 'target inside the map'); }
    let ops = 0; const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => { ops++; return { addColorStop() {} }; }), set: (o, k, v) => { o[k] = v; return true; } });
    for (const b of m.beats) drawFootMap(ctx, 340, 340, m, b.rf, 2);
    assert.ok(ops > 50);
  }
});

test('Side by side drift: zero for the same pose, grows with a bent limb, coloured with the coach\'s thresholds', () => {
  const J = SIDES[0].m.ref.J[SIDES[0].m.beats[3].rf];
  const d0 = limbDrift(J, J);
  for (const k in LIMBS) assert.ok(d0[k] < 1e-6, k + ' drifts from itself');
  const bent = J.map(p => p.slice()); bent[16] = [bent[14][0], bent[14][1] + 0.25, bent[14][2]];
  assert.ok(limbDrift(bent, J).armR > T.angleYellow, 'a bent-up right arm reads red');
  assert.equal(driftColor(T.angleGreen), 'green'); assert.equal(driftColor(T.angleGreen + 1), 'yellow'); assert.equal(driftColor(T.angleYellow + 1), 'red');
  assert.deepEqual(tintFor({ armL: 0, armR: 99, legL: 0, legR: 0, torso: 15 }).armR, TINT.red);
  assert.match(driftWords({ armL: 0, armR: 40, legL: 0, legR: 0, torso: 0 }), /Right arm about 40° off/);
  assert.equal(refFrameAt(Int32Array.from([0, 2, 4]), 1.5), 3);
});
