// O-Goshi Coach: Side by side. Your tracked rep on a 3D judoka (left, or top on a phone held upright)
// next to the reference (right, or below), on one timeline: your frames, with the reference frame for each
// from the coach's alignment. Both pictures use one camera, so the scale and framing match. Your limbs are
// tinted green, yellow or red where they drift from the reference at that moment.
import { T } from './coach.js';
import { makeGL, make2D, sceneFor, VIEWS } from './sim3d.js';

const R2D = 180 / Math.PI;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = a => Math.hypot(a[0], a[1], a[2]);
function ang(J, a, b, c) { const u = sub(J[a], J[b]), v = sub(J[c], J[b]), d = len(u) * len(v); return d ? Math.acos(Math.max(-1, Math.min(1, dot(u, v) / d))) * R2D : NaN; }
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
const wrapD = a => { while (a > 180) a -= 360; while (a < -180) a += 360; return a; };

export const LIMBS = { armL: 'Left arm', armR: 'Right arm', legL: 'Left leg', legR: 'Right leg', torso: 'Trunk and hips' };
// How far each of your limbs is from the reference's, in degrees, from joint angles that do not depend on
// where either of you stands: elbow and shoulder for an arm, knee and hip for a leg, and for the trunk its
// lean from upright and the way the hips face (both of you face the same way at the start).
export function limbDrift(U, R) {
  const d = (a, b, c) => Math.abs(ang(U, a, b, c) - ang(R, a, b, c));
  const lean = J => { const v = sub(mid(J[11], J[12]), mid(J[23], J[24])); return Math.acos(Math.max(-1, Math.min(1, v[1] / (len(v) || 1)))) * R2D; };
  const yaw = J => Math.atan2(J[23][2] - J[24][2], J[23][0] - J[24][0]) * R2D;
  const out = {
    armL: Math.max(d(11, 13, 15), d(13, 11, 23)), armR: Math.max(d(12, 14, 16), d(14, 12, 24)),
    legL: Math.max(d(23, 25, 27), d(11, 23, 25)), legR: Math.max(d(24, 26, 28), d(12, 24, 26)),
    torso: Math.max(Math.abs(lean(U) - lean(R)), Math.abs(wrapD(yaw(U) - yaw(R))))
  };
  for (const k in out) if (!Number.isFinite(out[k])) out[k] = NaN;
  return out;
}
// The same thresholds as the coach's angle checks (coach.js T)
export const driftColor = deg => !Number.isFinite(deg) ? 'gray' : deg <= T.angleGreen ? 'green' : deg <= T.angleYellow ? 'yellow' : 'red';
export const TINT = { green: [0.25, 0.75, 0.44, 0.28], yellow: [0.95, 0.76, 0.19, 0.55], red: [1, 0.35, 0.3, 0.62] };

// The reference frame that your (fractional) frame t lines up with.
export function refFrameAt(map, t) {
  if (!map || !map.length) return 0;
  const f0 = Math.max(0, Math.min(map.length - 1, Math.floor(t))), f1 = Math.min(map.length - 1, f0 + 1), k = Math.max(0, Math.min(1, t - f0));
  return map[f0] + (map[f1] - map[f0]) * k;
}
// Drift for every frame of your rep in range, smoothed with a running median over 5 frames so the tint
// does not flicker on one noisy frame.
export function driftTrack(user, ref, map, range) {
  const raw = [], out = [];
  for (let f = range[0]; f <= range[1]; f++) raw.push(limbDrift(user.J[f], ref.J[Math.round(map[Math.min(map.length - 1, f)])]));
  const med = a => { const b = a.filter(Number.isFinite).sort((x, y) => x - y); return b.length ? b[Math.floor(b.length / 2)] : NaN; };
  for (let i = 0; i < raw.length; i++) { const o = {}; for (const k in LIMBS) o[k] = med(raw.slice(Math.max(0, i - 2), i + 3).map(r => r[k])); out.push(o); }
  return out;
}
// One line of words: the limbs that are off right now, worst first.
export function driftWords(dr) {
  if (!dr) return '';
  const off = Object.keys(LIMBS).filter(k => Number.isFinite(dr[k]) && dr[k] > T.angleGreen).sort((a, b) => dr[b] - dr[a]);
  if (!off.length) return 'Here your arms, legs and trunk are all within ' + T.angleGreen + '° of the reference.';
  return off.slice(0, 3).map(k => LIMBS[k] + ' about ' + Math.max(5, Math.round(dr[k] / 5) * 5) + '° off').join(', ') + '.';
}
export const tintFor = dr => { if (!dr) return null; const t = {}; for (const k in LIMBS) { const c = driftColor(dr[k]); if (c !== 'gray') t[k] = TINT[c]; } return t; };

