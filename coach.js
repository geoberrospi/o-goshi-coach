// O-Goshi Coach: analysis and scoring. Pure functions, no browser APIs, so they run in Node tests too.
//
// Frame format used everywhere in the app:
//   null                      = no pose found on that frame
//   { p, w, interp?, swap? }  = 33 MediaPipe Pose landmarks
//     p: image coords, normalized 0..1, [x, y, z, visibility]
//     w: world coords in metres, hip-centred, camera axes (x right, y down, z away), [x, y, z], or null
//     interp: true when the frame was filled in from its neighbours (an estimate, not tracked)
//     swap: true when left and right labels were swapped back by fixSwaps (a heuristic)
//
// Every threshold below is a starting guess taken from the plan ("O-Goshi Coach: Revised Plan").
// They have not been tuned against real reps yet. Distances are fractions of standing height H,
// measured heel to nose during the still calibration at the start of the clip.

export const T = {
  maxGapSec: 0.1,        // fill a run of missed frames only if it is this short (and tracked on both sides)
  calibSec: 2,           // still calibration window at the start
  calibMinSec: 1,        // shortest window accepted when the clip is short
  stillSpeed: 0.12,      // H per second; average body motion below this counts as standing still
  onsetWrist: 0.06,      // pulling hand rises this much (H) = movement has started
  onsetSpeed: 0.3,       // or hips move this fast (H/s)
  onsetTurn: 15,         // or hips turn this many degrees
  stepSpeed: 0.55,       // ankle speed in the image (H/s) that counts as a step
  hipDrop: 0.05,         // hips drop at least this far below standing (H)
  turnMin: 120,          // the turn counts as done if the hips turned at least this many degrees
  turnDoneFrac: 0.85,    // turn complete = first frame reaching 85% of the largest turn
  drawIn: 0.05,          // pulling hand moves this much closer to the chest after its high point (H)
  hipArmHeight: 0.15,    // hip arm within this distance of hip height (H)
  hipArmBehind: 0.02,    // and this far behind the line of your hips (H)
  foldLean: 45,          // trunk leaning more than this (degrees from vertical) = shoulders folded over hips
  stanceGreen: [0.2, 0.35],
  stanceRed: [0.1, 0.45],
  hesitSpeed: 0.1,       // hips slower than this (H/s)...
  hesitTurnRate: 30,     // ...and turning slower than this (deg/s)...
  hesitSec: 0.3,         // ...for longer than this = hesitation
  angleGreen: 10, angleYellow: 20,
  timeGreen: 0.2, timeYellow: 0.5,
  swapJump: 110          // a jump in facing direction bigger than this between close frames = left/right label swap
};

export const PAIRS = [[1, 4], [2, 5], [3, 6], [7, 8], [9, 10], [11, 12], [13, 14], [15, 16], [17, 18], [19, 20], [21, 22], [23, 24], [25, 26], [27, 28], [29, 30], [31, 32]];
const D2R = Math.PI / 180, R2D = 180 / Math.PI;
export const wrap = d => ((d % 360) + 540) % 360 - 180;
const lerp = (a, b, t) => a + (b - a) * t;
const median = a => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : NaN; };
const r2 = x => Math.round(x * 100) / 100;
const r1 = x => Math.round(x * 10) / 10;
const r5 = x => Math.round(x / 5) * 5;
const pct = x => Math.round(x * 100);

/* ---------- gap filling ---------- */
function lerpFrame(a, b, t) {
  return {
    p: a.p.map((q, i) => { const r = b.p[i]; return [lerp(q[0], r[0], t), lerp(q[1], r[1], t), lerp(q[2], r[2], t), Math.min(q[3], r[3])]; }),
    w: a.w && b.w ? a.w.map((q, i) => { const r = b.w[i]; return [lerp(q[0], r[0], t), lerp(q[1], r[1], t), lerp(q[2], r[2], t)]; }) : null,
    interp: true
  };
}
// Fills short runs of missed frames (null) that have a tracked frame on both sides. Longer runs stay missed.
// undefined (not tracked yet) is never filled.
export function fillGaps(frames, fps, maxGapSec = T.maxGapSec) {
  const maxGap = Math.max(1, Math.round(maxGapSec * fps)), out = frames.slice(), filled = [], missing = [];
  for (let f = 0; f < frames.length;) {
    if (frames[f] !== null) { f++; continue; }
    let g = f; while (g < frames.length && frames[g] === null) g++;
    const a = frames[f - 1], b = frames[g];
    if (a && b && !a.interp && !b.interp && g - f <= maxGap) for (let k = f; k < g; k++) { out[k] = lerpFrame(a, b, (k - f + 1) / (g - f + 1)); filled.push(k); }
    else for (let k = f; k < g; k++) missing.push(k);
    f = g;
  }
  return { frames: out, filled, missing };
}

