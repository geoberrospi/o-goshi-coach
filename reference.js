// Built-in O-goshi reference: a PARAMETRIC skeleton, generated in code from keyframes.
// It contains no video and no video frames. It shows a right-handed O-goshi: grips, pull (kuzushi),
// turn in, drop under uke, lift (kake), finish. Body proportions are rough averages.
// Source and licence (same as the `source` field at the end of this file): the key poses and timings
// were derived from the Kodokan x IJF Academy O-goshi video (YouTube yhu1mfy2vJ4), used as a visual
// reference, with the creator's permission, as a derivative animation for O-Goshi Coach. Only the
// keyframes written below are in this repository; the video and its frames are not, and must not be added.
// Another reference made from a licensed clip can replace it through Import in History.
//
// Two bodies are generated. Tori (you) is the reference that Coach and Ghost score against; it is
// stored as ordinary landmark frames, exactly like a tracked rep. Uke (the partner) is generated with
// it, frame for frame, only so the 3D simulation can show the grips, the hip loading and the fall.
// Uke is kept in a separate `partner` field that Coach, Ghost, History and export never read.
import { FORMAT, packFrame } from './coach.js';

const FPS = 30, H_M = 1.75; // nominal height of the synthetic bodies, metres
// Proportions as fractions of full height
const B = { hip: 0.53, sh: 0.288, hipHalf: 0.06, shHalf: 0.13, thigh: 0.246, shin: 0.246, ankle: 0.04, upper: 0.186, fore: 0.146 };
const DEPTH = 0.057; // half the front-to-back thickness of a trunk in a gi (about 10 cm)

