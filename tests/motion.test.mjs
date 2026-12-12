// Tests for how the simulation moves: the body stays in view through every phase, the motion is
// smooth (no jumps, no stop at every key), planted feet do not slide, and the arms follow O-goshi grip
// paths without passing through the body or swapping sides. Uke (the see-through partner) stays in view,
// is held by the grips and never passes through you. Built-in reference only; no personal data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { prepare, unpackFrame, mirrorFrame } from '../coach.js';
import { buildReference } from '../reference.js';
import { buildMotion, playRange, stageMotion, phaseAt } from '../mannequin.js';
import { sceneFor, project, makeGL, VIEWS } from '../sim3d.js';

const r = buildReference();
function setup(left) {
  let fr = r.frames.map(unpackFrame), uk = r.partner.frames.map(unpackFrame);
  if (left) { fr = fr.map(mirrorFrame); uk = uk.map(mirrorFrame); }
  const p = prepare(fr, r.fps, { w: r.video.width, h: r.video.height }, { left }), ph = p.ph;
  const m = buildMotion(fr, r.fps, { startFrame: p.cal.start, partner: uk });
  const range = playRange(ph, m.n, r.fps);
  return { m: stageMotion(m, range), ph, range, left };
}
const SIDES = [setup(false), setup(true)];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
const norm = a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// the torso's own frame at a frame: left (hips and shoulders), up (hips to shoulders), back
function torso(J) {
  const hipM = mid(J[23], J[24]), shM = mid(J[11], J[12]), up = norm(sub(shM, hipM));
  let left = sub(mid(J[23], J[11]), mid(J[24], J[12])); left = norm(sub(left, up.map(x => x * dot(left, up))));
  const back = cross(up, left); // up x left points out of your back
  return { hipM, shM, up, left, back, loc: p => { const d = sub(p, hipM); return [dot(d, left), dot(d, up), dot(d, back)]; } };
}

test('the whole body stays in view through Kuzushi, Entry, Turn and Kake, at every view, shape and side', () => {
  for (const { m, ph, range, left } of SIDES) {
    const seen = new Set();
    for (let ft = range[0]; ft <= range[1]; ft += 0.25) {
      seen.add(phaseAt(Math.round(ft), ph));
      for (const v of Object.values(VIEWS)) for (const aspect of [3 / 4, 4 / 3, 16 / 9]) for (const yawExtra of [0, 1.2, -2.4]) {
        const sc = sceneFor(m, ft, { aspect, yaw: v.yaw, pitch: v.pitch, yawExtra, left });
        let y0 = 1, y1 = -1;
        for (const pt of [...sc.parts, ...sc.ghost]) for (const q of pt.type === 'ball' ? [pt.at] : [pt.a, pt.b]) {
          assert.ok(q.every(Number.isFinite), 'finite part at frame ' + ft);
          const c = project(sc.VP, q);
          assert.ok(c[2] > sc.near * 1.5, 'in front of the camera at frame ' + ft);
          assert.ok(Math.abs(c[0]) < 0.94 && Math.abs(c[1]) < 0.94, 'inside the picture at frame ' + ft + ' (' + c[0].toFixed(2) + ', ' + c[1].toFixed(2) + ') view ' + v.yaw + '/' + v.pitch + ' aspect ' + aspect.toFixed(2) + (left ? ' left' : ''));
          y0 = Math.min(y0, c[1]); y1 = Math.max(y1, c[1]);
        }
        assert.ok(y1 - y0 > 0.5 || v.pitch > 45, 'the body fills a good part of the picture at frame ' + ft);
      }
    }
    for (const p of ['Kuzushi', 'Entry', 'Turn', 'Kake']) assert.ok(seen.has(p), p + ' is played');
  }
});