/* ---------- left/right swaps and mirroring ---------- */
export function swapFrame(fr) {
  const p = fr.p.slice(), w = fr.w ? fr.w.slice() : null;
  for (const [a, b] of PAIRS) { [p[a], p[b]] = [p[b], p[a]]; if (w) [w[a], w[b]] = [w[b], w[a]]; }
  return { ...fr, p, w };
}
// Mirror a frame (for a left-handed throw): swap sides and flip x.
export function mirrorFrame(fr) {
  const s = swapFrame(fr);
  return { ...s, p: s.p.map(q => [1 - q[0], q[1], q[2], q[3]]), w: s.w ? s.w.map(q => [-q[0], q[1], q[2]]) : null };
}
// Facing direction from the left-minus-right vector of hips and shoulders, in the ground plane (degrees).
export function yawOf(w) {
  const vx = (w[23][0] - w[24][0]) + (w[11][0] - w[12][0]), vz = (w[23][2] - w[24][2]) + (w[11][2] - w[12][2]);
  return Math.atan2(vz, vx) * R2D;
}
// The pose model sometimes swaps left and right when your back is to the camera. That shows up as a
// sudden jump in facing direction. Frames after such a jump are swapped back and marked swap: true.
export function fixSwaps(frames, fps) {
  const run = invert => {
    const out = frames.slice(), swapped = []; let prev = null, prevF = -1e9;
    for (let f = 0; f < out.length; f++) {
      const fr = out[f]; if (!fr || !fr.w) continue;
      let y = yawOf(fr.w), sw = false;
      if (prev === null) sw = invert;
      else if (f - prevF <= Math.max(2, Math.round(0.3 * fps))) sw = Math.abs(wrap(y - prev)) > T.swapJump;
      else sw = Math.abs(wrap(y - prev)) > 150; // long gap: only an almost exact flip counts
      if (sw) { out[f] = { ...swapFrame(fr), swap: true }; swapped.push(f); y = wrap(y + 180); }
      prev = y; prevF = f;
    }
    return { frames: out, swapped };
  };
  let r = run(false);
  const valid = frames.filter(x => x && x.w).length;
  if (valid && r.swapped.length > valid / 2) r = run(true); // the very first frame was the swapped one
  return r;
}