// Ground frame used to build the pose: x = your left at the start, y = up, z = behind you at the start.
// You start facing -z, toward uke. Turning to your left moves your facing from -z toward +x, then +z.
// Lengths are fractions of the body's height.
//
// Tori. Hands are placed around the torso, not in straight lines, so a hand travelling from your front to
// your back goes round your side instead of through your body: lw and rw are [angle from straight ahead in
// degrees (+ to your left), height above the shoulder line, distance from the torso's centre line]; lp and
// rp say where each elbow points, in the torso's frame [left, up, back]. At the start both hands hold uke
// (lw on uke's right sleeve, rw on uke's left lapel); the keys below take over as each hand moves on.
// lw (hikite) lifts uke's sleeve forward and up in the pull, then draws it forward and down, tight to your
// chest (a hand's width off it, elbow down and in), and keeps it there to the finish. rw lets go of the lapel as you turn in, goes round uke's right side at belt level,
// and stays flat on uke's lower back through the lift. head: how far the head follows the trunk (0 = stays
// level, 1 = goes all the way with the lean); nod: chin down, degrees; look: head turned left, degrees.
// Every channel is joined by a smooth curve that keeps moving through the keys (no stop at each key),
// and the hips, shoulders, head, lean and weight each run a little ahead of or behind the others.
const KEYS = [
  { t: 0.0, yaw: 0, drop: 0, lean: 4, hip: [0, 0], lw: [24, -0.12, 0.27], rw: [-18, -0.1, 0.29], lp: [0.6, -0.8, 0.25], rp: [-0.6, -0.8, 0.25], head: 0.45, nod: 4, look: 0 },
  { t: 2.0, yaw: 0, drop: 0, lean: 4, hip: [0, 0], lw: [24, -0.12, 0.27], rw: [-18, -0.1, 0.29], lp: [0.6, -0.8, 0.25], rp: [-0.6, -0.8, 0.25], head: 0.45, nod: 4, look: 0 },
  { t: 2.3, yaw: 4, drop: -0.012, lean: -2, hip: [0, -0.03], lw: [22, 0.06, 0.3], rw: [-20, -0.08, 0.3], lp: [0.7, -0.35, 0.25], rp: [-0.6, -0.7, 0.1], head: 0.45, nod: 2, look: 0 },
  { t: 2.6, yaw: 75, drop: 0.055, lean: 8, hip: [0.01, -0.11], lw: [16, 0.02, 0.24], rw: [-70, -0.21, 0.25], lp: [0.55, -0.6, 0.2], rp: [-0.75, -0.55, 0.02], head: 0.5, nod: 6, look: 10 },
  { t: 2.85, yaw: 155, drop: 0.115, lean: 16, hip: [0.025, -0.215], lw: [8, -0.14, 0.135], rw: [-125, -0.25, 0.22], lp: [0.45, -0.78, 0.16], rp: [-0.65, -0.62, 0.26], head: 0.7, nod: 13, look: 20 },
  { t: 3.08, yaw: 182, drop: 0.148, lean: 27, hip: [0.03, -0.248], lw: [2, -0.165, 0.125], rw: [-152, -0.26, 0.2], lp: [0.38, -0.85, 0.12], rp: [-0.52, -0.68, 0.36], head: 0.95, nod: 22, look: 28 },
  { t: 3.25, yaw: 184, drop: 0.155, lean: 32, hip: [0.03, -0.255], lw: [0, -0.175, 0.12], rw: [-152, -0.26, 0.2], lp: [0.38, -0.85, 0.12], rp: [-0.52, -0.68, 0.36], head: 1, nod: 26, look: 30 },
  { t: 3.5, yaw: 194, drop: 0.06, lean: 48, hip: [0.025, -0.248], lw: [6, -0.19, 0.125], rw: [-152, -0.26, 0.2], lp: [0.42, -0.8, 0.12], rp: [-0.52, -0.68, 0.36], head: 1, nod: 26, look: 30 },
  { t: 3.75, yaw: 196, drop: 0.035, lean: 60, hip: [0.0, -0.225], lw: [20, -0.22, 0.14], rw: [-142, -0.26, 0.2], lp: [0.52, -0.7, 0.1], rp: [-0.58, -0.65, 0.3], head: 1, nod: 30, look: 25 },
  { t: 4.15, yaw: 198, drop: 0.07, lean: 52, hip: [-0.02, -0.18], lw: [42, -0.31, 0.25], rw: [-105, -0.28, 0.21], lp: [0.65, -0.65, 0.1], rp: [-0.68, -0.6, 0.12], head: 0.9, nod: 32, look: 15 },
  { t: 4.75, yaw: 198, drop: 0.055, lean: 24, hip: [-0.025, -0.17], lw: [45, -0.37, 0.3], rw: [-60, -0.3, 0.2], lp: [0.7, -0.65, 0.15], rp: [-0.7, -0.7, 0.1], head: 0.7, nod: 30, look: 10 }
];
// Feet: where the ball of each foot is on the mat [x, z]. The right foot steps across in front of you,
// between uke's feet, landing turned in; the left foot swings back beside it, also inside uke's feet, a
// little deeper, so your feet end staggered. A planted foot never slides; it may pivot on its ball.
// The right foot is lifted clearly as it steps in (lift, in fractions of height), so the step reads first.
const RF = [{ t: 0, at: [-0.06, -0.085] }, { t: 2.37, at: [-0.06, -0.085] }, { t: 2.6, at: [0.1, -0.12], lift: 0.065 }];
const LF = [{ t: 0, at: [0.06, -0.085] }, { t: 2.68, at: [0.06, -0.085] }, { t: 3.0, at: [-0.1, -0.15] }];
// Which way each foot points (degrees, like yaw). The left foot turns on its ball while you turn on it;
// the right foot lands turned in and finishes turning on its ball.
const RY = [{ t: 0, a: 0 }, { t: 2.37, a: 0 }, { t: 2.6, a: 120 }, { t: 3.1, a: 185 }, { t: 3.8, a: 200 }];
const LY = [{ t: 0, a: 0 }, { t: 2.36, a: 0 }, { t: 2.68, a: 70 }, { t: 2.72, a: 75 }, { t: 3.0, a: 175 }, { t: 3.8, a: 195 }];
const END = 4.9;
// The wrapping hand's box in your trunk's frame (fractions of height from your hip centre): a little to
// either side of your spine, from just above your hip joints to a hand's width over the belt, and round
// uke's back no further than uke's lower back.
export const WRAP = { left: [-0.02, 0.03], up: [0.03, 0.08], back: [0.13, 0.16] };
const FOOT = { ballToAnkle: 0.085, ankleH: 0.04, ballToHeel: 0.105, ballToToe: 0.025, lift: 0.05 };

// The beats of the throw, in keyframe time. The simulation names them as it plays.
export const BEATS = [
  { name: 'Grips', t: 0 }, { name: 'Pull', t: 2.0 }, { name: 'Turn in', t: 2.45 }, { name: 'Drop', t: 2.95 },
  { name: 'Lift', t: 3.3 }, { name: 'Throw', t: 3.66 }, { name: 'Finish', t: 4.3 }
];

