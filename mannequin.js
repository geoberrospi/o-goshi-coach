// O-Goshi Coach: "Proper throw simulation". Turns reference landmarks into a moving 3D mannequin.
// Pure math, no browser APIs, so the Node tests can check it. sim3d.js draws the result.
//
// Input: the reference's 3D landmarks (MediaPipe world landmarks: metres, hip-centred, camera axes
// x right, y down, z away). MediaPipe removes the hips' travel across the floor, so the mannequin would
// skate in place. buildMotion puts it back by keeping the planted foot still from frame to frame,
// stands the lowest foot on the floor, and turns the scene so you start facing the viewer's side.
// Nothing here is a recording of a person; it only ever moves the landmarks it is given.
import { yawOf } from './coach.js';

export const PHASE_NAMES = ['Ready', 'Kuzushi', 'Entry', 'Turn', 'Kake'];
export function phaseAt(f, ph) {
  if (!ph || !ph.found) return null;
  if (f < ph.onset) return 'Ready';
  if (f < ph.entry) return 'Kuzushi';
  if (f < ph.turnMid) return 'Entry';
  if (f <= ph.turnDone) return 'Turn';
  return 'Kake';
}
export function phaseStarts(ph) {
  if (!ph || !ph.found) return [];
  return [{ name: 'Kuzushi', f: ph.onset }, { name: 'Entry', f: ph.entry }, { name: 'Turn', f: ph.turnMid }, { name: 'Kake', f: ph.turnDone + 1 }];
}
// The part of the reference worth playing: a little before the movement starts to a little after kake.
export function playRange(ph, n, fps) {
  if (!ph || !ph.found) return [0, n - 1];
  return [Math.max(0, ph.onset - Math.round(0.6 * fps)), Math.min(n - 1, ph.kakeEnd + Math.round(0.4 * fps))];
}

const FEET = [[27, 29, 31], [28, 30, 32]];
const hmean = (P, ids) => { let x = 0, z = 0; for (const i of ids) { x += P[i][0]; z += P[i][2]; } return [x / ids.length, z / ids.length]; };

