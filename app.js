// O-Goshi Coach: clip player, pose tracking (Eye), live camera and offline install,
// skeleton-only saving and History, Ghost reference and Coach scoring.
// Everything runs on the phone. Clips and recordings stay in this browser; nothing is uploaded.
// Saved reps hold skeleton landmarks only, never video.
import { fillGaps, prepare, score, packFrame, unpackFrame, mirrorFrame, yawOf, rotY, validateSkeleton, FORMAT } from './coach.js';
import { buildReference } from './reference.js';
import * as store from './store.js';
import { cueVisual, keyMs } from './visuals.js';
import { drawTip } from './tipviz.js';
import { mountSim } from './sim3d.js';
import { footModel, mountFootMap } from './footmap.js';
import { mountCompare } from './compare.js';

const APP_VERSION = '0.9.1';
const $ = id => document.getElementById(id);
const v = $('v'), file = $('file'), scrub = $('scrub'), screen = $('screen');

/* ---- glass tab bar: one section on screen at a time ---- */
const TAB_NAMES = { replay: 'Replay', coach: 'Coach', sim: 'Simulation', hist: 'History' };
let tab = 'replay';
function showTab(t, opts = {}) {
  if (!TAB_NAMES[t]) t = 'replay';
  const moved = t !== tab; tab = t; document.body.dataset.view = t;
  for (const b of document.querySelectorAll('.tab[data-tab]')) { const on = b.dataset.tab === t; b.setAttribute('aria-selected', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; }
  for (const el of document.querySelectorAll('[data-pane]')) el.classList.toggle('off', el.dataset.pane !== t);
  $('tabTitle').textContent = TAB_NAMES[t];
  if (moved && !opts.keepScroll) window.scrollTo(0, 0);
}
for (const b of document.querySelectorAll('.tab[data-tab]')) {
  b.addEventListener('click', () => showTab(b.dataset.tab));
  b.addEventListener('keydown', e => {
    const all = [...document.querySelectorAll('.tab[data-tab]')], i = all.indexOf(b), d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return; e.preventDefault(); e.stopPropagation(); const n = all[(i + d + all.length) % all.length]; showTab(n.dataset.tab); n.focus();
  });
}
showTab('replay');
let fps = 30, auto = true, cur = 0, total = 1, url = null, pending = null, seeking = false, dragging = false;
// mode: 'none' (nothing open), 'video' (a clip or recording), 'skel' (a saved skeleton, no video)
let mode = 'none', rep = null, skelPlay = null, isRecording = false;
const COMMON = [24, 25, 30, 48, 50, 60, 120, 240];
const fmt = t => { t = Math.max(0, t || 0); const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + s.toFixed(2).padStart(5, '0'); };
const timeOf = f => Math.min((f + 0.5) / fps, Math.max(0, v.duration - 0.001));
const dims = () => mode === 'skel' && rep ? { w: rep.video.width, h: rep.video.height } : { w: v.videoWidth, h: v.videoHeight };
const kb = n => n < 1024 * 1024 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toFixed(1) + ' MB';

/* ---- Pose engine files, served from this site (fetched from the official sources at deploy time) ---- */
const MP_VER = '1.2.3';
const MP_BASE = new URL('mediapipe/' + MP_VER + '/', location.href).href;
const MODEL_URL = new URL('models/pose_landmarker_full-4eaa5eb7.task', location.href).href;

/* cache[f]: undefined = not tracked yet, null = no pose found, {p, w, interp?} = 33 landmarks
   p: normalized image coords [x, y, z, visibility]; w: world coords in metres [x, y, z]. */
let cache = [], vision = null, fileset = null, lm = null, lmMode = '', modelBytes = null;
let analysing = false, stopReq = false, runId = 0, ts = 0, clipReady = false, skelOn = true, useRvfc = null;
let gaps = { filled: [], missing: [] };
let live = null; // live camera state
const msg = e => e && e.message ? e.message : (e && e.type ? e.type + ' event' : String(e));
const diag = [];
function log(s) { diag.push(s); $('diag').textContent = diag.slice(-16).join('\n'); }
// The model status line under the video: shown with the Open and Record buttons, and whenever something went wrong.
function pstat(s, bad) { const e = $('pStat'); e.textContent = s; e.classList.toggle('bad', !!bad); e.hidden = !bad && e.dataset.quiet === '1'; }
const nextTs = step => (ts = Math.max(ts + (step || 1), performance.now()));

/* ---- settings kept on this phone ---- */
const SETTINGS_KEY = 'ogc-settings';
const settings = Object.assign({ side: 'right', ghost: 'beside', timing: 'dtw', refId: 'builtin-parametric' }, (() => { try { return JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {}; } catch (_) { return {}; } })());
const saveSettings = () => { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (_) {} };

/* ---- drawing ---- */
const ov = $('ov'), ctx = ov.getContext('2d'), cov = $('cov'), cc = cov.getContext('2d'), phs = $('phs'), pc = phs.getContext('2d');
const LEFT = new Set([1, 2, 3, 7, 9, 11, 13, 15, 17, 19, 21, 23, 25, 27, 29, 31]);
const EDGES = [[0,1],[1,2],[2,3],[3,7],[0,4],[4,5],[5,6],[6,8],[9,10],[11,12],[11,23],[12,24],[23,24],[11,13],[13,15],[15,17],[15,19],[15,21],[17,19],[12,14],[14,16],[16,18],[16,20],[16,22],[18,20],[23,25],[25,27],[27,29],[27,31],[29,31],[24,26],[26,28],[28,30],[28,32],[30,32]];
const COL = ['#ffffff', '#ff5a4e', '#72b8ff'];
const GHOST = '#ffd34d';
const PH_COL = { green: '#3fbf6f', yellow: '#f2c230', red: '#ff5a4e', gray: '#8a90a8' };
const side = i => i === 0 ? 0 : LEFT.has(i) ? 1 : 2;
function sizeOv() { const r = screen.getBoundingClientRect(), d = devicePixelRatio || 1; ov.width = Math.round(r.width * d); ov.height = Math.round(r.height * d); placeVideo(); }
// What the screen shows, in the video's pixels. Normally the whole video; widened when the Ghost or your
// skeleton reaches past its edges, and for a saved skeleton the skeleton itself, so nothing is cut off.
let viewBox = null;
function fitBox(box, vw, vh) {
  const W = ov.width, H = ov.height, bw = box[2] - box[0], bh = box[3] - box[1], s = Math.min(W / bw, H / bh);
  return { s, ox: (W - bw * s) / 2 - box[0] * s, oy: (H - bh * s) / 2 - box[1] * s, dw: vw * s, dh: vh * s };
}
function fitRect(vw, vh) { return fitBox(viewBox || [0, 0, vw, vh], vw, vh); }
function computeView() {
  viewBox = null;
  const D = dims();
  if (!D.w || !cache.length || analysing || live) { placeVideo(); return; }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (x, y) => { if (!Number.isFinite(x) || !Number.isFinite(y)) return; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); };
  for (let f = 0; f < total; f++) {
    const p = viewFrame(f); if (p) for (const q of p.p) if (q[3] >= 0.3) add(q[0] * D.w, q[1] * D.h);
    if (skelOn) { const g = ghostAt(f); if (g) for (const q of g) add(q[0], q[1]); }
  }
  if (Number.isFinite(x0)) {
    // keep a margin around the bodies, then never zoom out further than 1.5 times the video
    const pad = 0.07 * Math.max(y1 - y0, x1 - x0);
    x0 = Math.max(x0 - pad, -0.5 * D.w); x1 = Math.min(x1 + pad, 1.5 * D.w); y0 = Math.max(y0 - pad, -0.5 * D.h); y1 = Math.min(y1 + pad, 1.5 * D.h);
    if (mode === 'video') viewBox = [Math.min(0, x0), Math.min(0, y0), Math.max(D.w, x1), Math.max(D.h, y1)];
    else viewBox = [x0, y0, x1, y1];
    if (mode === 'video' && viewBox[0] === 0 && viewBox[1] === 0 && viewBox[2] === D.w && viewBox[3] === D.h) viewBox = null;
  }
  placeVideo();
}
// The video element sits exactly under the skeleton drawing, at the same scale.
let placed = '';
function placeVideo() {
  if (mode !== 'video' || !v.videoWidth || !ov.width) { if (placed) { v.removeAttribute('style'); placed = ''; } return; }
  const X = fitRect(v.videoWidth, v.videoHeight), d = devicePixelRatio || 1;
  const key = [X.ox / d, X.oy / d, X.dw / d, X.dh / d].map(n => n.toFixed(1)).join(',');
  if (key === placed) return; placed = key;
  Object.assign(v.style, { left: X.ox / d + 'px', top: X.oy / d + 'px', width: X.dw / d + 'px', height: X.dh / d + 'px' });
}
// pts: 33 x [x px, y px, visibility] in the video's pixel space
function drawPose(pts, vw, vh, style = {}) {
  const { s, ox, oy } = style.fit || fitRect(vw, vh), d = devicePixelRatio || 1;
  const P = pts.map(q => [ox + q[0] * s, oy + q[1] * s, q[2]]);
  ctx.lineWidth = (style.width || 3) * d; ctx.lineCap = 'round';
  ctx.setLineDash(style.dash ? [7 * d, 6 * d] : []);
  const base = style.alpha ?? 1;
  for (const [a, b] of EDGES) {
    const sa = side(a), sb = side(b);
    ctx.globalAlpha = base * (Math.min(P[a][2], P[b][2]) < .5 ? .35 : 1);
    ctx.strokeStyle = style.color || COL[sa === sb ? sa : 0];
    ctx.beginPath(); ctx.moveTo(P[a][0], P[a][1]); ctx.lineTo(P[b][0], P[b][1]); ctx.stroke();
  }
  ctx.setLineDash([]);
  if (!style.noDots) for (let i = 0; i < 33; i++) { ctx.globalAlpha = base * (P[i][2] < .5 ? .35 : 1); ctx.fillStyle = style.color || COL[side(i)]; ctx.beginPath(); ctx.arc(P[i][0], P[i][1], (i < 11 ? 2.5 : 4) * d, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
}
const toPx = (fr, D) => fr.p.map(q => [q[0] * D.w, q[1] * D.h, q[3]]);
function viewFrame(f) { return coach.user && coach.user.display ? coach.user.display[f] : cache[f]; }
function draw() {
  if (live) return;
  ctx.clearRect(0, 0, ov.width, ov.height);
  const tag = $('ptag'), D = dims();
  if (!D.w || !cache.length) { tag.hidden = true; return; }
  if (mode === 'skel') { const { ox, oy, dw, dh } = fitRect(D.w, D.h); ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = 1; ctx.strokeRect(ox + .5, oy + .5, dw - 1, dh - 1); }
  if (skelOn) { const g = ghostAt(cur); if (g) drawPose(g, D.w, D.h, { color: GHOST, alpha: settings.ghost === 'over' ? .55 : .8, width: settings.ghost === 'over' ? 5 : 3, noDots: true }); }
  const p = viewFrame(cur);
  tag.className = 'ptag';
  if (!skelOn) { tag.hidden = true; return; }
  if (!p) { tag.hidden = false; tag.textContent = p === null ? 'No pose' : 'Not tracked'; tag.classList.toggle('miss', p === null); return; }
  if (p.interp) { tag.hidden = false; tag.textContent = 'Estimate'; tag.classList.add('fill'); }
  else if (p.swap) { tag.hidden = false; tag.textContent = 'Left/right fixed'; tag.classList.add('swap'); }
  else tag.hidden = true;
  drawPose(toPx(p, D), D.w, D.h, { dash: !!p.interp });
}
function drawCov() {
  const d = devicePixelRatio || 1, w = Math.round(cov.clientWidth * d), h = Math.round(cov.clientHeight * d);
  if (cov.width !== w) cov.width = w; if (cov.height !== h) cov.height = h;
  cc.clearRect(0, 0, w, h); if (!cache.length) return;
  for (let f = 0; f < total; f++) {
    const p = cache[f]; cc.fillStyle = p === undefined ? 'rgba(255,255,255,.14)' : p ? (p.interp ? '#f2c230' : 'rgba(255,255,255,.9)') : '#ff5a4e';
    const x0 = Math.floor(f / total * w), x1 = Math.max(x0 + 1, Math.floor((f + 1) / total * w)); cc.fillRect(x0, 0, x1 - x0, h);
  }
}
function drawPhases() {
  const wrap = $('phsWrap'), r = coach.res;
  wrap.hidden = !(r && r.ok);
  if (wrap.hidden) return;
  const d = devicePixelRatio || 1, w = Math.round(phs.clientWidth * d), h = Math.round(phs.clientHeight * d);
  if (phs.width !== w) phs.width = w; if (phs.height !== h) phs.height = h;
  pc.clearRect(0, 0, w, h);
  const band = (a, b, col) => { if (b < a) return; const x0 = Math.floor(a / total * w), x1 = Math.max(x0 + 1, Math.floor((b + 1) / total * w)); pc.fillStyle = col; pc.fillRect(x0, 0, x1 - x0, h); };
  pc.globalAlpha = .6; band(r.cal.start, r.cal.end, '#72b8ff'); pc.globalAlpha = 1;
  for (const p of r.phases) band(p.from, p.to, PH_COL[p.color]);
  for (const p of r.phases) { const x = Math.floor(p.from / total * w); pc.fillStyle = 'rgba(5,7,26,.9)'; pc.fillRect(x, 0, Math.max(1, d), h); }
}
function summary() {
  const el = $('summary'); if (!cache.length) { el.textContent = ''; $('again').hidden = true; return; }
  let done = 0, hit = 0, fill = 0, g = null; const miss = [];
  for (let f = 0; f < total; f++) { const p = cache[f]; if (p === undefined) { g = null; continue; } done++; if (p) { if (p.interp) fill++; else hit++; g = null; } else if (g && g[1] === f - 1) g[1] = f; else { g = [f, f]; miss.push(g); } }
  $('again').hidden = analysing || done >= total || mode === 'skel';
  $('acts').hidden = ![...$('acts').children].some(e => !e.hidden);
  if (!done) { el.textContent = ''; return; }
  const rng = ([a, b]) => a === b ? 'frame ' + (a + 1) : 'frames ' + (a + 1) + '–' + (b + 1);
  let t = 'Pose found in ' + hit + ' of ' + done + ' frames' + (done < total ? ' (' + (total - done) + ' not tracked yet)' : '') + '.';
  if (fill) { const fl = []; for (let f = 0; f < total; f++) if (cache[f] && cache[f].interp) fl.push(f); t += ' Filled in ' + (fl.length <= 4 ? fl.map(f => 'frame ' + (f + 1)).join(', ') : fl.length + ' frames') + ' from the frames on either side (estimates, drawn dashed).'; }
  t += miss.length ? ' Missed ' + miss.slice(0, 6).map(rng).join(', ') + (miss.length > 6 ? ' and more' : '') + '.' : (fill ? '' : ' No missed frames.');
  if (coach.user && coach.user.swapped && coach.user.swapped.length) t += ' Left and right were swapped back on ' + coach.user.swapped.length + ' frame' + (coach.user.swapped.length > 1 ? 's' : '') + ' (an automatic fix; check them).';
  el.textContent = t;
}
new ResizeObserver(() => { sizeOv(); draw(); drawCov(); drawPhases(); }).observe(screen);

/* ---- what the video window shows: exactly one state at a time ----
   empty: open a clip or record · camera: length, start, close · tracking: progress and Stop
   replay: video, skeleton, Ghost and the controls under it · saved: a saved skeleton and its History actions */
function uiState() { if (live) return 'camera'; if (analysing) return 'tracking'; if (mode === 'skel') return 'saved'; if (mode === 'video') return 'replay'; return 'empty'; }
function applyState() {
  const st = uiState(), replaying = st === 'replay' || st === 'saved';
  screen.dataset.state = st;
  $('empty').hidden = st !== 'empty';
  $('camBar').hidden = st !== 'camera';
  if (st !== 'camera') $('camCount').hidden = true;
  $('prog').hidden = st !== 'tracking';
  $('replayCtl').hidden = !replaying;
  cam.hidden = st !== 'camera';
  v.hidden = !(mode === 'video' && st !== 'camera' && v.getAttribute('src'));
  $('badge').hidden = !(replaying || st === 'tracking');
  if (!replaying) $('ptag').hidden = true;
  $('closeClip').hidden = st !== 'replay';
  $('save').hidden = !(st === 'replay' && $('save').getAttribute('href'));
  $('closeRep').hidden = $('toHist').hidden = st !== 'saved';
  if (st !== 'replay') $('again').hidden = true;
  $('acts').hidden = ![...$('acts').children].some(e => !e.hidden);
  const ps = $('pStat'); ps.dataset.quiet = st === 'empty' ? '' : '1'; ps.hidden = st !== 'empty' && !ps.classList.contains('bad');
}

/* ---- clip player ---- */
function show() {
  applyState();
  // short enough to fit beside the tag on the narrowest iPhone
  $('badge').textContent = (mode === 'skel' ? 'Saved · ' : 'Frame ') + (cur + 1) + ' / ' + total;
  $('dFrame').textContent = (cur + 1) + ' / ' + total;
  $('dTime').textContent = fmt(cur / fps);
  $('tcur').textContent = fmt(cur / fps);
  if (!dragging) scrub.value = cur;
  draw();
}
function seekFrame(f, fast) {
  cur = Math.max(0, Math.min(total - 1, f)); show();
  if (mode !== 'video') return;
  if (seeking) { pending = [cur, fast]; return; }
  seeking = true; const t = timeOf(cur);
  if (fast && v.fastSeek) v.fastSeek(t); else v.currentTime = t;
}
v.addEventListener('seeked', () => { seeking = false; if (pending) { const p = pending; pending = null; seekFrame(p[0], p[1]); } });
function setFps(n) { fps = n; total = Math.max(1, Math.round(v.duration * fps)); scrub.max = total - 1; $('dFps').textContent = n + ' fps' + (auto ? ' (auto)' : ''); cur = Math.min(cur, total - 1); show(); }
function detectFps() {
  return new Promise(res => {
    if (!('requestVideoFrameCallback' in v)) return res(30);
    const stamps = []; let done = false;
    const finish = () => {
      if (done) return; done = true; v.pause();
      const d = []; for (let i = 1; i < stamps.length; i++) { const x = stamps[i] - stamps[i - 1]; if (x > 0) d.push(x); }
      d.sort((a, b) => a - b); const med = d.length ? d[Math.floor(d.length / 2)] : 1 / 30; const raw = 1 / med;
      res(COMMON.reduce((a, b) => Math.abs(b - raw) < Math.abs(a - raw) ? b : a));
    };
    const cb = (now, meta) => { stamps.push(meta.mediaTime); if (stamps.length >= 14) finish(); else v.requestVideoFrameCallback(cb); };
    v.requestVideoFrameCallback(cb);
    v.play().catch(() => finish());
    setTimeout(finish, 1500);
  });
}
function enable(on) { for (const id of ['back', 'play', 'fwd']) $(id).disabled = !on; scrub.disabled = !on; }
function resetPose() { runId++; stopReq = false; cache = []; gaps = { filled: [], missing: [] }; $('saveCard').hidden = true; clearCoach(); computeView(); summary(); drawCov(); draw(); }
function stopSkelPlay() { if (skelPlay) { cancelAnimationFrame(skelPlay.raf); skelPlay = null; setPlayIcon(false); } }
function pausePlayback() { if (mode === 'skel') stopSkelPlay(); else v.pause(); }
// Removes the video from the app: stops it, drops the in-memory file, hides the Files link.
function clearVideo() {
  v.pause(); seeking = false; pending = null;
  v.removeAttribute('src'); v.load();
  if (url) { URL.revokeObjectURL(url); url = null; }
  const s = $('save'); s.hidden = true; s.removeAttribute('href');
  clipReady = false; v.hidden = true;
}
function emptyState() {
  mode = 'none'; rep = null; stopSkelPlay(); resetPose();
  $('emptyMsg').hidden = true;
  enable(false); screen.classList.remove('portrait'); applyState();
  $('tcur').textContent = $('tdur').textContent = fmt(0); scrub.max = 0;
  for (const id of ['dFrame', 'dTime', 'dFps', 'dSize']) $(id).textContent = '–';
  $('fps').disabled = false;
  renderHistory();
}
function loadClip(blob) {
  stopSkelPlay(); rep = null; mode = 'video';
  if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(blob);
  clipReady = false; v.src = url; resetPose(); $('fps').disabled = false;
  enable(false); applyState(); $('badge').textContent = 'Loading…';
  v.load();
  renderHistory();
}
file.addEventListener('change', () => {
  const f = file.files && file.files[0]; if (!f) return;
  $('save').hidden = true; loadClip(f); file.value = '';
});
// Recordings from MediaRecorder can report an unknown duration until the end is read.
function fixDuration() {
  if (isFinite(v.duration)) return Promise.resolve();
  return new Promise(res => {
    const done = () => { v.removeEventListener('durationchange', on); clearTimeout(t); v.currentTime = 0; res(); };
    const on = () => { if (isFinite(v.duration)) done(); };
    const t = setTimeout(done, 4000);
    v.addEventListener('durationchange', on); v.currentTime = 1e7;
  });
}
v.addEventListener('loadedmetadata', async () => {
  if (mode !== 'video') return;
  await fixDuration();
  $('tdur').textContent = fmt(v.duration);
  $('dSize').textContent = v.videoWidth + '×' + v.videoHeight;
  screen.classList.toggle('portrait', v.videoHeight > v.videoWidth);
  cur = 0; setFps(30);
  if (auto) { const r = v.playbackRate; v.playbackRate = 1; const n = await detectFps(); v.playbackRate = r; setFps(n); }
  else setFps(fps);
  seekFrame(0); enable(true);
  clipReady = true; sizeOv(); maybeAnalyse();
});
v.addEventListener('error', () => {
  if (mode !== 'video' || !v.getAttribute('src')) return;
  clearVideo(); emptyState();
  const m = $('emptyMsg'); m.textContent = 'That clip could not be opened. Try another one.'; m.hidden = false;
});
function track() {
  if (v.paused) return; cur = Math.min(total - 1, Math.floor(v.currentTime * fps)); show();
  if ('requestVideoFrameCallback' in v) v.requestVideoFrameCallback((n, m) => { cur = Math.min(total - 1, Math.floor(m.mediaTime * fps)); show(); track(); }); else requestAnimationFrame(track);
}
const icon = $('playIcon');
function setPlayIcon(playing) {
  icon.innerHTML = playing ? '<path d="M6 5h4v14H6zM14 5h4v14h-4z"/>' : '<path d="M8 5v14l11-7z"/>';
  $('play').setAttribute('aria-label', playing ? 'Pause' : 'Play');
}
v.addEventListener('play', () => { setPlayIcon(true); track(); });
v.addEventListener('pause', () => { setPlayIcon(false); if (analysing || mode !== 'video') return; cur = Math.min(total - 1, Math.floor(v.currentTime * fps)); show(); });
v.addEventListener('ended', () => { cur = total - 1; show(); });
let rate = 1;
function skelTick(now) {
  if (!skelPlay) return;
  const f = skelPlay.f0 + Math.floor((now - skelPlay.t0) / 1000 * fps * rate);
  if (f >= total - 1) { cur = total - 1; show(); stopSkelPlay(); return; }
  if (f !== cur) { cur = f; show(); }
  skelPlay.raf = requestAnimationFrame(skelTick);
}
function toggle() {
  if (analysing || live) return;
  if (mode === 'skel') {
    if (skelPlay) { stopSkelPlay(); return; }
    if (cur >= total - 1) cur = 0;
    skelPlay = { f0: cur, t0: performance.now(), raf: 0 }; setPlayIcon(true); skelPlay.raf = requestAnimationFrame(skelTick); return;
  }
  if (v.paused) { if (cur >= total - 1) seekFrame(0); v.play().catch(() => {}); } else v.pause();
}
$('play').addEventListener('click', toggle);
function holdStep(btn, d) {
  let t1 = null, t2 = null;
  const stop = () => { clearTimeout(t1); clearInterval(t2); t1 = t2 = null; };
  btn.addEventListener('pointerdown', e => { if (btn.disabled) return; e.preventDefault(); pausePlayback(); seekFrame(cur + d); t1 = setTimeout(() => { t2 = setInterval(() => seekFrame(cur + d), 110); }, 380); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) btn.addEventListener(ev, stop);
  btn.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); pausePlayback(); seekFrame(cur + d); } });
}
holdStep($('back'), -1); holdStep($('fwd'), 1);
scrub.addEventListener('pointerdown', () => { dragging = true; pausePlayback(); });
scrub.addEventListener('input', () => { pausePlayback(); seekFrame(+scrub.value, true); });
scrub.addEventListener('change', () => { dragging = false; seekFrame(+scrub.value, false); });
for (const c of document.querySelectorAll('.chip[data-rate]')) c.addEventListener('click', () => {
  rate = +c.dataset.rate; v.playbackRate = rate;
  if (skelPlay) { skelPlay.f0 = cur; skelPlay.t0 = performance.now(); }
  for (const o of document.querySelectorAll('.chip[data-rate]')) o.setAttribute('aria-pressed', o === c);
});
$('fps').addEventListener('change', async e => {
  if (mode !== 'video' || !v.duration || analysing) return;
  if (e.target.value === 'auto') { auto = true; v.pause(); const n = await detectFps(); setFps(n); }
  else { auto = false; setFps(+e.target.value); }
  resetPose(); seekFrame(cur); maybeAnalyse();
});
document.addEventListener('keydown', e => {
  if (tab !== 'replay' || mode === 'none' || analysing || live || /^(SELECT|TEXTAREA|INPUT)$/.test(e.target.tagName)) return;
  if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); toggle(); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); pausePlayback(); seekFrame(cur - 1); }
  else if (e.key === 'ArrowRight') { e.preventDefault(); pausePlayback(); seekFrame(cur + 1); }
});

