// O-Goshi Coach: draws the "Proper throw simulation", a 3D mannequin moved by the reference's landmarks.
// Plain WebGL 1 (no libraries), with a simple 2D canvas drawing when WebGL is not available.
// mannequin.js turns the landmarks into joints and body parts; this file only draws them and runs the controls.
import { buildMotion, bodyParts, basisAlong, phaseAt, phaseStarts, playRange, stageMotion } from './mannequin.js';

const D2R = Math.PI / 180;
const VIEWS = { angle: { yaw: 45, pitch: 14 }, side: { yaw: 90, pitch: 8 }, front: { yaw: 0, pitch: 8 }, above: { yaw: 30, pitch: 62 } };

/* ---------- small matrix helpers (column-major, as WebGL wants) ---------- */
function perspective(fy, aspect, near, far) {
  const f = 1 / Math.tan(fy / 2), nf = 1 / (near - far);
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0];
}
function lookAt(e, t, up) {
  const z = norm([e[0] - t[0], e[1] - t[1], e[2] - t[2]]), x = norm(cross(up, z)), y = cross(z, x);
  return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1];
}
function mul4(a, b) { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; }
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const lerpJ = (A, B, k) => A.map((q, i) => [q[0] + (B[i][0] - q[0]) * k, q[1] + (B[i][1] - q[1]) * k, q[2] + (B[i][2] - q[2]) * k]);
function project(VP, p) { const x = VP[0] * p[0] + VP[4] * p[1] + VP[8] * p[2] + VP[12], y = VP[1] * p[0] + VP[5] * p[1] + VP[9] * p[2] + VP[13], w = VP[3] * p[0] + VP[7] * p[1] + VP[11] * p[2] + VP[15]; return [x / w, y / w, w]; }

/* ---------- meshes: a capped unit tube (y 0..1, radius 1), a unit sphere, a unit disc ---------- */
export function tubeMesh(seg = 18) {
  const P = [], N = [], I = [];
  for (let r = 0; r <= 1; r++) for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2; P.push(Math.cos(a), r, Math.sin(a)); N.push(Math.cos(a), 0, Math.sin(a)); }
  for (let i = 0; i < seg; i++) { const a = i, b = i + 1, c = i + seg + 1, d = i + seg + 2; I.push(a, c, b, b, c, d); }
  for (const r of [0, 1]) { // end caps
    const c0 = P.length / 3; P.push(0, r, 0); N.push(0, r ? 1 : -1, 0);
    for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2; P.push(Math.cos(a), r, Math.sin(a)); N.push(0, r ? 1 : -1, 0); }
    for (let i = 0; i < seg; i++) I.push(c0, c0 + 1 + i, c0 + 2 + i);
  }
  return { P, N, I };
}
export function sphereMesh(us = 18, vs = 12) {
  const P = [], N = [], I = [];
  for (let j = 0; j <= vs; j++) for (let i = 0; i <= us; i++) {
    const th = j / vs * Math.PI, ph = i / us * Math.PI * 2, x = Math.sin(th) * Math.cos(ph), y = Math.cos(th), z = Math.sin(th) * Math.sin(ph);
    P.push(x, y, z); N.push(x, y, z);
  }
  for (let j = 0; j < vs; j++) for (let i = 0; i < us; i++) { const a = j * (us + 1) + i, b = a + us + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  return { P, N, I };
}
function discMesh(seg = 64) {
  const P = [0, 0, 0], N = [0, 1, 0], I = [];
  for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2; P.push(Math.cos(a), 0, Math.sin(a)); N.push(0, 1, 0); }
  for (let i = 0; i < seg; i++) I.push(0, 1 + i, 2 + i);
  return { P, N, I };
}