// Uke. Before the turn uke is placed on the mat (UK: pelvis [x, y, z], forward lean in degrees, heels up);
// uke faces you and is pulled forward and up onto the toes. From the end of the turn uke rides on you (AK:
// placed in your trunk's frame [left, up, back], with uke's trunk direction U and front F in that frame),
// so uke's chest stays on your back and uke's belly on your hips however you move. After the fall uke stays
// where uke landed. Uke's feet stay planted (UF) until the lift takes them off the mat; then the legs follow
// LG [hip bend forward, leg out to the side, knee bend] for the right and left leg, in degrees.
const UK = [
  { t: 0, p: [0, 0.525, -0.4], lean: 4, heel: 0 },
  { t: 2.0, p: [0, 0.525, -0.4], lean: 4, heel: 0 },
  { t: 2.3, p: [0, 0.54, -0.385], lean: 11, heel: 0.03 },
  { t: 2.6, p: [0, 0.55, -0.37], lean: 19, heel: 0.045 },
  { t: 2.9, p: [0, 0.555, -0.36], lean: 28, heel: 0.05 },
  { t: 3.3, p: [0, 0.56, -0.355], lean: 34, heel: 0.055 }
];
const UF = { r: [0.15, -0.315], l: [-0.15, -0.315], yaw: 180 };
const deg = d => d * Math.PI / 180;
const tilt = (a, side = 0) => { a = deg(a); side = deg(side); return { U: [Math.sin(side) * Math.cos(a), Math.cos(side) * Math.cos(a), -Math.sin(a)], F: [0, -Math.sin(a), -Math.cos(a)] }; };
// AK keys: p = uke's pelvis in your trunk's frame [left, up, back]; U = up uke's spine and F = out of
// uke's chest, in the same frame. Uke tips over your back toward your left, goes head down beside your
// left hip with the legs over your back (the throw), and from there falls round to land in front of you.
const AK = [
  { t: 2.95, p: [0.01, 0.075, 0.105], ...tilt(-10) },
  { t: 3.12, p: [0.01, 0.078, 0.105], ...tilt(-12) },
  { t: 3.3, p: [0.01, 0.08, 0.105], ...tilt(-14) },
  { t: 3.52, p: [0.035, 0.145, 0.118], U: [0.35, 0.93, -0.05], F: [-0.05, 0, -1] },
  { t: 3.68, p: [0.0, 0.155, 0.132], U: [0.85, 0.5, 0], F: [0, 0, -1] },
  { t: 3.82, p: [0.06, 0.16, 0.145], U: [0.75, -0.3, -0.35], F: [-0.4, -0.2, -0.9] },
  { t: 3.96, p: [0.13, 0.13, 0.13], U: [0.35, -0.75, -0.55], F: [-0.8, 0, -0.6] }
];
// where uke lands, from where you stand at the end: pelvis in front of you [left, forward], spine
// (head end) toward your left and a little forward, on the back
const LAND = { p: [0.04, 0.24], U: [0.9, 0.4] };
const LG = [
  { t: 3.3, r: [6, 4, 8], l: [6, 4, 8] },
  { t: 3.52, r: [30, 14, 14], l: [14, 10, 24] },
  { t: 3.72, r: [70, 24, 12], l: [38, 20, 24] },
  { t: 3.92, r: [92, 26, 14], l: [58, 24, 22] },
  { t: 4.15, r: [55, 14, 18], l: [32, 14, 35] },
  { t: 4.45, r: [18, 9, 14], l: [40, 8, 85] },
  { t: 4.8, r: [10, 8, 10], l: [42, 8, 90] }
];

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
const ramp = (t, a, b) => smooth((t - a) / (b - a));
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
      const u = (t - a.t) / (b.t - a.t), w = smooth((u - 0.08) / 0.84);
      lift = (b.lift ?? FOOT.lift) * Math.sin(Math.PI * u) ** 2;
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
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => { const l = len(a) || 1; return mul(a, 1 / l); };
const mix = (a, b, k) => add(a, mul(sub(b, a), k));
const sum = (...v) => v.reduce(add, [0, 0, 0]);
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
// Orthonormal trunk frame from an up direction and a rough front direction.
const frame = (U, F) => { U = norm(U); F = norm(sub(F, mul(U, dot(F, U)))); return { U, F, L: cross(F, U) }; };
// Fade from one target to the next: plan is [[time, () => point, fade?], ...]; each takes over across its
// own fade (or `fade`) seconds.
function relay(t, plan, fade) {
  let p = plan[0][1]();
  for (let i = 1; i < plan.length; i++) {
    const fd = plan[i][2] || fade, k = ramp(t, plan[i][0] - fd / 2, plan[i][0] + fd / 2);
    if (k <= 0) break;
    p = mix(p, plan[i][1](), k);
  }
  return p;
}

