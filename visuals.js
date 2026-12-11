// O-Goshi Coach: tip visuals. Pure geometry, no browser APIs, so the Node tests can check it.
//
// Each coaching tip (a cue from coach.js score()) is turned into a "visual spec": which body part to
// crop to, which frames to loop, where your skeleton and the gold reference are drawn in that crop,
// and an arrow or line that shows the correction. tipviz.js draws a spec on a canvas.
//
// Honesty rules:
// - Only landmarks are drawn. Nothing is invented: arrows point to a measured target (shoulder height,
//   the standing hip line plus the plan's hip drop, the reference's own hand or foot), never a guess.
// - A cue that depends on depth (behind the hips, stance width, turn) is drawn from above, rebuilt from
//   the 3D landmarks, and says that depth from one phone camera is approximate.
// - When the camera did not see the body part well (low landmark confidence, missing frames), or the
//   cue is not about a body part, the spec says so (view 'none' or 'time') instead of drawing a picture.
import { PAIRS, JOINTS, T, rotY, yawOf, wrap } from './coach.js';

export const EDGES = [[0,1],[1,2],[2,3],[3,7],[0,4],[4,5],[5,6],[6,8],[9,10],[11,12],[11,23],[12,24],[23,24],[11,13],[13,15],[15,17],[15,19],[15,21],[17,19],[12,14],[14,16],[16,18],[16,20],[16,22],[18,20],[23,25],[25,27],[27,29],[27,31],[29,31],[24,26],[26,28],[28,30],[28,32],[30,32]];
const SWAP = Array.from({ length: 33 }, (_, i) => i);
for (const [a, b] of PAIRS) { SWAP[a] = b; SWAP[b] = a; }
// Joint numbers in the coach are for a right-handed throw. For a left-handed thrower the picture uses
// the other side's joint, so the crop shows the hand or foot you actually used.
export const sideIdx = (i, left) => left ? SWAP[i] : i;

export const VIEW_NOTE = {
  camera: 'Seen from your camera. You in red and blue, the reference in gold.',
  top: 'Seen from above, rebuilt from the 3D landmarks. Depth from one phone camera is approximate.',
  time: 'Timing is not one body part, so this shows time instead of a picture.'
};
export const ASPECT = 1.6;        // width / height of every tip window
const MIN_CROP_H = 0.34;          // a crop is at least this tall (fraction of your standing height)
const PAD = 0.18;                 // padding around the body part
const MIN_VIS = 0.5;              // landmark confidence needed on the body part at the key moment
const MIN_COVER = 0.6;            // share of the looped frames that must have a pose

/* ---------- small helpers ---------- */
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const clampI = (x, a, b) => Math.max(a, Math.min(b, x));
function nearestIn(frames, f, a, b, reach = 4) {
  for (let k = 0; k <= reach; k++) for (const j of [f - k, f + k]) if (j >= a && j <= b && frames[j]) return j;
  return -1;
}
// Points are [x, y] in the video's pixel space.
const px = (fr, i, D) => [fr.p[i][0] * D.w, fr.p[i][1] * D.h];
const vis = (fr, i) => fr.p[i][3] ?? 1;

/* ---------- crop selection ---------- */
// Smallest box with the given aspect that holds every point, padded, at least minH tall.
export function cropBox(points, { aspect = ASPECT, pad = PAD, minH = 0 } = {}) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of points) if (p && Number.isFinite(p[0]) && Number.isFinite(p[1])) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  if (!Number.isFinite(x0)) return null;
  let w = x1 - x0, h = y1 - y0;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  w *= 1 + 2 * pad; h *= 1 + 2 * pad;
  h = Math.max(h, minH, w / aspect, 1e-6); w = h * aspect;
  return { x: cx - w / 2, y: cy - h / 2, w, h };
}