const VS = `attribute vec3 aP; attribute vec3 aN;
uniform mat4 uVP; uniform mat3 uR; uniform vec3 uT; uniform vec4 uK; uniform float uLen; uniform float uMode;
varying vec3 vN; varying vec3 vW; varying vec2 vF;
void main() {
  vec3 l; vec3 n; vF = vec2(0.0);
  if (uMode < 0.5) {
    float rx = mix(uK.x, uK.z, aP.y), rz = mix(uK.y, uK.w, aP.y);
    l = vec3(aP.x * rx, aP.y * uLen, aP.z * rz);
    if (abs(aN.y) > 0.5) n = vec3(0.0, aN.y, 0.0);
    else { vec3 h = normalize(vec3(aN.x / rx, 0.0, aN.z / rz)); n = vec3(h.x, ((uK.x + uK.y) - (uK.z + uK.w)) * 0.5 / uLen, h.z); }
  } else if (uMode < 1.5) { vec3 s = vec3(uK.x, uLen, uK.y); l = aP * s; n = aN / s; }
  else { l = vec3(aP.x * uLen, 0.0, aP.z * uLen); n = vec3(0.0, 1.0, 0.0); vF = l.xz; }
  vec3 w = uR * l + uT; vW = w; vN = uR * n; if (uMode > 1.5) vF = w.xz;
  gl_Position = uVP * vec4(w, 1.0);
}`;
const FS = `precision mediump float;
uniform vec3 uColor; uniform float uFMode; uniform vec3 uEye; uniform vec3 uCen; uniform float uFloorR;
uniform vec3 uSh[4]; uniform vec2 uUke;
varying vec3 vN; varying vec3 vW; varying vec2 vF;
void main() {
  if (uFMode > 1.5) {
    float d = length(vF - uCen.xz);
    float a = 1.0 - smoothstep(uFloorR * 0.55, uFloorR, d);
    vec2 g = abs(fract(vF + 0.5) - 0.5);
    float line = 1.0 - smoothstep(0.0, 0.012, min(g.x, g.y));
    vec3 c = mix(vec3(0.16, 0.22, 0.48), vec3(0.24, 0.31, 0.6), line * 0.6);
    float sh = 0.0;
    for (int i = 0; i < 4; i++) { vec2 q = vF - uSh[i].xy; sh += exp(-dot(q, q) / (uSh[i].z * uSh[i].z)); }
    c *= 1.0 - 0.55 * clamp(sh, 0.0, 1.0);
    float ring = 1.0 - smoothstep(0.0, 0.015, abs(length(vF - uUke) - 0.16));
    c = mix(c, vec3(1.0, 0.83, 0.3), ring * 0.8);
    gl_FragColor = vec4(c * a + vec3(0.02, 0.03, 0.1) * (1.0 - a), 1.0);
    return;
  }
  vec3 N = normalize(vN); vec3 L = normalize(vec3(0.45, 0.85, 0.35)); vec3 V = normalize(uEye - vW);
  if (dot(N, V) < 0.0) N = -N;
  float diff = max(dot(N, L), 0.0), hemi = 0.5 + 0.5 * N.y, rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  vec3 c = uColor * (0.28 + 0.32 * hemi + 0.55 * diff) + vec3(0.1, 0.12, 0.2) * rim;
  gl_FragColor = vec4(c, 1.0);
}`;