// A stand-in for WebGL that checks every call the 3D view makes, so a bad value or a thrown error
// that would leave the body undrawn on a phone is caught here.
function fakeGL() {
  const calls = { draws: 0, bad: [] };
  const check = (name, v, n) => { const a = Array.from(v); if ((n && a.length !== n) || !a.every(Number.isFinite)) calls.bad.push(name + ' ' + JSON.stringify(a)); };
  const gl = new Proxy({
    VERTEX_SHADER: 1, FRAGMENT_SHADER: 2, COMPILE_STATUS: 3, LINK_STATUS: 4, ARRAY_BUFFER: 5, ELEMENT_ARRAY_BUFFER: 6, STATIC_DRAW: 7, FLOAT: 8, DEPTH_TEST: 9, CULL_FACE: 10, BLEND: 11, TRIANGLES: 12, UNSIGNED_SHORT: 13, COLOR_BUFFER_BIT: 14, DEPTH_BUFFER_BIT: 15, LEQUAL: 16, NO_ERROR: 0,
    createShader: () => ({}), shaderSource() {}, compileShader() {}, getShaderParameter: () => true, getShaderInfoLog: () => '', createProgram: () => ({}), attachShader() {}, linkProgram() {}, getProgramParameter: () => true, getProgramInfoLog: () => '', useProgram() {},
    getUniformLocation: (p, n) => ({ n }), getAttribLocation: () => 0, createBuffer: () => ({}), bindBuffer() {}, bufferData() {}, enableVertexAttribArray() {}, vertexAttribPointer() {}, enable() {}, disable() {}, depthFunc() {}, depthMask() {}, colorMask() {}, blendFunc() {}, viewport() {}, clearColor() {}, clear() {}, isContextLost: () => false, getError: () => 0,
    uniform1f: (l, v) => check(l.n, [v], 1), uniform2fv: (l, v) => check(l.n, v, 2), uniform3fv: (l, v) => check(l.n, v, 3), uniform4fv: (l, v) => check(l.n, v, l.n === 'uSh' ? 48 : 4), uniformMatrix3fv: (l, t, v) => check(l.n, v, 9), uniformMatrix4fv: (l, t, v) => check(l.n, v, 16),
    drawElements: () => { calls.draws++; }
  }, {});
  return { gl, calls, canvas: { width: 400, height: 300, getContext: () => gl } };
}

test('the 3D view draws every body part on every frame of the turn, with only finite values', () => {
  const { gl, calls, canvas } = fakeGL();
  const R = makeGL(canvas);
  assert.ok(R && R.kind === 'webgl');
  for (const { m, range, left } of SIDES) for (let ft = range[0]; ft <= range[1]; ft += 0.5) for (const v of Object.values(VIEWS)) {
    const sc = sceneFor(m, ft, { aspect: 4 / 3, yaw: v.yaw, pitch: v.pitch, left });
    const before = calls.draws;
    R.draw(sc);
    // the floor, every part of you, and every part of uke twice (its depth, then its see-through colour)
    assert.equal(calls.draws - before, sc.parts.length + 1 + 2 * sc.ghost.length, 'floor and every part drawn at frame ' + ft);
    assert.ok(sc.ghost.length > 20, 'uke is drawn at frame ' + ft);
  }
  assert.deepEqual(calls.bad, []);
  void gl;
});

test('a broken frame never blanks the body: it is replaced by the last good one', () => {
  const { m, range } = SIDES[0];
  const f = Math.round((range[0] + range[1]) / 2), keep = m.J[f];
  m.J[f] = keep.map((q, i) => i === 15 ? [NaN, q[1], q[2]] : q);
  try {
    const sc = sceneFor(m, f, { aspect: 4 / 3 });
    assert.equal(sc.parts.length, sceneFor(m, f - 1, { aspect: 4 / 3 }).parts.length);
    for (const pt of sc.parts) for (const q of pt.type === 'ball' ? [pt.at] : [pt.a, pt.b]) assert.ok(q.every(Number.isFinite));
  } finally { m.J[f] = keep; }
});

