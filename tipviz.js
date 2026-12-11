// O-Goshi Coach: draws a tip visual (a spec from visuals.js) on a 2D canvas.
// Only drawing here; all the geometry and the honesty checks are in visuals.js.
import { EDGES, loopFrame } from './visuals.js';

const LEFT = new Set([1, 2, 3, 7, 9, 11, 13, 15, 17, 19, 21, 23, 25, 27, 29, 31]);
const COL = ['#ffffff', '#ff5a4e', '#72b8ff'], GOLD = '#ffd34d', GO = '#3fbf6f', BAD = '#ff5a4e', AMBER = '#f2c230';
const side = i => i === 0 ? 0 : LEFT.has(i) ? 1 : 2;

export function drawTip(c, W, H, spec, ms, fps, dpr = 1) {
  c.save();
  c.clearRect(0, 0, W, H);
  c.fillStyle = '#05071a'; c.fillRect(0, 0, W, H);
  if (spec.view === 'time') { drawTime(c, W, H, spec, ms, dpr); c.restore(); return; }
  const st = loopFrame(spec, ms, fps), o = spec.frames[st.i];
  const cr = spec.crop, s = Math.min(W / cr.w, H / cr.h), ox = (W - cr.w * s) / 2 - cr.x * s, oy = (H - cr.h * s) / 2 - cr.y * s;
  const X = p => ox + p[0] * s, Y = p => oy + p[1] * s, u = dpr;
  const J = new Set(spec.joints || []);
  const pulse = st.hold ? 1 : 0.55;

  if (spec.top) drawTopBackdrop(c, spec, X, Y, s, u, W);
  (spec.lines || []).forEach((l, k) => {
    c.strokeStyle = l.good ? GO : 'rgba(255,255,255,.55)'; c.lineWidth = 1.5 * u; c.setLineDash([6 * u, 5 * u]);
    c.beginPath(); c.moveTo(0, Y([0, l.y])); c.lineTo(W, Y([0, l.y])); c.stroke(); c.setLineDash([]);
    // labels sit just below their line, first on the left, second on the right, so they never meet the arrow's label
    label(c, l.label, k ? W - 6 * u : 6 * u, Y([0, l.y]) + 15 * u, u, l.good ? GO : '#c9cfee', k ? 'right' : 'left', true, W);
  });
  if (spec.vline) { const v = spec.vline; c.strokeStyle = GO; c.lineWidth = 1.5 * u; c.setLineDash([6 * u, 5 * u]); c.beginPath(); c.moveTo(X([v.x]), Y([0, v.y0])); c.lineTo(X([v.x]), Y([0, v.y1])); c.stroke(); c.setLineDash([]); label(c, v.label, X([v.x]) - 8 * u, Y([0, v.y0]) + 18 * u, u, GO, 'right', true, W); }

  if (o && o.ghost) skeleton(c, o.ghost, X, Y, u, J, spec.top, true);
  if (o && o.user) skeleton(c, o.user, X, Y, u, J, spec.top, false, spec.focus);
  if (o && o.user && spec.trunk) { const h = mid2(o.user[23], o.user[24]), sh = mid2(o.user[11], o.user[12]); c.strokeStyle = '#fff'; c.lineWidth = 4 * u; c.beginPath(); c.moveTo(X(h), Y(h)); c.lineTo(X(sh), Y(sh)); c.stroke(); }
  if (spec.top && o) drawTopExtras(c, spec, o, X, Y, s, u, st, H);
  if (spec.arc) { const a = spec.arc; c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 2 * u; const dl = Math.atan2(Math.sin(a.to - a.from), Math.cos(a.to - a.from)); c.beginPath(); c.arc(X(a.at), Y(a.at), a.r * s, a.from, a.from + dl, dl < 0); c.stroke(); }
  for (const r of spec.rings || []) {
    c.strokeStyle = r.bad ? BAD : '#fff'; c.lineWidth = 2.5 * u; c.beginPath(); c.arc(X(r.at), Y(r.at), 13 * u, 0, 7); c.stroke();
    if (r.label) label(c, r.label, X(r.at), Y(r.at) - 18 * u, u, r.bad ? BAD : '#fff', 'center', true, W);
  }
  c.globalAlpha = pulse;
  if (spec.arrow) arrow(c, spec.arrow, X, Y, u);
  for (const a of spec.arrows || []) arrow(c, a, X, Y, u);
  c.globalAlpha = 1;
  if (spec.label && (spec.arrow || spec.arrows)) { const a = spec.arrow || spec.arrows[1]; label(c, spec.label, X(a.to), Math.min(H - 6 * u, Y(a.to) + (a.to[1] < a.from[1] && !spec.rings?.length ? -14 : 26) * u), u, GO, 'center', true, W); }
  if (spec.pause && o && o.f >= spec.pause[0] && o.f <= spec.pause[1]) {
    const t = (o.f - spec.pause[0] + 1) / fps;
    label(c, 'Paused ' + t.toFixed(1) + ' s', W / 2, 22 * u, u, AMBER, 'center', true, W);
  }
  if (o && o.held) label(c, 'No pose on this frame (last one shown)', W / 2, H - 10 * u, u, '#c9cfee', 'center', true, W);
  if (st.hold) label(c, 'Key moment', W - 12 * u, 16 * u, u, '#fff', 'right', true, W);
  c.restore();
}
const mid2 = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