function makeGL(canvas) {
  let gl = null;
  try { gl = canvas.getContext('webgl', { antialias: true, alpha: false, powerPreference: 'low-power' }) || canvas.getContext('experimental-webgl'); } catch (_) { gl = null; }
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  const U = {}; for (const n of ['uVP', 'uR', 'uT', 'uK', 'uLen', 'uMode', 'uFMode', 'uColor', 'uEye', 'uCen', 'uFloorR', 'uSh', 'uUke']) U[n] = gl.getUniformLocation(prog, n);
  const aP = gl.getAttribLocation(prog, 'aP'), aN = gl.getAttribLocation(prog, 'aN');
  const upload = m => {
    const pb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(m.P), gl.STATIC_DRAW);
    const nb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, nb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(m.N), gl.STATIC_DRAW);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(m.I), gl.STATIC_DRAW);
    return { pb, nb, ib, n: m.I.length };
  };
  const meshes = { tube: upload(tubeMesh()), ball: upload(sphereMesh()), disc: upload(discMesh()) };
  gl.enableVertexAttribArray(aP); gl.enableVertexAttribArray(aN); gl.enable(gl.DEPTH_TEST);
  let bound = null;
  const bind = m => { if (bound === m) return; bound = m; gl.bindBuffer(gl.ARRAY_BUFFER, m.pb); gl.vertexAttribPointer(aP, 3, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ARRAY_BUFFER, m.nb); gl.vertexAttribPointer(aN, 3, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib); };
  const I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const mat3 = R => [R[0][0], R[0][1], R[0][2], R[1][0], R[1][1], R[1][2], R[2][0], R[2][1], R[2][2]];
  return {
    kind: 'webgl',
    draw(scene) {
      const W = canvas.width, H = canvas.height;
      gl.viewport(0, 0, W, H); gl.clearColor(0.02, 0.03, 0.1, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix4fv(U.uVP, false, new Float32Array(scene.VP)); gl.uniform3fv(U.uEye, scene.eye);
      // floor, with soft shadows under the feet, hips and shoulders, and a ring where uke stands
      gl.uniform1f(U.uMode, 2); gl.uniform1f(U.uFMode, 2); gl.uniform3fv(U.uCen, scene.cen); gl.uniform1f(U.uFloorR, scene.floorR); gl.uniform1f(U.uLen, scene.floorR);
      gl.uniformMatrix3fv(U.uR, false, I3); gl.uniform3fv(U.uT, [scene.cen[0], 0, scene.cen[2]]);
      gl.uniform3fv(U.uSh, scene.shadows.flat()); gl.uniform2fv(U.uUke, scene.uke);
      bind(meshes.disc); gl.drawElements(gl.TRIANGLES, meshes.disc.n, gl.UNSIGNED_SHORT, 0);
      for (const p of scene.parts) {
        gl.uniform3fv(U.uColor, p.color);
        if (p.type === 'ball') {
          gl.uniform1f(U.uMode, 1); gl.uniform1f(U.uFMode, 1); gl.uniform4fv(U.uK, [p.r[0], p.r[2], 0, 0]); gl.uniform1f(U.uLen, p.r[1]);
          gl.uniformMatrix3fv(U.uR, false, p.R ? mat3(p.R) : I3); gl.uniform3fv(U.uT, p.at);
          bind(meshes.ball); gl.drawElements(gl.TRIANGLES, meshes.ball.n, gl.UNSIGNED_SHORT, 0);
        } else {
          const d = sub(p.b, p.a), L = Math.hypot(d[0], d[1], d[2]); if (L < 1e-4) continue;
          const R = basisAlong(d, p.type === 'torso' ? p.R[0] : (p.hint || [1, 0, 0]));
          gl.uniform1f(U.uMode, 0); gl.uniform1f(U.uFMode, 0); gl.uniform1f(U.uLen, L);
          gl.uniform4fv(U.uK, p.type === 'torso' ? [p.rx0, p.rz0, p.rx1, p.rz1] : [p.r0, p.r0, p.r1, p.r1]);
          gl.uniformMatrix3fv(U.uR, false, mat3(R)); gl.uniform3fv(U.uT, p.a);
          bind(meshes.tube); gl.drawElements(gl.TRIANGLES, meshes.tube.n, gl.UNSIGNED_SHORT, 0);
        }
      }
    }
  };
}

