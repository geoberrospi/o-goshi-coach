// O-Goshi Coach: clip player (Step 1) + pose tracking (Step 2) + live camera and offline install (Step 6).
// Everything runs on the phone. Clips and recordings stay in this browser; nothing is uploaded.
const $ = id => document.getElementById(id);
const v = $('v'), file = $('file'), scrub = $('scrub'), screen = $('screen');
let fps = 30, auto = true, cur = 0, total = 1, url = null, pending = null, seeking = false, dragging = false;
const COMMON = [24, 25, 30, 48, 50, 60, 120, 240];
const fmt = t => { t = Math.max(0, t || 0); const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + s.toFixed(2).padStart(5, '0'); };
const timeOf = f => Math.min((f + 0.5) / fps, Math.max(0, v.duration - 0.001));

/* ---- Pose engine files, served from this site (fetched from the official sources at deploy time) ---- */
const MP_VER = '1.2.3';
const MP_BASE = new URL('mediapipe/' + MP_VER + '/', location.href).href;
const MODEL_URL = new URL('models/pose_landmarker_full-4eaa5eb7.task', location.href).href;

/* cache[f]: undefined = not tracked yet, null = no pose found, {p, w} = 33 landmarks
   p: normalized image coords [x, y, z, visibility]; w: world coords in metres [x, y, z]. Later steps read this. */
let cache = [], vision = null, fileset = null, lm = null, lmMode = '', modelBytes = null;
let analysing = false, stopReq = false, runId = 0, ts = 0, clipReady = false, skelOn = true, useRvfc = null;
let live = null; // live camera state
const msg = e => e && e.message ? e.message : (e && e.type ? e.type + ' event' : String(e));
const diag = [];
function log(s) { diag.push(s); $('diag').textContent = diag.slice(-16).join('\n'); }
function pstat(s, bad) { const e = $('pStat'); e.textContent = s; e.classList.toggle('bad', !!bad); }
const nextTs = step => (ts = Math.max(ts + (step || 1), performance.now()));

