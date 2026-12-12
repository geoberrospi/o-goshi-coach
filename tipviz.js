// O-Goshi Coach: draws a tip visual (a spec from visuals.js) on a 2D canvas using zoomed
// judoka mannequin/gi shapes (shaded capsules, collar/belt accents, hands/feet) rather than stick lines.
// Only drawing here; all the geometry and the honesty checks are in visuals.js.
import { EDGES, loopFrame } from './visuals.js';

const LEFT = new Set([1, 2, 3, 7, 9, 11, 13, 15, 17, 19, 21, 23, 25, 27, 29, 31]);
const COL = ['#ffffff', '#ff5a4e', '#72b8ff'], GOLD = '#ffd34d', GO = '#3fbf6f', BAD = '#ff5a4e', AMBER = '#f2c230';
const side = i => i === 0 ? 0 : LEFT.has(i) ? 1 : 2;

export function drawTip(c, W, H, spec, ms, fps, dpr = 1) {
  c.save();
  c.clearRect(0, 0, W, H);
  c.fillStyle = '#070b14'; c.fillRect(0, 0, W, H);
  if (spec.view === 'time') { drawTime(c, W, H, spec, ms, dpr); c.restore(); return; }
  const st = loopFrame(spec, ms, fps), o = spec.frames[st.i];
  const cr = spec.crop, s = Math.min(W / cr.w, H / cr.h), ox = (W - cr.w * s) / 2 - cr.x * s, oy = (H - cr.h * s) / 2 - cr.y * s;
  const X = p => ox + p[0] * s, Y = p => oy + p[1] * s, u = dpr;
  const J = new Set(spec.joints || []);
  const pulse = st.hold ? 1 : 0.6;

  if (spec.top) drawTopBackdrop(c, spec, X, Y, s, u, W);
  (spec.lines || []).forEach((l, k) => {
    c.strokeStyle = l.good ? GO : 'rgba(255,255,255,.55)'; c.lineWidth = 1.5 * u; c.setLineDash([6 * u, 5 * u]);
    c.beginPath(); c.moveTo(0, Y([0, l.y])); c.lineTo(W, Y([0, l.y])); c.stroke(); c.setLineDash([]);
    label(c, l.label, k ? W - 6 * u : 6 * u, Y([0, l.y]) + 15 * u, u, l.good ? GO : '#c9cfee', k ? 'right' : 'left', true, W);
  });
  if (spec.vline) {
    const v = spec.vline;
    c.strokeStyle = GO; c.lineWidth = 1.5 * u; c.setLineDash([6 * u, 5 * u]);
    c.beginPath(); c.moveTo(X([v.x]), Y([0, v.y0])); c.lineTo(X([v.x]), Y([0, v.y1])); c.stroke(); c.setLineDash([]);
    label(c, v.label, X([v.x]) - 8 * u, Y([0, v.y0]) + 18 * u, u, GO, 'right', true, W);
  }

  if (o && o.ghost) judoka(c, o.ghost, X, Y, u, J, spec.top, true);
  if (o && o.user) judoka(c, o.user, X, Y, u, J, spec.top, false, spec.focus);
  if (o && o.user && spec.trunk) {
    const h = mid2(o.user[23], o.user[24]), sh = mid2(o.user[11], o.user[12]);
    capsule(c, X(h), Y(h), X(sh), Y(sh), 11 * u, 13 * u, 'rgba(255,255,255,.85)', 'rgba(63,191,111,.9)', 1.5 * u);
  }
  if (spec.top && o) drawTopExtras(c, spec, o, X, Y, s, u, st, H);
  if (spec.arc) {
    const a = spec.arc;
    c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 2 * u;
    const dl = Math.atan2(Math.sin(a.to - a.from), Math.cos(a.to - a.from));
    c.beginPath(); c.arc(X(a.at), Y(a.at), a.r * s, a.from, a.from + dl, dl < 0); c.stroke();
  }
  for (const r of spec.rings || []) {
    c.strokeStyle = r.bad ? BAD : GO; c.lineWidth = 2.5 * u; c.beginPath(); c.arc(X(r.at), Y(r.at), 14 * u, 0, 7); c.stroke();
    if (r.label) label(c, r.label, X(r.at), Y(r.at) - 18 * u, u, r.bad ? BAD : GO, 'center', true, W);
  }
  c.globalAlpha = pulse;
  if (spec.arrow) arrow(c, spec.arrow, X, Y, u);
  for (const a of spec.arrows || []) arrow(c, a, X, Y, u);
  c.globalAlpha = 1;
  if (spec.label && (spec.arrow || spec.arrows)) {
    const a = spec.arrow || spec.arrows[1];
    label(c, spec.label, X(a.to), Math.min(H - 6 * u, Y(a.to) + (a.to[1] < a.from[1] && !spec.rings?.length ? -14 : 26) * u), u, GO, 'center', true, W);
  }
  if (spec.pause && o && o.f >= spec.pause[0] && o.f <= spec.pause[1]) {
    const t = (o.f - spec.pause[0] + 1) / fps;
    label(c, 'Paused ' + t.toFixed(1) + ' s', W / 2, 22 * u, u, AMBER, 'center', true, W);
  }
  if (o && o.held) label(c, 'No pose on this frame (last one shown)', W / 2, H - 10 * u, u, '#c9cfee', 'center', true, W);
  if (st.hold) label(c, 'Key moment', W - 12 * u, 16 * u, u, '#fff', 'right', true, W);
  c.restore();
}
const mid2 = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function capsule(c, x0, y0, x1, y1, r0, r1, fill, stroke, lw = 1) {
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy);
  c.fillStyle = fill;
  if (L < 0.5) {
    c.beginPath(); c.arc(x0, y0, Math.max(r0, r1), 0, 7); c.fill();
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
    return;
  }
  const ang = Math.atan2(dy, dx), nx = -Math.sin(ang), ny = Math.cos(ang);
  c.beginPath();
  c.moveTo(x0 + nx * r0, y0 + ny * r0);
  c.lineTo(x1 + nx * r1, y1 + ny * r1);
  c.arc(x1, y1, r1, ang + Math.PI / 2, ang - Math.PI / 2, true);
  c.lineTo(x0 - nx * r0, y0 - ny * r0);
  c.arc(x0, y0, r0, ang - Math.PI / 2, ang + Math.PI / 2, true);
  c.closePath();
  c.fill();
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
}