// When WebGL is not there: the same parts drawn flat with a 2D canvas, far ones first.
export function make2D(canvas) {
  const c = canvas.getContext('2d');
  if (!c) return null;
  const css = col => 'rgb(' + col.map(v => Math.round(v * 255)).join(',') + ')';
  return {
    kind: '2d',
    draw(scene) {
      const W = canvas.width, H = canvas.height, P = p => { const q = project(scene.VP, p); return [(q[0] + 1) / 2 * W, (1 - q[1]) / 2 * H, q[2]]; };
      const px = (at, r) => { const a = P(at), b = P([at[0], at[1] + r, at[2]]); return Math.abs(a[1] - b[1]); };
      c.fillStyle = '#05071a'; c.fillRect(0, 0, W, H);
      c.fillStyle = '#26326a'; c.beginPath();
      for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2, q = P([scene.cen[0] + Math.cos(a) * scene.floorR * 0.8, 0, scene.cen[2] + Math.sin(a) * scene.floorR * 0.8]); i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); }
      c.fill();
      const items = scene.parts.map(p => {
        if (p.type === 'ball') { const q = P(p.at); return { z: q[2], f: () => { c.fillStyle = css(p.color); c.beginPath(); c.arc(q[0], q[1], px(p.at, (p.r[0] + p.r[1] + p.r[2]) / 3), 0, 7); c.fill(); } }; }
        const a = P(p.a), b = P(p.b), r0 = p.type === 'torso' ? (p.rx0 + p.rz0) / 2 : p.r0, r1 = p.type === 'torso' ? (p.rx1 + p.rz1) / 2 : p.r1;
        const w = px(p.a, (r0 + r1));
        return { z: (a[2] + b[2]) / 2, f: () => { c.strokeStyle = css(p.color); c.lineCap = 'round'; c.lineWidth = Math.max(2, w); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); } };
      });
      items.sort((x, y) => y.z - x.z); for (const it of items) it.f();
    }
  };
}

// One moment of the simulation as a scene: camera matrix, floor, shadows and the body's parts. ft is a
// fractional frame. yaw 45 looks from your front-left (front-right for a left-handed throw). Exported for tests.
export function sceneFor(motion, ft, { aspect = 1, yaw = 45, pitch = 14, yawExtra = 0, left = false } = {}) {
  const f0 = Math.max(0, Math.min(motion.n - 1, Math.floor(ft))), f1 = Math.min(motion.n - 1, f0 + 1);
  const J = lerpJ(motion.J[f0], motion.J[f1], Math.max(0, ft - f0));
  const fy = 34 * D2R, half = Math.tan(fy / 2);
  const dist = Math.max(1.2 / half, 1.25 / (half * aspect)) + 0.5;
  const yw = (left ? -yaw : yaw) * D2R + yawExtra, pt = pitch * D2R;
  const cen = motion.cen || [0, 0, 0], tgt = [cen[0], motion.height * 0.5, cen[2]];
  const eye = [tgt[0] + Math.sin(yw) * Math.cos(pt) * dist, tgt[1] + Math.sin(pt) * dist, tgt[2] + Math.cos(yw) * Math.cos(pt) * dist];
  const VP = mul4(perspective(fy, aspect, 0.1, 40), lookAt(eye, tgt, [0, 1, 0]));
  const mid = (a, b) => [(J[a][0] + J[b][0]) / 2, (J[a][2] + J[b][2]) / 2];
  const shadows = [[...mid(29, 31), 0.13], [...mid(30, 32), 0.13], [...mid(23, 24), 0.24], [...mid(11, 12), 0.2]];
  return { VP, eye, J, cen: [cen[0], 0, cen[2]], floorR: 2.6, shadows, uke: motion.uke || [0, 0.62], parts: bodyParts(J, motion.height) };
}
export { project };