/* ---------- which body part, which view, which arrow ---------- */
// Joints are listed for a right-handed throw (15 = pulling hand, 16 = hip arm); sideIdx maps them.
const R = {
  pullArm: { joints: [11, 12, 13, 15, 17, 19, 21], focus: [15], anchor: [11] },
  hipArm: { joints: [11, 12, 14, 16, 23, 24], focus: [16], anchor: [12] },
  hips: { joints: [23, 24, 25, 26, 27, 28], focus: [23, 24], anchor: [27, 28] },
  turn: { joints: [11, 12, 23, 24], focus: [23, 24], anchor: [23, 24] },
  feet: { joints: [23, 24, 25, 26, 27, 28, 29, 30, 31, 32], focus: [27, 28], anchor: [23, 24] },
  posture: { joints: [0, 7, 8, 11, 12, 23, 24], focus: [0, 11, 12], anchor: [23, 24] },
  body: { joints: [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28], focus: [23, 24], anchor: [23, 24] }
};
const JOINT_REGION = {
  lElbow: { joints: [11, 13, 15, 12], focus: [13], anchor: [11] }, rElbow: { joints: [12, 14, 16, 11], focus: [14], anchor: [12] },
  lShoulder: { joints: [13, 11, 23, 12, 15], focus: [11], anchor: [11] }, rShoulder: { joints: [14, 12, 24, 11, 16], focus: [12], anchor: [12] },
  lKnee: { joints: [23, 25, 27, 24], focus: [25], anchor: [23] }, rKnee: { joints: [24, 26, 28, 23], focus: [26], anchor: [24] },
  lHip: { joints: [11, 23, 25, 24, 12], focus: [23], anchor: [23] }, rHip: { joints: [12, 24, 26, 23, 11], focus: [24], anchor: [24] }
};
// What each cue kind turns into. Exported so the tests can check that every kind the coach makes has a plan.
export const KIND_PLAN = {
  pullRise: { view: 'camera', region: 'pullArm', label: 'Hand up to shoulder height' },
  pullIn: { view: 'camera', region: 'pullArm', label: 'Draw it in to your chest', extra: 'The distance to your chest is measured in 3D; the camera shows it flattened.' },
  hipArm: { view: 'top', region: 'hipArm', label: 'Around behind your hips' },
  hipArmHeight: { view: 'camera', region: 'hipArm', label: 'Down to belt height' },
  hipDrop: { view: 'camera', region: 'hips', label: 'Hips lower' },
  stepOrder: { view: 'camera', region: 'feet', label: 'Step this foot first', extra: 'The gold foot is where the reference foot sits relative to its hips.' },
  turnBeforeStep: { view: 'camera', region: 'feet', label: 'Step first, then turn', extra: 'The gold foot is where the reference foot sits relative to its hips.' },
  noStep: { view: 'none', why: 'No step was found in this rep, so there is no foot movement to show.' },
  turn: { view: 'top', region: 'turn', label: '' },
  feet: { view: 'top', region: 'feet', label: '' },
  postureNose: { view: 'camera', region: 'posture', label: 'Head up' },
  postureFold: { view: 'camera', region: 'posture', label: 'Stay upright', extra: 'Lean is measured in 3D; from this camera angle the picture can show less lean than the number.' },
  postureLean: { view: 'camera', region: 'posture', label: 'Stay upright', extra: 'Lean is measured in 3D; from this camera angle the picture can show less lean than the number.' },
  angle: { view: 'camera', region: 'joint', label: '', extra: 'Angles are measured in 3D; the picture is the flat camera view of them.' },
  hesitation: { view: 'camera', region: 'body', label: '', extra: 'A pause is about timing, so there is no direction arrow. The counter shows how long your hips stopped.' },
  timing: { view: 'time' },
  check: { view: 'none', why: 'This tip has no picture yet.' }
};

function windowFor(cue, n, fps) {
  let [a, b] = cue.seg || [cue.at, cue.at];
  a = clampI(Math.round(a), 0, n - 1); b = clampI(Math.round(b), a, n - 1);
  const at = clampI(Math.round(cue.at ?? a), 0, n - 1);
  const minLen = Math.round(0.6 * fps), maxLen = Math.round(2.4 * fps);
  if (b - a + 1 < minLen) { a = clampI(at - Math.round(minLen / 2), 0, n - 1); b = clampI(a + minLen - 1, a, n - 1); }
  if (b - a + 1 > maxLen) { a = clampI(at - Math.round(maxLen * 0.65), 0, n - 1); b = clampI(a + maxLen - 1, a, n - 1); }
  if (at < a) a = at; if (at > b) b = at;
  return [a, b, at];
}

