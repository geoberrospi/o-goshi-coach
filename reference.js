// Built-in O-goshi reference: a PARAMETRIC skeleton, generated in code from hand-set keyframes.
// It is not a recording of any person and contains no video. It shows the textbook shape of a
// right-handed O-goshi done solo (shadow uchikomi): still start, kuzushi, step in, turn, kake.
// Body proportions are rough averages; timings and positions are starting guesses to tune later.
// A reference made from an openly licensed clip can replace it through Import in History.
// Source and licence: written for this app, no video, motion capture, landmarks or other outside data
// was used or copied, so it carries no outside licence terms.
import { FORMAT, packFrame } from './coach.js';

const FPS = 30, H_M = 1.75; // nominal height of the synthetic body, metres
// Proportions as fractions of full height
const B = { hip: 0.53, sh: 0.288, hipHalf: 0.06, shHalf: 0.13, thigh: 0.246, shin: 0.246, ankle: 0.04, upper: 0.186, fore: 0.146 };

// Ground frame used to build the pose: x = your left at the start, y = up, z = behind you at the start.
// You start facing -z, toward uke. Turning to your left moves your facing from -z toward +x, then +z.
//
// Hands are placed around the torso, not in straight lines, so a hand travelling from your front to your
// back goes round your side instead of through your body: lw and rw are [angle from straight ahead in
// degrees (+ to your left), height above the shoulder line, distance from the torso's centre line].
// lw is the pulling hand on uke's right sleeve (hikite): it lifts uke forward and up in kuzushi, stays in
// front of your chest through the turn, then pulls round and down to your left hip in kake.
// rw starts on uke's left lapel, slides under uke's left arm round to uke's back at belt height during the
// entry (the O-goshi hold), and pulls uke tight in kake. lp and rp say where each elbow points, in the
// torso's frame [left, up, back]. Lengths are fractions of the body's height.
// Every channel is joined by a smooth curve that keeps moving through the keys (no stop at each key),
// and the hips, shoulders, head, lean and weight each run a little ahead of or behind the others.
const KEYS = [
  { t: 0.0, yaw: 0, drop: 0, lean: 3, hip: [0, 0], lw: [24, -0.12, 0.26], rw: [-22, -0.11, 0.27], lp: [0.6, -0.8, 0.25], rp: [-0.6, -0.8, 0.25] },
  { t: 2.0, yaw: 0, drop: 0, lean: 3, hip: [0, 0], lw: [24, -0.12, 0.26], rw: [-22, -0.11, 0.27], lp: [0.6, -0.8, 0.25], rp: [-0.6, -0.8, 0.25] },
  { t: 2.4, yaw: 8, drop: -0.012, lean: 0, hip: [0, -0.04], lw: [30, 0.05, 0.28], rw: [-30, -0.14, 0.27], lp: [0.8, -0.25, 0.3], rp: [-0.6, -0.75, 0.05] },
  { t: 2.75, yaw: 90, drop: 0.045, lean: 7, hip: [0, -0.24], lw: [33, 0.02, 0.21], rw: [-95, -0.23, 0.23], lp: [0.75, -0.45, 0.3], rp: [-0.8, -0.55, -0.05] },
  { t: 3.1, yaw: 180, drop: 0.085, lean: 12, hip: [-0.055, -0.36], lw: [42, -0.03, 0.2], rw: [-165, -0.23, 0.2], lp: [0.65, -0.6, 0.3], rp: [-0.8, -0.5, 0.2] },
  { t: 3.6, yaw: 185, drop: 0.065, lean: 35, hip: [-0.055, -0.38], lw: [40, -0.2, 0.24], rw: [-160, -0.22, 0.2], lp: [0.55, -0.75, 0.3], rp: [-0.8, -0.5, 0.25] },
  { t: 4.3, yaw: 185, drop: 0.065, lean: 35, hip: [-0.055, -0.38], lw: [40, -0.2, 0.24], rw: [-160, -0.22, 0.2], lp: [0.55, -0.75, 0.3], rp: [-0.8, -0.5, 0.25] }
];
// Feet: where the ball of each foot is on the mat [x, z]. Right foot steps in front of uke's right foot,
// then the left swings back beside it. A planted foot never slides; it may pivot on its ball.
const RF = [{ t: 0, at: [-0.06, -0.085] }, { t: 2.45, at: [-0.06, -0.085] }, { t: 2.75, at: [0.067, -0.265] }];
const LF = [{ t: 0, at: [0.06, -0.085] }, { t: 2.75, at: [0.06, -0.085] }, { t: 3.1, at: [-0.163, -0.285] }];
// Which way each foot points (degrees, like yaw). The left foot turns on its ball while you turn on it;
// the right foot lands turned in and finishes turning on its ball.
const RY = [{ t: 0, a: 0 }, { t: 2.45, a: 0 }, { t: 2.75, a: 120 }, { t: 3.2, a: 175 }];
const LY = [{ t: 0, a: 0 }, { t: 2.42, a: 0 }, { t: 2.75, a: 65 }, { t: 2.8, a: 65 }, { t: 3.1, a: 172 }];
const END = 4.3;
const FOOT = { ballToAnkle: 0.085, ankleH: 0.04, ballToHeel: 0.13, ballToToe: 0.035, lift: 0.05 };