/* ---------- the player ---------- */
// els: { canvas, play, playIcon, scrub, time, phase, note, speed: [buttons with data-simrate], phases: [buttons with data-simph], views: [buttons with data-simview] }
export function mountSim(els) {
  let R = null, motion = null, ph = null, left = false, range = [0, 0], t = 0, playing = false, rate = 0.5, raf = 0, last = 0, holdUntil = 0;
  let view = { ...VIEWS.angle }, visible = false, dirty = true, yawExtra = 0;
  const cv = els.canvas;
  function ensure() {
    if (R) return R;
    try { R = makeGL(cv); } catch (e) { R = null; els.note.textContent = 'The 3D view could not start (' + (e.message || e) + '), so a flat version is shown.'; }
    if (!R) R = make2D(cv);
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); }, false);
    cv.addEventListener('webglcontextrestored', () => { R = null; ensure(); dirty = true; kick(); }, false);
    return R;
  }
  function size() {
    const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), w = Math.max(1, Math.round(r.width * d)), h = Math.max(1, Math.round(r.height * d));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; dirty = true; }
  }
  const sceneAt = ft => sceneFor(motion, ft, { aspect: cv.width / cv.height, yaw: view.yaw, pitch: view.pitch, yawExtra, left });
  function render() {
    if (!motion || !visible) return;
    size(); ensure().draw(sceneAt(t)); dirty = false;
    const f = Math.round(t), p = phaseAt(f, ph);
    els.phase.textContent = p || '';
    els.phase.hidden = !p;
    if (+els.scrub.value !== f) els.scrub.value = f;
    els.time.textContent = ((f - range[0]) / motion.fps).toFixed(2) + ' s';
    for (const b of els.phases) b.setAttribute('aria-pressed', b.dataset.simph === p);
  }
  function tick(now) {
    raf = 0;
    if (!visible) return;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0; last = now;
    if (playing) {
      if (now < holdUntil) {} else if (holdUntil) { holdUntil = 0; t = range[0]; }
      else { t += dt * motion.fps * rate; if (t >= range[1]) { t = range[1]; holdUntil = now + 700; } }
      dirty = true;
    }
    if (dirty) render();
    if (playing || dirty) kick();
  }
  function kick() { if (!raf && visible) { raf = requestAnimationFrame(tick); } }
  function setPlaying(on) {
    playing = on && !!motion; last = 0;
    els.playIcon.innerHTML = playing ? '<path d="M6 5h4v14H6zM14 5h4v14h-4z"/>' : '<path d="M8 5v14l11-7z"/>';
    els.play.setAttribute('aria-label', playing ? 'Pause the simulation' : 'Play the simulation');
    kick();
  }
  els.play.addEventListener('click', () => { if (!playing && t >= range[1]) t = range[0]; setPlaying(!playing); });
  els.scrub.addEventListener('input', () => { setPlaying(false); t = +els.scrub.value; dirty = true; kick(); });
  for (const b of els.speed) b.addEventListener('click', () => { rate = +b.dataset.simrate; for (const o of els.speed) o.setAttribute('aria-pressed', o === b); });
  for (const b of els.phases) b.addEventListener('click', () => { const s = phaseStarts(ph).find(x => x.name === b.dataset.simph); if (!s) return; setPlaying(false); t = Math.max(range[0], Math.min(range[1], s.f)); dirty = true; kick(); });
  for (const b of els.views) b.addEventListener('click', () => { view = { ...VIEWS[b.dataset.simview] }; yawExtra = 0; for (const o of els.views) o.setAttribute('aria-pressed', o === b); dirty = true; kick(); });
  // drag sideways to walk around the mannequin; up and down still scrolls the page
  let drag = null;
  cv.addEventListener('pointerdown', e => { drag = { x: e.clientX, y0: yawExtra }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => { if (!drag) return; yawExtra = drag.y0 - (e.clientX - drag.x) * 0.012; dirty = true; kick(); });
  for (const ev of ['pointerup', 'pointercancel']) cv.addEventListener(ev, () => { drag = null; });
  new IntersectionObserver(es => { visible = es.some(e => e.isIntersecting); if (visible) { dirty = true; last = 0; kick(); } }).observe(cv);
  new ResizeObserver(() => { dirty = true; kick(); }).observe(cv);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  return {
    // frames: the reference as shown on your side (already mirrored for a left-handed throw)
    load(frames, fps, phs, startFrame, isLeft) {
      left = !!isLeft; ph = phs;
      const m = buildMotion(frames, fps, { startFrame });
      if (!m) { motion = null; els.note.textContent = 'This reference has no 3D landmarks, so it cannot be shown as a 3D body.'; return false; }
      range = playRange(ph, m.n, fps);
      stageMotion(m, range);
      motion = m;
      els.scrub.min = range[0]; els.scrub.max = range[1]; els.scrub.disabled = false; els.play.disabled = false;
      t = ph && ph.found ? Math.max(range[0], ph.onset) : range[0];
      for (const b of els.phases) b.disabled = !(ph && ph.found);
      dirty = true; setPlaying(!reduce && playing); kick();
      return true;
    },
    pause() { setPlaying(false); },
    get renderer() { return R ? R.kind : null; }
  };
}