// ctx: { user (prepare() result), res (score() result), refDisp, yawU0, yawR0, HwR }
export function cueVisual(cue, ctx) {
  const user = ctx.user, left = !!user.left, D = user.dims, cal = user.cal, fps = user.fps;
  const frames = user.display, n = frames.length;
  let kind = cue.kind || 'check';
  if (kind === 'angle' && cue.joint === 'lean') kind = 'postureLean';
  if (kind === 'hipArm') { const s = user.sig[cue.at]; if (s && s.rwBehind >= T.hipArmBehind) kind = 'hipArmHeight'; }
  const plan = KIND_PLAN[kind] || KIND_PLAN.check;
  // jump: the frame the main replay jumps to when the tip is tapped (where the mistake starts)
  const base = { kind, cueKind: cue.kind, phase: cue.phase, text: cue.text, view: plan.view, key: cue.at, jump: cue.at, note: '', why: '' };
  if (plan.view === 'none') return { ...base, why: plan.why };
  const [a, b, at] = windowFor(cue, n, fps);
  Object.assign(base, { window: [a, b], key: at });
  if (plan.view === 'time') return timeVisual(cue, base, ctx);

  // body part, mapped to the side you actually used
  const reg = plan.region === 'joint' ? JOINT_REGION[cue.joint] : R[plan.region];
  if (!reg) return { ...base, view: 'none', why: 'This tip has no picture yet.' };
  const J = reg.joints.map(i => sideIdx(i, left)), F = reg.focus.map(i => sideIdx(i, left)), A = reg.anchor.map(i => sideIdx(i, left));
  base.joints = J; base.focus = F;

  // can this be shown honestly?
  let have = 0; for (let f = a; f <= b; f++) if (frames[f]) have++;
  const kf = nearestIn(frames, at, a, b);
  if (kf < 0 || have < (b - a + 1) * MIN_COVER) return { ...base, view: 'none', why: 'Too many frames around this moment have no pose, so a picture here would be a guess.' };
  base.key = kf;
  const low = F.filter(i => vis(frames[kf], i) < MIN_VIS);
  if (low.length) return { ...base, view: 'none', why: 'The camera did not see this body part clearly at that moment (low landmark confidence), so a picture here would be a guess.' };
  if (plan.view === 'top' && !(frames[kf].w && cal.Hw > 0)) return { ...base, view: 'none', why: 'This rep has no 3D landmarks at that moment, so it cannot be drawn from above.' };

  base.note = VIEW_NOTE[plan.view] + (plan.extra ? ' ' + plan.extra : '');
  const g = ghostSetup(ctx);
  if (!g) base.note += ' The reference is not available, so only your skeleton is shown.';
  return plan.view === 'top' ? topVisual(kind, plan, cue, base, ctx, g, J, F, left) : cameraVisual(kind, plan, cue, base, ctx, g, J, F, A, left);
}

function ghostSetup(ctx) {
  const r = ctx.res, map = r && r.map;
  if (!map || !ctx.refDisp || !Number.isFinite(ctx.yawU0) || !Number.isFinite(ctx.yawR0) || !(ctx.HwR > 0)) return null;
  return { map, refDisp: ctx.refDisp, yawU0: ctx.yawU0, yawR0: ctx.yawR0, HwR: ctx.HwR };
}
const refAt = (g, f) => { if (!g) return null; const rf = g.refDisp[g.map[clampI(f, 0, g.map.length - 1)]]; return rf && rf.w ? rf : null; };