test('the motion is smooth: no jumps, and the turn keeps moving instead of stopping at each key', () => {
  for (const { m, ph } of SIDES) {
    const A = ph.onset - 10, Bf = ph.kakeEnd;
    for (let f = A + 1; f <= Bf; f++) for (let i = 0; i < 33; i++) {
      const v = Math.hypot(...sub(m.J[f][i], m.J[f - 1][i]));
      assert.ok(v < 0.16, 'joint ' + i + ' moves ' + v.toFixed(3) + ' m in one frame at ' + f);
      if (f >= A + 2) {
        const a = Math.hypot(...sub(sub(m.J[f][i], m.J[f - 1][i]), sub(m.J[f - 1][i], m.J[f - 2][i])));
        assert.ok(a < 0.05, 'joint ' + i + ' changes speed by ' + a.toFixed(3) + ' m per frame at ' + f);
      }
    }
    // the hips' facing turns without a pause from the step-in to the end of the turn
    const yaw = f => { const J = m.J[f]; return Math.atan2(J[23][2] - J[24][2], J[23][0] - J[24][0]); };
    const rate = []; for (let f = ph.entry; f < ph.turnDone; f++) { let d = yaw(f + 1) - yaw(f); d = Math.atan2(Math.sin(d), Math.cos(d)); rate.push(Math.abs(d)); }
    const peak = Math.max(...rate);
    assert.ok(Math.min(...rate.slice(1, -1)) > 0.25 * peak, 'the turn slows to ' + (Math.min(...rate) / peak).toFixed(2) + ' of its peak speed');
  }
});

test('planted feet stay put on the mat (a foot may pivot on its ball, but not slide)', () => {
  for (const { m, range } of SIDES) {
    for (const [heel, toe] of [[29, 31], [30, 32]]) {
      // ball of the foot: about a fifth of the way from the toe tip to the heel
      const ball = J => [J[toe][0] + (J[heel][0] - J[toe][0]) * 0.21, J[toe][2] + (J[heel][2] - J[toe][2]) * 0.21];
      let run = null, runs = 0;
      for (let f = range[0]; f <= range[1]; f++) {
        const J = m.J[f], down = Math.min(J[heel][1], J[toe][1]) < 0.012;
        if (down && run) { const b = ball(J); assert.ok(Math.hypot(b[0] - run[0], b[1] - run[1]) < 0.03, 'foot ' + toe + ' slid ' + Math.hypot(b[0] - run[0], b[1] - run[1]).toFixed(3) + ' m at frame ' + f); }
        else if (down) { run = ball(J); runs++; }
        else run = null;
      }
      assert.ok(runs >= 2, 'each foot is planted, lifts and is planted again');
    }
  }
});