// Draws a zoomed judoka mannequin/gi figure matching sim3d.js colors (solid white gi + dark belt
// + skin hands/feet/head for user; translucent blue ghost with crisp outline for target reference).
function judoka(c, P, X, Y, u, J, top, gold, focus) {
  const p = i => [X(P[i]), Y(P[i])];
  const shM = mid2(p(11), p(12)), hipM = mid2(p(23), p(24));
  const torsoH = Math.max(24 * u, dist2(shM, hipM));
  const sc = torsoH / 110; // proportional scale in screen pixels
  const inAny = ids => ids.some(i => J.has(i));

  const giFill = gold ? 'rgba(95, 165, 255, 0.24)' : 'rgba(238, 241, 245, 0.94)';
  const giDim = gold ? 'rgba(95, 165, 255, 0.10)' : 'rgba(238, 241, 245, 0.24)';
  const giStroke = gold ? 'rgba(120, 200, 255, 0.85)' : 'rgba(25, 34, 48, 0.55)';
  const skinFill = gold ? 'rgba(130, 195, 255, 0.32)' : 'rgba(210, 162, 128, 0.96)';
  const beltFill = gold ? 'rgba(70, 145, 240, 0.45)' : 'rgba(20, 24, 34, 0.95)';

  // 1. Torso jacket + belt (unless top view omits full jacket)
  const torsoActive = top || inAny([11, 12, 23, 24]);
  if (!top) {
    capsule(c, hipM[0], hipM[1], shM[0], shM[1], 19 * sc, 21 * sc, torsoActive ? giFill : giDim, torsoActive ? giStroke : null, 1.3 * u);
    // Belt band across hips
    const b0 = [hipM[0] + (shM[0] - hipM[0]) * 0.18, hipM[1] + (shM[1] - hipM[1]) * 0.18];
    const b1 = [hipM[0] + (shM[0] - hipM[0]) * 0.30, hipM[1] + (shM[1] - hipM[1]) * 0.30];
    if (torsoActive) capsule(c, b0[0], b0[1], b1[0], b1[1], 20 * sc, 20 * sc, beltFill, null);
    // Head
    const headActive = inAny([0, 7, 8]);
    const nose = p(0), ears = mid2(p(7), p(8)), hc = mid2(nose, ears);
    c.globalAlpha = headActive ? 1 : 0.28;
    c.fillStyle = skinFill;
    c.beginPath(); c.arc(hc[0], hc[1], 13 * sc, 0, 7); c.fill();
    if (gold) { c.strokeStyle = giStroke; c.lineWidth = 1.2 * u; c.stroke(); }
    c.globalAlpha = 1;
  } else {
    // Top view: shoulder roll & hip roll
    capsule(c, p(23)[0], p(23)[1], p(24)[0], p(24)[1], 13 * sc, 13 * sc, torsoActive ? giFill : giDim, giStroke, 1.2 * u);
    capsule(c, p(11)[0], p(11)[1], p(12)[0], p(12)[1], 14 * sc, 14 * sc, torsoActive ? giFill : giDim, giStroke, 1.2 * u);
  }

  // 2. Legs (gi trousers + bare feet)
  if (!top || inAny([25, 26, 27, 28, 29, 30, 31, 32])) {
    for (const [hip, k, a, heel, toe] of [[23, 25, 27, 29, 31], [24, 26, 28, 30, 32]]) {
      const act = inAny([hip, k, a, heel, toe]);
      if (top && !act) continue;
      const fill = act ? giFill : giDim, st = act ? giStroke : null;
      const sideCol = !gold && act ? COL[side(a)] : null;
      if (!top) {
        capsule(c, p(hip)[0], p(hip)[1], p(k)[0], p(k)[1], 11 * sc, 9.5 * sc, fill, sideCol || st, (sideCol ? 1.8 : 1.1) * u);
        capsule(c, p(k)[0], p(k)[1], p(a)[0], p(a)[1], 9 * sc, 6.5 * sc, fill, sideCol || st, (sideCol ? 1.8 : 1.1) * u);
      }
      capsule(c, p(heel)[0], p(heel)[1], p(toe)[0], p(toe)[1], 5.5 * sc, 6.5 * sc, act ? skinFill : giDim, sideCol || (gold ? giStroke : null), 1.4 * u);
    }
  }

  // 3. Arms (gi sleeves + forearms + hands)
  for (const [s, e, w, idx, pk] of [[11, 13, 15, 19, 17], [12, 14, 16, 20, 18]]) {
    const act = inAny([s, e, w, idx, pk]);
    if (top && !act) continue;
    const fill = act ? giFill : giDim, st = act ? giStroke : null;
    const sideCol = !gold && act ? COL[side(w)] : null;
    const sp = p(s), ep = p(e), wp = p(w);
    const cuff = [ep[0] + (wp[0] - ep[0]) * 0.72, ep[1] + (wp[1] - ep[1]) * 0.72];
    capsule(c, sp[0], sp[1], ep[0], ep[1], 8.5 * sc, 7.5 * sc, fill, sideCol || st, (sideCol ? 1.8 : 1.1) * u);
    capsule(c, ep[0], ep[1], cuff[0], cuff[1], 7.5 * sc, 7 * sc, fill, sideCol || st, (sideCol ? 1.8 : 1.1) * u);
    capsule(c, cuff[0], cuff[1], wp[0], wp[1], 5 * sc, 4.2 * sc, act ? skinFill : giDim, sideCol || st, 1.2 * u);
    // Hand palm
    const hp = mid2(p(idx), p(pk));
    capsule(c, wp[0], wp[1], hp[0], hp[1], 5.2 * sc, 4.5 * sc, act ? skinFill : giDim, sideCol || (gold ? giStroke : null), 1.4 * u);
  }

  // 4. Focus ring highlight (green for reference target, crisp white/red/blue ring for active joint)
  if (focus) {
    for (const i of focus) {
      const fp = p(i);
      c.strokeStyle = gold ? GO : '#ffffff';
      c.lineWidth = 2.2 * u;
      c.beginPath(); c.arc(fp[0], fp[1], 9 * u, 0, 7); c.stroke();
    }
  }
}