/* ---------- camera view ---------- */
function cameraVisual(kind, plan, cue, spec, ctx, g, J, F, A, left) {
  const user = ctx.user, D = user.dims, cal = user.cal, H = cal.H, frames = user.display, [a, b] = spec.window;
  const k = g ? H / g.HwR : 0;
  const out = []; let last = null;
  for (let f = a; f <= b; f++) {
    const fr = frames[f] || last; if (frames[f]) last = frames[f];
    if (!fr) { out.push({ f, user: null, ghost: null }); continue; }
    const u = fr.p.map((q, i) => [q[0] * D.w, q[1] * D.h, q[3] ?? 1]);
    let gh = null; const rf = refAt(g, f);
    if (rf) {
      const rel = rf.w.map(q => { const r2 = rotY(rotY(q, -g.yawR0), g.yawU0); return [r2[0] * k, r2[1] * k]; });
      const au = avg(A.map(i => u[i])), ag = avg(A.map(i => rel[i]));
      gh = rel.map(q => [au[0] + q[0] - ag[0], au[1] + q[1] - ag[1]]);
    }
    out.push({ f, user: u, ghost: gh, held: !frames[f] });
  }
  spec.frames = out;
  const key = out[spec.key - a] || out.find(x => x.user);
  const ku = key.user, kg = key.ghost;
  const P = i => ku[i];
  spec.lines = []; spec.rings = []; spec.arrow = null; spec.label = plan.label;
  const i = idx => sideIdx(idx, left);
  if (kind === 'pullRise') {
    const w = P(i(15)), sh = P(i(11));
    spec.lines.push({ y: sh[1], label: 'Shoulder height' });
    spec.arrow = { from: [w[0], w[1]], to: [w[0], Math.min(w[1], sh[1])] };
  } else if (kind === 'pullIn') {
    const w = P(i(15)), chest = mid(P(11), P(12));
    spec.arrow = { from: [w[0], w[1]], to: [w[0] + (chest[0] - w[0]) * 0.6, w[1] + (chest[1] - w[1]) * 0.6] };
  } else if (kind === 'hipArmHeight') {
    const w = P(i(16)), hip = mid(P(23), P(24));
    spec.lines.push({ y: hip[1], label: 'Belt height' });
    spec.arrow = { from: [w[0], w[1]], to: [w[0], hip[1]] };
  } else if (kind === 'hipDrop') {
    const hip = mid(P(23), P(24)), y0 = cal.hipY0, y1 = cal.hipY0 + T.hipDrop * H;
    spec.lines.push({ y: y0, label: 'Standing hip level' }, { y: y1, label: 'Aim', good: true });
    spec.arrow = { from: [hip[0], hip[1]], to: [hip[0], Math.max(hip[1], y1)] };
  } else if (kind === 'stepOrder' || kind === 'turnBeforeStep') {
    const lead = i(28), other = i(27);
    // the reference foot at the end of the entry, relative to your hips at that frame
    const endF = clampI(user.ph.turnMid, spec.window[0], spec.window[1]), endO = out[endF - a];
    const target = endO && endO.ghost ? endO.ghost[lead] : null;
    const from = P(lead);
    if (kind === 'stepOrder') spec.rings.push({ at: P(other), label: 'Moved first', bad: true });
    spec.rings.push({ at: from, label: '' });
    if (target) spec.arrow = { from: [from[0], from[1]], to: [target[0], target[1]] };
    else spec.label = 'Lead foot';
  } else if (kind === 'postureNose') {
    const nose = P(0), shY = (P(11)[1] + P(12)[1]) / 2;
    spec.lines.push({ y: shY, label: 'Shoulder level' });
    spec.arrow = { from: [nose[0], nose[1]], to: [nose[0], shY - 0.06 * H] };
  } else if (kind === 'postureFold' || kind === 'postureLean') {
    const hip = mid(P(23), P(24)), sh = mid(P(11), P(12)), L = Math.hypot(sh[0] - hip[0], sh[1] - hip[1]);
    spec.vline = { x: hip[0], y0: hip[1], y1: hip[1] - L * 1.15, label: 'Upright' };
    spec.trunk = true;
    spec.arrow = { from: [sh[0], sh[1]], to: [hip[0] + (sh[0] - hip[0]) * 0.35, hip[1] - L * 0.95], curve: true };
  } else if (kind === 'angle') {
    // the segment that moves: the forearm or shin for elbows and knees, the thigh for hips, the upper arm for shoulders
    const [j0, pb, j2] = JOINTS[cue.joint].map(i), sh = /Shoulder/.test(cue.joint);
    const pa = sh ? j2 : j0, pc = sh ? j0 : j2;
    const A2 = P(pa), B2 = P(pb), C2 = P(pc);
    const u0 = Math.atan2(A2[1] - B2[1], A2[0] - B2[0]), v0 = Math.atan2(C2[1] - B2[1], C2[0] - B2[0]);
    let d2 = wrap((v0 - u0) * 180 / Math.PI); // signed 2D angle from proximal to distal segment
    const bendMore = cue.signed > 0; // you were straighter (or more open) than the reference
    const deg = Math.min(Math.max(10, Math.abs(cue.signed)), 60) * (bendMore ? -1 : 1) * Math.sign(d2 || 1);
    const rot = v0 + deg * Math.PI / 180, r = Math.hypot(C2[0] - B2[0], C2[1] - B2[1]);
    spec.arc = { at: [B2[0], B2[1]], from: u0, to: v0, r: Math.min(r, Math.hypot(A2[0] - B2[0], A2[1] - B2[1])) * 0.35 };
    spec.arrow = { from: [C2[0], C2[1]], to: [B2[0] + Math.cos(rot) * r, B2[1] + Math.sin(rot) * r], curve: true, pivot: [B2[0], B2[1]] };
    spec.label = angleLabel(cue.joint, cue.signed);
  } else if (kind === 'hesitation') {
    spec.pause = cue.pause;
    spec.label = '';
    // hold on the last paused frame, so the counter shows the whole pause
    if (cue.pause) spec.key = clampI(cue.pause[1], a, b);
  }
  // crop: the body part over the whole loop, your skeleton and the reference, plus the arrow and rings
  const pts = [];
  for (const o of out) { if (o.user) for (const j of J) if (o.user[j][2] >= 0.3) pts.push(o.user[j]); if (o.ghost) for (const j of J) pts.push(o.ghost[j]); }
  if (spec.arrow) pts.push(spec.arrow.from, spec.arrow.to);
  for (const r of spec.rings) pts.push(r.at);
  if (spec.vline) pts.push([spec.vline.x, spec.vline.y1]);
  spec.crop = cropBox(pts, { minH: MIN_CROP_H * H });
  if (!spec.crop) return { ...spec, view: 'none', why: 'No landmarks to draw for this body part.' };
  for (const l of spec.lines) l.x0 = spec.crop.x, l.x1 = spec.crop.x + spec.crop.w;
  spec.ghost = !!g;
  return spec;
}
export function angleLabel(joint, signed) {
  const more = signed > 0;
  if (/Knee|Elbow/.test(joint)) return more ? 'Bend it more' : 'Straighten it more';
  if (/Hip/.test(joint)) return more ? 'Fold at the hip more' : 'Open the hip more';
  if (/Shoulder/.test(joint)) return more ? 'Arm lower' : 'Arm higher';
  return '';
}
const avg = ps => { let x = 0, y = 0; for (const p of ps) { x += p[0]; y += p[1]; } return [x / ps.length, y / ps.length]; };