/* ---- drawing ---- */
const ov = $('ov'), ctx = ov.getContext('2d'), cov = $('cov'), cc = cov.getContext('2d');
const LEFT = new Set([1, 2, 3, 7, 9, 11, 13, 15, 17, 19, 21, 23, 25, 27, 29, 31]);
const EDGES = [[0,1],[1,2],[2,3],[3,7],[0,4],[4,5],[5,6],[6,8],[9,10],[11,12],[11,23],[12,24],[23,24],[11,13],[13,15],[15,17],[15,19],[15,21],[17,19],[12,14],[14,16],[16,18],[16,20],[16,22],[18,20],[23,25],[25,27],[27,29],[27,31],[29,31],[24,26],[26,28],[28,30],[28,32],[30,32]];
const COL = ['#ffffff', '#ff5a4e', '#72b8ff'];
const side = i => i === 0 ? 0 : LEFT.has(i) ? 1 : 2;
function sizeOv() { const r = screen.getBoundingClientRect(), d = devicePixelRatio || 1; ov.width = Math.round(r.width * d); ov.height = Math.round(r.height * d); }
function skeleton(p, vw, vh) {
  const W = ov.width, H = ov.height, s = Math.min(W / vw, H / vh), dw = vw * s, dh = vh * s, ox = (W - dw) / 2, oy = (H - dh) / 2, d = devicePixelRatio || 1;
  const P = p.map(q => [ox + q[0] * dw, oy + q[1] * dh, q[3]]);
  ctx.lineWidth = 3 * d; ctx.lineCap = 'round';
  for (const [a, b] of EDGES) { const sa = side(a), sb = side(b); ctx.globalAlpha = Math.min(P[a][2], P[b][2]) < .5 ? .35 : 1; ctx.strokeStyle = COL[sa === sb ? sa : 0]; ctx.beginPath(); ctx.moveTo(P[a][0], P[a][1]); ctx.lineTo(P[b][0], P[b][1]); ctx.stroke(); }
  for (let i = 0; i < 33; i++) { ctx.globalAlpha = P[i][2] < .5 ? .35 : 1; ctx.fillStyle = COL[side(i)]; ctx.beginPath(); ctx.arc(P[i][0], P[i][1], (i < 11 ? 2.5 : 4) * d, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
}
function draw() {
  if (live) return;
  ctx.clearRect(0, 0, ov.width, ov.height);
  const tag = $('ptag');
  if (!v.videoWidth || !cache.length || !skelOn) { tag.hidden = true; return; }
  const p = cache[cur];
  if (!p) { tag.hidden = false; tag.textContent = p === null ? 'No pose' : 'Not tracked'; tag.classList.toggle('miss', p === null); return; }
  tag.hidden = true;
  skeleton(p.p, v.videoWidth, v.videoHeight);
}
function drawCov() {
  const d = devicePixelRatio || 1, w = Math.round(cov.clientWidth * d), h = Math.round(cov.clientHeight * d);
  if (cov.width !== w) cov.width = w; if (cov.height !== h) cov.height = h;
  cc.clearRect(0, 0, w, h); if (!cache.length) return;
  for (let f = 0; f < total; f++) {
    const p = cache[f]; cc.fillStyle = p === undefined ? 'rgba(255,255,255,.14)' : p ? 'rgba(255,255,255,.9)' : '#ff5a4e';
    const x0 = Math.floor(f / total * w), x1 = Math.max(x0 + 1, Math.floor((f + 1) / total * w)); cc.fillRect(x0, 0, x1 - x0, h);
  }
}
function summary() {
  const el = $('summary'); if (!cache.length) { el.textContent = ''; $('again').hidden = true; return; }
  let done = 0, hit = 0, g = null; const gaps = [];
  for (let f = 0; f < total; f++) { const p = cache[f]; if (p === undefined) { g = null; continue; } done++; if (p) { hit++; g = null; } else if (g && g[1] === f - 1) g[1] = f; else { g = [f, f]; gaps.push(g); } }
  $('again').hidden = analysing || done >= total;
  if (!done) { el.textContent = ''; return; }
  let t = 'Pose found in ' + hit + ' of ' + done + ' frames' + (done < total ? ' (' + (total - done) + ' not tracked yet)' : '') + '.';
  t += gaps.length ? ' Missed ' + gaps.slice(0, 6).map(([a, b]) => a === b ? 'frame ' + (a + 1) : 'frames ' + (a + 1) + '–' + (b + 1)).join(', ') + (gaps.length > 6 ? ' and more' : '') + '.' : ' No missed frames.';
  el.textContent = t;
}
new ResizeObserver(() => { sizeOv(); draw(); drawCov(); }).observe(screen);

/* ---- Step 1: clip player ---- */
function show() {
  $('badge').textContent = 'Frame ' + (cur + 1) + ' / ' + total;
  $('dFrame').textContent = (cur + 1) + ' / ' + total;
  $('dTime').textContent = fmt(cur / fps);
  $('tcur').textContent = fmt(cur / fps);
  if (!dragging) scrub.value = cur;
  draw();
}
function seekFrame(f, fast) {
  cur = Math.max(0, Math.min(total - 1, f)); show();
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
function resetPose() { runId++; stopReq = false; cache = []; $('prog').hidden = true; summary(); drawCov(); draw(); }
function loadClip(blob) {
  if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(blob);
  clipReady = false; resetPose();
  enable(false); v.hidden = false; $('empty').hidden = true; $('badge').hidden = false; $('badge').textContent = 'Loading…';
  v.src = url; v.load();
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
  await fixDuration();
  $('tdur').textContent = fmt(v.duration);
  $('dSize').textContent = v.videoWidth + '×' + v.videoHeight;
  screen.classList.toggle('portrait', v.videoHeight > v.videoWidth);
  cur = 0; setFps(30);
  if (auto) { const r = v.playbackRate; v.playbackRate = 1; const n = await detectFps(); v.playbackRate = r; setFps(n); }
  else setFps(fps);
  seekFrame(0); enable(true); $('another').hidden = false;
  clipReady = true; sizeOv(); maybeAnalyse();
});
v.addEventListener('error', () => { $('badge').textContent = 'This clip could not be opened'; $('empty').hidden = false; v.hidden = true; });
function track() {
  if (v.paused) return; cur = Math.min(total - 1, Math.floor(v.currentTime * fps)); show();
  if ('requestVideoFrameCallback' in v) v.requestVideoFrameCallback((n, m) => { cur = Math.min(total - 1, Math.floor(m.mediaTime * fps)); show(); track(); }); else requestAnimationFrame(track);
}
const icon = $('playIcon');
v.addEventListener('play', () => { icon.innerHTML = '<path d="M6 5h4v14H6zM14 5h4v14h-4z"/>'; $('play').setAttribute('aria-label', 'Pause'); track(); });
v.addEventListener('pause', () => { icon.innerHTML = '<path d="M8 5v14l11-7z"/>'; $('play').setAttribute('aria-label', 'Play'); if (analysing) return; cur = Math.min(total - 1, Math.floor(v.currentTime * fps)); show(); });
v.addEventListener('ended', () => { cur = total - 1; show(); });
function toggle() { if (analysing || live) return; if (v.paused) { if (cur >= total - 1) seekFrame(0); v.play().catch(() => {}); } else v.pause(); }
$('play').addEventListener('click', toggle);
function holdStep(btn, d) {
  let t1 = null, t2 = null;
  const stop = () => { clearTimeout(t1); clearInterval(t2); t1 = t2 = null; };
  btn.addEventListener('pointerdown', e => { if (btn.disabled) return; e.preventDefault(); v.pause(); seekFrame(cur + d); t1 = setTimeout(() => { t2 = setInterval(() => seekFrame(cur + d), 110); }, 380); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) btn.addEventListener(ev, stop);
  btn.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); v.pause(); seekFrame(cur + d); } });
}
holdStep($('back'), -1); holdStep($('fwd'), 1);
scrub.addEventListener('pointerdown', () => { dragging = true; v.pause(); });
scrub.addEventListener('input', () => { v.pause(); seekFrame(+scrub.value, true); });
scrub.addEventListener('change', () => { dragging = false; seekFrame(+scrub.value, false); });
for (const c of document.querySelectorAll('.chip[data-rate]')) c.addEventListener('click', () => {
  v.playbackRate = +c.dataset.rate; for (const o of document.querySelectorAll('.chip[data-rate]')) o.setAttribute('aria-pressed', o === c);
});
$('fps').addEventListener('change', async e => {
  if (!v.duration || analysing) return;
  if (e.target.value === 'auto') { auto = true; v.pause(); const n = await detectFps(); setFps(n); }
  else { auto = false; setFps(+e.target.value); }
  resetPose(); seekFrame(cur); maybeAnalyse();
});
document.addEventListener('keydown', e => {
  if (!v.duration || analysing || live || e.target.tagName === 'SELECT') return;
  if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); toggle(); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); v.pause(); seekFrame(cur - 1); }
  else if (e.key === 'ArrowRight') { e.preventDefault(); v.pause(); seekFrame(cur + 1); }
});

