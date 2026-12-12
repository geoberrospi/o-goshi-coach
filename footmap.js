// O-Goshi Coach: the foot-placement map. A top-down drawing of the mat, synced to the simulation's
// timeline: your feet solid (L red edge, R blue edge, as everywhere in the app), uke's feet see-through,
// the reference's footprints at each beat in green, and in Side by side your own footprints at each
// beat in green, yellow or red by how far they are from the reference. Arrows show the steps and pivots.
// Everything here is drawn from the landmarks already on the phone (the reference, and your saved
// skeleton); no picture of you is used.
import { buildMotion, phaseStarts, playRange, stageMotion } from './mannequin.js';

// thresholds for your footprints against the reference's, as a share of body height and in degrees.
// They are first guesses, not tuned on real reps, like the coach's thresholds in coach.js.
export const FT = { green: 0.07, yellow: 0.14, angGreen: 35, angYellow: 60 };
const SIDES = { L: [27, 29, 31], R: [28, 30, 32] }; // ankle, heel, toe (MediaPipe numbers; L is the person's own left)

// One foot on the mat, from a frame's joints: heel and toe in mat x/z, its middle, the way it points and how
// high its lowest point is (0 on the mat).
export function footAt(J, side) {
  const [a, h, t] = SIDES[side], H = J[h], T = J[t];
  return { heel: [H[0], H[2]], toe: [T[0], T[2]], c: [(H[0] + T[0]) / 2, (H[2] + T[2]) / 2], ang: Math.atan2(T[2] - H[2], T[0] - H[0]), up: Math.min(H[1], T[1], J[a][1] - 0.06) };
}
export const feetAt = J => J ? { L: footAt(J, 'L'), R: footAt(J, 'R') } : null;
const hipMid = J => [(J[23][0] + J[24][0]) / 2, (J[23][2] + J[24][2]) / 2];
const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// Your motion, moved and scaled into the reference's mat: hips over the reference's hips at the start of
// each, the same height. Both motions are already turned so you face +z at the start (mannequin.js).
export function alignTo(user, uStart, ref, rStart) {
  const k = ref.height / user.height, o = hipMid(user.J[uStart]), r = hipMid(ref.J[rStart]);
  const J = user.J.map(fr => fr.map(q => [(q[0] - o[0]) * k + r[0], q[1] * k, (q[2] - o[1]) * k + r[1]]));
  const root = user.root.map(q => [(q[0] - o[0]) * k + r[0], (q[1] - o[1]) * k + r[1]]);
  return { ...user, J, root, height: ref.height, scale: k, _fit: null };
}

// The beats to mark: the reference's own (Grips, Pull, Turn in, Drop, Lift, Throw, Finish) when it names
// them, otherwise the coach's phase starts. uf is your frame at that beat (the first frame the alignment
// maps to it or past it), when there is a rep to compare.
export function beatList(refBeats, refPh, map) {
  const bs = refBeats && refBeats.length ? refBeats.map(b => ({ name: b.name, rf: b.f })) : phaseStarts(refPh).map(s => ({ name: s.name, rf: s.f }));
  if (map) for (const b of bs) { let uf = -1; for (let i = 0; i < map.length; i++) if (map[i] >= b.rf) { uf = i; break; } b.uf = uf >= 0 ? uf : map.length - 1; }
  return bs;
}

export function footColor(d, a) {
  if (!Number.isFinite(d)) return 'gray';
  return d <= FT.green && a <= FT.angGreen ? 'green' : d <= FT.yellow && a <= FT.angYellow ? 'yellow' : 'red';
}
// Your foot against the reference's at one beat: distance as a share of height, and the angle between them.
export function compareFoot(u, r, H) {
  const d = dist(u.c, r.c) / H, a = Math.abs(wrap(u.ang - r.ang)) * 180 / Math.PI;
  return { d, a, cm: Math.round(dist(u.c, r.c) * 100), color: footColor(d, a) };
}