/* ---- pose model ---- */
async function fetchModel() {
  const r = await fetch(MODEL_URL);
  if (!r.ok) throw new Error('model download failed (' + r.status + ')');
  const len = +r.headers.get('Content-Length') || 9398198;
  if (!r.body || !r.body.getReader) return new Uint8Array(await r.arrayBuffer());
  const rd = r.body.getReader(), parts = []; let got = 0;
  for (;;) {
    const { done, value } = await rd.read(); if (done) break;
    parts.push(value); got += value.length;
    pstat('Loading the pose model · ' + (got / 1048576).toFixed(1) + ' of ' + (len / 1048576).toFixed(1) + ' MB');
  }
  const out = new Uint8Array(got); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
async function makeLm(only) {
  if (!vision) { vision = await import(MP_BASE + 'vision_bundle.mjs'); log('Engine code loaded (tasks-vision ' + MP_VER + ')'); }
  if (!fileset) fileset = await vision.FilesetResolver.forVisionTasks(MP_BASE.slice(0, -1));
  if (lm) { try { lm.close(); } catch (_) {} lm = null; }
  for (const d of only ? [only] : ['GPU', 'CPU']) {
    try {
      lm = await vision.PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetBuffer: modelBytes.slice(), delegate: d },
        runningMode: 'VIDEO', numPoses: 1,
        minPoseDetectionConfidence: .5, minPosePresenceConfidence: .5, minTrackingConfidence: .5
      });
      lmMode = d; log('Pose model running on ' + d); return;
    } catch (e) { log(d + ' start failed: ' + msg(e)); }
  }
  throw new Error('The pose model could not start');
}
async function init() {
  try {
    modelBytes = await fetchModel(); log('Model loaded (' + (modelBytes.length / 1048576).toFixed(1) + ' MB)');
    pstat('Starting the pose model…');
    await makeLm();
    pstat(lmMode === 'GPU' ? 'Pose model ready.' : 'Pose model ready (running on CPU, so tracking is slower).');
    maybeAnalyse();
  } catch (e) {
    log('Start failed: ' + msg(e));
    pstat(navigator.onLine === false ? 'The pose model isn’t saved on this phone yet. Open the app once while online.' : 'The pose model could not start. Open Engine details below. Saved reps in History still replay.', true);
  }
}
function pack(r) {
  const a = r && r.landmarks && r.landmarks[0]; let out = null;
  if (a) { const w = r.worldLandmarks && r.worldLandmarks[0]; out = { p: a.map(q => [q.x, q.y, q.z, q.visibility ?? 1]), w: w ? w.map(q => [q.x, q.y, q.z]) : null }; }
  try { r && r.close && r.close(); } catch (_) {}
  return out;
}
async function detect(el, step) {
  try { return pack(lm.detectForVideo(el, nextTs(step))); }
  catch (e) { log('Tracking error on ' + lmMode + ': ' + msg(e)); if (lmMode !== 'GPU') throw e; await makeLm('CPU'); return pack(lm.detectForVideo(el, nextTs(step))); }
}
function grab(t) {
  return new Promise(res => {
    let seeked = false, framed = useRvfc === false || !('requestVideoFrameCallback' in v), done = false, to2 = 0;
    const fin = () => { if (done) return; done = true; v.removeEventListener('seeked', onS); clearTimeout(to1); clearTimeout(to2); res(); };
    const check = () => { if (seeked && framed) fin(); };
    const onS = () => { seeked = true; if (!framed) to2 = setTimeout(() => { if (useRvfc === null) useRvfc = false; framed = true; check(); }, useRvfc ? 300 : 150); check(); };
    if (!framed) v.requestVideoFrameCallback(() => { if (done) return; useRvfc = true; framed = true; check(); });
    const to1 = setTimeout(fin, 3000);
    v.addEventListener('seeked', onS); v.currentTime = t;
  });
}
function progress(n) { const pc2 = Math.round(n / total * 100); $('pbar').style.width = pc2 + '%'; $('ptxt').textContent = 'Finding your pose · ' + pc2 + '%'; }
function maybeAnalyse() {
  if (mode !== 'video' || !lm || !clipReady || analysing || live || !v.duration) return;
  if (cache.length === total && !cache.includes(undefined)) return;
  analyse();
}
async function analyse() {
  const my = ++runId; analysing = true; stopReq = false; v.pause(); enable(false); $('fps').disabled = true; $('again').hidden = true; $('saveCard').hidden = true;
  if (cache.length !== total) cache = new Array(total);
  viewBox = null; placeVideo(); applyState(); progress(0);
  let failed = null;
  try {
    for (let f = 0; f < total; f++) {
      if (my !== runId || stopReq) break;
      if (cache[f] !== undefined) continue;
      await grab(timeOf(f));
      if (my !== runId || stopReq) break;
      cache[f] = await detect(v, 1000 / fps);
      cur = f; show(); progress(f + 1); if (f % 4 === 0) drawCov();
    }
  } catch (e) { failed = e; log('Tracking stopped: ' + msg(e)); }
  analysing = false; $('fps').disabled = false;
  if (my !== runId) { maybeAnalyse(); return; }
  applyState();
  const complete = cache.length === total && !cache.includes(undefined);
  if (complete) {
    // Fill short runs of missed frames (like one missed frame) and mark them as estimates.
    const g = fillGaps(cache, fps); cache = g.frames; gaps = { filled: g.filled, missing: g.missing };
    runCoach();
    offerSave();
  }
  computeView(); drawCov(); summary();
  if (failed) pstat('Tracking stopped on an error. Open Engine details below.', true);
  enable(true); seekFrame(stopReq || failed ? cur : (coach.res && coach.res.ok ? coach.res.ph.onset : 0));
}
$('pstop').addEventListener('click', () => { stopReq = true; });
$('again').addEventListener('click', () => maybeAnalyse());
$('skel').addEventListener('click', () => { skelOn = !skelOn; $('skel').setAttribute('aria-pressed', skelOn); computeView(); draw(); });
$('copy').addEventListener('click', () => {
  if (!navigator.clipboard) return;
  navigator.clipboard.writeText(diag.join('\n')).then(() => { $('copy').textContent = 'Copied'; }, () => { $('copy').textContent = 'Copy not allowed here'; });
});