// Everything about the rep that runs over time with memory (springs) is set up once per rep.
function rig(o) {
  const K = o.K || KEYS, RFk = o.RF || RF, LFk = o.LF || LF, RYk = o.RY || RY, LYk = o.LY || LY;
  const ds = o.dropScale ?? 1, t1 = END + 0.5;
  const lean = spring(t => curve(K, t, k => k.lean), 0, t1, 1.9, 0.6);
  const drop = spring(t => curve(K, t, k => k.drop) * ds, 0, t1, 2.6, 0.75);
  // weight: the hips move a little over the foot you stand on while the other one steps
  const support = t => {
    const r = footState(RFk, RYk, t), l = footState(LFk, LYk, t);
    if (r.lift > 1e-4 && !(l.lift > 1e-4)) return [(l.at[0] - r.at[0]) * 0.22, (l.at[1] - r.at[1]) * 0.22];
    if (l.lift > 1e-4 && !(r.lift > 1e-4)) return [(r.at[0] - l.at[0]) * 0.22, (r.at[1] - l.at[1]) * 0.22];
    return [0, 0];
  };
  const wx = spring(t => support(t)[0], 0, t1, 2.2, 0.8), wz = spring(t => support(t)[1], 0, t1, 2.2, 0.8);
  const R = { K, RFk, LFk, RYk, LYk, lean, drop, wx, wz };
  // where uke lands: uke's pose at the end of the fall, as it is on the mat, kept from then on
  R.landed = null; R.landed = ukeTrunk(4.5, toriTrunk(4.5, R), R);
  return R;
}

// Your trunk at time t: hips, shoulders, lean, and the frame used to place things on you.
function toriTrunk(t, R) {
  const { K } = R, up = [0, 1, 0];
  // the shoulders lead the turn a little (the pull turns them first), the hips follow: counter-rotation
  const yawH = deg(curve(K, t - 0.03, k => k.yaw)), yawS = deg(curve(K, t + 0.05, k => k.yaw));
  const lean = deg(R.lean(t)), hg = curve(K, t, k => k.hip);
  const hc = [hg[0] + R.wx(t), B.hip - R.drop(t), hg[1] + R.wz(t)];
  const leftH = leftOf(yawH), leftS = leftOf(yawS), faceS = dirOf(yawS), backS = mul(faceS, -1);
  const tUp = add(mul(up, Math.cos(lean)), mul(faceS, Math.sin(lean)));
  const Bk = cross(leftS, tUp); // straight out of your back, tilted with the lean
  return { yawH, yawS, lean, hc, leftH, leftS, faceS, backS, tUp, Bk, sm: add(hc, mul(tUp, B.sh)) };
}
const inTori = (T, v) => add(add(mul(T.leftS, v[0]), mul(T.tUp, v[1])), mul(T.Bk, v[2]));

// Uke's trunk at time t: pelvis p and frame (U up the spine, F out of the chest, L to uke's left).
function ukeTrunk(t, T, R) {
  // on the mat, before the turn
  const lean = deg(curve(UK, t, k => k.lean)), face = dirOf(deg(180)), up = [0, 1, 0];
  const w = { p: curve(UK, t, k => k.p), ...frame(add(mul(up, Math.cos(lean)), mul(face, Math.sin(lean))), add(mul(face, Math.cos(lean)), mul(up, -Math.sin(lean)))) };
  // riding on you, from the end of the turn
  const ap = curve(AK, t, k => k.p), aU = curve(AK, t, k => k.U), aF = curve(AK, t, k => k.F);
  const a = { p: add(T.hc, inTori(T, ap)), ...frame(inTori(T, aU), inTori(T, aF)) };
  const k = ramp(t, 2.8, 3.02);
  let s = { p: mix(w.p, a.p, k), ...frame(mix(w.U, a.U, k), mix(w.F, a.F, k)) };
  // on the mat again, where the fall put uke
  if (R.landed) {
    // the fall: from beside your left hip, round in front of you, onto the mat. The pelvis follows a curve
    // that stays out to your left, so uke never passes through you.
    const g = ramp(t, 3.84, 4.44), L = R.landed;
    const c = sum(T.hc, mul(T.leftS, 0.32), mul(T.faceS, 0.1), [0, 0.06, 0]);
    const bez = add(add(mul(s.p, (1 - g) ** 2), mul(c, 2 * g * (1 - g))), mul(L.p, g * g));
    s = { p: bez, ...frame(mix(s.U, L.U, g), mix(s.F, L.F, g)) };
  } else if (t >= 4.45) {
    // the landed pose itself: uke on the back in front of you, the pelvis a trunk's thickness above the mat
    const at = add(T.hc, add(mul(T.leftS, LAND.p[0]), mul(T.faceS, LAND.p[1])));
    s = { p: [at[0], DEPTH + 0.008, at[2]], ...frame(add(mul(T.leftS, LAND.U[0]), mul(T.faceS, LAND.U[1])), [0, 1, 0]) };
  }
  return s;
}