/* ---------- geometry ---------- */
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = a => Math.hypot(a[0], a[1], a[2]);
const mid3 = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
function angle(w, a, b, c) { const u = sub(w[a], w[b]), v = sub(w[c], w[b]); const d = len(u) * len(v); return d ? Math.acos(Math.max(-1, Math.min(1, dot(u, v) / d))) * R2D : NaN; }
export function rotY(q, deg) { const c = Math.cos(deg * D2R), s = Math.sin(deg * D2R); return [q[0] * c - q[2] * s, q[1], q[0] * s + q[2] * c]; }
const pxy = (fr, i, dims) => [fr.p[i][0] * dims.w, fr.p[i][1] * dims.h];
const hipPx = (fr, dims) => { const a = pxy(fr, 23, dims), b = pxy(fr, 24, dims); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
const heelNosePx = (fr, dims) => (fr.p[29][1] + fr.p[30][1]) / 2 * dims.h - fr.p[0][1] * dims.h;
const heelNoseW = w => (w[29][1] + w[30][1]) / 2 - w[0][1];
function circMean(deg) { let x = 0, y = 0; for (const d of deg) { x += Math.cos(d * D2R); y += Math.sin(d * D2R); } return Math.atan2(y, x) * R2D; }

/* ---------- calibration: the still standing window at the start ---------- */
export function calibrate(frames, fps, dims) {
  const n = frames.length, half = Math.max(1, Math.floor(n * 0.5));
  const hs = []; for (let f = 0; f < half; f++) if (frames[f]) hs.push(heelNosePx(frames[f], dims));
  const Hprov = median(hs); if (!(Hprov > 0)) return { ok: false, reason: 'No standing pose found at the start of the clip.' };
  const KEY = [0, 15, 16, 23, 24, 27, 28];
  const motion = new Array(n).fill(NaN);
  for (let f = 1; f < n; f++) { const a = frames[f - 1], b = frames[f]; if (!a || !b) continue; let s = 0; for (const i of KEY) { const p = pxy(a, i, dims), q = pxy(b, i, dims); s += Math.hypot(q[0] - p[0], q[1] - p[1]); } motion[f] = s / KEY.length / Hprov * fps; }
  let L = Math.round(T.calibSec * fps); const minL = Math.round(T.calibMinSec * fps);
  if (L > half) L = Math.max(minL, half); if (L > n) L = n;
  let best = null;
  for (let s = 0; s + L <= Math.max(L, half + 1) && s + L <= n; s++) {
    let sum = 0, cnt = 0; for (let f = s + 1; f < s + L; f++) if (Number.isFinite(motion[f])) { sum += motion[f]; cnt++; }
    if (cnt < (L - 1) * 0.8) continue;
    const m = sum / cnt; if (!best || m < best.m - 1e-9) best = { s, m };
  }
  if (!best) return { ok: false, reason: 'Not enough tracked frames at the start to calibrate.' };
  const win = []; for (let f = best.s; f < best.s + L; f++) if (frames[f]) win.push(frames[f]);
  const H = median(win.map(fr => heelNosePx(fr, dims)));
  const hasW = win.every(fr => fr.w);
  return {
    ok: true, still: best.m <= T.stillSpeed, motion: best.m, start: best.s, end: best.s + L - 1,
    H, hipY0: median(win.map(fr => hipPx(fr, dims)[1])),
    hipX0: median(win.map(fr => hipPx(fr, dims)[0])),
    lwH0: median(win.map(fr => (fr.p[11][1] - fr.p[15][1]) * dims.h / H)),
    Hw: hasW ? median(win.map(fr => heelNoseW(fr.w))) : NaN,
    yaw0: hasW ? circMean(win.map(fr => yawOf(fr.w))) : NaN
  };
}

/* ---------- per-frame signals ---------- */
export const JOINTS = {
  lElbow: [11, 13, 15], rElbow: [12, 14, 16], lShoulder: [13, 11, 23], rShoulder: [14, 12, 24],
  lKnee: [23, 25, 27], rKnee: [24, 26, 28], lHip: [11, 23, 25], rHip: [12, 24, 26]
};
export const JOINT_NAMES = {
  lElbow: 'left elbow', rElbow: 'right elbow', lShoulder: 'left shoulder', rShoulder: 'right shoulder',
  lKnee: 'left knee', rKnee: 'right knee', lHip: 'left hip', rHip: 'right hip', lean: 'trunk lean'
};
export function signals(frames, fps, dims, cal) {
  const n = frames.length, H = cal.H, Hw = cal.Hw, sig = new Array(n).fill(null);
  let acc = 0, prevYaw = null;
  for (let f = 0; f < n; f++) {
    const fr = frames[f]; if (!fr) continue;
    const hc = hipPx(fr, dims), s = {
      f, t: f / fps, hc,
      drop: (hc[1] - cal.hipY0) / H,
      lwH: (fr.p[11][1] - fr.p[15][1]) * dims.h / H,
      noseAbove: ((fr.p[11][1] + fr.p[12][1]) / 2 - fr.p[0][1]) * dims.h / H,
      la: pxy(fr, 27, dims), ra: pxy(fr, 28, dims)
    };
    if (fr.w && Hw > 0) {
      const w = fr.w, y = yawOf(w);
      if (prevYaw !== null) acc += wrap(y - prevYaw); else acc = wrap(y - cal.yaw0);
      prevYaw = y; s.yaw = acc;
      const hm = mid3(w[23], w[24]), sm = mid3(w[11], w[12]), tr = sub(sm, hm);
      s.lean = Math.acos(Math.max(-1, Math.min(1, -tr[1] / (len(tr) || 1)))) * R2D;
      s.lwChest = len(sub(w[15], sm)) / Hw;
      // Right wrist in your current body frame: rotated so your left points along +x. In camera axes
      // (x right, y down, z away) you then face -z, so a positive z means behind your hip line.
      const body = rotY(sub(w[16], hm), -y);
      s.rwBehind = body[2] / Hw;
      s.rwHipY = Math.abs(w[16][1] - hm[1]) / Hw;
      s.stance = Math.hypot(w[27][0] - w[28][0], w[27][2] - w[28][2]) / Hw;
      for (const k in JOINTS) s[k] = angle(w, ...JOINTS[k]);
    }
    sig[f] = s;
  }
  // speeds from neighbouring tracked frames, then a short moving average
  const k = Math.max(1, Math.round(0.05 * fps));
  const raw = (key, getter) => {
    const v = new Array(n).fill(NaN);
    for (let f = 1; f < n; f++) { const a = sig[f - 1], b = sig[f]; if (a && b) v[f] = getter(a, b); }
    for (let f = 0; f < n; f++) if (sig[f]) { let s = 0, c = 0; for (let j = f - k; j <= f + k; j++) if (j >= 0 && j < n && Number.isFinite(v[j])) { s += v[j]; c++; } sig[f][key] = c ? s / c : NaN; }
  };
  raw('speed', (a, b) => Math.hypot(b.hc[0] - a.hc[0], b.hc[1] - a.hc[1]) / H * fps);
  raw('laSpd', (a, b) => Math.hypot(b.la[0] - a.la[0], b.la[1] - a.la[1]) / H * fps);
  raw('raSpd', (a, b) => Math.hypot(b.ra[0] - a.ra[0], b.ra[1] - a.ra[1]) / H * fps);
  raw('turnRate', (a, b) => (Number.isFinite(a.yaw) && Number.isFinite(b.yaw)) ? (b.yaw - a.yaw) * fps : NaN);
  raw('leanRate', (a, b) => (Number.isFinite(a.lean) && Number.isFinite(b.lean)) ? (b.lean - a.lean) * fps : NaN);
  return sig;
}

/* ---------- phases ---------- */
// Kuzushi: movement onset -> first step. Entry: first step -> hips turned 90 degrees.
// Turn: 90 degrees -> turn complete. Kake: turn complete -> motion settles (shown, not scored).
export function phases(sig, cal, fps) {
  const n = sig.length, need = Math.max(2, Math.round(0.06 * fps));
  const sustained = (from, test) => { let run = 0; for (let f = from; f < n; f++) { const s = sig[f]; if (!s) continue; if (test(s)) { if (++run >= need) return f - need + 1; } else run = 0; } return -1; };
  const onset = sustained(cal.end + 1, s => s.lwH - cal.lwH0 > T.onsetWrist || s.speed > T.onsetSpeed || Math.abs(s.yaw || 0) > T.onsetTurn);
  if (onset < 0) return { found: false, reason: 'No movement found after the still start.' };
  let maxTurn = 0, maxF = onset;
  for (let f = onset; f < n; f++) { const s = sig[f]; if (s && Number.isFinite(s.yaw) && Math.abs(s.yaw) > maxTurn) { maxTurn = Math.abs(s.yaw); maxF = f; } }
  const hasYaw = sig.some(s => s && Number.isFinite(s.yaw));
  let firstFoot = null;
  const entry = sustained(onset, s => { const l = s.laSpd > T.stepSpeed, r = s.raSpd > T.stepSpeed; if ((l || r) && !firstFoot) firstFoot = s.raSpd >= s.laSpd ? 'right' : 'left'; if (!l && !r) firstFoot = null; return l || r; });
  let turnMid = -1, turnDone = -1;
  if (hasYaw) {
    for (let f = onset; f < n; f++) { const s = sig[f]; if (s && Math.abs(s.yaw) >= Math.min(90, maxTurn * 0.5)) { turnMid = f; break; } }
    for (let f = onset; f < n; f++) { const s = sig[f]; if (s && Math.abs(s.yaw) >= maxTurn * T.turnDoneFrac) { turnDone = f; break; } }
  }
  if (turnMid < 0) turnMid = entry >= 0 ? entry : onset;
  if (turnDone < turnMid) turnDone = turnMid;
  let order = null, e = entry;
  if (e < 0) { order = 'no-step'; e = turnMid; }
  else if (e > turnMid) { order = 'turn-before-step'; e = turnMid; }
  const cap = Math.min(n - 1, turnDone + Math.round(1.5 * fps));
  const settle = (() => { let run = 0; const need2 = Math.round(0.3 * fps); for (let f = turnDone + 1; f <= cap; f++) { const s = sig[f]; if (!s) continue; if (s.speed < T.stillSpeed * 2 && Math.abs(s.turnRate || 0) < T.hesitTurnRate && Math.abs(s.leanRate || 0) < 20) { if (++run >= need2) return f - need2 + 1; } else run = 0; } return cap; })();
  return { found: true, onset, entry: e, turnMid, turnDone, kakeEnd: Math.max(turnDone, settle), maxTurn, maxTurnF: maxF, hasYaw, firstFoot, order };
}

/* ---------- DTW ---------- */
export function dtw(A, B) {
  const n = A.length, m = B.length, W = m + 1, D = new Float64Array((n + 1) * W).fill(Infinity);
  D[0] = 0;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
    const a = A[i - 1], b = B[j - 1]; let c = 0; for (let k = 0; k < a.length; k++) { const d = a[k] - b[k]; c += d * d; }
    D[i * W + j] = c + Math.min(D[(i - 1) * W + j], D[i * W + j - 1], D[(i - 1) * W + j - 1]);
  }
  const path = []; let i = n, j = m;
  while (i > 0 && j > 0) {
    path.push([i - 1, j - 1]);
    const d = D[(i - 1) * W + j - 1], u = D[(i - 1) * W + j], l = D[i * W + j - 1];
    if (d <= u && d <= l) { i--; j--; } else if (u <= l) i--; else j--;
  }
  path.reverse();
  return { path, cost: D[n * W + m] / Math.max(1, path.length) };
}
function feature(s) {
  const out = []; for (const k in JOINTS) out.push((s[k] || 0) / 90);
  out.push((s.lean || 0) / 90, Math.abs(s.yaw || 0) / 90 * 2, (s.drop || 0) * 10);
  return out;
}
// Aligns your rep to the reference. Returns map[userFrame] = reference frame.
export function align(us, uph, rs, rph, ufps, rfps) {
  const uA = Math.max(0, uph.onset - Math.round(0.4 * ufps)), uB = Math.min(us.length - 1, uph.kakeEnd + Math.round(0.4 * ufps));
  const rA = Math.max(0, rph.onset - Math.round(0.4 * rfps)), rB = Math.min(rs.length - 1, rph.kakeEnd + Math.round(0.4 * rfps));
  const ui = [], ri = [];
  for (let f = uA; f <= uB; f++) if (us[f] && Number.isFinite(us[f].lKnee)) ui.push(f);
  for (let f = rA; f <= rB; f++) if (rs[f] && Number.isFinite(rs[f].lKnee)) ri.push(f);
  const map = new Int32Array(us.length);
  if (!ui.length || !ri.length) return { map: null, cost: NaN };
  const { path, cost } = dtw(ui.map(f => feature(us[f])), ri.map(f => feature(rs[f])));
  const sum = new Map();
  for (const [a, b] of path) { const f = ui[a], e = sum.get(f) || [0, 0]; e[0] += ri[b]; e[1]++; sum.set(f, e); }
  let last = -1;
  for (let f = 0; f < us.length; f++) {
    if (sum.has(f)) { const e = sum.get(f); last = Math.round(e[0] / e[1]); map[f] = last; }
    else if (f < uA) map[f] = Math.max(0, Math.round(rA - (uA - f) * rfps / ufps));
    else if (f > uB) map[f] = Math.min(rs.length - 1, Math.round(rB + (f - uB) * rfps / ufps));
    else map[f] = last >= 0 ? last : rA;
  }
  return { map, cost, window: [uA, uB] };
}
// Real-time mapping: the reference plays at its own speed, starting when your movement starts.
export function realtimeMap(n, uph, rph, ufps, rfps, rlen) {
  const map = new Int32Array(n);
  for (let f = 0; f < n; f++) map[f] = Math.max(0, Math.min(rlen - 1, Math.round(rph.onset + (f - uph.onset) * rfps / ufps)));
  return map;
}