/* ---- Coach and Ghost ---- */
const coach = { user: null, res: null, ref: null, refPrep: null, refDisp: null, yawU0: NaN, yawR0: NaN };
const refs = new Map(); // id -> full reference object
refs.set('builtin-parametric', buildReference());
function clearCoach() { coach.user = null; coach.res = null; renderCoach(); drawPhases(); }
function circMean(a) { let x = 0, y = 0; for (const d of a) { x += Math.cos(d * Math.PI / 180); y += Math.sin(d * Math.PI / 180); } return Math.atan2(y, x) * 180 / Math.PI; }
function prepRef() {
  const r = refs.get(settings.refId) || refs.get('builtin-parametric');
  if (coach.ref === r && coach.refSide === settings.side && coach.refPrep) return;
  coach.ref = r; coach.refSide = settings.side;
  const fr = r.frames.map(unpackFrame), D = { w: r.video.width, h: r.video.height };
  coach.refPrep = prepare(fr, r.fps, D, { left: r.handed === 'left' });
  // the Ghost is shown on your side: mirror the reference when it was thrown with the other hand
  const flip = (r.handed === 'left') !== (settings.side === 'left');
  coach.refDisp = flip ? fr.map(x => x ? mirrorFrame(x) : x) : fr;
  // uke, for the simulation only (the built-in reference makes one; Coach and Ghost never read it)
  const pf = r.builtin && r.partner && Array.isArray(r.partner.frames) && r.partner.frames.length === r.frames.length ? r.partner.frames.map(unpackFrame) : null;
  coach.refPartner = pf ? (flip ? pf.map(x => x ? mirrorFrame(x) : x) : pf) : null;
  const c = coach.refPrep.cal, ys = [];
  if (c && c.ok) for (let f = c.start; f <= c.end; f++) { const x = coach.refDisp[f]; if (x && x.w) ys.push(yawOf(x.w)); }
  coach.yawR0 = ys.length ? circMean(ys) : NaN;
  coach.HwR = c && c.ok ? c.Hw : NaN;
}
function runCoach() {
  if (!cache.length || cache.includes(undefined)) { clearCoach(); return; }
  prepRef();
  const D = dims();
  coach.user = prepare(cache, fps, D, { left: settings.side === 'left' });
  coach.res = coach.refPrep.ok ? score(coach.user, coach.refPrep) : { ok: false, reason: 'The reference could not be read: ' + coach.refPrep.reason, phases: [], cues: [], notes: [] };
  const c = coach.user.cal, ys = [];
  if (c && c.ok) for (let f = c.start; f <= c.end; f++) { const x = coach.user.display[f]; if (x && x.w) ys.push(yawOf(x.w)); }
  coach.yawU0 = ys.length ? circMean(ys) : NaN;
  computeView(); renderCoach(); drawPhases(); summary(); draw();
}
function nearestView(i) {
  for (let k = 0; k <= 12; k++) { for (const j of [i - k, i + k]) { const f = viewFrame(j); if (f) return f; } }
  return null;
}
// The Ghost: the reference pose that matches frame i, turned to face the way you faced in your still start,
// scaled to your height and placed at your hips (Over) or next to you (Beside).
function ghostAt(i) {
  const r = coach.res;
  if (settings.ghost === 'off' || !r || !r.ok || !coach.user || !coach.user.ok) return null;
  const map = settings.timing === 'real' ? r.rtMap : r.map; if (!map) return null;
  const rf = coach.refDisp[map[Math.max(0, Math.min(map.length - 1, i))]];
  const u = nearestView(i), cal = coach.user.cal;
  if (!rf || !rf.w || !u || !Number.isFinite(coach.yawU0) || !Number.isFinite(coach.yawR0) || !(coach.HwR > 0)) return null;
  const D = dims(), k = cal.H / coach.HwR; // pixels per reference metre, so the Ghost is your height
  const hx = (u.p[23][0] + u.p[24][0]) / 2 * D.w, hy = (u.p[23][1] + u.p[24][1]) / 2 * D.h;
  const rel = rf.w.map(q => { const a = rotY(rotY(q, -coach.yawR0), coach.yawU0); return [a[0] * k, a[1] * k]; });
  if (settings.ghost !== 'beside') return rel.map(a => [hx + a[0], hy + a[1], 1]);
  // Beside: put the Ghost in the wider free space next to you. The window widens to show it (see computeView),
  // up to half a frame past each edge, so it is shrunk only when even that is not enough room.
  let x0 = Infinity, x1 = -Infinity; for (const a of rel) { x0 = Math.min(x0, a[0]); x1 = Math.max(x1, a[0]); }
  const gw = Math.max(1, x1 - x0), gap = cal.H * 0.12, half = cal.H * 0.22, extra = 0.45 * D.w;
  const leftRoom = hx - half - gap + extra, rightRoom = D.w + extra - (hx + half + gap);
  const goLeft = leftRoom > rightRoom, room = Math.max(leftRoom, rightRoom);
  const sc = Math.max(0.45, Math.min(1, room / gw));
  const cx = goLeft ? hx - half - gap - x1 * sc : hx + half + gap - x0 * sc;
  return rel.map(a => [cx + a[0] * sc, hy + a[1] * sc, 1]);
}
const colorWord = { green: 'Good', yellow: 'Look at this', red: 'Work on this', gray: 'Shown, not scored' };
function renderCoach() {
  const st = $('coachStat'), pl = $('phaseList'), cl = $('cueList');
  pl.replaceChildren(); cl.replaceChildren();
  const r = coach.ref || refs.get(settings.refId) || refs.get('builtin-parametric');
  $('refInfo').textContent = r.source ? (r.source.credit || '') + (r.source.license ? ' License: ' + r.source.license + '.' : '') + (r.source.note ? ' ' + r.source.note : '') : '';
  clearTips(); renderSim();
  const res = coach.res; delete $('tabCoach').dataset.dot;
  if (!res) { st.textContent = mode === 'none' ? 'Open or record a rep. The coach scores it once tracking finishes.' : 'The coach scores the rep once tracking finishes.'; return; }
  if (!res.ok) { st.textContent = 'The coach could not score this rep: ' + (res.reason || 'unknown reason') + ' Stand still for 2 seconds at the start, whole body in frame.'; return; }
  const scored = res.phases.filter(p => !p.display), reds = scored.filter(p => p.color === 'red').length, yel = scored.filter(p => p.color === 'yellow').length;
  $('tabCoach').dataset.dot = reds ? 'red' : yel ? 'yellow' : 'green';
  st.textContent = (reds ? reds + ' phase' + (reds > 1 ? 's' : '') + ' to work on' : yel ? 'No red phases' : 'All scored phases green') + (yel && reds ? ', ' + yel + ' to look at' : yel && !reds ? ', ' + yel + ' to look at' : '') + '. Tap a phase to jump to it.' + (res.notes.length ? ' ' + res.notes.join(' ') : '');
  for (const p of res.phases) {
    const li = document.createElement('li'), b = document.createElement('button');
    b.type = 'button';
    const dot = document.createElement('span'); dot.className = 'dot ' + p.color;
    const name = document.createElement('b'); name.textContent = p.name;
    const meta = document.createElement('span'); meta.className = 'meta';
    meta.textContent = (Math.round(p.sec * 10) / 10) + ' s' + (p.refSec ? ' · ref ' + (Math.round(p.refSec * 10) / 10) + ' s' : '');
    const why = document.createElement('span'); why.className = 'why';
    why.textContent = p.display ? p.info : colorWord[p.color] + (p.checks.length ? ' · ' + p.checks.map(c => c.name + (c.color === 'green' ? ' ✓' : c.color === 'gray' ? ' –' : ' ✗')).join(', ') : '') + (p.angle ? ' · biggest angle gap ' + Math.max(5, Math.round(p.angle.abs / 5) * 5) + '°' : '');
    b.append(dot, name, meta, why);
    b.addEventListener('click', () => { pausePlayback(); showTab('replay'); seekFrame(p.from); });
    li.append(b); pl.append(li);
  }
  if (!res.cues.length) { const li = document.createElement('li'); li.className = 'green'; li.textContent = 'No cues: every scored check passed against this reference.'; cl.append(li); }
  for (const c of res.cues) cl.append(tipItem(c, res));
  kickTips();
}