/* ---- Step 2: pose model ---- */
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
    pstat(navigator.onLine === false ? 'The pose model isn’t saved on this phone yet. Open the app once while online.' : 'The pose model could not start. Open Engine details below.', true);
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
function progress(n) { const pc = Math.round(n / total * 100); $('pbar').style.width = pc + '%'; $('ptxt').textContent = 'Finding your pose · ' + pc + '%'; }
function maybeAnalyse() {
  if (!lm || !clipReady || analysing || live || !v.duration) return;
  if (cache.length === total && !cache.includes(undefined)) return;
  analyse();
}
async function analyse() {
  const my = ++runId; analysing = true; stopReq = false; v.pause(); enable(false); $('fps').disabled = true; $('again').hidden = true;
  if (cache.length !== total) cache = new Array(total);
  $('prog').hidden = false; progress(0);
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
  $('prog').hidden = true; drawCov(); summary();
  if (failed) pstat('Tracking stopped on an error. Open Engine details below.', true);
  enable(true); seekFrame(stopReq || failed ? cur : 0);
}
$('pstop').addEventListener('click', () => { stopReq = true; });
$('again').addEventListener('click', () => maybeAnalyse());
$('skel').addEventListener('click', () => { skelOn = !skelOn; $('skel').setAttribute('aria-pressed', skelOn); draw(); });
$('copy').addEventListener('click', () => {
  if (!navigator.clipboard) return;
  navigator.clipboard.writeText(diag.join('\n')).then(() => { $('copy').textContent = 'Copied'; }, () => { $('copy').textContent = 'Copy not allowed here'; });
});