const TOP_EDGES = [[11, 12], [23, 24], [11, 23], [12, 24], [11, 13], [13, 15], [12, 14], [14, 16], [29, 31], [30, 32], [27, 29], [28, 30]];

function drawTopBackdrop(c, spec, X, Y, s, u, W) {
  if (spec.behind) {
    c.fillStyle = 'rgba(114,184,255,.10)'; c.fillRect(0, Y([0, 0]), W, 4000);
    c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 1.5 * u; c.setLineDash([6 * u, 5 * u]); c.beginPath(); c.moveTo(0, Y([0, 0])); c.lineTo(W, Y([0, 0])); c.stroke(); c.setLineDash([]);
    label(c, 'Hip line', 6 * u, Y([0, 0]) - 5 * u, u, '#c9cfee', 'left', true);
    label(c, 'Behind', 6 * u, Y([0, 0]) + 16 * u, u, '#c9cfee', 'left', true);
  }
  if (spec.uke) label(c, 'Uke', X(spec.uke), Y(spec.uke), u, '#c9cfee', 'center', true, W);
  label(c, 'Top view', 6 * u, 15 * u, u, '#c9cfee', 'left', true);
}

const facingOf = P => { const L = [P[23][0] - P[24][0], P[23][1] - P[24][1]], n = Math.hypot(L[0], L[1]) || 1; return [-L[1] / n, L[0] / n]; };
function drawTopExtras(c, spec, o, X, Y, s, u, st, H) {
  if (spec.facing) {
    const R = 0.27;
    if (o.ghost) { const f = facingOf(o.ghost); arrow(c, { from: [0, 0], to: [f[0] * R, f[1] * R] }, X, Y, u, GOLD); }
    c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 2 * u; c.beginPath();
    for (let k = 0; k <= st.i; k++) { const q = spec.frames[k]; if (!q.user) continue; const f = facingOf(q.user); const x = X([f[0] * R * .8]), y = Y([0, f[1] * R * .8]); k ? c.lineTo(x, y) : c.moveTo(x, y); }
    c.stroke();
    if (o.user) { const f = facingOf(o.user); arrow(c, { from: [0, 0], to: [f[0] * R, f[1] * R] }, X, Y, u, '#fff'); }
    c.strokeStyle = GO; c.lineWidth = 2 * u; c.setLineDash([4 * u, 4 * u]); c.beginPath(); c.moveTo(X([0]), Y([0, 0])); c.lineTo(X(spec.target), Y(spec.target)); c.stroke(); c.setLineDash([]);
    label(c, 'Back to uke', X(spec.target), Y(spec.target) + 14 * u, u, GO, 'center', true);
    if (Number.isFinite(o.turn)) label(c, 'Turned ' + Math.round(Math.abs(o.turn) / 5) * 5 + '°', 8 * u, H - 10 * u, u, '#fff', 'left', true);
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
  let ex = x0, ey = y0;
  c.beginPath(); c.moveTo(x0, y0);
  if (a.curve && a.pivot) {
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
  c.font = '600 ' + Math.round(13 * u) + 'px system-ui, -apple-system, sans-serif';
  const w = c.measureText(text).width, pad = 5 * u;
  let lx = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  lx = Math.max(pad, Math.min(W - w - pad, lx));
  if (pill) { c.fillStyle = 'rgba(5,7,26,.82)'; c.fillRect(lx - pad, y - 13 * u, w + 2 * pad, 18 * u); }
  c.fillStyle = color; c.textAlign = 'left'; c.fillText(text, lx, y);
}

function drawTime(c, W, H, spec, ms, u) {
  const t = loopFrame(spec, ms).t * 0.5, max = Math.max(spec.sec, spec.refSec) || 1, x0 = 92 * u, bw = W - x0 - 20 * u, bh = 18 * u;
  const rows = [['You', spec.sec, '#ffffff'], ['Ref', spec.refSec, GOLD]];
  label(c, (spec.phaseName || 'Phase') + ' length', 10 * u, 22 * u, u, '#c9cfee');
  rows.forEach(([name, sec, col], k) => {
    const y = H / 2 - 18 * u + k * 40 * u;
    label(c, name, 10 * u, y + 13 * u, u, col);
    c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(x0, y, bw, bh);
    c.fillStyle = col; c.globalAlpha = .85; c.fillRect(x0, y, bw * Math.min(sec, t) / max, bh); c.globalAlpha = 1;
    label(c, sec.toFixed(1) + ' s', x0 + bw * sec / max - 4 * u, y + bh + 14 * u, u, col, 'right', false, W);
  });
}