/* ---- tip pictures: a small looping window under each tip, cropped to the body part ---- */
const tipViz = { items: [], raf: 0, last: 0 };
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const tipIO = new IntersectionObserver(es => {
  for (const e of es) { const it = e.target._tip; if (!it) continue; it.vis = e.isIntersecting; if (it.vis) { it.t0 = performance.now(); paintTip(it, reduceMotion.matches ? keyMs(it.spec, it.fps) : 0); } }
  kickTips();
}, { rootMargin: '60px' });
function clearTips() { for (const it of tipViz.items) tipIO.unobserve(it.cv); tipViz.items = []; }
function paintTip(it, ms) {
  const r = it.cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), w = Math.max(1, Math.round(r.width * d)), h = Math.max(1, Math.round(r.height * d));
  if (it.cv.width !== w || it.cv.height !== h) { it.cv.width = w; it.cv.height = h; }
  try { drawTip(it.c, w, h, it.spec, ms, it.fps, d); } catch (e) { log('Tip picture failed: ' + msg(e)); it.vis = false; }
}
function tipLoop(now) {
  tipViz.raf = 0;
  const vis = tipViz.items.filter(i => i.vis); if (!vis.length || reduceMotion.matches) return;
  if (now - tipViz.last > 32) { tipViz.last = now; for (const it of vis) paintTip(it, now - it.t0); } // about 30 pictures a second is plenty
  tipViz.raf = requestAnimationFrame(tipLoop);
}
function kickTips() { if (!tipViz.raf && !reduceMotion.matches && tipViz.items.some(i => i.vis)) tipViz.raf = requestAnimationFrame(tipLoop); }
reduceMotion.addEventListener && reduceMotion.addEventListener('change', () => { for (const it of tipViz.items) if (it.vis) paintTip(it, reduceMotion.matches ? keyMs(it.spec, it.fps) : 0); kickTips(); });
function tipItem(c, res) {
  const li = document.createElement('li'); li.className = c.color;
  let spec = null;
  try { spec = cueVisual(c, { user: coach.user, res, refDisp: coach.refDisp, yawU0: coach.yawU0, yawR0: coach.yawR0, HwR: coach.HwR }); } catch (e) { log('Tip picture failed: ' + msg(e)); }
  const ph = res.phases.find(p => p.key === c.phase);
  const jump = spec && Number.isFinite(spec.jump) ? spec.jump : Number.isFinite(c.at) ? c.at : ph ? ph.from : null;
  const b = document.createElement('button'); b.type = 'button'; b.className = 'tip';
  const t = document.createElement('span'); t.className = 'ttext'; t.textContent = c.text; b.append(t);
  if (spec && spec.view !== 'none') {
    const box = document.createElement('span'); box.className = 'tv'; const cv = document.createElement('canvas'); cv.setAttribute('aria-hidden', 'true');
    box.append(cv); b.append(box);
    const it = { cv, c: cv.getContext('2d'), spec, fps: coach.user.fps, vis: false, t0: 0 }; cv._tip = it; tipViz.items.push(it); tipIO.observe(cv);
  }
  const n = document.createElement('span'); n.className = 'tnote';
  n.textContent = (spec ? (spec.view === 'none' ? 'No picture: ' + spec.why : spec.note) : 'No picture for this tip.') + (jump !== null ? ' Tap to see this moment in your replay.' : '');
  b.append(n);
  if (jump !== null) b.addEventListener('click', () => {
    if (live || analysing || mode === 'none') return;
    pausePlayback(); showTab('replay'); seekFrame(jump);
  });
  else b.disabled = true;
  li.append(b);
  if (jump !== null && res.ok && res.map && coach.user && coach.user.hasW) {
    const x = document.createElement('button'); x.type = 'button'; x.className = 'chip tipx'; x.textContent = 'Side by side at this moment';
    x.addEventListener('click', () => { if (live || analysing || mode === 'none') return; openPairAt(jump); });
    li.append(x);
  }
  return li;
}