/* ---------- scoring ---------- */
const entry0 = ph => ph.entry;
const RANK = { green: 0, yellow: 1, red: 2 };
const worst = cs => cs.reduce((a, c) => (c && c !== 'gray' && RANK[c] > RANK[a] ? c : a), 'green');
const timeColor = r => Math.abs(r) <= T.timeGreen ? 'green' : Math.abs(r) <= T.timeYellow ? 'yellow' : 'red';
const angColor = d => d <= T.angleGreen ? 'green' : d <= T.angleYellow ? 'yellow' : 'red';
function range(sig, a, b) { const out = []; for (let f = Math.max(0, a); f <= Math.min(sig.length - 1, b); f++) if (sig[f]) out.push(sig[f]); return out; }
const tf = (f, fps) => r1(f / fps) + ' s';

function angleCompare(us, rs, map, a, b, keys) {
  let best = null;
  for (const k of keys) {
    const d = [];
    let at = -1, big = -1;
    for (let f = a; f <= b; f++) { const u = us[f], r = rs[map[f]]; if (u && r && Number.isFinite(u[k]) && Number.isFinite(r[k])) { const x = u[k] - r[k]; d.push(x); if (Math.abs(x) > big) { big = Math.abs(x); at = f; } } }
    if (d.length < 2) continue;
    const signed = median(d), abs = median(d.map(Math.abs));
    if (!best || abs > best.abs) best = { key: k, abs, signed, at };
  }
  return best;
}
// Analysis runs on a right-handed version of the rep. For a left-handed thrower the words swap back,
// so a cue names the body part you actually used.
export const sideWord = (word, left) => left ? word.replace(/\b(left|right)\b/g, m => m === 'left' ? 'right' : 'left') : word;
function angleCue(c, phaseName, left) {
  const j = sideWord(JOINT_NAMES[c.key], left), deg = Math.max(5, r5(c.abs));
  if (c.key === 'lean') return `${phaseName}: you leaned about ${deg}° ${c.signed > 0 ? 'more' : 'less'} than the reference.`;
  if (/Knee/.test(c.key)) return `${phaseName}: your ${j} was about ${deg}° ${c.signed > 0 ? 'straighter' : 'more bent'} than the reference.`;
  if (/Elbow/.test(c.key)) return `${phaseName}: your ${j} was about ${deg}° ${c.signed > 0 ? 'straighter' : 'more bent'} than the reference.`;
  if (/Hip/.test(c.key)) return `${phaseName}: your ${j} angle was about ${deg}° ${c.signed > 0 ? 'more open (more upright)' : 'more closed (more bent)'} than the reference.`;
  return `${phaseName}: your ${j} was about ${deg}° ${c.signed > 0 ? 'higher or wider' : 'lower or tighter'} than the reference.`;
}