// frames: [{ w: 33 x [x, y, z] } | null]. Returns per-frame scene joints: 33 x [x, y, z], y up, metres.
export function buildMotion(frames, fps, opts = {}) {
  const n = frames.length;
  // 1. camera axes -> y up (a half turn about x keeps it right-handed), fill missing frames from neighbours
  let raw = frames.map(fr => fr && fr.w ? fr.w.map(q => [q[0], -q[1], -q[2]]) : null);
  const first = raw.findIndex(Boolean);
  if (first < 0) return null;
  for (let f = 0; f < n; f++) if (!raw[f]) { let k = f - 1; while (k >= 0 && !raw[k]) k--; raw[f] = raw[k >= 0 ? k : first]; }
  // 2. light smoothing (centred moving average over about 0.07 s)
  const k = Math.max(1, Math.round(0.035 * fps));
  const P = raw.map((_, f) => {
    const out = []; for (let i = 0; i < 33; i++) { let x = 0, y = 0, z = 0, c = 0; for (let j = f - k; j <= f + k; j++) { if (j < 0 || j >= n) continue; const q = raw[j][i]; x += q[0]; y += q[1]; z += q[2]; c++; } out.push([x / c, y / c, z / c]); }
    return out;
  });
  // 3. turn the scene so your left points along +x at the start; you then face +z
  const startF = Math.max(0, Math.min(n - 1, opts.startFrame ?? 0));
  const L = [P[startF][23][0] - P[startF][24][0] + P[startF][11][0] - P[startF][12][0], P[startF][23][2] - P[startF][24][2] + P[startF][11][2] - P[startF][12][2]];
  const a = -Math.atan2(L[1], L[0]), c = Math.cos(a), s = Math.sin(a);
  for (const fr of P) for (const q of fr) { const x = q[0] * c - q[2] * s, z = q[0] * s + q[2] * c; q[0] = x; q[2] = z; }
  // 4. restore the hips' travel: the planted foot (lower, and moving less against the hips) stays put.
  // The part of that foot touching the mat is what stays: the ball when the heel is up (turning on the
  // ball is normal in a throw), the heel when the toes are up. Using the whole foot would let a pivot
  // drag the body sideways, which reads as sliding.
  const contact = (fr, side) => {
    const [, heel, toe] = FEET[side], h = fr[heel], t = fr[toe];
    if (h[1] - t[1] < -0.008) return [h[0], h[2]];
    return [t[0] + (h[0] - t[0]) * 0.21, t[2] + (h[2] - t[2]) * 0.21]; // the ball: a fifth of the way from toe tip to heel
  };
  const root = [[0, 0]], planted = [0];
  for (let f = 1; f < n; f++) {
    const prev = P[f - 1], cur = P[f];
    const floor = Math.min(...[29, 30, 31, 32].map(i => cur[i][1]));
    let best = 0, bestScore = Infinity;
    for (let side = 0; side < 2; side++) {
      const h = Math.min(...FEET[side].slice(1).map(i => cur[i][1])) - floor;
      const m0 = contact(prev, side), m1 = contact(cur, side);
      const score = 4 * h + 2 * Math.hypot(m1[0] - m0[0], m1[1] - m0[1]);
      if (score < bestScore) { bestScore = score; best = side; }
    }
    const m0 = contact(prev, best), m1 = contact(cur, best);
    root.push([root[f - 1][0] - (m1[0] - m0[0]), root[f - 1][1] - (m1[1] - m0[1])]);
    planted.push(best);
  }
  // 5. stand on the floor (lowest heel or toe at y = 0) and apply the travel
  const floors = P.map(fr => Math.min(...[29, 30, 31, 32].map(i => fr[i][1])));
  const J = P.map((fr, f) => fr.map(q => [q[0] + root[f][0], q[1] - floors[f], q[2] + root[f][1]]));
  // a partner (uke, from the built-in reference) is stored in the same hip-centred frame as you, so it
  // gets exactly the same steps: flip, smoothing, turn, travel and floor. It moves with you, never apart.
  let U = null;
  if (opts.partner && opts.partner.length === n && opts.partner.every(fr => fr && fr.w)) {
    const pr = opts.partner.map(fr => fr.w.map(q => [q[0], -q[1], -q[2]]));
    U = pr.map((_, f) => {
      const out = []; for (let i = 0; i < 33; i++) { let x = 0, y = 0, z = 0, c2 = 0; for (let j = f - k; j <= f + k; j++) { if (j < 0 || j >= n) continue; const q = pr[j][i]; x += q[0]; y += q[1]; z += q[2]; c2++; } out.push([x / c2, y / c2, z / c2]); }
      return out;
    });
    for (const fr of U) for (const q of fr) { const x = q[0] * c - q[2] * s, z = q[0] * s + q[2] * c; q[0] = x; q[2] = z; }
    U = U.map((fr, f) => fr.map(q => [q[0] + root[f][0], Math.max(0.005, q[1] - floors[f]), q[2] + root[f][1]]));
  }
  // body height, heel to top of head, for sizing the mannequin
  const hs = J.slice(startF, Math.min(n, startF + Math.round(fps))).map(fr => fr[0][1] - Math.min(fr[29][1], fr[30][1]));
  const nose = hs.sort((x, y) => x - y)[Math.floor(hs.length / 2)] || 1.6;
  return { fps, n, J, U, root, planted, height: nose + 0.11 };
}

// Where to look and where uke stands: the middle of the hips' path, and uke in front of your start.
export function stageMotion(m, range) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let f = range[0]; f <= range[1]; f++) { const r = m.root[f]; x0 = Math.min(x0, r[0]); x1 = Math.max(x1, r[0]); z0 = Math.min(z0, r[1]); z1 = Math.max(z1, r[1]); }
  m.cen = [(x0 + x1) / 2, 0, (z0 + z1) / 2];
  m.range = range; m._fit = null; // sim3d.js frames the camera on this part of the throw
  m.uke = [m.root[range[0]][0], m.root[range[0]][1] + 0.95]; // you face +z at the start; your back meets uke at the end
  return m;
}