/* ---- Proper throw simulation: the reference on a 3D body ---- */
// Simulation tab: Reference (the throw on its own) or Side by side (your rep next to it); the foot map under
// either follows whichever one is showing.
let simMode = 'ref', refFoot = null, pairFoot = null, pairRes = null;
const sim = mountSim({ canvas: $('simCv'), play: $('simPlay'), playIcon: $('simIcon'), scrub: $('simScrub'), time: $('simTime'), phase: $('simPh'), note: $('simNote'),
  speed: [...document.querySelectorAll('[data-simrate]')], phases: [...document.querySelectorAll('[data-simph]')], views: [...document.querySelectorAll('[data-simview]')],
  onTime: t => { if (simMode === 'ref') foot.setTime(t); } });
const cmp = mountCompare({ canvases: [$('cmpU'), $('cmpR')], labels: [$('cmpLabU'), $('cmpLabR')], play: $('cmpPlay'), playIcon: $('cmpIcon'), scrub: $('cmpScrub'), time: $('cmpTime'),
  drift: $('cmpDrift'), note: $('cmpNote'), speed: [...document.querySelectorAll('[data-cmprate]')], views: [...document.querySelectorAll('[data-cmpview]')],
  onTime: t => { if (simMode === 'pair') foot.setTime(t); } });