// Smooth curve through keys (monotone cubic): velocity carries on through a key unless the motion
// turns round there, and it never overshoots, so a hand cannot swing past its target and back.
function curve(keys, t, get) {
  const n = keys.length;
  if (t <= keys[0].t) return get(keys[0]);
  if (t >= keys[n - 1].t) return get(keys[n - 1]);
  let i = 1; while (keys[i].t < t) i++;
  const a = keys[i - 1], b = keys[i], h = b.t - a.t;
  if (h <= 1e-9) return get(b);
  const A = get(a), B2 = get(b), arr = Array.isArray(A);
  const comp = (k, c) => { const v = get(keys[k]); return arr ? v[c] : v; };
  const tan = (k, c) => {
    if (k <= 0 || k >= n - 1) return 0;
    const h0 = keys[k].t - keys[k - 1].t, h1 = keys[k + 1].t - keys[k].t;
    if (h0 <= 1e-9 || h1 <= 1e-9) return 0;
    const d0 = (comp(k, c) - comp(k - 1, c)) / h0, d1 = (comp(k + 1, c) - comp(k, c)) / h1;
    if (d0 * d1 <= 0) return 0;
    return 3 * (h0 + h1) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1);
  };
  const u = (t - a.t) / h, u2 = u * u, u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
  const one = c => { const y0 = arr ? A[c] : A, y1 = arr ? B2[c] : B2; return h00 * y0 + h10 * h * tan(i - 1, c) + h01 * y1 + h11 * h * tan(i, c); };
  return arr ? A.map((_, c) => one(c)) : one(0);
}
const smooth = u => { u = Math.max(0, Math.min(1, u)); return u * u * u * (u * (6 * u - 15) + 10); };
// A spring that follows a target: gives the lean a little follow-through and makes the weight shift
// and hip drop settle like a body, not a machine. Sampled once per rep on a fine time grid.
function spring(target, t0, t1, hz, zeta, dt = 1 / 240) {
  const w = 2 * Math.PI * hz, N = Math.ceil((t1 - t0) / dt) + 1, out = new Float64Array(N);
  let x = target(t0), v = 0;
  for (let i = 0; i < N; i++) { out[i] = x; const a = w * w * (target(t0 + i * dt) - x) - 2 * zeta * w * v; v += a * dt; x += v * dt; }
  return t => { const q = Math.max(0, Math.min(N - 1, (t - t0) / dt)), i = Math.floor(q), j = Math.min(N - 1, i + 1); return out[i] + (out[j] - out[i]) * (q - i); };
}
// The foot on the mat: ball position, a lift while it moves, the heel rising as it pivots or pushes off.
function footState(keys, yawKeys, t) {
  let at = curve(keys, t, k => k.at), lift = 0, heel = 0;
  const yaw = curve(yawKeys, t, k => k.a) * Math.PI / 180;
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1], b = keys[i];
    if (a.at[0] === b.at[0] && a.at[1] === b.at[1]) continue;
    if (t > a.t && t < b.t) {
      // the foot comes off the mat before it travels and travels before it comes down, so it never drags
      const u = (t - a.t) / (b.t - a.t), w = smooth((u - 0.12) / 0.8);
      lift = FOOT.lift * Math.sin(Math.PI * u) ** 2;
      at = a.at.map((x, c) => x + (b.at[c] - x) * w);
    }
    heel = Math.max(heel, 0.03 * smooth((t - (a.t - 0.14)) / 0.14) * (t < b.t ? 1 : 0)); // push off before the step
  }
  const dy = Math.abs(curve(yawKeys, t + 0.02, k => k.a) - curve(yawKeys, t - 0.02, k => k.a)) / 0.04; // degrees per second
  if (!lift) heel = Math.max(heel, 0.025 * Math.min(1, dy / 150));
  return { at, yaw, lift, heel };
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
  let n = sub(pole, mul(u, dot(pole, u)));
  if (len(n) < 1e-6) n = [0, -1, 0];
  n = norm(n);
  return { mid: add(root, add(mul(u, a * cosA), mul(n, a * sinA))), end };
}
const dirOf = yaw => [Math.sin(yaw), 0, -Math.cos(yaw)];
const leftOf = yaw => [Math.cos(yaw), 0, Math.sin(yaw)];