function skeleton(c, P, X, Y, u, J, top, gold, focus) {
  c.lineCap = 'round';
  const edges = top ? TOP_EDGES : EDGES;
  for (const [a, b] of edges) {
    const inReg = J.has(a) && J.has(b);
    if (top && !inReg) continue;
    const low = !gold && Math.min(P[a][2] ?? 1, P[b][2] ?? 1) < .5;
    c.globalAlpha = (inReg ? (gold ? .9 : 1) : (gold ? .2 : .28)) * (low ? .45 : 1);
    c.strokeStyle = gold ? GOLD : COL[side(a) === side(b) ? side(a) : 0];
    c.lineWidth = (inReg ? (gold ? 5 : 3.5) : 2) * u;
    c.beginPath(); c.moveTo(X(P[a]), Y(P[a])); c.lineTo(X(P[b]), Y(P[b])); c.stroke();
  }
  c.globalAlpha = 1;
  if (!gold) for (const i of J) { c.fillStyle = COL[side(i)]; c.beginPath(); c.arc(X(P[i]), Y(P[i]), 3.2 * u, 0, 7); c.fill(); }
  if (gold && top) for (const i of J) { c.fillStyle = GOLD; c.globalAlpha = .9; c.beginPath(); c.arc(X(P[i]), Y(P[i]), 3 * u, 0, 7); c.fill(); c.globalAlpha = 1; }
  if (focus) for (const i of focus) { c.strokeStyle = '#fff'; c.lineWidth = 1.5 * u; c.beginPath(); c.arc(X(P[i]), Y(P[i]), 7 * u, 0, 7); c.stroke(); }
}
// From above: hips, shoulders, arms and feet (heel to toe).
const TOP_EDGES = [[11, 12], [23, 24], [11, 23], [12, 24], [11, 13], [13, 15], [12, 14], [14, 16], [29, 31], [30, 32], [27, 29], [28, 30]];

function drawTopBackdrop(c, spec, X, Y, s, u, W) {
  if (spec.behind) {
    c.fillStyle = 'rgba(114,184,255,.10)'; c.fillRect(0, Y([0, 0]), W, 4000);
    c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 1.5 * u; c.setLineDash([6 * u, 5 * u]); c.beginPath(); c.moveTo(0, Y([0, 0])); c.lineTo(W, Y([0, 0])); c.stroke(); c.setLineDash([]);
    label(c, 'Your hip line', 6 * u, Y([0, 0]) - 5 * u, u, '#c9cfee', 'left', true);
    label(c, 'Behind you', 6 * u, Y([0, 0]) + 16 * u, u, '#c9cfee', 'left', true);
  }
  if (spec.uke) label(c, 'Uke this way', X(spec.uke), Y(spec.uke), u, '#c9cfee', 'center', true, W);
  label(c, 'From above', 6 * u, 15 * u, u, '#c9cfee', 'left', true);
}
// Facing: the direction your hips point, from the hip line. Turned 180 degrees = your back to uke.
const facingOf = P => { const L = [P[23][0] - P[24][0], P[23][1] - P[24][1]], n = Math.hypot(L[0], L[1]) || 1; return [-L[1] / n, L[0] / n]; };
function drawTopExtras(c, spec, o, X, Y, s, u, st, H) {
  if (spec.facing) {
    const R = 0.27;
    if (o.ghost) { const f = facingOf(o.ghost); arrow(c, { from: [0, 0], to: [f[0] * R, f[1] * R] }, X, Y, u, GOLD); }
    // trail of your facing so far in the loop
    c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 2 * u; c.beginPath();
    for (let k = 0; k <= st.i; k++) { const q = spec.frames[k]; if (!q.user) continue; const f = facingOf(q.user); const x = X([f[0] * R * .8]), y = Y([0, f[1] * R * .8]); k ? c.lineTo(x, y) : c.moveTo(x, y); }
    c.stroke();
    if (o.user) { const f = facingOf(o.user); arrow(c, { from: [0, 0], to: [f[0] * R, f[1] * R] }, X, Y, u, '#fff'); }
    c.strokeStyle = GO; c.lineWidth = 2 * u; c.setLineDash([4 * u, 4 * u]); c.beginPath(); c.moveTo(X([0]), Y([0, 0])); c.lineTo(X(spec.target), Y(spec.target)); c.stroke(); c.setLineDash([]);
    label(c, 'Back to uke', X(spec.target), Y(spec.target) + 14 * u, u, GO, 'center', true);
    if (Number.isFinite(o.turn)) label(c, 'You turned ' + Math.round(Math.abs(o.turn) / 5) * 5 + '°', 8 * u, H - 10 * u, u, '#fff', 'left', true);
  }
  if (spec.trail != null) {
    c.strokeStyle = 'rgba(114,184,255,.6)'; c.lineWidth = 2 * u; c.beginPath();
    for (let k = 0; k <= st.i; k++) { const q = spec.frames[k]; if (!q.user) continue; const p = q.user[spec.trail]; k ? c.lineTo(X(p), Y(p)) : c.moveTo(X(p), Y(p)); }
    c.stroke();
  }
}