const foot = mountFootMap({ canvas: $('footCv'), beats: $('footBeats'), info: $('footInfo'), onSeek: f => (simMode === 'pair' ? cmp : sim).seek(f) });
const pairReady = () => !!(pairFoot && pairFoot.mode === 'pair' && cmp.loaded);
function setSimMode(m) {
  if (m === 'pair' && !pairReady()) m = 'ref';
  simMode = m;
  for (const b of document.querySelectorAll('[data-simmode]')) b.setAttribute('aria-pressed', b.dataset.simmode === m ? 'true' : 'false');
  $('simRef').hidden = m !== 'ref'; $('simPair').hidden = m !== 'pair'; $('footKeyYou').hidden = m !== 'pair';
  (m === 'pair' ? sim : cmp).pause();
  foot.load(m === 'pair' ? pairFoot : refFoot);
  foot.setTime(m === 'pair' ? cmp.time : sim.time);
}
for (const b of document.querySelectorAll('[data-simmode]')) b.addEventListener('click', () => setSimMode(b.dataset.simmode));
// a tip's "Side by side" button: both pictures and the foot map jump to that moment of your rep
function openPairAt(f) {
  if (!pairReady()) return;
  pausePlayback(); showTab('sim'); setSimMode('pair'); cmp.seek(f);
}
function refSpec() {
  const r = coach.ref, ok = !!(coach.refPrep && coach.refPrep.ok);
  return { frames: coach.refDisp, fps: r.fps, ph: ok ? coach.refPrep.ph : null, start: ok ? coach.refPrep.cal.start : 0, partner: coach.refPartner, beats: r.beats };
}
// Side by side needs a scored rep with 3D landmarks and the coach's alignment to the reference.
function renderPair() {
  const res = coach.res, u = coach.user;
  if (res === pairRes) return; pairRes = res;
  pairFoot = null;
  if (res && res.ok && res.map && u && u.ok && u.hasW) {
    try { pairFoot = footModel(refSpec(), { frames: u.display, fps: u.fps, start: u.cal.start, ph: u.ph, map: res.map }); } catch (e) { log('Side by side failed: ' + msg(e)); pairFoot = null; }
    if (pairFoot && pairFoot.mode !== 'pair') pairFoot = null;
  }
  const ok = !!pairFoot && cmp.load(pairFoot, res, { left: settings.side === 'left' });
  const pb = document.querySelector('[data-simmode="pair"]'); pb.disabled = !ok;
  pb.title = ok ? '' : 'Open or record a rep and let the coach score it to compare it side by side.';
  if (!ok && simMode === 'pair') setSimMode('ref'); else if (simMode === 'pair') setSimMode('pair');
}
let simKey = '';
function renderSim() {
  prepRef();
  renderPair();
  const r = coach.ref, key = (r.id || '') + '|' + (r.createdAt || '') + '|' + settings.side;
  if (key === simKey) return; simKey = key;
  try { refFoot = footModel(refSpec()); } catch (e) { log('Foot map failed: ' + msg(e)); refFoot = null; }
  if (simMode === 'ref') { foot.load(refFoot); }
  const ok = !!(coach.refPrep && coach.refPrep.ok), left = settings.side === 'left';
  const partner = coach.refPartner;
  const shown = sim.load(coach.refDisp, r.fps, ok ? coach.refPrep.ph : null, ok ? coach.refPrep.cal.start : 0, left, { partner, beats: partner ? r.beats : null });
  $('simInfo').textContent = shown ? (r.name || 'The reference') + (partner ? ': you in the white gi, uke see-through in blue. ' : ' on a 3D judoka in a white gi, moved only by the reference’s landmarks. ') +
    (left ? 'Mirrored for a left-handed throw. ' : '') + (r.builtin ? 'The built-in reference is keyframes written in code (its poses follow the Kodokan x IJF Academy video, with the creator’s permission), not a recording, so read it as a textbook shape. ' : '') +
    (partner ? 'Coach and Ghost score you against the white judoka only; uke is there to show the grips, the hip loading and the fall.' : 'It is a solo rep: uke is only marked as a gold ring on the mat.') +
    (ok ? '' : ' The phases could not be found in this reference, so the phase buttons are off.') : '';
}
function renderRefSelect() {
  const sel = $('refSel'); sel.replaceChildren();
  for (const [id, r] of refs) { const o = document.createElement('option'); o.value = id; o.textContent = r.name || 'Reference'; sel.append(o); }
  if (!refs.has(settings.refId)) settings.refId = 'builtin-parametric';
  sel.value = settings.refId;
}
function pressGroup(attr, val) { for (const b of document.querySelectorAll('[data-' + attr + ']')) b.setAttribute('aria-pressed', b.dataset[attr] === val); }
for (const b of document.querySelectorAll('[data-side]')) b.addEventListener('click', () => { settings.side = b.dataset.side; saveSettings(); pressGroup('side', settings.side); coach.refPrep = null; runCoach(); });
for (const b of document.querySelectorAll('[data-ghost]')) b.addEventListener('click', () => { settings.ghost = b.dataset.ghost; saveSettings(); pressGroup('ghost', settings.ghost); computeView(); draw(); });
for (const b of document.querySelectorAll('[data-timing]')) b.addEventListener('click', () => { settings.timing = b.dataset.timing; saveSettings(); pressGroup('timing', settings.timing); computeView(); draw(); });
$('refSel').addEventListener('change', e => { settings.refId = e.target.value; saveSettings(); coach.refPrep = null; runCoach(); renderCoach(); });
pressGroup('side', settings.side); pressGroup('ghost', settings.ghost); pressGroup('timing', settings.timing);
function download(obj, name) {
  const blob = new Blob([JSON.stringify(obj)], { type: 'application/json' }), a = document.createElement('a'), u = URL.createObjectURL(blob);
  a.href = u; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 60000);
}
const stamp = iso => { const d = new Date(iso), p = x => String(x).padStart(2, '0'); return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()); };
$('expRef').addEventListener('click', () => { const r = refs.get(settings.refId); const { builtin, ...out } = r; void builtin; download(out, 'o-goshi-reference-' + (r.id || 'ref') + '.json'); });

