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
  // 4. restore the hips' travel: the planted foot (lower, and moving less against the hips) stays put
  const root = [[0, 0]], planted = [0];
  for (let f = 1; f < n; f++) {
    const prev = P[f - 1], cur = P[f];
    const floor = Math.min(...[29, 30, 31, 32].map(i => cur[i][1]));
    let best = 0, bestScore = Infinity;
    for (let side = 0; side < 2; side++) {
      const h = Math.min(...FEET[side].map(i => cur[i][1])) - floor;
      const m0 = hmean(prev, FEET[side]), m1 = hmean(cur, FEET[side]);
      const score = h + 2 * Math.hypot(m1[0] - m0[0], m1[1] - m0[1]);
      if (score < bestScore) { bestScore = score; best = side; }
    }
    const m0 = hmean(prev, FEET[best]), m1 = hmean(cur, FEET[best]);
    root.push([root[f - 1][0] - (m1[0] - m0[0]), root[f - 1][1] - (m1[1] - m0[1])]);
    planted.push(best);
  }
  // 5. stand on the floor (lowest heel or toe at y = 0) and apply the travel
  const J = P.map((fr, f) => { const floor = Math.min(...[29, 30, 31, 32].map(i => fr[i][1])); return fr.map(q => [q[0] + root[f][0], q[1] - floor, q[2] + root[f][1]]); });
  // body height, heel to top of head, for sizing the mannequin
  const hs = J.slice(startF, Math.min(n, startF + Math.round(fps))).map(fr => fr[0][1] - Math.min(fr[29][1], fr[30][1]));
  const nose = hs.sort((x, y) => x - y)[Math.floor(hs.length / 2)] || 1.6;
  return { fps, n, J, root, planted, height: nose + 0.11 };
}

// Where to look and where uke stands: the middle of the hips' path, and uke in front of your start.
export function stageMotion(m, range) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let f = range[0]; f <= range[1]; f++) { const r = m.root[f]; x0 = Math.min(x0, r[0]); x1 = Math.max(x1, r[0]); z0 = Math.min(z0, r[1]); z1 = Math.max(z1, r[1]); }
  m.cen = [(x0 + x1) / 2, 0, (z0 + z1) / 2];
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

export const COLORS = { gi: [0.93, 0.93, 0.9], giShade: [0.84, 0.85, 0.83], belt: [0.08, 0.08, 0.1], skin: [0.78, 0.62, 0.5], hair: [0.12, 0.1, 0.1] };
// Rotation (3x3, columns x y z) whose y axis points along dir.
export function basisAlong(dir, hint = [1, 0, 0]) {
  const y = norm(dir); let x = sub(hint, mul(y, dot(hint, y)));
  if (len(x) < 1e-4) x = sub([0, 0, 1], mul(y, y[2]));
  x = norm(x); const z = cross(x, y);
  return [x, y, z];
}
// One frame -> a list of parts. A 'limb' is a tapered tube from a to b with radii r0 -> r1 (and its
// ends rounded by balls); a 'ball' is an ellipsoid. Sizes scale with the body's height.
export function bodyParts(J, height = 1.7) {
  const h = height / 1.75, parts = [];
  const limb = (a, b, r0, r1, color, hint) => parts.push({ type: 'limb', a, b, r0: r0 * h, r1: r1 * h, color, hint });
  const ball = (at, r, color, R) => parts.push({ type: 'ball', at, r: Array.isArray(r) ? r.map(x => x * h) : [r * h, r * h, r * h], color, R });
  const hipM = mid(J[23], J[24]), shM = mid(J[11], J[12]);
  const left = norm(add(sub(J[23], J[24]), sub(J[11], J[12])));
  const up = norm(sub(shM, hipM)), R = basisAlong(up, left);
  const hipW = len(sub(J[23], J[24])) / 2, shW = len(sub(J[11], J[12])) / 2;
  // torso (jacket): waist to shoulders, flattened front to back
  parts.push({ type: 'torso', a: add(hipM, mul(up, -0.02 * h)), b: add(shM, mul(up, -0.01 * h)), rx0: Math.max(hipW * 1.55, 0.12 * h), rx1: Math.max(shW * 0.88, 0.14 * h), rz0: 0.1 * h, rz1: 0.1 * h, R, color: COLORS.gi });
  ball(add(hipM, mul(up, 0.0)), [Math.max(hipW * 1.5, 0.12 * h) / h, 0.09, 0.1], COLORS.giShade, R); // pelvis
  // belt: a short, slightly wider band at the waist
  parts.push({ type: 'torso', a: add(hipM, mul(up, 0.04 * h)), b: add(hipM, mul(up, 0.085 * h)), rx0: Math.max(hipW * 1.62, 0.128 * h), rx1: Math.max(hipW * 1.6, 0.127 * h), rz0: 0.108 * h, rz1: 0.107 * h, R, color: COLORS.belt });
  ball(shM, [shW / h * 0.9, 0.07, 0.085], COLORS.gi, R); // shoulder yoke
  // neck and head (centred between the ears, a little behind the nose)
  const ears = mid(J[7], J[8]), head = add(mul(ears, 0.75), mul(J[0], 0.25)), headC = add(head, mul(up, 0.02 * h));
  limb(add(shM, mul(up, 0.02 * h)), add(headC, mul(up, -0.06 * h)), 0.05, 0.045, COLORS.skin);
  ball(headC, [0.085, 0.11, 0.095], COLORS.skin, R);
  // arms: sleeves to the wrist, then the hand
  for (const [s, e, w, idx, pk] of [[11, 13, 15, 19, 17], [12, 14, 16, 20, 18]]) {
    ball(J[s], 0.062, COLORS.gi);
    limb(J[s], J[e], 0.058, 0.048, COLORS.gi);
    ball(J[e], 0.048, COLORS.gi);
    limb(J[e], J[w], 0.05, 0.042, COLORS.gi);
    const hand = mid(J[idx], J[pk]);
    limb(J[w], add(J[w], mul(sub(hand, J[w]), 1.1)), 0.03, 0.026, COLORS.skin);
    ball(add(J[w], mul(sub(hand, J[w]), 1.1)), 0.03, COLORS.skin);
  }
  // legs: trousers to the ankle, then the bare foot (heel to toe)
  for (const [hp, k, a, heel, toe] of [[23, 25, 27, 29, 31], [24, 26, 28, 30, 32]]) {
    ball(J[hp], 0.08, COLORS.gi);
    limb(J[hp], J[k], 0.08, 0.06, COLORS.gi);
    ball(J[k], 0.06, COLORS.gi);
    limb(J[k], J[a], 0.062, 0.05, COLORS.gi);
    ball(J[a], 0.038, COLORS.skin);
    limb(add(J[heel], [0, 0.03 * h, 0]), add(J[toe], [0, 0.02 * h, 0]), 0.035, 0.028, COLORS.skin, up);
    ball(add(J[toe], [0, 0.02 * h, 0]), 0.028, COLORS.skin);
  }
  return parts;
}