// Everything about the rep that runs over time with memory (springs) is set up once per rep.
function rig(o) {
  const K = o.K || KEYS, RFk = o.RF || RF, LFk = o.LF || LF, RYk = o.RY || RY, LYk = o.LY || LY;
  const ds = o.dropScale ?? 1, t1 = END + 0.5;
  const lean = spring(t => curve(K, t, k => k.lean), 0, t1, 1.8, 0.55);
  const drop = spring(t => curve(K, t, k => k.drop) * ds, 0, t1, 2.4, 0.7);
  // weight: the hips move a little over the foot you stand on while the other one steps
  const support = t => {
    const r = footState(RFk, RYk, t), l = footState(LFk, LYk, t);
    if (r.lift > 1e-4 && !(l.lift > 1e-4)) return [(l.at[0] - r.at[0]) * 0.22, (l.at[1] - r.at[1]) * 0.22];
    if (l.lift > 1e-4 && !(r.lift > 1e-4)) return [(r.at[0] - l.at[0]) * 0.22, (r.at[1] - l.at[1]) * 0.22];
    return [0, 0];
  };
  const wx = spring(t => support(t)[0], 0, t1, 2.2, 0.8), wz = spring(t => support(t)[1], 0, t1, 2.2, 0.8);
  return { K, RFk, LFk, RYk, LYk, lean, drop, wx, wz };
}