/* ---- skeleton-only saving ---- */
function buildRep() {
  const D = dims(), now = new Date().toISOString(), res = coach.res;
  return {
    format: FORMAT, version: 1, kind: 'rep', id: store.newId(), createdAt: now, app: 'O-Goshi Coach ' + APP_VERSION,
    notes: $('note').value.trim().slice(0, 2000), handed: settings.side, fps,
    video: { width: D.w, height: D.h }, // size only, so the skeleton can be drawn; no video is stored
    frames: cache.map(packFrame),
    tracking: { frames: total, filled: gaps.filled, missing: gaps.missing, swapFixed: coach.user ? coach.user.swapped : [] },
    score: res && res.ok ? { reference: coach.ref.name, phases: res.phases.map(p => ({ key: p.key, color: p.color, sec: Math.round(p.sec * 100) / 100, refSec: Math.round(p.refSec * 100) / 100 })), cues: res.cues.map(c => c.text) } : null
  };
}
// Scores a saved or imported rep against the current reference, for the colour dots in History.
function scoreSummary(full) {
  try {
    prepRef();
    const fr = full.frames.map(unpackFrame), u = prepare(fr, full.fps, { w: full.video.width, h: full.video.height }, { left: full.handed === 'left' });
    const r = coach.refPrep.ok ? score(u, coach.refPrep) : null;
    return r && r.ok ? { reference: coach.ref.name, phases: r.phases.map(p => ({ key: p.key, color: p.color, sec: Math.round(p.sec * 100) / 100, refSec: Math.round(p.refSec * 100) / 100 })), cues: r.cues.map(c => c.text) } : null;
  } catch (_) { return null; }
}
function metaOf(full, size) {
  const n = full.frames.length, missing = full.frames.filter(x => x === null).length, filled = full.frames.filter(x => x && x.i).length;
  const colors = {}; if (full.score) for (const p of full.score.phases) colors[p.key] = p.color;
  return { id: full.id, kind: full.kind, createdAt: full.createdAt, notes: full.notes || '', fps: full.fps, frames: n, durationSec: n / full.fps, missing, filled, size, colors, handed: full.handed, name: full.name };
}
function offerSave() {
  if (mode !== 'video') return;
  const est = store.sizeOf(buildRep());
  $('saveInfo').textContent = 'Saves only the skeleton: 33 points per frame, timing, scores and your note, about ' + kb(est) + ' on this phone. The video is not saved.';
  $('saveMsg').textContent = ''; $('saveMsg').className = 'msg';
  $('saveCard').hidden = false;
}
$('doSave').addEventListener('click', async () => {
  if (mode !== 'video' || !cache.length) return;
  const full = buildRep(), size = store.sizeOf(full);
  try {
    await store.save(full, metaOf(full, size));
  } catch (e) { log('Save failed: ' + msg(e)); $('saveMsg').textContent = 'Saving failed (' + msg(e) + '). The video is still open.'; $('saveMsg').className = 'msg bad'; return; }
  $('note').value = '';
  clearVideo();
  openRep(full);
  $('histMsg').textContent = 'Saved the skeleton (' + kb(size) + ') and cleared the video from the app.'; $('histMsg').className = 'msg';
});
$('doDiscard').addEventListener('click', () => { $('note').value = ''; clearVideo(); emptyState(); $('histMsg').textContent = 'Video cleared. Nothing was saved.'; $('histMsg').className = 'msg'; });

/* ---- skeleton replay (no video) ---- */
function openRep(full) {
  if (live) closeCamera();
  stopSkelPlay(); runId++; analysing = false;
  if (mode === 'video') clearVideo();
  mode = 'skel'; rep = full;
  fps = full.fps; total = full.frames.length; cache = full.frames.map(unpackFrame);
  gaps = { filled: [], missing: [] }; cache.forEach((x, f) => { if (x && x.interp) gaps.filled.push(f); else if (x === null) gaps.missing.push(f); });
  $('saveCard').hidden = true; applyState();
  screen.classList.toggle('portrait', full.video.height > full.video.width);
  scrub.max = total - 1; $('tdur').textContent = fmt(total / fps);
  $('dFps').textContent = fps + ' fps (saved)'; $('dSize').textContent = full.video.width + '×' + full.video.height;
  $('fps').disabled = true;
  if (full.kind === 'rep' && full.handed && full.handed !== settings.side) { settings.side = full.handed; saveSettings(); pressGroup('side', settings.side); coach.refPrep = null; }
  sizeOv(); enable(true); runCoach(); drawCov(); summary();
  seekFrame(coach.res && coach.res.ok ? coach.res.ph.onset : 0);
  renderHistory();
}
$('closeRep').addEventListener('click', () => emptyState());
$('toHist').addEventListener('click', () => showTab('hist'));
$('closeClip').addEventListener('click', () => {
  if (!$('saveCard').hidden && !confirm('Close this clip without saving its skeleton?')) return;
  $('note').value = ''; clearVideo(); emptyState();
});