// els: { canvases: [yours, reference], labels: [yours, reference], play, playIcon, scrub, time, drift, note,
//        speed: [data-cmprate buttons], views: [data-cmpview buttons], onTime(t) }
export function mountCompare(els) {
  const cvs = els.canvases, Rs = [null, null];
  let user = null, ref = null, map = null, fps = 30, range = [0, 0], t = 0, playing = false, rate = 0.5, raf = 0, last = 0, holdUntil = 0;
  let view = { ...VIEWS.angle }, yawExtra = 0, left = false, visible = false, dirty = true, track = null, phases = [], beats = [], lost = false;
  for (const cv of cvs) {
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; els.note.textContent = 'The 3D views are paused while the phone frees memory. They come back by themselves.'; }, false);
    cv.addEventListener('webglcontextrestored', () => { lost = false; Rs[0] = Rs[1] = null; els.note.textContent = ''; dirty = true; kick(); }, false);
  }
  const ensure = i => { if (!Rs[i]) { try { Rs[i] = makeGL(cvs[i]); } catch (e) { Rs[i] = null; } if (!Rs[i]) Rs[i] = make2D(cvs[i]); } return Rs[i]; };
  function size(cv) { const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), w = Math.max(1, Math.round(r.width * d)), h = Math.max(1, Math.round(r.height * d)); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } }
  const dr = () => track ? track[Math.max(0, Math.min(track.length - 1, Math.round(t) - range[0]))] : null;
  function render() {
    if (!user || !visible || lost) return;
    for (const cv of cvs) size(cv);
    // one aspect for both, so the shared camera frames them the same even if the boxes differ by a pixel
    const aspect = cvs[0].width / cvs[0].height, rf = refFrameAt(map, t), d = dr();
    const o = { aspect, yaw: view.yaw, pitch: view.pitch, yawExtra, left };
    try { ensure(0).draw(sceneFor(user, t, { ...o, others: [ref], tint: tintFor(d) })); } catch (e) { els.note.textContent = 'Your 3D view had trouble drawing (' + (e.message || e) + ').'; }
    try { ensure(1).draw(sceneFor(ref, rf, { ...o, others: [user] })); } catch (e) { els.note.textContent = 'The reference view had trouble drawing (' + (e.message || e) + ').'; }
    dirty = false;
    const f = Math.round(t), p = phases.filter(x => x.from <= f).pop(), b = beats.filter(x => x.f <= Math.round(rf)).pop();
    els.labels[0].textContent = 'You' + (p ? ' · ' + p.name : '');
    els.labels[0].dataset.color = p && !p.display ? p.color : '';
    els.labels[1].textContent = 'Reference' + (b ? ' · ' + b.name : '');
    els.drift.textContent = driftWords(d);
    if (+els.scrub.value !== f) els.scrub.value = f;
    els.time.textContent = ((f - range[0]) / fps).toFixed(2) + ' s';
    if (els.onTime) els.onTime(t);
  }
  function tick(now) {
    raf = 0; if (!visible) return;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0; last = now;
    if (playing) {
      if (now < holdUntil) {} else if (holdUntil) { holdUntil = 0; t = range[0]; }
      else { t += dt * fps * rate; if (t >= range[1]) { t = range[1]; holdUntil = now + 700; } }
      dirty = true;
    }
    if (dirty) render();
    if (playing || dirty) kick();
  }
  function kick() { if (!raf && visible) raf = requestAnimationFrame(tick); }
  function setPlaying(on) {
    playing = on && !!user; last = 0;
    els.playIcon.innerHTML = playing ? '<path d="M6 5h4v14H6zM14 5h4v14h-4z"/>' : '<path d="M8 5v14l11-7z"/>';
    els.play.setAttribute('aria-label', playing ? 'Pause side by side' : 'Play side by side');
    kick();
  }
  els.play.addEventListener('click', () => { if (!playing && t >= range[1]) t = range[0]; setPlaying(!playing); });
  els.scrub.addEventListener('input', () => { setPlaying(false); t = +els.scrub.value; dirty = true; kick(); });
  for (const b of els.speed) b.addEventListener('click', () => { rate = +b.dataset.cmprate; for (const o of els.speed) o.setAttribute('aria-pressed', o === b); });
  for (const b of els.views) b.addEventListener('click', () => { view = { ...VIEWS[b.dataset.cmpview] }; yawExtra = 0; for (const o of els.views) o.setAttribute('aria-pressed', o === b); dirty = true; kick(); });
  // drag sideways on either picture to walk round both bodies together
  for (const cv of cvs) {
    let drag = null;
    cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, y0: yawExtra }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', e => { if (!drag) return; yawExtra = drag.y0 - (e.clientX - drag.x) * 0.012; dirty = true; kick(); });
    for (const ev of ['pointerup', 'pointercancel']) cv.addEventListener(ev, () => { drag = null; });
  }
  const io = new IntersectionObserver(es => { for (const e of es) e.target._vis = e.isIntersecting; visible = cvs.some(c => c._vis); if (visible) { dirty = true; last = 0; kick(); } });
  const ro = new ResizeObserver(() => { dirty = true; kick(); });
  for (const cv of cvs) { io.observe(cv); ro.observe(cv); }
  return {
    // model: a foot-map model in Side by side mode (footmap.js footModel with a rep), which holds your
    // motion already moved and scaled onto the reference's mat. res: the coach's result for this rep.
    load(model, res, opts = {}) {
      setPlaying(false);
      if (!model || model.mode !== 'pair') { user = ref = null; return false; }
      map = model.map; fps = model.user.fps; range = model.range.slice(); left = !!opts.left;
      user = model.user; user.range = range; user._fit = null;
      const r0 = Math.round(refFrameAt(map, range[0])), r1 = Math.round(refFrameAt(map, range[1]));
      ref = { ...model.ref, range: [Math.min(r0, r1), Math.max(r0, r1)], _fit: null };
      user.cen = ref.cen;
      phases = res && res.ok ? res.phases : []; beats = (model.beats || []).map(b => ({ name: b.name, f: b.rf }));
      track = driftTrack(user, ref, map, range);
      els.scrub.min = range[0]; els.scrub.max = range[1]; els.scrub.disabled = false; els.play.disabled = false;
      t = range[0]; dirty = true; kick();
      return true;
    },
    seek(f) { if (!user) return; setPlaying(false); t = Math.max(range[0], Math.min(range[1], f)); dirty = true; kick(); if (els.onTime) els.onTime(t); },
    pause() { setPlaying(false); },
    get time() { return t; },
    get loaded() { return !!user; }
  };
}