// Steps and pivots between beats, for one body's feet: a step when the foot travels more than 8 cm,
// a pivot when it stays within 8 cm but turns more than 25 degrees.
export function footMoves(J, frames) {
  const out = [];
  for (const side of ['L', 'R']) for (let i = 1; i < frames.length; i++) {
    const A = footAt(J[frames[i - 1]], side), B = footAt(J[frames[i]], side);
    const d = dist(A.c, B.c), a = wrap(B.ang - A.ang);
    if (d > 0.08) out.push({ kind: 'step', side, from: A.c, to: B.c, beat: i, d });
    else if (Math.abs(a) > 25 * Math.PI / 180) out.push({ kind: 'pivot', side, at: [A.toe[0] * 0.75 + A.heel[0] * 0.25, A.toe[1] * 0.75 + A.heel[1] * 0.25], a0: A.ang, a1: A.ang + a, beat: i });
  }
  return out;
}

// Where a point stands against uke's stance: lat is how far along the line from uke's left foot to uke's
// right foot (0 to w is between them), ahead how far in front of uke's toes toward tori (metres). A foot is
// "inside" when it is between uke's feet (4 cm margin) and from 15 cm behind to 30 cm in front of uke's toes,
// which is where O-goshi puts tori's feet. toward: a point on tori's side (tori's hips), to tell front from back.
export function stanceFrame(uf, toward) {
  const a = uf.L.c, b = uf.R.c, w = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ex = [(b[0] - a[0]) / w, (b[1] - a[1]) / w];
  let n = [-ex[1], ex[0]]; if ((toward[0] - a[0]) * n[0] + (toward[1] - a[1]) * n[1] < 0) n = [-n[0], -n[1]];
  const toe = Math.max(...[uf.L.toe, uf.R.toe, uf.L.heel, uf.R.heel].map(q => (q[0] - a[0]) * n[0] + (q[1] - a[1]) * n[1]));
  return { a, ex, n, w, toe };
}
// uke's stance only means something while both of uke's feet are on the mat (not in the throw or the fall)
export const ukeStands = uf => !!uf && uf.L.up < 0.05 && uf.R.up < 0.05;
export function insideStance(p, uf, toward) {
  const S = stanceFrame(uf, toward), lat = (p[0] - S.a[0]) * S.ex[0] + (p[1] - S.a[1]) * S.ex[1], ahead = (p[0] - S.a[0]) * S.n[0] + (p[1] - S.a[1]) * S.n[1] - S.toe;
  return { lat, ahead, w: S.w, between: lat >= -0.04 && lat <= S.w + 0.04, inside: lat >= -0.04 && lat <= S.w + 0.04 && ahead >= -0.15 && ahead <= 0.3 };
}
// How far ahead one of tori's feet is of the other, along the way tori's hips face (metres; + = right foot ahead).
export function stagger(J) {
  const f = feetAt(J), l = [J[23][0] - J[24][0], J[23][2] - J[24][2]], fw = [l[1], -l[0]], n = Math.hypot(...fw) || 1;
  return ((f.R.c[0] - f.L.c[0]) * fw[0] + (f.R.c[1] - f.L.c[1]) * fw[1]) / n * -1;
}

