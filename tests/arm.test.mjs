// Tests for the arms in the built-in O-goshi, Right and Left: the wrapping arm stays low round uke's
// waist from Drop to Throw (forearm about level at belt height, elbow down, palm on uke's lower back) and
// never lifts uke by bending up; the lift comes from your legs and hips. The pulling hand keeps the
// sleeve tight to your chest with the elbow down. Built-in reference only; no personal data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { prepare, unpackFrame, mirrorFrame } from '../coach.js';
import { buildReference } from '../reference.js';
import { buildMotion, playRange, stageMotion } from '../mannequin.js';

const r = buildReference();
const B = Object.fromEntries(r.beats.map(b => [b.name, b.f]));
function setup(left) {
  let fr = r.frames.map(unpackFrame), uk = r.partner.frames.map(unpackFrame);
  if (left) { fr = fr.map(mirrorFrame); uk = uk.map(mirrorFrame); }
  const p = prepare(fr, r.fps, { w: r.video.width, h: r.video.height }, { left });
  const m = buildMotion(fr, r.fps, { startFrame: p.cal.start, partner: uk });
  stageMotion(m, playRange(p.ph, m.n, r.fps));
  // wrap = the throwing side's arm (wrist, elbow, shoulder), pull = the sleeve hand, held = uke's sleeve wrist
  const wrap = left ? [15, 13, 11] : [16, 14, 12], pull = left ? [16, 14, 12] : [15, 13, 11], held = left ? 15 : 16;
  return { m, left, wrap, pull, held, name: left ? 'Left' : 'Right' };
}
const SIDES = [setup(false), setup(true)];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
const len = a => Math.hypot(...a);
const norm = a => { const l = len(a) || 1; return a.map(x => x / l); };
// your trunk at a frame: hip centre, shoulder centre and the up direction (hips to shoulders)
function trunk(J) { const hip = mid(J[23], J[24]), sh = mid(J[11], J[12]); return { hip, sh, up: norm(sub(sh, hip)) }; }
const upTrunk = (J, p) => { const T = trunk(J); return dot(sub(p, T.hip), T.up); };
const frames = (a, b) => { const out = []; for (let f = a; f <= b; f++) out.push(f); return out; };

test('the reference has the seven beats in order', () => {
  const names = r.beats.map(b => b.name);
  assert.deepEqual(names, ['Grips', 'Pull', 'Turn in', 'Drop', 'Lift', 'Throw', 'Finish']);
  for (let i = 1; i < r.beats.length; i++) assert.ok(r.beats[i].f > r.beats[i - 1].f);
});

test('wrapping arm: wrist and elbow stay at belt level from Drop through Lift and Throw', () => {
  for (const { m, wrap, name } of SIDES) {
    for (const f of frames(B.Drop, B.Throw)) {
      const J = m.J[f], w = upTrunk(J, J[wrap[0]]), e = upTrunk(J, J[wrap[1]]);
      // belt band: from just under the hip centre to about a hand above the belt
      assert.ok(w > -0.03 && w < 0.2, `${name}: wrapping wrist leaves the belt band at frame ${f} (${w.toFixed(2)} m up your trunk)`);
      assert.ok(e > -0.05 && e < 0.26, `${name}: wrapping elbow leaves the belt band at frame ${f} (${e.toFixed(2)} m up your trunk)`);
    }
  }
});

test('wrapping arm: elbow stays below the shoulder and down, not bent up', () => {
  for (const { m, wrap, name } of SIDES) {
    for (const f of frames(B.Drop, B.Throw)) {
      const J = m.J[f], T = trunk(J), [w, e, s] = wrap.map(i => J[i]);
      assert.ok(dot(sub(e, s), T.up) < -0.15, `${name}: elbow too close to shoulder height along the trunk at frame ${f}`);
      assert.ok(e[1] < s[1], `${name}: elbow above the shoulder at frame ${f}`);
      // elbow down: no higher than the hand above the mat (the forearm does not hang down from a raised elbow)
      assert.ok(e[1] - w[1] < 0.06, `${name}: elbow raised above the hand at frame ${f}`);
      // elbow at or below the waist: no higher than a hand above the belt
      assert.ok(dot(sub(e, T.hip), T.up) < 0.26, `${name}: elbow above the waist at frame ${f}`);
    }
  }
});

test('wrapping arm: forearm about level round uke\'s waist (square to your trunk)', () => {
  for (const { m, wrap, name } of SIDES) {
    for (const f of frames(B.Drop, B.Throw)) {
      const J = m.J[f], T = trunk(J), fore = norm(sub(J[wrap[0]], J[wrap[1]]));
      const tilt = Math.asin(Math.min(1, Math.abs(dot(fore, T.up)))) * 180 / Math.PI;
      assert.ok(tilt < 35, `${name}: wrapping forearm tilted ${tilt.toFixed(0)}° at frame ${f}`);
    }
  }
});

test('wrapping hand stays on uke\'s lower back from Drop to Throw', () => {
  for (const { m, wrap, name } of SIDES) {
    for (const f of frames(B.Drop, B.Throw)) {
      const U = m.U[f], d = len(sub(m.J[f][wrap[0]], mid(U[23], U[24])));
      assert.ok(d < 0.22, `${name}: wrapping hand off uke's lower back at frame ${f} (${d.toFixed(2)} m from uke's pelvis)`);
    }
  }
});

test('no upward arm lift: the wrapping hand does not rise up your trunk while you lift', () => {
  for (const { m, wrap, name } of SIDES) {
    const fps = m.fps;
    for (const f of frames(B.Drop + 5, B.Throw)) {
      const v = (upTrunk(m.J[f], m.J[f][wrap[0]]) - upTrunk(m.J[f - 1], m.J[f - 1][wrap[0]])) * fps;
      assert.ok(v < 0.35, `${name}: wrapping hand moves up your trunk at ${v.toFixed(2)} m/s at frame ${f}`);
    }
    // the lift is in your hips: they rise from Drop to Throw while the hand stays in the band
    const hipY = f => trunk(m.J[f]).hip[1];
    let low = B.Drop; for (const f of frames(B.Drop, B.Throw)) if (hipY(f) < hipY(low)) low = f;
    assert.ok(hipY(B.Throw) > hipY(low) + 0.04, `${name}: your hips do not rise into the throw`);
  }
});

test('pulling hand keeps the sleeve, tight to your chest with the elbow down', () => {
  for (const { m, pull, held, name } of SIDES) {
    for (const f of frames(B.Drop, B.Throw)) {
      const J = m.J[f], T = trunk(J), [w, e, s] = pull.map(i => J[i]);
      assert.ok(len(sub(w, m.U[f][held])) < 0.16, `${name}: sleeve let go at frame ${f}`);
      const chest = sub(T.sh, T.up.map(x => x * 0.12));
      assert.ok(len(sub(w, chest)) < 0.26, `${name}: pulling hand far from your chest at frame ${f} (${len(sub(w, chest)).toFixed(2)} m)`);
      assert.ok(dot(sub(e, s), T.up) < -0.15, `${name}: pulling elbow raised at frame ${f}`);
    }
  }
});

test('Left is the mirror of Right for both arms', () => {
  const [R, L] = SIDES;
  for (const f of frames(B.Drop, B.Throw)) {
    const a = upTrunk(R.m.J[f], R.m.J[f][R.wrap[0]]), b = upTrunk(L.m.J[f], L.m.J[f][L.wrap[0]]);
    assert.ok(Math.abs(a - b) < 0.01, 'wrapping hand height differs between Right and Left at frame ' + f);
  }
});