/* ---------- the mannequin's parts ---------- */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const mid = (a, b) => mul(add(a, b), 0.5);
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export const COLORS = {
  gi: [0.92, 0.92, 0.89], lapel: [0.97, 0.97, 0.95], belt: [0.07, 0.07, 0.09],
  skin: [0.8, 0.61, 0.48], hair: [0.1, 0.08, 0.07]
};
// Uke (the partner in the simulation) wears a blue gi, so the two bodies never blend into one.
export const UKE_COLORS = {
  gi: [0.52, 0.72, 1], lapel: [0.42, 0.62, 0.95], belt: [0.07, 0.07, 0.09],
  skin: [0.74, 0.55, 0.43], hair: [0.12, 0.09, 0.08]
};
// Surface: [shine strength, shine tightness]. Cotton is matte, skin a little glossy.
export const MATS = { cloth: [0.04, 8], skin: [0.14, 22], belt: [0.18, 30], hair: [0.1, 12] };
// Rotation (3x3, columns x y z) whose y axis points along dir.
export function basisAlong(dir, hint = [1, 0, 0]) {
  const y = norm(dir); let x = sub(hint, mul(y, dot(hint, y)));
  if (len(x) < 1e-4) x = sub([0, 0, 1], mul(y, y[2]));
  x = norm(x); const z = cross(x, y);
  return [x, y, z];
}
// The radius of a shaped tube at t (0 at a, 1 at b): a straight taper K = [rx0, rz0, rx1, rz1] times up to two
// smooth swellings B = [amount1, place1, amount2, place2] of widths W = [w1, w2]. sim3d.js's vertex shader
// computes exactly this on the GPU; it is here too so the lapels can sit on the jacket and the tests can check it.
export function profile(K, B, W, t) {
  const g = (a, c, w) => a ? a * Math.exp(-(((t - c) / w) ** 2)) : 0;
  const k = 1 + g(B[0], B[1], W[0]) + g(B[2], B[3], W[1]);
  return [(K[0] + (K[2] - K[0]) * t) * k, (K[1] + (K[3] - K[1]) * t) * k];
}
const NOB = [0, 0.5, 0, 0.5], W0 = [0.25, 0.25];