// The 33 landmarks of a head on a neck: nose, eyes, ears, mouth.
function headPoints(P, neckTop, hUp, hFace, hLeft) {
  const hF = norm(sub(hFace, mul(hUp, dot(hFace, hUp))));
  const hcen = add(neckTop, mul(hUp, 0.075));
  const nose = add(add(hcen, mul(hUp, -0.005)), mul(hF, 0.055)); P[0] = nose;
  const eye = (s, k) => add(add(add(nose, mul(hUp, 0.02)), mul(hLeft, s * k)), mul(hF, -0.01));
  P[1] = eye(1, 0.015); P[2] = eye(1, 0.03); P[3] = eye(1, 0.045); P[4] = eye(-1, 0.015); P[5] = eye(-1, 0.03); P[6] = eye(-1, 0.045);
  P[7] = add(add(hcen, mul(hLeft, 0.07)), mul(hF, -0.02)); P[8] = add(add(hcen, mul(hLeft, -0.07)), mul(hF, -0.02));
  P[9] = add(add(nose, mul(hUp, -0.03)), mul(hLeft, 0.02)); P[10] = add(add(nose, mul(hUp, -0.03)), mul(hLeft, -0.02));
}
// An arm from shoulder to a wrist target, with the hand's index, pinky and thumb points.
function armPoints(P, sh, target, pole, e, w, pinky, index, thumb) {
  const r = ik(sh, target, B.upper, B.fore, pole);
  P[e] = r.mid; P[w] = r.end;
  const d = norm(sub(r.end, r.mid)), side = norm(sub(pole, mul(d, dot(pole, d))));
  P[index] = add(r.end, mul(d, 0.08)); P[pinky] = add(add(r.end, mul(d, 0.07)), mul(side, 0.015)); P[thumb] = add(add(r.end, mul(d, 0.04)), mul(side, -0.02));
  return r;
}
// A leg standing on a foot: ball on the mat, heel raised by heelLift, knee pointed by kneeDir.
function standingLeg(hip, ball, yaw, heelLift, kneeDir) {
  const dir = dirOf(yaw), p = Math.asin(Math.min(0.9, heelLift / FOOT.ballToHeel)), c = Math.cos(p), sn = Math.sin(p), up = [0, 1, 0];
  const pt = (back, hgt) => add(ball, add(mul(dir, -(back * c - hgt * sn)), mul(up, back * sn + hgt * c)));
  const ankle = pt(FOOT.ballToAnkle, FOOT.ankleH);
  const r = ik(hip, ankle, B.thigh, B.shin, kneeDir);
  return { knee: r.mid, ankle: r.end, heel: pt(FOOT.ballToHeel, 0.01), toe: add(ball, mul(dir, FOOT.ballToToe)) };
}