// Everything the map needs, built once per reference (and rep). ref: { frames, fps, ph, start, partner, beats }.
// user (optional): { frames, fps, start, ph, map } where map[userFrame] = reference frame.
export function footModel(ref, user = null) {
  const rm = buildMotion(ref.frames, ref.fps, { startFrame: ref.start, partner: ref.partner });
  if (!rm) return null;
  const rRange = playRange(ref.ph, rm.n, ref.fps); stageMotion(rm, rRange);
  const beats = beatList(ref.beats, ref.ph, user && user.map).filter(b => b.rf >= 0 && b.rf < rm.n);
  const H = rm.height, m = { ref: rm, beats, H, user: null, range: rRange, mode: 'ref' };
  m.targets = beats.map(b => feetAt(rm.J[b.rf]));
  m.ukeAt = beats.map(b => rm.U ? feetAt(rm.U[b.rf]) : null);
  m.stanceToward = beats.map(b => hipMid(rm.J[b.rf]));
  m.moves = footMoves(rm.J, beats.map(b => b.rf));
  if (user && user.map) {
    const um0 = buildMotion(user.frames, user.fps, { startFrame: user.start });
    if (um0) {
      const um = alignTo(um0, user.start, rm, ref.start);
      m.user = um; m.map = user.map; m.mode = 'pair';
      m.range = playRange(user.ph, um.n, user.fps);
      m.actual = beats.map(b => feetAt(um.J[Math.max(0, Math.min(um.n - 1, b.uf))]));
      m.marks = beats.map((b, i) => ({ L: compareFoot(m.actual[i].L, m.targets[i].L, H), R: compareFoot(m.actual[i].R, m.targets[i].R, H) }));
      m.userMoves = footMoves(um.J, beats.map(b => Math.max(0, Math.min(um.n - 1, b.uf))));
    }
  }
  // the drawing's bounds: every foot point of every body over the played part, plus the targets
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  const take = p => { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); };
  const takeJ = J => { if (!J) return; const f = feetAt(J); for (const s of ['L', 'R']) { take(f[s].heel); take(f[s].toe); } };
  // uke's feet count only while uke stands: the throw and the fall would shrink the map to fit the air
  for (let f = rRange[0]; f <= rRange[1]; f++) { takeJ(rm.J[f]); if (rm.U && ukeStands(feetAt(rm.U[f]))) takeJ(rm.U[f]); }
  if (m.user) for (let f = m.range[0]; f <= m.range[1]; f++) takeJ(m.user.J[f]);
  m.bounds = [x0 - 0.18, x1 + 0.18, z0 - 0.18, z1 + 0.18];
  return m;
}

// The beat that timeline time t (a reference frame, or your frame in Side by side) is in.
export function beatIndex(m, t) {
  let k = -1; for (let i = 0; i < m.beats.length; i++) { const f = m.mode === 'pair' ? m.beats[i].uf : m.beats[i].rf; if (f <= t + 1e-6) k = i; }
  return k;
}
// What the map shows at time t: tori's feet now, uke's feet now, and the beat.
export function footState(m, t) {
  const n = m.mode === 'pair' ? m.user.n : m.ref.n, f = Math.max(0, Math.min(n - 1, Math.round(t)));
  const rf = m.mode === 'pair' ? m.map[Math.min(m.map.length - 1, f)] : f;
  const tori = feetAt(m.mode === 'pair' ? m.user.J[f] : m.ref.J[f]);
  const uke = m.ref.U ? feetAt(m.ref.U[rf]) : null;
  const k = beatIndex(m, f);
  return { f, rf, tori, uke, beat: k, toriLift: { L: tori.L.up > 0.04, R: tori.R.up > 0.04 } };
}

// One line of words for the beat: where your feet are against uke's stance, and against the reference.
export function beatSummary(m, k) {
  if (k < 0) return '';
  const b = m.beats[k], J = m.mode === 'pair' ? m.user.J[Math.max(0, Math.min(m.user.n - 1, b.uf))] : m.ref.J[b.rf];
  const f = feetAt(J), uk = m.ukeAt[k], parts = [];
  if (ukeStands(uk)) {
    const hip = [(J[23][0] + J[24][0]) / 2, (J[23][2] + J[24][2]) / 2], inn = ['R', 'L'].filter(s => insideStance(f[s].c, uk, hip).inside);
    parts.push(inn.length === 2 ? 'both feet inside uke’s stance' : inn.length ? 'only the ' + (inn[0] === 'R' ? 'right' : 'left') + ' foot inside uke’s stance' : 'feet outside uke’s stance');
  }
  const st = stagger(J);
  parts.push(Math.abs(st) < 0.06 ? 'feet level' : (st > 0 ? 'right' : 'left') + ' foot ' + Math.round(Math.abs(st) * 100) + ' cm ahead');
  const p = parts.join(', ');
  let s = b.name + (m.mode === 'pair' ? ', you: ' : ', reference: ') + p + '.';
  if (m.mode === 'pair' && m.marks) {
    const mk = m.marks[k], words = { green: 'on target', yellow: 'a little off', red: 'off', gray: 'not measured' };
    s += ' Right foot ' + words[mk.R.color] + ' (' + mk.R.cm + ' cm), left foot ' + words[mk.L.color] + ' (' + mk.L.cm + ' cm).';
  }
  return s;
}