/* ---- Step 6: live camera. Preview with a live skeleton, record a rep, then review it like a clip. ---- */
const cam = $('cam');
let recLen = 5;
const camOk = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
$('camOpen').hidden = $('camOpen2').hidden = !camOk;
for (const c of document.querySelectorAll('.chip[data-len]')) c.addEventListener('click', () => {
  recLen = +c.dataset.len; for (const o of document.querySelectorAll('.chip[data-len]')) o.setAttribute('aria-pressed', o === c);
});
function pickType() {
  for (const t of ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm']) if (MediaRecorder.isTypeSupported(t)) return t;
  return '';
}
async function openCamera() {
  if (live || analysing) return;
  v.pause();
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
  } catch (e) { log('Camera refused: ' + msg(e)); pstat('The camera could not open. Allow camera access for this site in Safari settings.', true); return; }
  live = { stream, timer: 0, rec: null, busy: false, loop: true };
  cam.srcObject = stream; cam.hidden = false; v.hidden = true; $('empty').hidden = true; $('badge').hidden = true; $('ptag').hidden = true;
  $('camBar').hidden = false; $('camRec').disabled = false; enable(false);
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
      if (p && live) skeleton(p.p, cam.videoWidth, cam.videoHeight);
    }).catch(() => {}).finally(() => { if (live) live.busy = false; });
  } else if (!skelOn) ctx.clearRect(0, 0, ov.width, ov.height);
  next();
}
function closeCamera() {
  if (!live) return;
  clearInterval(live.timer); live.loop = false;
  if (live.rec && live.rec.state !== 'inactive') { live.discard = true; live.rec.stop(); }
  for (const t of live.stream.getTracks()) t.stop();
  live = null; cam.srcObject = null; cam.hidden = true; $('camBar').hidden = true; $('camCount').hidden = true;
  ctx.clearRect(0, 0, ov.width, ov.height);
  if (v.src) { v.hidden = false; $('badge').hidden = false; enable(clipReady); draw(); } else { $('empty').hidden = false; }
}
function startRecording() {
  if (!live || live.rec) return;
  const L = live, cd = $('camCount');
  $('camRec').disabled = true;
  let n = 5; cd.hidden = false; cd.className = 'countdown'; cd.textContent = n;
  L.timer = setInterval(() => {
    n--;
    if (n > 0) { cd.textContent = n; return; }
    clearInterval(L.timer);
    const type = pickType(), chunks = [];
    let rec;
    try { rec = type ? new MediaRecorder(L.stream, { mimeType: type, videoBitsPerSecond: 6e6 }) : new MediaRecorder(L.stream); }
    catch (e) { log('Recorder failed: ' + msg(e)); cd.hidden = true; $('camRec').disabled = false; return; }
    L.rec = rec;
    rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = () => {
      if (L.discard) return;
      const blob = new Blob(chunks, { type: rec.mimeType || type || 'video/mp4' });
      log('Recorded ' + (blob.size / 1048576).toFixed(1) + ' MB as ' + (blob.type || 'video'));
      closeCamera();
      const ext = /webm/.test(blob.type) ? 'webm' : 'mp4', d = new Date(), pad = x => String(x).padStart(2, '0');
      const save = $('save');
      loadClip(blob);
      save.href = url; save.download = 'o-goshi-rep-' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + '.' + ext;
      save.hidden = false;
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
$('camOpen2').addEventListener('click', openCamera);
$('camClose').addEventListener('click', closeCamera);
$('camRec').addEventListener('click', startRecording);
for (const c of document.querySelectorAll('.chip[data-len]')) c.addEventListener('click', () => { $('camRec').textContent = 'Start in 5 s'; });

/* ---- offline install ---- */
const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
$('install').hidden = standalone;
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(() => log('Offline cache on')).catch(e => log('Offline cache failed: ' + msg(e)));

init();