/* ---------- top view (from above) ---------- */
// Coordinates are in fractions of standing height. Screen x = your right, screen y = behind you,
// so at the start you face up the screen, toward uke.
function topVisual(kind, plan, cue, spec, ctx, g, J, F, left) {
  const user = ctx.user, Hw = user.cal.Hw, frames = user.display, [a, b] = spec.window;
  const bodyFrame = kind === 'hipArm' || kind === 'feet';
  const proj = (w, yaw, h) => w.map(q => { const r = rotY(q, -yaw); return [-r[0] / h, r[2] / h]; });
  const out = []; let last = null, prevY = null, turnAcc = 0;
  for (let f = a; f <= b; f++) {
    const fr = frames[f] && frames[f].w ? frames[f] : last; if (frames[f] && frames[f].w) last = frames[f];
    if (!fr) { out.push({ f, user: null, ghost: null }); continue; }
    const y = yawOf(fr.w);
    if (prevY === null) turnAcc = wrap(y - ctx.yawU0); else turnAcc += wrap(y - prevY);
    prevY = y;
    const u = proj(fr.w, bodyFrame ? y : ctx.yawU0, Hw).map((q, i) => [q[0], q[1], fr.p[i][3] ?? 1]);
    let gh = null; const rf = refAt(g, f);
    if (rf) gh = proj(rf.w, bodyFrame ? yawOf(rf.w) : g.yawR0, g.HwR);
    out.push({ f, user: u, ghost: gh, turn: turnAcc, held: !(frames[f] && frames[f].w) });
  }
  spec.frames = out; spec.top = true; spec.lines = []; spec.rings = []; spec.arrow = null; spec.label = plan.label;
  const key = out[spec.key - a] || out.find(x => x.user), ku = key.user, kg = key.ghost;
  const i = idx => sideIdx(idx, left);
  if (kind === 'hipArm') {
    const w = ku[i(16)], t = kg && kg[i(16)][1] > T.hipArmBehind ? kg[i(16)] : [w[0], 0.07];
    spec.behind = true; // shade the area behind the hip line
    spec.arrow = { from: [w[0], w[1]], to: [t[0], t[1]] };
    spec.trail = i(16);
  } else if (kind === 'feet') {
    const la = ku[i(27)], ra = ku[i(28)], c = mid(la, ra), dx = ra[0] - la[0], dy = ra[1] - la[1], d = Math.hypot(dx, dy) || 1e-6;
    const target = (T.stanceGreen[0] + T.stanceGreen[1]) / 2, ux = dx / d, uy = dy / d;
    spec.arrows = [
      { from: [la[0], la[1]], to: [c[0] - ux * target / 2, c[1] - uy * target / 2] },
      { from: [ra[0], ra[1]], to: [c[0] + ux * target / 2, c[1] + uy * target / 2] }
    ];
    spec.label = d < target ? 'Wider stance' : 'Narrower stance';
  } else if (kind === 'turn') {
    spec.facing = true; spec.uke = [0, -0.34];
    spec.target = [0, 0.33]; // facing straight away from uke
  }
  const pts = [[0, 0]];
  for (const o of out) { if (o.user) for (const j of J) pts.push(o.user[j]); if (o.ghost) for (const j of J) pts.push(o.ghost[j]); }
  if (spec.arrow) pts.push(spec.arrow.from, spec.arrow.to);
  if (spec.arrows) for (const r of spec.arrows) pts.push(r.from, r.to);
  if (spec.uke) pts.push([0, -0.38], [0, 0.4], [0.3, 0], [-0.3, 0]);
  spec.crop = cropBox(pts, { minH: 0.5 });
  spec.ghost = !!g;
  return spec;
}

