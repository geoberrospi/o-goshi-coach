// Built-in O-goshi reference: a PARAMETRIC skeleton, generated in code from hand-set keyframes.
// It is not a recording of any person and contains no video. It shows the textbook shape of a
// right-handed O-goshi done solo (shadow uchikomi): still start, kuzushi, step in, turn, kake.
// Body proportions are rough averages; timings and positions are starting guesses to tune later.
// A reference made from an openly licensed clip can replace it through Import in History.
import { FORMAT, packFrame } from './coach.js';

const FPS = 30, H_M = 1.75; // nominal height of the synthetic body, metres
// Proportions as fractions of full height
const B = { hip: 0.53, sh: 0.288, hipHalf: 0.06, shHalf: 0.13, thigh: 0.246, shin: 0.246, ankle: 0.04, upper: 0.186, fore: 0.146 };

// Ground frame used to build the pose: x = your left at the start, y = up, z = behind you at the start.
// You start facing -z, toward uke. Turning to your left moves your facing from -z toward +x, then +z.
// Wrist targets are relative to that side's shoulder, in a frame that turns with you (x left, y up, z back).
const KEYS = [
  { t: 0.0, yaw: 0, drop: 0, lean: 3, hip: [0, 0], lw: [-0.02, -0.12, -0.25], rw: [0.03, -0.11, -0.25] },
  { t: 2.0, yaw: 0, drop: 0, lean: 3, hip: [0, 0], lw: [-0.02, -0.12, -0.25], rw: [0.03, -0.11, -0.25] },
  { t: 2.4, yaw: 8, drop: -0.01, lean: 0, hip: [0, -0.04], lw: [0.05, 0.05, -0.22], rw: [-0.02, -0.2, -0.24] },
  { t: 2.75, yaw: 90, drop: 0.04, lean: 6, hip: [0.0, -0.24], lw: [-0.06, 0.02, -0.13], rw: [0.06, -0.25, -0.02] },
  { t: 3.1, yaw: 180, drop: 0.08, lean: 10, hip: [-0.055, -0.36], lw: [0.02, -0.02, -0.12], rw: [0.14, -0.24, 0.12] },
  { t: 3.6, yaw: 185, drop: 0.06, lean: 35, hip: [-0.055, -0.38], lw: [0.06, -0.22, -0.18], rw: [0.14, -0.24, 0.12] },
  { t: 4.3, yaw: 185, drop: 0.06, lean: 35, hip: [-0.055, -0.38], lw: [0.06, -0.22, -0.18], rw: [0.14, -0.24, 0.12] }
];
// Feet in the ground frame [x, z]. Right foot steps in front of uke's right foot, then the left swings back.
const RF = [{ t: 0, at: [-0.06, 0] }, { t: 2.45, at: [-0.06, 0] }, { t: 2.75, at: [0.06, -0.35] }];
const LF = [{ t: 0, at: [0.06, 0] }, { t: 2.75, at: [0.06, 0] }, { t: 3.1, at: [-0.17, -0.37] }];
const END = 4.3;

const ease = t => t * t * (3 - 2 * t);
function at(keys, t, get) {
  if (t <= keys[0].t) return get(keys[0]);
  for (let i = 1; i < keys.length; i++) if (t <= keys[i].t) {
    const a = keys[i - 1], b = keys[i], u = ease((t - a.t) / (b.t - a.t)), A = get(a), B2 = get(b);
    return Array.isArray(A) ? A.map((x, k) => x + (B2[k] - x) * u) : A + (B2 - A) * u;
  }
  return get(keys[keys.length - 1]);
}
function footAt(keys, t) { // position plus a small lift while the foot is moving
  const p = at(keys, t, k => k.at);
  let lift = 0;
  for (let i = 1; i < keys.length; i++) { const a = keys[i - 1], b = keys[i]; if (t > a.t && t < b.t && (a.at[0] !== b.at[0] || a.at[1] !== b.at[1])) lift = 0.04 * Math.sin(Math.PI * (t - a.t) / (b.t - a.t)); }
  return [p[0], B.ankle + lift, p[1]];
}
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => { const l = len(a) || 1; return mul(a, 1 / l); };
// Two-bone IK: elbow or knee position from root, target, bone lengths and a pole direction.
function ik(root, target, a, b, pole) {
  const d0 = sub(target, root), dist = Math.max(Math.abs(a - b) + 1e-3, Math.min(a + b - 1e-3, len(d0))), u = norm(d0);
  const end = add(root, mul(u, dist));
  const cosA = (a * a + dist * dist - b * b) / (2 * a * dist), sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  const n = norm(sub(pole, mul(u, dot(pole, u))));
  return { mid: add(root, add(mul(u, a * cosA), mul(n, a * sinA))), end };
}