function arrow(c, a, X, Y, u, color = GO) {
  const x0 = X(a.from), y0 = Y(a.from), x1 = X(a.to), y1 = Y(a.to), L = Math.hypot(x1 - x0, y1 - y0);
  c.strokeStyle = color; c.fillStyle = color; c.lineWidth = 4 * u; c.lineCap = 'round';
  if (L < 6 * u) { c.beginPath(); c.arc(x1, y1, 7 * u, 0, 7); c.stroke(); return; }
  let ex = x0, ey = y0; // direction into the head
  c.beginPath(); c.moveTo(x0, y0);
  if (a.curve && a.pivot) {
    // bend the shaft around the pivot (a joint), so it reads as a rotation
    const px = X(a.pivot), py = Y(a.pivot), mx = (x0 + x1) / 2, my = (y0 + y1) / 2, dx = mx - px, dy = my - py, d = Math.hypot(dx, dy) || 1;
    const r = (Math.hypot(x0 - px, y0 - py) + Math.hypot(x1 - px, y1 - py)) / 2, cx = px + dx / d * r, cy = py + dy / d * r;
    c.quadraticCurveTo(2 * cx - mx, 2 * cy - my, x1, y1); ex = 2 * cx - mx; ey = 2 * cy - my;
  } else if (a.curve) { const mx = (x0 + x1) / 2 + (y1 - y0) * .2, my = (y0 + y1) / 2 - (x1 - x0) * .2; c.quadraticCurveTo(mx, my, x1, y1); ex = mx; ey = my; }
  else c.lineTo(x1, y1);
  c.stroke();
  const ang = Math.atan2(y1 - ey, x1 - ex), h = 11 * u;
  c.beginPath(); c.moveTo(x1, y1); c.lineTo(x1 - h * Math.cos(ang - .45), y1 - h * Math.sin(ang - .45)); c.lineTo(x1 - h * Math.cos(ang + .45), y1 - h * Math.sin(ang + .45)); c.closePath(); c.fill();
}

function label(c, text, x, y, u, color, align = 'left', pill = false, W = Infinity) {
  if (!text) return;
  c.font = '600 ' + Math.round(14 * u) + 'px system-ui, -apple-system, sans-serif';
  const w = c.measureText(text).width, pad = 5 * u;
  let lx = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  lx = Math.max(pad, Math.min(W - w - pad, lx));
  if (pill) { c.fillStyle = 'rgba(5,7,26,.8)'; c.fillRect(lx - pad, y - 14 * u, w + 2 * pad, 19 * u); }
  c.fillStyle = color; c.textAlign = 'left'; c.fillText(text, lx, y);
}

function drawTime(c, W, H, spec, ms, u) {
  const t = loopFrame(spec, ms).t * 0.5, max = Math.max(spec.sec, spec.refSec) || 1, x0 = 92 * u, bw = W - x0 - 20 * u, bh = 18 * u;
  const rows = [['You', spec.sec, '#ffffff'], ['Reference', spec.refSec, GOLD]];
  label(c, (spec.phaseName || 'Phase') + ' length', 10 * u, 22 * u, u, '#c9cfee');
  rows.forEach(([name, sec, col], k) => {
    const y = H / 2 - 18 * u + k * 40 * u;
    label(c, name, 10 * u, y + 13 * u, u, col);
    c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(x0, y, bw, bh);
    c.fillStyle = col; c.globalAlpha = .85; c.fillRect(x0, y, bw * Math.min(sec, t) / max, bh); c.globalAlpha = 1;
    label(c, sec.toFixed(1) + ' s', x0 + bw * sec / max - 4 * u, y + bh + 14 * u, u, col, 'right', false, W);
  });
}