function pose(t, R) {
  const { K } = R, up = [0, 1, 0];
  const T = toriTrunk(t, R), { hc, leftH, leftS, faceS, tUp, sm } = T;
  const local = v => add(add(mul(leftS, v[0]), mul(tUp, v[1])), mul(T.backS, v[2]));
  const P = new Array(33), Q = new Array(33);
  P[23] = add(hc, mul(leftH, B.hipHalf)); P[24] = add(hc, mul(leftH, -B.hipHalf));
  P[11] = add(sm, mul(leftS, B.shHalf)); P[12] = add(sm, mul(leftS, -B.shHalf));
  // head: steadier than the trunk until you drop, then low with the trunk, chin down, looking a little left
  // and down past uke's side
  const hk = curve(K, t, k => k.head), yawHd = T.yawS + Math.max(-0.6, Math.min(0.6, deg(curve(K, t + 0.12, k => k.yaw)) - T.yawS)) + deg(curve(K, t, k => k.look));
  const hFace0 = dirOf(yawHd), hLeft = leftOf(yawHd), nod = deg(curve(K, t, k => k.nod));
  const hUp0 = norm(add(mul(up, 1 - hk), mul(tUp, hk)));
  const hFace = norm(add(mul(hFace0, Math.cos(nod)), mul(hUp0, -Math.sin(nod)))), hUp = norm(add(mul(hUp0, Math.cos(nod)), mul(hFace0, Math.sin(nod))));
  headPoints(P, add(sm, mul(tUp, 0.03)), hUp, hFace, hLeft);

  // uke's trunk, hips, shoulders and head
  const U = ukeTrunk(t, T, R), us = add(U.p, mul(U.U, B.sh));
  Q[23] = add(U.p, mul(U.L, B.hipHalf)); Q[24] = add(U.p, mul(U.L, -B.hipHalf));
  Q[11] = add(us, mul(U.L, B.shHalf)); Q[12] = add(us, mul(U.L, -B.shHalf));
  const uFlat = ramp(t, 4.2, 4.5); // after the fall uke's head lifts off the mat a little (ukemi: chin tucked)
  const uhUp = norm(add(U.U, mul(U.F, 0.25 + 0.35 * uFlat))), uhFace = norm(sub(U.F, mul(U.U, 0.2)));
  headPoints(Q, add(us, mul(U.U, 0.03)), uhUp, uhFace, U.L);

  // points on uke that your hands hold
  const ukeLapel = sum(us, mul(U.L, 0.06), mul(U.F, DEPTH + 0.01), mul(U.U, -0.07)); // uke's left lapel
  const ukeBack = sum(U.p, mul(U.U, 0.025), mul(U.F, -(DEPTH + 0.006)), mul(U.L, -0.035)); // wrist on uke's lower back so palm+fingers lie flat across belt to far hip
  // uke's right hand first holds your left lapel; your left hand holds uke's right sleeve near the elbow
  const toriLapel = sum(sm, mul(leftS, 0.065), mul(faceS, DEPTH + 0.01), mul(tUp, -0.07));
  const uRpole = sum(mul(U.L, -0.6), mul(up, -0.8), mul(U.F, -0.1));
  const startArm = ik(Q[12], toriLapel, B.upper, B.fore, uRpole);
  const sleeve = add(mix(startArm.mid, startArm.end, 0.22), mul(norm(sub(startArm.mid, Q[12])), 0.0));
  const around = v => { const a = deg(v[0]); return add(add(sm, mul(tUp, v[1])), add(mul(faceS, v[2] * Math.cos(a)), mul(leftS, v[2] * Math.sin(a)))); };
  const lwT = mix(sleeve, around(curve(K, t, k => k.lw)), ramp(t, 1.98, 2.3));
  // The wrapping (right) hand from Drop to the end of the Throw: flat on uke's lower back at belt level,
  // held in your trunk's frame (left, up the trunk, out of your back). Its height up your trunk is kept in a
  // belt band and its reach round uke's back is kept close, so uke rising onto your hip never pulls the hand
  // up: the arm stays low with the elbow down, and the lift comes from your legs and hips, not the arm.
  const wrapLow = () => {
    const d = sub(ukeBack, T.hc), q = [dot(d, leftS), dot(d, tUp), dot(d, T.Bk)];
    q[0] = Math.max(WRAP.left[0], Math.min(WRAP.left[1], q[0])); q[1] = Math.max(WRAP.up[0], Math.min(WRAP.up[1], q[1])); q[2] = Math.max(WRAP.back[0], Math.min(WRAP.back[1], q[2]));
    return sum(T.hc, mul(leftS, q[0]), mul(tUp, q[1]), mul(T.Bk, q[2]));
  };
  const rwT = relay(t, [[0, () => ukeLapel], [2.52, () => around(curve(K, t, k => k.rw))], [2.8, wrapLow, 0.32], [3.9, () => around(curve(K, t, k => k.rw)), 0.4]], 0.24);
  const lArm = armPoints(P, P[11], lwT, local(curve(K, t, k => k.lp)), 13, 15, 17, 19, 21);
  // the wrapping elbow points down at the mat (and out to your right) while the hand is on uke's back,
  // not back along your trunk, so a bent-over trunk never carries the elbow up above the shoulder
  const elbowDown = norm(sum(mul(leftS, -0.9), [0, -0.9, 0], mul(T.backS, 0.45)));
  const rPole = mix(local(curve(K, t, k => k.rp)), elbowDown, ramp(t, 2.7, 3.0) * (1 - ramp(t, 3.85, 4.1)));
  armPoints(P, P[12], rwT, rPole, 14, 16, 18, 20, 22);
  const wrapAmt = ramp(t, 2.7, 3.0) * (1 - ramp(t, 3.85, 4.1));
  if (wrapAmt > 0) { const fd = norm(sum(mul(leftS, 1), mul(T.Bk, -0.15))); P[20] = mix(P[20], add(P[16], mul(fd, 0.075)), wrapAmt); P[18] = mix(P[18], add(add(P[16], mul(fd, 0.065)), [0, -0.015, 0]), wrapAmt); P[22] = mix(P[22], add(add(P[16], mul(fd, 0.035)), [0, 0.02, 0]), wrapAmt); }

  // legs: the foot is placed from its ball; the knee points over the toes
  const leg = (s, hip, fs, k, a, heel, toe) => {
    const kneeDir = norm(add(add(mul(dirOf(fs.yaw), 0.7), mul(faceS, 0.3)), mul(leftH, 0.12 * s)));
    const g = standingLeg(add(hip, [0, 0, 0]), [fs.at[0], fs.lift, fs.at[1]], fs.yaw, fs.heel, kneeDir);
    P[k] = g.knee; P[a] = g.ankle; P[heel] = g.heel; P[toe] = g.toe;
  };
  leg(1, P[23], footState(R.LFk, R.LYk, t), 25, 27, 29, 31);
  leg(-1, P[24], footState(R.RFk, R.RYk, t), 26, 28, 30, 32);

  // uke's arms. Right: on your lapel, then held by your pulling hand (the hand grips the sleeve a little
  // above uke's wrist). Left: on your right sleeve, then over your left shoulder, loose in the fall, and
  // slapping the mat on landing (ukemi).
  const held = add(P[15], mul(norm(sub(P[15], Q[12])), 0.06));
  const uRT = mix(toriLapel, held, ramp(t, 2.0, 2.3));
  armPoints(Q, Q[12], uRT, uRpole, 14, 16, 18, 20, 22);
  const toriSleeve = mix(P[14], P[16], 0.25);
  const drape = sum(P[11], mul(faceS, 0.06), mul(tUp, 0.02));
  const loose = sum(Q[11], mul(U.L, 0.2), mul(U.U, 0.12), mul(U.F, 0.1));
  const slap = U === null ? loose : [Q[11][0] + U.L[0] * 0.3 - U.U[0] * 0.12, 0.03, Q[11][2] + U.L[2] * 0.3 - U.U[2] * 0.12];
  const ulT = relay(t, [[0, () => toriSleeve], [2.55, () => drape], [3.62, () => loose], [4.3, () => slap, 0.42]], 0.26);
  armPoints(Q, Q[11], ulT, sum(mul(U.L, 0.6), mul(U.U, -0.7), mul(U.F, -0.2)), 13, 15, 17, 19, 21);

  // uke's legs: planted on the toes until the lift, then carried by the hips over yours
  const gnd = 1 - ramp(t, 3.3, 3.48), heelU = curve(UK, t, k => k.heel);
  const air = (hip, ang, s) => {
    const fl = deg(ang[0]), ab = deg(ang[1]) * s, kn = deg(ang[2]);
    const down = mul(U.U, -1);
    let th = norm(add(mul(down, Math.cos(fl)), mul(U.F, Math.sin(fl))));
    th = norm(add(mul(th, Math.cos(ab)), mul(U.L, Math.sin(ab))));
    const knee = add(hip, mul(th, B.thigh));
    const bend = norm(sub(U.F, mul(th, dot(U.F, th)))); // the shin folds back, away from the front of the thigh
    const shin = norm(add(mul(th, Math.cos(kn)), mul(bend, -Math.sin(kn))));
    const ankle = add(knee, mul(shin, B.shin));
    const fwd = norm(sub(U.F, mul(shin, dot(U.F, shin)))), toeDir = norm(add(mul(fwd, 0.8), mul(shin, 0.6)));
    return { knee, ankle, heel: sub(ankle, mul(fwd, 0.045)), toe: add(ankle, mul(toeDir, 0.12)), pole: fwd };
  };
  const uleg = (s, hip, ball, ang, k, a, heel, toe) => {
    const A = air(hip, ang, s);
    let kneeDir = norm(add(mul(dirOf(deg(UF.yaw)), 0.8), mul(U.L, 0.15 * s)));
    const G = standingLeg(hip, [ball[0], 0, ball[1]], deg(UF.yaw), heelU, kneeDir);
    if (gnd >= 1) { Q[k] = G.knee; Q[a] = G.ankle; Q[heel] = G.heel; Q[toe] = G.toe; return; }
    if (gnd <= 0) { Q[k] = A.knee; Q[a] = A.ankle; Q[heel] = A.heel; Q[toe] = A.toe; return; }
    const r = ik(hip, mix(A.ankle, G.ankle, gnd), B.thigh, B.shin, mix(A.pole, kneeDir, gnd));
    Q[k] = r.mid; Q[a] = r.end; Q[heel] = mix(A.heel, G.heel, gnd); Q[toe] = mix(A.toe, G.toe, gnd);
  };
  const lg = s => curve(LG, t, k => k[s]);
  uleg(-1, Q[24], UF.r, lg('r'), 26, 28, 30, 32);
  uleg(1, Q[23], UF.l, lg('l'), 25, 27, 29, 31);
  // nothing goes through the mat
  for (const q of Q) if (q[1] < 0.004) q[1] = 0.004;
  return { P, Q, hc, lArm };
}