test('the arms follow O-goshi grip paths: no swapped sides, no arm through the body, plausible hand heights', () => {
  for (const { m, range, left } of SIDES) {
    const s = left ? -1 : 1; // which way "your left" points in the torso frame for the pulling hand
    const pull = left ? [12, 14, 16] : [11, 13, 15], wrap = left ? [11, 13, 15] : [12, 14, 16];
    for (let f = range[0]; f <= range[1]; f++) {
      const J = m.J[f], T = torso(J), H = m.height;
      const hw = T.loc(J[pull[2]]), rw = T.loc(J[wrap[2]]);
      // the pulling hand (hikite) stays on its own side or in front, never round the far side
      assert.ok(s * hw[0] > -0.06 || hw[2] < -0.2, 'pulling hand crosses to the other side at frame ' + f);
      // the hand that wraps round uke stays on its side unless it is behind the back
      assert.ok(s * rw[0] < 0.1 || rw[2] > 0.12, 'wrapping hand crosses in front at frame ' + f);
      // heights: between the hips and the top of the head
      for (const w of [hw, rw]) assert.ok(w[1] > -0.12 * H && w[1] < 0.5 * H, 'hand height ' + w[1].toFixed(2) + ' at frame ' + f);
      // no part of either forearm or hand goes inside the jacket (an ellipse round the trunk)
      const rx = Math.max(Math.hypot(...sub(J[11], J[12])) / 2 * 0.86, 0.14 * H / 1.75), rz = 0.1 * H / 1.75;
      for (const [, el, wr] of [pull, wrap]) for (let k = 0; k <= 4; k++) {
        const a = J[el], b = J[wr], p = T.loc([a[0] + (b[0] - a[0]) * k / 4, a[1] + (b[1] - a[1]) * k / 4, a[2] + (b[2] - a[2]) * k / 4]);
        const torsoTop = Math.hypot(...sub(T.shM, T.hipM));
        if (p[1] > 0 && p[1] < torsoTop) assert.ok((p[0] / rx) ** 2 + (p[2] / rz) ** 2 > 1.0, 'arm ' + wr + ' goes through the trunk at frame ' + f);
      }
    }
    // kuzushi lifts the pulling hand, kake brings it down again
    const T0 = torso(m.J[range[0]]), lift = Math.max(...m.J.slice(range[0], range[1]).map(J => torso(J).loc(J[pull[2]])[1])) - T0.loc(m.J[range[0]][pull[2]])[1];
    assert.ok(lift > 0.15, 'the pulling hand lifts ' + lift.toFixed(2) + ' m in kuzushi');
    // at the deepest point of the load the wrapping hand is behind your back (flat on uke's lower back),
    // at about belt height
    let fd = range[0]; for (let f = range[0]; f <= range[1]; f++) if (m.J[f][23][1] + m.J[f][24][1] < m.J[fd][23][1] + m.J[fd][24][1]) fd = f;
    const Je = m.J[fd], Te = torso(Je), e = Te.loc(Je[wrap[2]]), ub = Te.loc(mid(m.U[fd][23], m.U[fd][24]));
    assert.ok(e[2] > 0.1 && Math.abs(e[1] - ub[1]) < 0.12, 'wrapping hand at the load is behind at uke\'s belt height: ' + e.map(x => x.toFixed(2)) + ' uke hips ' + ub.map(x => x.toFixed(2)));
  }
});

test('O-goshi mechanics with uke: hips below uke\'s belt, sleeve held to the end, uke turns over the hip and lands', () => {
  for (const { m, range, left } of SIDES) {
    const H = m.height, hip = J => mid(J[23], J[24]), sh = J => mid(J[11], J[12]), dist = (a, b) => Math.hypot(...sub(a, b));
    let fd = range[0]; for (let f = range[0]; f <= range[1]; f++) if (hip(m.J[f])[1] < hip(m.J[fd])[1]) fd = f;
    // deep load: your hips well below uke's belt, and uke's chest on your back (close, but not inside you)
    assert.ok(hip(m.J[fd])[1] < hip(m.U[fd])[1] - 0.08 * H, 'hips below uke\'s belt at the load');
    const T = torso(m.J[fd]), c = T.loc(sh(m.U[fd]));
    assert.ok(c[2] > 0.05 && c[2] < 0.35, 'uke\'s chest is on your back at the load: ' + c.map(x => x.toFixed(2)));
    // the pulling hand keeps uke's sleeve from the load to the finish
    const pull = left ? 16 : 15, held = left ? 15 : 16;
    for (let f = fd; f <= range[1]; f++) assert.ok(dist(m.J[f][pull], m.U[f][held]) < 0.16, 'sleeve let go at frame ' + f);
    // uke goes over: hips above shoulders and feet high at some point, then lands on the mat
    let over = false; for (let f = fd; f <= range[1]; f++) { const q = m.U[f]; if (hip(q)[1] > sh(q)[1] + 0.2 && Math.max(q[27][1], q[28][1]) > 0.6 * H) over = true; }
    assert.ok(over, 'uke turns over your hip with legs up');
    assert.ok(hip(m.U[range[1]])[1] < 0.2, 'uke lands on the mat');
    // you finish standing over uke
    assert.ok(hip(m.J[range[1]])[1] > 0.42 * H, 'you finish standing');
  }
});