// prep: fill, fix swaps, mirror for a left-handed throw, calibrate, signals, phases.
export function prepare(frames, fps, dims, opts = {}) {
  const sw = fixSwaps(frames, fps);
  let fr = sw.frames;
  if (opts.left) fr = fr.map(x => x ? mirrorFrame(x) : x);
  const cal = calibrate(fr, fps, dims);
  if (!cal.ok) return { ok: false, reason: cal.reason, swapped: sw.swapped, display: sw.frames };
  const sig = signals(fr, fps, dims, cal), ph = phases(sig, cal, fps);
  return { ok: true, left: !!opts.left, frames: fr, display: sw.frames, swapped: sw.swapped, cal, sig, ph, fps, dims, hasW: Number.isFinite(cal.Hw) };
}

export function score(user, ref, opts = {}) {
  const res = { ok: false, swapped: user.swapped || [], phases: [], cues: [], notes: [] };
  if (!user.ok) { res.reason = user.reason; return res; }
  if (!user.hasW) { res.reason = 'This rep has no 3D landmarks, so the coach cannot score it.'; return res; }
  const { sig: us, ph, cal, fps } = user;
  res.cal = cal; res.ph = ph;
  if (!cal.still) res.notes.push(`No fully still start was found (best window moved ${r2(cal.motion)} H/s), so height and hip level are estimates.`);
  if (!ph.found) { res.reason = ph.reason; return res; }
  const rs = ref.sig, rph = ref.ph, rfps = ref.fps;
  const al = align(us, ph, rs, rph, fps, rfps);
  res.map = al.map; res.rtMap = realtimeMap(us.length, ph, rph, fps, rfps, rs.length);
  const map = al.map;
  const left = !!user.left, pullW = left ? 'right' : 'left', hipW = left ? 'left' : 'right';
  const near = (f, back, fwd, lo, hi) => [Math.max(lo, f - Math.round(back * fps)), Math.min(hi, f + Math.round(fwd * fps))];

  const seg = { kuzushi: [ph.onset, ph.entry - 1], entry: [ph.entry, ph.turnMid - 1], turn: [ph.turnMid, ph.turnDone], kake: [ph.turnDone + 1, ph.kakeEnd] };
  const rseg = { kuzushi: [rph.onset, rph.entry - 1], entry: [rph.entry, rph.turnMid - 1], turn: [rph.turnMid, rph.turnDone], kake: [rph.turnDone + 1, rph.kakeEnd] };
  const dur = s => Math.max(0, s[1] - s[0] + 1);

  // ---- checkpoints (measured on your rep itself, before alignment) ----
  const win = range(us, ph.onset, ph.turnDone);
  const peak = win.reduce((a, s) => (!a || s.lwH > a.lwH ? s : a), null);
  const chk = {};
  // Kuzushi: pulling hand rises
  chk.pullRise = { name: 'Pulling hand rises', from: 'left wrist 15 vs left shoulder 11', value: peak ? peak.lwH : NaN };
  chk.pullRise.color = !peak ? 'gray' : peak.lwH >= 0 ? 'green' : peak.lwH >= -0.05 ? 'yellow' : 'red';
  chk.pullRise.cue = !peak ? null : peak.lwH >= 0 ? null : `Your ${pullW} hand peaked ${pct(-peak.lwH)}% of your height below shoulder level at ${tf(peak.f, fps)}. Raise it to shoulder height or above as you break balance.`;
  if (peak) Object.assign(chk.pullRise, { kind: 'pullRise', at: peak.f, seg: near(peak.f, 0.6, 0.3, ph.onset, ph.turnDone) });
  // Kuzushi: draws in
  if (peak && Number.isFinite(peak.lwChest)) {
    const after = range(us, peak.f, ph.kakeEnd).filter(s => Number.isFinite(s.lwChest));
    const close = after.reduce((a, s) => (s.lwChest < a.lwChest ? s : a), peak), minC = close.lwChest, d = peak.lwChest - minC;
    chk.pullIn = { name: 'Pulling hand draws in', from: 'left wrist 15 to shoulder midpoint (3D)', value: d, color: d >= T.drawIn ? 'green' : d >= T.drawIn / 2 ? 'yellow' : 'red' };
    chk.pullIn.cue = d >= T.drawIn ? null : `After it rose, your ${pullW} hand came only ${pct(d)}% of your height closer to your chest (aim for ${pct(T.drawIn)}% or more). Draw it in toward your chest.`;
    Object.assign(chk.pullIn, { kind: 'pullIn', at: close.f, seg: [peak.f, Math.max(close.f, Math.min(ph.kakeEnd, peak.f + Math.round(1.2 * fps)))] });
  }
  // Kuzushi: hip arm reaches around
  {
    const w2 = range(us, ph.entry, ph.kakeEnd).filter(s => Number.isFinite(s.rwBehind));
    const ok = w2.find(s => s.rwHipY <= T.hipArmHeight && s.rwBehind >= T.hipArmBehind);
    const best = w2.reduce((a, s) => (!a || s.rwBehind > a.rwBehind ? s : a), null);
    chk.hipArm = { name: 'Hip arm reaches around', from: 'right wrist 16 vs hips 23, 24 (3D)', value: best ? best.rwBehind : NaN };
    chk.hipArm.color = !best ? 'gray' : ok ? 'green' : best.rwBehind >= 0 ? 'yellow' : 'red';
    chk.hipArm.cue = !best || ok ? null : best.rwBehind < T.hipArmBehind ? `Your ${hipW} hand stayed in front of your hip line. Reach it around to hip height behind you, as if around uke’s waist.` : `Your ${hipW} hand went behind you but not at hip height. Keep it level with your belt.`;
    if (best) Object.assign(chk.hipArm, { kind: 'hipArm', at: best.f, seg: near(best.f, 0.5, 0.3, ph.entry, ph.kakeEnd) });
  }
  // Entry: hips drop
  {
    const w3 = range(us, ph.entry, ph.kakeEnd); const md = w3.reduce((m, s) => Math.max(m, s.drop), -Infinity);
    const low = w3.reduce((a, s) => (!a || s.drop > a.drop ? s : a), null);
    const v = Number.isFinite(md) ? md : NaN;
    chk.hipDrop = { name: 'Hips drop', from: 'hip midpoint 23, 24 vs standing level', value: v, color: !Number.isFinite(v) ? 'gray' : v >= T.hipDrop ? 'green' : v >= T.hipDrop / 2 ? 'yellow' : 'red' };
    chk.hipDrop.cue = !(v < T.hipDrop) ? null : `Your hips dropped ${Math.max(0, pct(v))}% of your height below standing (aim for ${pct(T.hipDrop)}% or more). Bend your knees as you step in so your hips go under uke’s.`;
    if (low) Object.assign(chk.hipDrop, { kind: 'hipDrop', at: low.f, seg: near(low.f, 0.6, 0.3, ph.entry, ph.kakeEnd) });
  }
  // Entry: step order
  chk.stepOrder = { name: 'Step order', from: 'ankles 27, 28 speed in the image', value: ph.firstFoot };
  chk.stepOrder.color = ph.order === 'no-step' ? 'gray' : ph.firstFoot === 'right' ? 'green' : 'red';
  chk.stepOrder.cue = ph.order === 'no-step' ? 'No clear foot step was found, so step order was not checked.' : ph.firstFoot === 'right' ? null : sideWord('Your left foot moved first. Step the right foot in first, then swing the left foot back.', left);
  Object.assign(chk.stepOrder, ph.order === 'no-step' ? { kind: 'noStep', at: ph.turnMid, seg: [ph.onset, ph.turnMid] } : { kind: 'stepOrder', at: ph.entry, seg: [Math.max(0, ph.entry - Math.round(0.3 * fps)), ph.turnMid] });
  // Turn: turn completes
  chk.turn = { name: 'Turn completes', from: 'facing of hips 23, 24 and shoulders 11, 12 (3D)', value: ph.maxTurn };
  chk.turn.color = !ph.hasYaw ? 'gray' : ph.maxTurn >= T.turnMin ? 'green' : ph.maxTurn >= T.turnMin * 0.75 ? 'yellow' : 'red';
  chk.turn.cue = ph.maxTurn >= T.turnMin ? null : `You turned about ${r5(ph.maxTurn)}°. Keep turning until your back faces uke (close to 180°).`;
  Object.assign(chk.turn, { kind: 'turn', at: ph.maxTurnF, seg: [ph.onset, Math.max(ph.maxTurnF, ph.turnDone)] });
  // Turn: feet set
  {
    const w4 = range(us, ph.turnDone, Math.min(us.length - 1, ph.turnDone + Math.round(0.2 * fps))).map(s => s.stance);
    const st = median(w4);
    const c = !Number.isFinite(st) ? 'gray' : (st >= T.stanceGreen[0] && st <= T.stanceGreen[1]) ? 'green' : (st < T.stanceRed[0] || st > T.stanceRed[1]) ? 'red' : 'yellow';
    chk.feet = { name: 'Feet set', from: 'ankles 27, 28 distance (3D)', value: st, color: c, kind: 'feet', at: ph.turnDone, seg: [Math.max(ph.entry, ph.turnDone - Math.round(0.4 * fps)), Math.min(us.length - 1, ph.turnDone + Math.round(0.3 * fps))] };
    chk.feet.cue = c === 'green' || c === 'gray' ? null : st < T.stanceGreen[0] ? `Your feet ended ${pct(st)}% of your height apart, which is narrow (aim for ${pct(T.stanceGreen[0])}–${pct(T.stanceGreen[1])}%, about shoulder width).` : `Your feet ended ${pct(st)}% of your height apart, which is wide (aim for ${pct(T.stanceGreen[0])}–${pct(T.stanceGreen[1])}%, about shoulder width).`;
  }
  // Turn: upright posture until the turn is done
  {
    const w5 = range(us, ph.onset, ph.turnDone);
    const nose = w5.find(s => s.noseAbove < 0), fold = w5.find(s => s.lean > T.foldLean);
    const maxLean = w5.reduce((m, s) => Math.max(m, s.lean || 0), 0);
    chk.posture = { name: 'Upright through the turn', from: 'nose 0, shoulders 11, 12, hips 23, 24', value: maxLean };
    chk.posture.color = nose || fold ? 'red' : maxLean > T.foldLean * 0.75 ? 'yellow' : 'green';
    chk.posture.cue = nose ? `Your head dropped below shoulder level at ${tf(nose.f, fps)}, before the turn finished. Keep your head up.`
      : fold ? `You leaned about ${r5(fold.lean)}° forward at ${tf(fold.f, fps)}, before the turn finished. Stay upright until your back faces uke.`
      : maxLean > T.foldLean * 0.75 ? `You leaned up to about ${r5(maxLean)}° before the turn finished; stay a little more upright.` : null;
    const leanest = w5.reduce((a, x) => (!a || (x.lean || 0) > (a.lean || 0) ? x : a), null);
    const pk = nose ? 'postureNose' : fold ? 'postureFold' : 'postureLean', pf = nose ? nose.f : fold ? fold.f : leanest ? leanest.f : ph.turnMid;
    Object.assign(chk.posture, { kind: pk, at: pf, seg: near(pf, 0.6, 0.3, ph.onset, ph.turnDone) });
  }
  // Hesitation, measured on your own rep (before alignment, which would stretch a pause away)
  let hes = null;
  {
    let run = []; const need = Math.round(T.hesitSec * fps);
    for (let f = ph.entry; f <= ph.turnDone; f++) {
      const s = us[f]; const slow = s && s.speed < T.hesitSpeed && Math.abs(s.turnRate || 0) < T.hesitTurnRate;
      if (slow) run.push(f); else { if (run.length > need && (!hes || run.length > hes.length)) hes = run; run = []; }
    }
    if (run.length > need && (!hes || run.length > hes.length)) hes = run;
  }
  res.hesitation = hes ? { at: hes[0] / fps, sec: hes.length / fps, phase: hes[0] < ph.turnMid ? 'entry' : 'turn' } : null;

  // ---- per phase: checkpoints + angles vs reference + timing vs reference ----
  const P = [
    { key: 'kuzushi', name: 'Kuzushi', checks: ['pullRise', 'pullIn', 'hipArm'], joints: ['lElbow', 'lShoulder', 'rElbow', 'rShoulder'] },
    { key: 'entry', name: 'Entry', checks: ['stepOrder', 'hipDrop'], joints: ['lKnee', 'rKnee', 'lean'] },
    { key: 'turn', name: 'Turn', checks: ['turn', 'feet', 'posture'], joints: ['lKnee', 'rKnee', 'lHip', 'rHip', 'lean'] },
    { key: 'kake', name: 'Kake', checks: [], joints: ['lean', 'lKnee', 'rKnee'], display: true }
  ];
  for (const p of P) {
    const s = seg[p.key], r = rseg[p.key], row = { key: p.key, name: p.name, display: !!p.display, from: s[0], to: s[1], checks: [], cues: [] };
    row.sec = dur(s) / fps; row.refSec = dur(r) / rfps;
    if (row.refSec > 0) { row.ratio = row.sec / row.refSec - 1; row.timeColor = timeColor(row.ratio); }
    if (map && dur(s) > 1) { const c = angleCompare(us, rs, map, s[0], s[1], p.joints); if (c) { row.angle = c; row.angleColor = angColor(c.abs); } }
    for (const k of p.checks) if (chk[k]) row.checks.push(chk[k]);
    const colors = row.checks.map(c => c.color);
    if (row.angleColor) colors.push(row.angleColor);
    if (row.timeColor) colors.push(row.timeColor);
    if (p.key === 'entry' && ph.order === 'turn-before-step') { colors.push('red'); row.cues.push({ text: 'Your hips turned before your feet stepped in. Step in first, then turn.', kind: 'turnBeforeStep', at: ph.turnMid, seg: [ph.onset, Math.max(ph.turnMid, entry0(ph))] }); }
    if (res.hesitation && res.hesitation.phase === p.key) { colors.push('red'); row.cues.push({ text: `You paused about ${r1(res.hesitation.sec)} s at ${r1(res.hesitation.at)} s. Keep the hips moving from step-in through the turn.`, kind: 'hesitation', at: hes[0], seg: [Math.max(0, hes[0] - Math.round(0.3 * fps)), Math.min(us.length - 1, hes[hes.length - 1] + Math.round(0.3 * fps))], pause: [hes[0], hes[hes.length - 1]] }); }
    row.color = p.display ? 'gray' : worst(colors);
    for (const c of row.checks) if (c.cue) row.cues.push({ text: c.cue, kind: c.kind || 'check', at: c.at ?? s[0], seg: c.seg || s });
    if (row.angle && row.angle.abs > T.angleGreen) row.cues.push({ text: angleCue(row.angle, p.name, left), kind: 'angle', joint: row.angle.key, signed: row.angle.signed, at: row.angle.at >= 0 ? row.angle.at : s[0], seg: s });
    if (row.timeColor && row.timeColor !== 'green') row.cues.push({ text: `${p.name} took ${r1(row.sec)} s; the reference takes ${r1(row.refSec)} s (${row.ratio > 0 ? 'slower' : 'faster'} by ${pct(Math.abs(row.ratio))}%).`, kind: 'timing', at: s[0], seg: s, sec: row.sec, refSec: row.refSec, refSeg: r });
    if (p.display) {
      const w6 = range(us, s[0], s[1]);
      row.info = w6.length ? `Most forward lean ${r5(w6.reduce((m, x) => Math.max(m, x.lean || 0), 0))}°, lowest hips ${pct(w6.reduce((m, x) => Math.max(m, x.drop), -1))}% of height below standing. Shown only: a solo rep has no uke's weight, so kake is not scored.` : 'Not enough frames after the turn.';
      row.cues = [];
    }
    res.phases.push(row);
  }
  res.cues = res.phases.filter(p => !p.display).flatMap(p => p.cues.map(c => ({ phase: p.key, color: p.color, ...c })));
  res.peakSpeed = us.reduce((m, s) => Math.max(m, s && Number.isFinite(s.speed) ? s.speed : 0), 0);
  res.ok = true;
  return res;
}