// Virtual camera 45 degrees off your front-left, the angle the plan suggests filming from.
// Camera axes, in the ground frame: x right on screen, y down on screen, z away from the camera.
const XC = [Math.SQRT1_2, 0, Math.SQRT1_2], YC = [0, -1, 0], ZC = [-Math.SQRT1_2, 0, Math.SQRT1_2];
const VW = 720, VH = 1280, S = 440; // pixels per metre in the virtual frame

// opts are only for the app's own tests (a slower rep, a rep with a pause, a rep with no hip drop).
export function buildReference(opts = {}) {
  if (opts.edit) { // tests only: change copies of the keyframes to make a rep with a known mistake
    opts = { ...opts, K: KEYS.map(k => JSON.parse(JSON.stringify(k))), RF: RF.map(k => ({ ...k, at: k.at.slice() })), LF: LF.map(k => ({ ...k, at: k.at.slice() })), RY: RY.map(k => ({ ...k })), LY: LY.map(k => ({ ...k })) };
    opts.edit(opts.K, opts.RF, opts.LF, opts.RY, opts.LY);
  }
  const frames = [], partner = [], scale = opts.timeScale || 1, pauseAt = opts.pauseAt ?? Infinity, pauseSec = opts.pauseSec || 0;
  const total = 2 + (END - 2) * scale + pauseSec;
  const keyTime = t => { // real time -> keyframe time
    if (t > pauseAt) t = t < pauseAt + pauseSec ? pauseAt : t - pauseSec;
    return t <= 2 ? t : 2 + (t - 2) / scale;
  };
  const R = rig(opts);
  // both bodies are stored like tracked landmarks, centred on YOUR hips, so they move together exactly
  const asFrame = (P, hc) => ({
    p: P.map(q => [(VW / 2 + dot(q, XC) * H_M * S) / VW, (VH * 0.92 + dot(q, YC) * H_M * S) / VH, dot(sub(q, hc), ZC) * H_M * S / VW, 0.99]),
    w: P.map(q => { const d = sub(q, hc); return [dot(d, XC) * H_M, dot(d, YC) * H_M, dot(d, ZC) * H_M]; })
  });
  for (let f = 0; f <= Math.round(total * FPS); f++) {
    const { P, Q, hc } = pose(keyTime(f / FPS), R);
    frames.push(packFrame(asFrame(P, hc)));
    partner.push(packFrame(asFrame(Q, hc)));
  }
  // the beats in frames of this rep (a slower or paused rep moves them)
  const toFrame = kt => { let t = kt <= 2 ? kt : 2 + (kt - 2) * scale; if (t > pauseAt) t += pauseSec; return Math.round(t * FPS); };
  return {
    format: FORMAT, version: 1, kind: 'reference', id: 'builtin-parametric', builtin: true,
    name: 'Parametric O-goshi (built in)', fps: FPS, handed: 'right', createdAt: '2026-12-12T00:00:00Z', notes: '',
    video: { width: VW, height: VH }, frames,
    beats: BEATS.map(b => ({ name: b.name, f: toFrame(b.t) })),
    partner: { role: 'uke', frames: partner, note: 'Generated with the reference, for the 3D simulation only. Coach and Ghost do not use it.' },
    source: {
      credit: 'Derivative two-person O-goshi motion rigged from Kodokan x IJF Academy reference (yhu1mfy2vJ4) with creator permission.',
      license: 'Creator-permitted derivative animation for O-Goshi Coach; source video/frames excluded',
      url: 'https://www.youtube.com/watch?v=yhu1mfy2vJ4',
      note: 'Two-person rig (tori + uke) retargeted to parametric 33-landmark skeleton with planted-foot constraints.'
    }
  };
}