/* ---------- time view ---------- */
function timeVisual(cue, spec) {
  return { ...spec, view: 'time', note: VIEW_NOTE.time, label: '', sec: cue.sec, refSec: cue.refSec, phaseName: cue.text.split(' ')[0] };
}

/* ---------- loop timing ---------- */
// Plays the window at half speed, holds the key moment, pauses at the end, repeats.
export const LOOP = { speed: 0.5, holdSec: 0.8, endSec: 0.5 };
export function loopFrame(spec, ms, fps) {
  if (spec.view === 'time') { const len = Math.max(spec.sec, spec.refSec) / LOOP.speed + LOOP.endSec; return { t: (ms / 1000) % len }; }
  const [a, b] = spec.window, n = b - a + 1, playSec = n / fps / LOOP.speed, keyOff = (spec.key - a) / fps / LOOP.speed;
  const total = playSec + LOOP.holdSec + LOOP.endSec;
  let t = (ms / 1000) % total, hold = false;
  if (t < keyOff) {} else if (t < keyOff + LOOP.holdSec) { hold = true; t = keyOff; } else t -= LOOP.holdSec;
  const i = Math.min(n - 1, Math.floor(t * fps * LOOP.speed));
  return { i, f: a + i, hold, total };
}
// The moment a still picture shows when animation is off (Reduce Motion): the key frame, or for timing the full bars.
export function keyMs(spec, fps) {
  if (spec.view === 'time') return Math.max(spec.sec, spec.refSec) / LOOP.speed * 1000 - 1;
  return (spec.key - spec.window[0]) / fps / LOOP.speed * 1000 + 1;
}