/* ---------- compact storage format ---------- */
// p: 33 x [x, y, z, visibility] -> 132 numbers; w: 33 x [x, y, z] -> 99 numbers. Rounded to keep reps small.
const R = (x, d) => { const m = 10 ** d; return Math.round(x * m) / m; };
export function packFrame(fr) {
  if (!fr) return null;
  const p = []; for (const q of fr.p) p.push(R(q[0], 4), R(q[1], 4), R(q[2], 3), R(q[3], 2));
  let w = null; if (fr.w) { w = []; for (const q of fr.w) w.push(R(q[0], 3), R(q[1], 3), R(q[2], 3)); }
  const o = { p, w }; if (fr.interp) o.i = 1; return o;
}
export function unpackFrame(o) {
  if (!o) return null;
  const p = []; for (let i = 0; i < 33; i++) p.push([o.p[i * 4], o.p[i * 4 + 1], o.p[i * 4 + 2], o.p[i * 4 + 3]]);
  let w = null; if (o.w) { w = []; for (let i = 0; i < 33; i++) w.push([o.w[i * 3], o.w[i * 3 + 1], o.w[i * 3 + 2]]); }
  const fr = { p, w }; if (o.i) fr.interp = true; return fr;
}
export const FORMAT = 'o-goshi-coach.skeleton';
// Checks an imported JSON object and returns a clean copy, or throws with a plain message.
export function validateSkeleton(obj) {
  if (!obj || typeof obj !== 'object') throw new Error('This file is not a skeleton file.');
  if (obj.format !== FORMAT) throw new Error('This file is not an O-Goshi Coach skeleton file.');
  if (obj.version !== 1) throw new Error('This skeleton file is from a newer version of the app.');
  const kind = obj.kind === 'reference' ? 'reference' : 'rep';
  const fps = Number(obj.fps);
  if (!(fps > 0 && fps <= 1000)) throw new Error('The file has no valid frame rate.');
  if (!Array.isArray(obj.frames) || !obj.frames.length || obj.frames.length > 30000) throw new Error('The file has no frames, or too many.');
  const num = x => typeof x === 'number' && Number.isFinite(x);
  const frames = obj.frames.map((o, i) => {
    if (o === null) return null;
    if (!o || !Array.isArray(o.p) || o.p.length !== 132 || !o.p.every(num)) throw new Error('Frame ' + (i + 1) + ' is not valid.');
    if (o.w != null && (!Array.isArray(o.w) || o.w.length !== 99 || !o.w.every(num))) throw new Error('Frame ' + (i + 1) + ' has invalid 3D landmarks.');
    const f = { p: o.p.slice(), w: o.w ? o.w.slice() : null }; if (o.i) f.i = 1; return f;
  });
  const str = (x, n) => typeof x === 'string' ? x.slice(0, n) : '';
  const vw = Number(obj.video && obj.video.width), vh = Number(obj.video && obj.video.height);
  const clean = {
    format: FORMAT, version: 1, kind, fps, frames,
    createdAt: str(obj.createdAt, 40) || new Date().toISOString(),
    notes: str(obj.notes, 2000), handed: obj.handed === 'left' ? 'left' : 'right',
    video: { width: vw > 0 && vw < 20000 ? vw : 720, height: vh > 0 && vh < 20000 ? vh : 1280 }
  };
  if (kind === 'reference') {
    const s = obj.source || {};
    clean.name = str(obj.name, 80) || 'Imported reference';
    clean.source = { credit: str(s.credit, 300), license: str(s.license, 120), url: str(s.url, 300), note: str(s.note, 500) };
    if (!clean.source.license) throw new Error('A reference file must name its license (source.license).');
  }
  return clean;
}