/* ---------- drawing ---------- */
const INK = '#f2f5fb', MUTE = 'rgba(201,207,238,.55)', UKE = 'rgba(132,184,255,', GO = '#3fbf6f', AMB = '#f2c230', BAD = '#ff5a4e', SIDE = { L: '#ff5a4e', R: '#72b8ff' };
const PCOL = { green: GO, yellow: AMB, red: BAD, gray: '#8a90a8' };
// The camera looks straight down with you facing up the picture at the start, so your left is on the left.
export function mapTransform(m, W, H, pad = 10) {
  const [x0, x1, z0, z1] = m.bounds, s = Math.min((W - 2 * pad) / (x1 - x0), (H - 2 * pad) / (z1 - z0));
  const ox = W / 2 + (x0 + x1) / 2 * s, oy = H / 2 + (z0 + z1) / 2 * s;
  return { s, X: p => ox - p[0] * s, Y: p => oy - p[1] * s };
}
function soleShape(c, tf, ft, u) {
  // a footprint: heel round, toes wider, drawn along heel -> toe
  const hx = tf.X(ft.heel), hy = tf.Y(ft.heel), tx = tf.X(ft.toe), ty = tf.Y(ft.toe);
  const L = Math.hypot(tx - hx, ty - hy) || 1, nx = -(ty - hy) / L, ny = (tx - hx) / L, w = Math.max(4 * u, 0.05 * tf.s);
  const pt = (k, s) => [hx + (tx - hx) * k + nx * w * s, hy + (ty - hy) * k + ny * w * s];
  c.beginPath();
  const pts = [pt(-0.08, 0), pt(0.05, 0.75), pt(0.45, 0.85), pt(0.85, 1.05), pt(1.08, 0.3), pt(1.08, -0.35), pt(0.85, -1), pt(0.45, -0.8), pt(0.05, -0.75)];
  c.moveTo(...pts[0]); for (let i = 1; i <= pts.length; i++) { const a = pts[i % pts.length], b = pts[(i + 1) % pts.length]; c.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); }
  c.closePath();
  return [(hx + tx) / 2, (hy + ty) / 2];
}
function arrow(c, x0, y0, x1, y1, u) {
  c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
  const a = Math.atan2(y1 - y0, x1 - x0), k = 8 * u;
  c.beginPath(); c.moveTo(x1, y1); c.lineTo(x1 - k * Math.cos(a - 0.45), y1 - k * Math.sin(a - 0.45)); c.lineTo(x1 - k * Math.cos(a + 0.45), y1 - k * Math.sin(a + 0.45)); c.closePath(); c.fill();
}
function text(c, s, x, y, u, color, size = 12, weight = 600) {
  c.font = weight + ' ' + Math.round(size * u) + 'px -apple-system,system-ui,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.lineWidth = 3 * u; c.strokeStyle = 'rgba(7,11,20,.8)'; c.strokeText(s, x, y); c.fillStyle = color; c.fillText(s, x, y);
}