/* ---- History ---- */
const fmtDate = iso => { try { return new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (_) { return iso; } };
async function renderHistory() {
  let reps = [], rlist = [];
  try { reps = await store.list('rep'); rlist = await store.list('reference'); }
  catch (e) { $('storeInfo').textContent = 'Saved history is not available in this browser (' + msg(e) + ').'; return; }
  const ul = $('repList'); ul.replaceChildren();
  if (!reps.length) { const li = document.createElement('li'); li.textContent = 'No saved reps yet. After tracking a rep, tap Save skeleton.'; ul.append(li); }
  for (const m of reps) ul.append(repItem(m, 'rep'));
  const rl = $('refList'); rl.replaceChildren(); $('refBlock').hidden = !rlist.length;
  for (const m of rlist) rl.append(repItem(m, 'reference'));
  const total2 = [...reps, ...rlist].reduce((s, m) => s + (m.size || 0), 0);
  let line = reps.length + ' saved rep' + (reps.length === 1 ? '' : 's') + ', ' + kb(total2) + ' in all.';
  try { if (navigator.storage && navigator.storage.estimate) { const e = await navigator.storage.estimate(); if (e.usage) line += ' This app uses about ' + kb(e.usage) + ' of storage on this phone, including the offline copy of the pose model.'; } } catch (_) {}
  $('storeInfo').textContent = line;
}
function repItem(m, kind) {
  const li = document.createElement('li'); if (rep && rep.id === m.id) li.classList.add('current');
  const top = document.createElement('div'); top.className = 'top';
  const t = document.createElement('b'); t.textContent = kind === 'reference' ? (m.name || 'Reference') : fmtDate(m.createdAt);
  const sz = document.createElement('span'); sz.className = 'stat'; sz.textContent = kb(m.size || 0);
  top.append(t, sz); li.append(top);
  const stat = document.createElement('div'); stat.className = 'stat';
  stat.textContent = (Math.round(m.durationSec * 10) / 10) + ' s · ' + m.frames + ' frames at ' + m.fps + ' fps' + (m.filled ? ' · ' + m.filled + ' filled in' : '') + (m.missing ? ' · ' + m.missing + ' missed' : '') + (m.handed === 'left' ? ' · left side' : '');
  li.append(stat);
  if (kind === 'rep' && m.colors && Object.keys(m.colors).length) {
    const row = document.createElement('div'); row.className = 'row'; row.style.gap = '12px';
    for (const k of ['kuzushi', 'entry', 'turn']) if (m.colors[k]) { const s = document.createElement('span'); s.className = 'stat'; const d = document.createElement('span'); d.className = 'dot ' + m.colors[k]; d.style.marginRight = '6px'; d.style.verticalAlign = '-2px'; s.append(d, document.createTextNode(k[0].toUpperCase() + k.slice(1))); row.append(s); }
    li.append(row);
  }
  if (m.notes) { const n = document.createElement('div'); n.className = 'note'; n.textContent = m.notes; li.append(n); }
  const btns = document.createElement('div'); btns.className = 'row';
  const mk = (label, fn, cls) => { const b = document.createElement('button'); b.className = 'chip' + (cls ? ' ' + cls : ''); b.type = 'button'; b.textContent = label; b.addEventListener('click', fn); btns.append(b); };
  if (kind === 'rep') mk('Replay', async () => { const full = await store.get('rep', m.id); if (full) { openRep(full); showTab('replay'); } });
  else mk('Use as reference', () => { settings.refId = m.id; saveSettings(); renderRefSelect(); coach.refPrep = null; runCoach(); renderCoach(); });
  mk('Export', async () => { const full = await store.get(kind, m.id); if (full) download(full, (kind === 'rep' ? 'o-goshi-rep-' + stamp(full.createdAt) : 'o-goshi-reference-' + full.id) + '.json'); });
  if (kind === 'rep') mk('Edit note', async () => { const n = prompt('Note for this rep', m.notes || ''); if (n === null) return; const notes = n.slice(0, 2000); await store.updateMeta('rep', m.id, { notes }); if (rep && rep.id === m.id) rep.notes = notes; renderHistory(); });
  mk('Delete', async () => {
    if (!confirm(kind === 'rep' ? 'Delete this saved rep from this phone? This can’t be undone.' : 'Delete this reference from this phone?')) return;
    await store.remove(kind, m.id);
    if (kind === 'reference') { refs.delete(m.id); if (settings.refId === m.id) { settings.refId = 'builtin-parametric'; saveSettings(); } renderRefSelect(); coach.refPrep = null; runCoach(); }
    if (kind === 'rep' && rep && rep.id === m.id) emptyState(); else renderHistory();
  }, 'danger');
  li.append(btns);
  return li;
}
$('imp').addEventListener('change', async () => {
  const f = $('imp').files && $('imp').files[0]; $('imp').value = ''; if (!f) return;
  const out = $('histMsg'); out.className = 'msg';
  try {
    if (f.size > 60 * 1048576) throw new Error('That file is too large for a skeleton file.');
    const obj = JSON.parse(await f.text());
    const items = obj && obj.format === 'o-goshi-coach.bundle' && Array.isArray(obj.items) ? obj.items : [obj];
    let nRep = 0, nRef = 0, lastRef = null;
    for (const it of items) {
      const clean = validateSkeleton(it);
      clean.id = store.newId();
      if (clean.kind === 'rep') clean.score = scoreSummary(clean);
      const size = store.sizeOf(clean);
      await store.save(clean, metaOf(clean, size));
      if (clean.kind === 'reference') { refs.set(clean.id, clean); nRef++; lastRef = clean.id; } else nRep++;
    }
    if (lastRef) { settings.refId = lastRef; saveSettings(); renderRefSelect(); coach.refPrep = null; runCoach(); }
    out.textContent = 'Imported ' + (nRep ? nRep + ' rep' + (nRep > 1 ? 's' : '') : '') + (nRep && nRef ? ' and ' : '') + (nRef ? nRef + ' reference' + (nRef > 1 ? 's' : '') + (lastRef ? ', now used for the Ghost and Coach' : '') : '') + '.';
  } catch (e) { out.textContent = 'Import failed: ' + (e instanceof SyntaxError ? 'the file is not valid JSON.' : msg(e)); out.className = 'msg bad'; }
  renderHistory();
});
$('expAll').addEventListener('click', async () => {
  const items = [];
  for (const k of ['rep', 'reference']) for (const m of await store.list(k)) { const full = await store.get(k, m.id); if (full) items.push(full); }
  if (!items.length) { $('histMsg').textContent = 'Nothing saved yet.'; return; }
  download({ format: 'o-goshi-coach.bundle', version: 1, exportedAt: new Date().toISOString(), items }, 'o-goshi-history-' + stamp(new Date().toISOString()) + '.json');
});
$('persist').addEventListener('click', async () => {
  const out = $('histMsg'); out.className = 'msg';
  if (!(navigator.storage && navigator.storage.persist)) { out.textContent = 'This browser can’t be asked to keep data. Add the app to your Home Screen and export backups.'; return; }
  try { const ok = await navigator.storage.persist(); out.textContent = ok ? 'Safari agreed to keep this app’s saved data.' : 'Safari didn’t promise to keep it. Adding the app to your Home Screen and exporting backups is the safe route.'; }
  catch (e) { out.textContent = 'Could not ask: ' + msg(e); }
});
async function loadSavedRefs() {
  try { for (const m of await store.list('reference')) { const full = await store.get('reference', m.id); if (full) refs.set(full.id, full); } } catch (_) {}
  renderRefSelect(); renderCoach();
}

/* ---- live camera. Preview with a live skeleton, record a rep, then review it like a clip. ---- */
const cam = $('cam');
let recLen = 5;
const camOk = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
$('camOpen').hidden = !camOk;
for (const c of document.querySelectorAll('.chip[data-len]')) c.addEventListener('click', () => {
  recLen = +c.dataset.len; for (const o of document.querySelectorAll('.chip[data-len]')) o.setAttribute('aria-pressed', o === c);
});
function pickType() {
  for (const t of ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm']) if (MediaRecorder.isTypeSupported(t)) return t;
  return '';
}
async function openCamera() {
  if (live || analysing) return;
  pausePlayback();
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
  } catch (e) { log('Camera refused: ' + msg(e)); pstat('The camera could not open. Allow camera access for this site in Safari settings.', true); return; }
  live = { stream, timer: 0, rec: null, busy: false, loop: true };
  cam.srcObject = stream; $('camRec').disabled = false; $('camBar').removeAttribute('aria-busy'); enable(false); applyState();
  await cam.play().catch(() => {});
  sizeOv(); liveLoop();
}
function liveLoop() {
  if (!live || !live.loop) return;
  const next = () => ('requestVideoFrameCallback' in cam) ? cam.requestVideoFrameCallback(liveLoop) : requestAnimationFrame(liveLoop);
  if (lm && skelOn && cam.videoWidth && !live.busy) {
    live.busy = true;
    detect(cam).then(p => {
      ctx.clearRect(0, 0, ov.width, ov.height);
      if (p && live) drawPose(toPx(p, { w: cam.videoWidth, h: cam.videoHeight }), cam.videoWidth, cam.videoHeight, { fit: fitBox([0, 0, cam.videoWidth, cam.videoHeight], cam.videoWidth, cam.videoHeight) });
    }).catch(() => {}).finally(() => { if (live) live.busy = false; });
  } else if (!skelOn) ctx.clearRect(0, 0, ov.width, ov.height);
  next();
}
function closeCamera() {
  if (!live) return;
  clearInterval(live.timer); live.loop = false;
  if (live.rec && live.rec.state !== 'inactive') { live.discard = true; live.rec.stop(); }
  for (const t of live.stream.getTracks()) t.stop();
  live = null; cam.srcObject = null;
  ctx.clearRect(0, 0, ov.width, ov.height);
  applyState();
  if (mode === 'video' && v.getAttribute('src')) { enable(clipReady); draw(); }
  else if (mode === 'skel') { enable(true); draw(); }
}
function startRecording() {
  if (!live || live.rec) return;
  const L = live, cd = $('camCount');
  $('camRec').disabled = true; $('camBar').setAttribute('aria-busy', 'true');
  let n = 5; cd.hidden = false; cd.className = 'countdown'; cd.textContent = n;
  L.timer = setInterval(() => {
    n--;
    if (n > 0) { cd.textContent = n; return; }
    clearInterval(L.timer);
    const type = pickType(), chunks = [];
    let rec;
    try { rec = type ? new MediaRecorder(L.stream, { mimeType: type, videoBitsPerSecond: 6e6 }) : new MediaRecorder(L.stream); }
    catch (e) { log('Recorder failed: ' + msg(e)); cd.hidden = true; $('camRec').disabled = false; $('camBar').removeAttribute('aria-busy'); return; }
    L.rec = rec;
    rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = () => {
      if (L.discard) return;
      const blob = new Blob(chunks, { type: rec.mimeType || type || 'video/mp4' });
      log('Recorded ' + (blob.size / 1048576).toFixed(1) + ' MB as ' + (blob.type || 'video'));
      isRecording = true; closeCamera(); isRecording = false;
      const ext = /webm/.test(blob.type) ? 'webm' : 'mp4', d = new Date(), pad = x => String(x).padStart(2, '0');
      const save = $('save');
      loadClip(blob);
      save.href = url; save.download = 'o-goshi-rep-' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + '.' + ext;
      applyState();
    };
    rec.start(250);
    let left = recLen; cd.className = 'countdown rec'; cd.innerHTML = '<span></span>'; cd.firstChild.textContent = 'Recording · ' + left + ' s';
    L.timer = setInterval(() => {
      left--;
      if (left > 0) { cd.firstChild.textContent = 'Recording · ' + left + ' s'; return; }
      clearInterval(L.timer); if (rec.state !== 'inactive') rec.stop();
    }, 1000);
  }, 1000);
}
$('camOpen').addEventListener('click', openCamera);
$('camClose').addEventListener('click', closeCamera);
$('camRec').addEventListener('click', startRecording);
for (const c of document.querySelectorAll('.chip[data-len]')) c.addEventListener('click', () => { $('camRec').textContent = 'Start in 5 s'; });

/* ---- offline install ---- */
const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
$('install').hidden = standalone;
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(() => log('Offline cache on')).catch(e => log('Offline cache failed: ' + msg(e)));

log('O-Goshi Coach ' + APP_VERSION);
applyState(); renderRefSelect(); renderCoach(); renderHistory(); loadSavedRefs();
init();