// One frame -> a list of parts. Every part is a 'tube' (a shaped capsule from a to b: elliptical cross-section
// K, swellings B/W, and rounded ends whose height is caps = [start, end] times the end's radius) or a 'ball'
// (an ellipsoid). Capsules overlap at the joints, so elbows and knees read as one smooth limb, not balls.
// Sizes are for a 1.75 m body and scale with its height.
export function bodyParts(J, height = 1.7, C = COLORS) {
  const h = height / 1.75, parts = [];
  const tube = (a, b, K, o = {}) => parts.push({
    type: 'tube', a, b, K: K.map(x => x * h), B: o.B || NOB, W: o.W || W0, caps: o.caps || [1, 1],
    hint: o.hint, color: o.color || C.gi, mat: o.mat || MATS.cloth, limb: o.limb
  });
  const ball = (at, r, color, mat, R) => parts.push({ type: 'ball', at, r: r.map(x => x * h), color, mat, R });
  const hipM = mid(J[23], J[24]), shM = mid(J[11], J[12]);
  const leftRaw = norm(add(sub(J[23], J[24]), sub(J[11], J[12])));
  const up = norm(sub(shM, hipM)), TR = basisAlong(up, leftRaw), left = TR[0], front = TR[2];
  const hipW = len(sub(J[23], J[24])) / 2, shW = len(sub(J[11], J[12])) / 2;
  const at = (base, u, l, f) => add(add(add(base, mul(up, u * h)), mul(left, l * h)), mul(front, f * h));

  // jacket: from the skirt's hem (below the hips) to the shoulders; waist drawn in, chest filled out
  const ja = at(hipM, -0.17, 0, 0), jb = at(shM, -0.035, 0, 0), jL = len(sub(jb, ja));
  const JK = [Math.max(hipW * 1.72, 0.148 * h) / h, 0.112, Math.max(shW * 0.86, 0.14 * h) / h, 0.1];
  const JB = [-0.09, 0.36, 0.09, 0.76], JW = [0.16, 0.2];
  tube(ja, jb, JK, { B: JB, W: JW, caps: [0.05, 0.62], hint: left, limb: 'torso' });
  // across the shoulders: a soft roll joint to joint, so the shoulders slope and round off instead of making corners
  tube(J[11], J[12], [0.058, 0.082, 0.058, 0.082], { hint: up, limb: 'torso' });
  // a point on the jacket's front, u metres above the hem and l to your left, raised by lift
  const onFront = (u, l, lift) => {
    const t = Math.max(0, Math.min(1, u * h / jL)), [rx, rz] = profile(JK.map(x => x * h), JB, JW, t);
    const x = Math.max(-0.95, Math.min(0.95, l * h / rx));
    return add(add(add(ja, mul(up, t * jL)), mul(left, l * h)), mul(front, rz * Math.sqrt(1 - x * x) + lift * h));
  };
  const uSh = jL / h + 0.01, uBelt = 0.17 + 0.055;
  // the open V of the jacket shows a little skin, then the thick collar: round the back of the neck and
  // down the front, your left lapel over your right, crossing low on the chest
  ball(onFront(uSh - 0.09, 0, -0.012), [0.05, 0.085, 0.022], C.skin, MATS.skin, TR);
  // the collar stands up round the back of the neck (a flat band, edge up), then lies flat down the chest
  const back = at(shM, 0.035, 0, -0.06), nL = at(shM, 0.03, 0.062, 0.012), nR = at(shM, 0.03, -0.062, 0.012);
  const collar = (a, b) => tube(a, b, [0.009, 0.03, 0.009, 0.03], { hint: cross(sub(b, a), up), caps: [0.3, 0.3], color: C.lapel });
  const lapel = (a, b) => tube(a, b, [0.008, 0.027, 0.008, 0.027], { hint: front, caps: [0.3, 0.3], color: C.lapel });
  collar(back, nL); collar(back, nR);
  const lHi = onFront(uSh - 0.06, 0.05, 0.004), rHi = onFront(uSh - 0.06, -0.05, 0.003);
  const cross1 = onFront(uSh - 0.25, -0.01, 0.01);
  lapel(nR, rHi); lapel(rHi, onFront(uSh - 0.24, 0.02, 0.003));
  lapel(nL, lHi); lapel(lHi, cross1); lapel(cross1, onFront(uBelt + 0.035, -0.08, 0.01));
  // belt: a dark band a little outside the jacket, a knot at the front and two short tails
  const bt0 = (uBelt - 0.025) * h / jL, bt1 = (uBelt + 0.025) * h / jL;
  const r0 = profile(JK.map(x => x * h), JB, JW, bt0), r1 = profile(JK.map(x => x * h), JB, JW, bt1);
  tube(add(ja, mul(up, bt0 * jL)), add(ja, mul(up, bt1 * jL)), [r0[0] / h + 0.008, r0[1] / h + 0.008, r1[0] / h + 0.008, r1[1] / h + 0.008], { caps: [0.05, 0.05], hint: left, color: C.belt, mat: MATS.belt });
  const knot = onFront(uBelt, 0.005, 0.012);
  ball(knot, [0.032, 0.026, 0.02], C.belt, MATS.belt, TR);
  for (const s of [1, -1]) {
    const dir = norm(add(add(mul([0, -1, 0], 0.75), mul(up, -0.25)), add(mul(front, 0.18), mul(left, 0.22 * s))));
    tube(knot, add(knot, mul(dir, 0.19 * h)), [0.021, 0.007, 0.021, 0.007], { caps: [0.3, 0.3], hint: left, color: C.belt, mat: MATS.belt });
  }
  // neck and head: skull, jaw, nose, ears, hair. The head turns with the line from the ears to the nose.
  const ears = mid(J[7], J[8]), headC0 = add(mul(ears, 0.75), mul(J[0], 0.25)), neckB = at(shM, 0.0, 0, -0.01);
  const headUp = norm(add(norm(sub(headC0, neckB)), mul(up, 0.4)));
  const headC = add(headC0, mul(headUp, 0.015 * h));
  const HR = basisAlong(headUp, norm(sub(J[7], J[8])));
  const hp = (u, l, f) => add(add(add(headC, mul(HR[1], u * h)), mul(HR[0], l * h)), mul(HR[2], f * h));
  tube(neckB, hp(-0.07, 0, -0.012), [0.05, 0.048, 0.043, 0.043], { color: C.skin, mat: MATS.skin, hint: left });
  ball(hp(0, 0, -0.008), [0.077, 0.098, 0.09], C.skin, MATS.skin, HR);
  ball(hp(-0.045, 0, 0.02), [0.06, 0.058, 0.07], C.skin, MATS.skin, HR);
  ball(hp(-0.005, 0, 0.086), [0.011, 0.019, 0.014], C.skin, MATS.skin, HR);
  for (const s of [1, -1]) ball(hp(-0.005, 0.077 * s, -0.008), [0.012, 0.026, 0.018], C.skin, MATS.skin, HR);
  ball(hp(0.018, 0, -0.022), [0.082, 0.094, 0.092], C.hair, MATS.hair, HR);
  // arms: a loose sleeve that stops short of the wrist, the forearm and wrist below it, then the hand
  for (const [s, e, w, idx, pk, th] of [[11, 13, 15, 19, 17, 21], [12, 14, 16, 20, 18, 22]]) {
    const fa = sub(J[w], J[e]), limb = s === 11 ? 'armL' : 'armR'; // limb names are the person's own left and right
    tube(J[s], J[e], [0.068, 0.068, 0.057, 0.057], { B: [0.08, 0.28, 0, 0.5], limb });
    tube(J[e], add(J[e], mul(fa, 0.72)), [0.057, 0.057, 0.054, 0.054], { B: [0.05, 0.88, 0, 0.5], W: [0.12, 0.2], caps: [1, 0.22], limb });
    tube(add(J[e], mul(fa, 0.35)), J[w], [0.036, 0.036, 0.028, 0.026], { B: [0.08, 0.15, 0, 0.5], color: C.skin, mat: MATS.skin });
    let kn = mid(J[idx], J[pk]), d = sub(kn, J[w]);
    if (len(d) < 0.03 || len(d) > 0.16) d = mul(norm(fa), 0.08);
    const dn = norm(d), across = sub(J[idx], J[pk]);
    const hint = len(across) > 0.008 ? across : cross(dn, up);
    const palmEnd = add(J[w], mul(dn, 0.055 * h));
    tube(J[w], palmEnd, [0.045, 0.016, 0.05, 0.015], { hint, color: C.skin, mat: MATS.skin });
    tube(palmEnd, add(palmEnd, mul(dn, 0.03 * h)), [0.048, 0.014, 0.042, 0.012], { hint, color: C.skin, mat: MATS.skin });
    const tb = add(J[w], mul(dn, 0.025 * h)), td = sub(J[th], tb);
    const tEnd = len(td) > 0.02 && len(td) < 0.12 ? add(tb, mul(norm(td), 0.06 * h)) : add(tb, mul(norm(add(dn, mul(norm(hint), -0.6))), 0.06 * h));
    tube(tb, tEnd, [0.014, 0.014, 0.011, 0.011], { color: C.skin, mat: MATS.skin });
  }
  // legs: wide gi trousers that end above the ankle, the bare shin and ankle, then the foot heel to toe
  for (const [hip, k, a, heel, toe] of [[23, 25, 27, 29, 31], [24, 26, 28, 30, 32]]) {
    const sh = sub(J[a], J[k]), limb = hip === 23 ? 'legL' : 'legR';
    tube(J[hip], J[k], [0.088, 0.088, 0.071, 0.071], { B: [0.04, 0.3, 0, 0.5], limb });
    tube(J[k], add(J[k], mul(sh, 0.84)), [0.071, 0.071, 0.067, 0.067], { caps: [1, 0.2], limb });
    tube(add(J[k], mul(sh, 0.5)), J[a], [0.044, 0.044, 0.032, 0.032], { B: [0.12, 0.1, 0, 0.5], color: C.skin, mat: MATS.skin });
    const hb = add(J[heel], [0, 0.034 * h, 0]), tt = add(J[toe], [0, 0.02 * h, 0]);
    tube(J[a], add(hb, mul(norm(sub(tt, hb)), 0.035 * h)), [0.033, 0.033, 0.034, 0.034], { color: C.skin, mat: MATS.skin });
    tube(hb, tt, [0.034, 0.031, 0.02, 0.044], { hint: [0, 1, 0], color: C.skin, mat: MATS.skin });
  }
  return parts;
}