function pose(t, o) {
  const yaw = at(o.K || KEYS, t, k => k.yaw) * Math.PI / 180, drop = at(o.K || KEYS, t, k => k.drop) * (o.dropScale ?? 1), lean = at(o.K || KEYS, t, k => k.lean) * Math.PI / 180, hg = at(o.K || KEYS, t, k => k.hip);
  const left = [Math.cos(yaw), 0, Math.sin(yaw)], face = [Math.sin(yaw), 0, -Math.cos(yaw)], up = [0, 1, 0], back = mul(face, -1);
  const local = v => add(add(mul(left, v[0]), mul(up, v[1])), mul(back, v[2]));
  const hc = [hg[0], B.hip - drop, hg[1]];
  const tUp = add(mul(up, Math.cos(lean)), mul(face, Math.sin(lean)));
  const P = new Array(33);
  P[23] = add(hc, mul(left, B.hipHalf)); P[24] = add(hc, mul(left, -B.hipHalf));
  const sm = add(hc, mul(tUp, B.sh));
  P[11] = add(sm, mul(left, B.shHalf)); P[12] = add(sm, mul(left, -B.shHalf));
  // head
  const nose = add(add(sm, mul(tUp, 0.09)), mul(face, 0.05)); P[0] = nose;
  const eye = (s, k) => add(add(add(nose, mul(tUp, 0.02)), mul(left, s * k)), mul(face, -0.01));
  P[1] = eye(1, 0.015); P[2] = eye(1, 0.03); P[3] = eye(1, 0.045); P[4] = eye(-1, 0.015); P[5] = eye(-1, 0.03); P[6] = eye(-1, 0.045);
  P[7] = add(add(add(sm, mul(tUp, 0.08)), mul(left, 0.07)), mul(face, -0.02)); P[8] = add(add(add(sm, mul(tUp, 0.08)), mul(left, -0.07)), mul(face, -0.02));
  P[9] = add(add(nose, mul(tUp, -0.03)), mul(left, 0.02)); P[10] = add(add(nose, mul(tUp, -0.03)), mul(left, -0.02));
  // arms
  const arm = (s, sh, target, e, w, pinky, index, thumb) => {
    const r = ik(sh, add(sh, local(target)), B.upper, B.fore, add(mul(up, -1), add(mul(left, 0.6 * s), mul(back, 0.4))));
    P[e] = r.mid; P[w] = r.end;
    const d = norm(sub(r.end, r.mid));
    P[index] = add(r.end, mul(d, 0.08)); P[pinky] = add(add(r.end, mul(d, 0.07)), mul(left, 0.015 * s)); P[thumb] = add(add(r.end, mul(d, 0.04)), mul(left, -0.02 * s));
  };
  arm(1, P[11], at(o.K || KEYS, t, k => k.lw), 13, 15, 17, 19, 21);
  arm(-1, P[12], at(o.K || KEYS, t, k => k.rw), 14, 16, 18, 20, 22);
  // legs
  const leg = (s, hip, foot, k, a, heel, toe) => {
    const r = ik(hip, foot, B.thigh, B.shin, add(face, mul(left, 0.15 * s)));
    P[k] = r.mid; P[a] = r.end;
    P[heel] = add(add(r.end, mul(face, -0.04)), [0, -0.03, 0]); P[toe] = add(add(r.end, mul(face, 0.11)), [0, -0.04, 0]);
  };
  leg(1, P[23], footAt(o.LF || LF, t), 25, 27, 29, 31);
  leg(-1, P[24], footAt(o.RF || RF, t), 26, 28, 30, 32);
  return { P, hc };
}

// Virtual camera 45 degrees off your front-left, the angle the plan suggests filming from.
// Camera axes, in the ground frame: x right on screen, y down on screen, z away from the camera.
const XC = [Math.SQRT1_2, 0, Math.SQRT1_2], YC = [0, -1, 0], ZC = [-Math.SQRT1_2, 0, Math.SQRT1_2];
const VW = 720, VH = 1280, S = 440; // pixels per metre in the virtual frame

// opts are only for the app's own tests (a slower rep, a rep with a pause, a rep with no hip drop).
export function buildReference(opts = {}) {
  if (opts.edit) { // tests only: change copies of the keyframes to make a rep with a known mistake
    opts = { ...opts, K: KEYS.map(k => JSON.parse(JSON.stringify(k))), RF: RF.map(k => ({ ...k, at: k.at.slice() })), LF: LF.map(k => ({ ...k, at: k.at.slice() })) };
    opts.edit(opts.K, opts.RF, opts.LF);
  }
  const frames = [], scale = opts.timeScale || 1, pauseAt = opts.pauseAt ?? Infinity, pauseSec = opts.pauseSec || 0;
  const total = 2 + (END - 2) * scale + pauseSec;
  const keyTime = t => { // real time -> keyframe time
    if (t > pauseAt) t = t < pauseAt + pauseSec ? pauseAt : t - pauseSec;
    return t <= 2 ? t : 2 + (t - 2) / scale;
  };
  for (let f = 0; f <= Math.round(total * FPS); f++) {
    const { P, hc } = pose(keyTime(f / FPS), opts);
    const w = P.map(q => { const d = sub(q, hc); return [dot(d, XC) * H_M, dot(d, YC) * H_M, dot(d, ZC) * H_M]; });
    const p = P.map(q => [(VW / 2 + dot(q, XC) * H_M * S) / VW, (VH * 0.92 + dot(q, YC) * H_M * S) / VH, dot(sub(q, hc), ZC) * H_M * S / VW, 0.99]);
    frames.push(packFrame({ p, w }));
  }
  return {
    format: FORMAT, version: 1, kind: 'reference', id: 'builtin-parametric', builtin: true,
    name: 'Parametric O-goshi (built in)', fps: FPS, handed: 'right', createdAt: '2026-12-11T00:00:00Z', notes: '',
    video: { width: VW, height: VH }, frames,
    source: {
      credit: 'Generated by O-Goshi Coach from hand-set keyframes. Not a recording of a real person.',
      license: 'Same license as the app code',
      url: '',
      note: 'Shape and timing are textbook estimates, not measured. Replace it with a reference built from an openly licensed clip when you have one.'
    }
  };
}