export function drawFootMap(c, W, H, m, t, dpr = 1) {
  const u = dpr, tf = mapTransform(m, W, H, 14 * u), st = footState(m, t);
  c.save(); c.clearRect(0, 0, W, H);
  c.fillStyle = '#0b1119'; c.fillRect(0, 0, W, H);
  // tatami: faint lines every half metre, and a 50 cm scale bar
  c.strokeStyle = 'rgba(255,255,255,.05)'; c.lineWidth = 1 * u;
  const [x0, x1, z0, z1] = m.bounds;
  for (let x = Math.floor(x0 * 2) / 2; x <= x1; x += 0.5) { c.beginPath(); c.moveTo(tf.X([x, 0]), 0); c.lineTo(tf.X([x, 0]), H); c.stroke(); }
  for (let z = Math.floor(z0 * 2) / 2; z <= z1; z += 0.5) { c.beginPath(); c.moveTo(0, tf.Y([0, z])); c.lineTo(W, tf.Y([0, z])); c.stroke(); }
  c.strokeStyle = MUTE; c.lineWidth = 2 * u; const sb = 0.5 * tf.s;
  c.beginPath(); c.moveTo(W - 12 * u - sb, H - 12 * u); c.lineTo(W - 12 * u, H - 12 * u); c.stroke(); text(c, '50 cm', W - 12 * u - sb / 2, H - 24 * u, u, MUTE, 11, 500);
  const k = st.beat;
  // uke's stance at this beat (from the reference): a dashed outline between uke's feet
  // uke's stance at this beat (from the reference): the area between uke's feet, just in front of uke's toes,
  // where O-goshi puts your feet. A dashed blue box (the legend under the map names it).
  const uk = k >= 0 ? m.ukeAt[k] : null;
  if (uk && m.stanceToward && ukeStands(uk)) {
    const S = stanceFrame(uk, m.stanceToward[k]), P = (l, f) => { const q = [S.a[0] + S.ex[0] * l + S.n[0] * (S.toe + f), S.a[1] + S.ex[1] * l + S.n[1] * (S.toe + f)]; return [tf.X(q), tf.Y(q)]; };
    const box = [P(-0.04, -0.15), P(S.w + 0.04, -0.15), P(S.w + 0.04, 0.3), P(-0.04, 0.3)];
    c.fillStyle = UKE + '.06)'; c.strokeStyle = UKE + '.45)'; c.setLineDash([5 * u, 4 * u]); c.lineWidth = 1.3 * u;
    c.beginPath(); box.forEach((q, i) => (i ? c.lineTo : c.moveTo).call(c, q[0], q[1])); c.closePath(); c.fill(); c.stroke(); c.setLineDash([]);
  }
  // the reference's steps and pivots, up to the beat after the current one
  const drawMoves = (moves, col, alpha) => {
    c.strokeStyle = col; c.fillStyle = col; c.globalAlpha = alpha; c.lineWidth = 2 * u;
    for (const mv of moves) {
      if (k >= 0 && mv.beat > k + 1) continue;
      if (mv.kind === 'step') { const a = [tf.X(mv.from), tf.Y(mv.from)], b = [tf.X(mv.to), tf.Y(mv.to)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, cut = Math.min(L * 0.3, 10 * u);
        arrow(c, a[0] + (b[0] - a[0]) / L * cut, a[1] + (b[1] - a[1]) / L * cut, b[0] - (b[0] - a[0]) / L * cut, b[1] - (b[1] - a[1]) / L * cut, u);
        const nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L, sg = mv.side === 'R' ? -1 : 1;
        text(c, 'step', (a[0] + b[0]) / 2 + nx * 11 * u * sg, (a[1] + b[1]) / 2 + ny * 11 * u * sg, u, col, 10, 600); }
      else { const cx = tf.X(mv.at), cy = tf.Y(mv.at), r = 0.11 * tf.s, s0 = mv.a0 + Math.PI, s1 = mv.a1 + Math.PI;
        c.beginPath(); c.arc(cx, cy, r, s0, s1, s1 < s0); c.stroke();
        const ex = cx + r * Math.cos(s1), ey = cy + r * Math.sin(s1), dir = s1 < s0 ? -1 : 1;
        arrow(c, ex - dir * Math.sin(s1) * -6 * u, ey - dir * Math.cos(s1) * 6 * u, ex, ey, u);
        const sm = (s0 + s1) / 2; text(c, 'pivot', cx + (r + 16 * u) * Math.cos(sm), cy + (r + 16 * u) * Math.sin(sm), u, col, 10, 600); }
    }
    c.globalAlpha = 1;
  };
  drawMoves(m.moves, GO, 0.75);
  if (m.mode === 'pair' && m.userMoves) drawMoves(m.userMoves, INK, 0.55);
  // green targets: the reference's feet at the current beat (and the next one, fainter)
  for (const [i, a] of [[k, 0.9], [k + 1, 0.35]]) {
    if (i < 0 || i >= m.targets.length) continue;
    for (const s of ['L', 'R']) { c.globalAlpha = a; soleShape(c, tf, m.targets[i][s], u); c.fillStyle = 'rgba(63,191,111,.18)'; c.fill(); c.setLineDash([4 * u, 3 * u]); c.strokeStyle = GO; c.lineWidth = 1.6 * u; c.stroke(); c.setLineDash([]); }
  }
  c.globalAlpha = 1;
  // your footprints at the current beat in Side by side: green, yellow or red by how far off they are
  if (m.mode === 'pair' && k >= 0) for (const s of ['L', 'R']) {
    // a wide coloured ring: your foot drawn on top still leaves it showing round the edge
    const col = PCOL[m.marks[k][s].color]; soleShape(c, tf, m.actual[k][s], u); c.strokeStyle = col; c.lineWidth = 7 * u; c.stroke();
    if (m.marks[k][s].color !== 'green') { const a = m.actual[k][s].c, b = m.targets[k][s].c; c.strokeStyle = col; c.setLineDash([3 * u, 3 * u]); c.lineWidth = 1.4 * u; c.beginPath(); c.moveTo(tf.X(a), tf.Y(a)); c.lineTo(tf.X(b), tf.Y(b)); c.stroke(); c.setLineDash([]); }
  }
  // uke's feet now: see-through blue
  if (st.uke) for (const s of ['L', 'R']) { const p = soleShape(c, tf, st.uke[s], u); c.fillStyle = UKE + '.22)'; c.fill(); c.strokeStyle = UKE + '.7)'; c.lineWidth = 1.2 * u; c.stroke(); text(c, 'uke ' + s, p[0], p[1], u, UKE + '.95)', 10, 600); }
  // your feet now (tori): solid, L with a red edge and R with a blue edge; a lifted foot is drawn hollow
  for (const s of ['L', 'R']) {
    const p = soleShape(c, tf, st.tori[s], u), up = st.toriLift[s];
    c.fillStyle = up ? 'rgba(242,245,251,.25)' : INK; c.fill(); c.strokeStyle = SIDE[s]; c.lineWidth = 2.2 * u; c.stroke();
    text(c, s, p[0], p[1], u, up ? INK : '#0a1220', 12, 700);
  }
  if (k >= 0) text(c, m.beats[k].name, 14 * u + 40 * u, 16 * u, u, INK, 13, 600);
  c.restore();
  return st;
}

// The map on the page: a canvas, a row of beat buttons and one line of words. onSeek(frame) is called when a
// beat is tapped; the player that owns the timeline moves, and calls setTime back.
export function mountFootMap(els) {
  let m = null, t = 0, raf = 0, shownBeat = -2;
  const cv = els.canvas, ctx = cv.getContext('2d');
  function paint() {
    raf = 0; if (!m || !ctx) return;
    const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), w = Math.max(1, Math.round(r.width * d)), h = Math.max(1, Math.round(r.height * d));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    const st = drawFootMap(ctx, w, h, m, t, d);
    if (st.beat !== shownBeat) {
      shownBeat = st.beat; els.info.textContent = beatSummary(m, st.beat) || 'Play or scrub to see the feet move.';
      for (const [i, b] of [...els.beats.children].entries()) b.setAttribute('aria-pressed', i === st.beat ? 'true' : 'false');
    }
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(paint); };
  new ResizeObserver(kick).observe(cv);
  return {
    load(model) {
      m = model; shownBeat = -2; els.beats.replaceChildren();
      if (!m) { els.info.textContent = 'The foot map needs 3D landmarks.'; ctx && ctx.clearRect(0, 0, cv.width, cv.height); return; }
      for (const b of m.beats) {
        const x = document.createElement('button'); x.type = 'button'; x.className = 'chip'; x.textContent = b.name; x.setAttribute('aria-pressed', 'false');
        x.addEventListener('click', () => els.onSeek && els.onSeek(m.mode === 'pair' ? b.uf : b.rf));
        els.beats.append(x);
      }
      t = m.range[0]; kick();
    },
    setTime(ft) { t = ft; kick(); },
    get model() { return m; }
  };
}