function pose(t, R) {
  const { K } = R, D2R = Math.PI / 180, up = [0, 1, 0];
  // the shoulders lead the turn a little (the pull turns them first), the hips follow: counter-rotation
  const yawH = curve(K, t - 0.03, k => k.yaw) * D2R, yawS = curve(K, t + 0.05, k => k.yaw) * D2R;
  const lean = R.lean(t) * D2R, hg = curve(K, t, k => k.hip);
  const hc = [hg[0] + R.wx(t), B.hip - R.drop(t), hg[1] + R.wz(t)];
  const leftH = leftOf(yawH), leftS = leftOf(yawS), faceS = dirOf(yawS), backS = mul(faceS, -1);
  const tUp = add(mul(up, Math.cos(lean)), mul(faceS, Math.sin(lean)));
  const local = v => add(add(mul(leftS, v[0]), mul(tUp, v[1])), mul(backS, v[2]));
  const P = new Array(33);
  P[23] = add(hc, mul(leftH, B.hipHalf)); P[24] = add(hc, mul(leftH, -B.hipHalf));
  const sm = add(hc, mul(tUp, B.sh));
  P[11] = add(sm, mul(leftS, B.shHalf)); P[12] = add(sm, mul(leftS, -B.shHalf));
  // head: steadier than the trunk (it leans about half as much) and it looks a little ahead into the turn
  const yawHd = yawS + Math.max(-0.6, Math.min(0.6, curve(K, t + 0.12, k => k.yaw) * D2R - yawS));
  const hFace = dirOf(yawHd), hLeft = leftOf(yawHd);
  const hUp = norm(add(mul(up, 0.55), mul(tUp, 0.45)));
  const hF = norm(sub(hFace, mul(hUp, dot(hFace, hUp))));
  const neck = add(sm, mul(tUp, 0.03)), hcen = add(neck, mul(hUp, 0.075));
  const nose = add(add(hcen, mul(hUp, -0.005)), mul(hF, 0.055)); P[0] = nose;
  const eye = (s, k) => add(add(add(nose, mul(hUp, 0.02)), mul(hLeft, s * k)), mul(hF, -0.01));
  P[1] = eye(1, 0.015); P[2] = eye(1, 0.03); P[3] = eye(1, 0.045); P[4] = eye(-1, 0.015); P[5] = eye(-1, 0.03); P[6] = eye(-1, 0.045);
  P[7] = add(add(hcen, mul(hLeft, 0.07)), mul(hF, -0.02)); P[8] = add(add(hcen, mul(hLeft, -0.07)), mul(hF, -0.02));
  P[9] = add(add(nose, mul(hUp, -0.03)), mul(hLeft, 0.02)); P[10] = add(add(nose, mul(hUp, -0.03)), mul(hLeft, -0.02));
  // arms: hand target round the torso, elbow pointed by the pole
  const around = v => { const a = v[0] * D2R; return add(add(sm, mul(tUp, v[1])), add(mul(faceS, v[2] * Math.cos(a)), mul(leftS, v[2] * Math.sin(a)))); };
  const arm = (s, sh, target, pole, e, w, pinky, index, thumb) => {
    const r = ik(sh, around(target), B.upper, B.fore, local(pole));
    P[e] = r.mid; P[w] = r.end;
    const d = norm(sub(r.end, r.mid)), side = norm(sub(local(pole), mul(d, dot(local(pole), d))));
    P[index] = add(r.end, mul(d, 0.08)); P[pinky] = add(add(r.end, mul(d, 0.07)), mul(side, 0.015)); P[thumb] = add(add(r.end, mul(d, 0.04)), mul(side, -0.02));
  };
  arm(1, P[11], curve(K, t, k => k.lw), curve(K, t, k => k.lp), 13, 15, 17, 19, 21);
  arm(-1, P[12], curve(K, t, k => k.rw), curve(K, t, k => k.rp), 14, 16, 18, 20, 22);
  // legs: the foot is placed from its ball; the knee points over the toes
  const leg = (s, hip, fs, k, a, heel, toe) => {
    const dir = dirOf(fs.yaw), p = Math.asin(Math.min(0.9, fs.heel / FOOT.ballToHeel)), c = Math.cos(p), sn = Math.sin(p);
    const ball = [fs.at[0], fs.lift, fs.at[1]];
    const pt = (back, hgt) => add(ball, add(mul(dir, -(back * c - hgt * sn)), mul(up, back * sn + hgt * c)));
    const ankle = pt(FOOT.ballToAnkle, FOOT.ankleH);
    const kneeDir = norm(add(add(mul(dir, 0.7), mul(faceS, 0.3)), mul(leftH, 0.12 * s)));
    const r = ik(hip, ankle, B.thigh, B.shin, kneeDir);
    P[k] = r.mid; P[a] = r.end;
    P[heel] = pt(FOOT.ballToHeel, 0.01); P[toe] = add(ball, mul(dir, FOOT.ballToToe));
  };
  leg(1, P[23], footState(R.LFk, R.LYk, t), 25, 27, 29, 31);
  leg(-1, P[24], footState(R.RFk, R.RYk, t), 26, 28, 30, 32);
  return { P, hc };
}

// Virtual camera 45 degrees off your front-left, the angle the plan suggests filming from.
// Camera axes, in the ground frame: x right on screen, y down on screen, z away from the camera.
const XC = [Math.SQRT1_2, 0, Math.SQRT1_2], YC = [0, -1, 0], ZC = [-Math.SQRT1_2, 0, Math.SQRT1_2];
const VW = 720, VH = 1280, S = 440; // pixels per metre in the virtual frame

// opts are only for the app's own tests (a slower rep, a rep with a pause, a rep with no hip drop).
export function buildReference(opts = {}) {
  if (opts.edit) { // tests only: change copies of the keyframes to make a rep with a known mistake
    opts = { ...opts, K: KEYS.map(k => JSON.parse(JSON.stringify(k))), RF: RF.map(k => ({ ...k, at: k.at.slice() })), LF: LF.map(k => ({ ...k, at: k.at.slice() })), RY: RY.map(k => ({ ...k })), LY: LY.map(k => ({ ...k })) };
    opts.edit(opts.K, opts.RF, opts.LF);
  }
  const frames = [], scale = opts.timeScale || 1, pauseAt = opts.pauseAt ?? Infinity, pauseSec = opts.pauseSec || 0;
  const total = 2 + (END - 2) * scale + pauseSec;
  const keyTime = t => { // real time -> keyframe time
    if (t > pauseAt) t = t < pauseAt + pauseSec ? pauseAt : t - pauseSec;
    return t <= 2 ? t : 2 + (t - 2) / scale;
  };
  const R = rig(opts);
  for (let f = 0; f <= Math.round(total * FPS); f++) {
    const { P, hc } = pose(keyTime(f / FPS), R);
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
