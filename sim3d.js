// O-Goshi Coach: draws the "Proper throw simulation", a 3D mannequin moved by the reference's landmarks.
// Plain WebGL 1 (no libraries), with a simple 2D canvas drawing when WebGL is not available.
// mannequin.js turns the landmarks into joints and body parts; this file only draws them and runs the controls.
import { buildMotion, bodyParts, basisAlong, phaseAt, phaseStarts, playRange, stageMotion, UKE_COLORS } from './mannequin.js';

const D2R = Math.PI / 180;
// back: behind you and to your left while you load uke (the side your pulling hand works on)
export const VIEWS = { angle: { yaw: 45, pitch: 14 }, side: { yaw: 90, pitch: 8 }, back: { yaw: -45, pitch: 16 }, front: { yaw: 0, pitch: 8 }, above: { yaw: 30, pitch: 62 } };
export const UKE_ALPHA = 0.32; // how solid the partner looks: faint enough to see your hips and arms through it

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

/* ---------- meshes: a unit capsule (shaped in the vertex shader), a unit sphere, a unit disc ---------- */
// Capsule vertex: aP = (cos a, t, sin a) with t 0..1 along the tube; aN = (ring scale, cap height, 1 on the
// side wall / 0 on the rounded ends). The shader turns these into the part's real shape.
export function capsuleMesh(seg = 20, rings = 10, capRings = 5) {
  const P = [], N = [], I = [], rows = [];
  const row = (t, k, e, wall) => { rows.push(P.length / 3); for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2; P.push(Math.cos(a), t, Math.sin(a)); N.push(k, e, wall); } };
  for (let j = capRings; j >= 1; j--) { const th = j / capRings * Math.PI / 2; row(0, Math.cos(th), -Math.sin(th), 0); }
  row(0, 1, 0, 0);
  for (let j = 0; j <= rings; j++) row(j / rings, 1, 0, 1);
  row(1, 1, 0, 0);
  for (let j = 1; j <= capRings; j++) { const th = j / capRings * Math.PI / 2; row(1, Math.cos(th), Math.sin(th), 0); }
  for (let r = 0; r + 1 < rows.length; r++) for (let i = 0; i < seg; i++) { const a = rows[r] + i, c = rows[r + 1] + i; I.push(a, c, a + 1, a + 1, c, c + 1); }
  return { P, N, I };
}
export function sphereMesh(us = 20, vs = 14) {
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

// The same capsule shaping as the vertex shader, in JavaScript: used by the 2D fallback's outlines and by tests.
// u: { K, B, W, caps, L }. Returns the local position and (unnormalised) normal of one mesh vertex.
export function capsuleVertex(u, ap, an) {
  const rad = t => { const g = (a, c, w) => a ? a * Math.exp(-(((t - c) / w) ** 2)) : 0, k = 1 + g(u.B[0], u.B[1], u.W[0]) + g(u.B[2], u.B[3], u.W[1]); return [(u.K[0] + (u.K[2] - u.K[0]) * t) * k, (u.K[1] + (u.K[3] - u.K[1]) * t) * k]; };
  const t = ap[1], r = rad(t);
  if (an[2] > 0.5) {
    const t0 = Math.max(t - 0.01, 0), t1 = Math.min(t + 0.01, 1), r0 = rad(t0), r1 = rad(t1), dx = (r1[0] - r0[0]) / ((t1 - t0) * u.L), dz = (r1[1] - r0[1]) / ((t1 - t0) * u.L);
    return { l: [ap[0] * r[0], t * u.L, ap[2] * r[1]], n: [ap[0] / r[0], -(ap[0] * ap[0] * dx / r[0] + ap[2] * ap[2] * dz / r[1]), ap[2] / r[1]] };
  }
  const ry = Math.max(1e-3, (t < 0.5 ? u.caps[0] : u.caps[1]) * 0.5 * (r[0] + r[1]));
  return { l: [ap[0] * an[0] * r[0], t * u.L + an[1] * ry, ap[2] * an[0] * r[1]], n: [ap[0] * an[0] / r[0], an[1] / ry, ap[2] * an[0] / r[1]] };
}

const VS = `attribute vec3 aP; attribute vec3 aN;
uniform mat4 uVP; uniform mat3 uR; uniform vec3 uT; uniform vec4 uK; uniform vec4 uB; uniform vec2 uW; uniform vec2 uC;
uniform float uLen; uniform float uMode;
varying vec3 vN; varying vec3 vW; varying vec2 vF;
float g(float a, float c, float w, float t) { float d = (t - c) / w; return a * exp(-d * d); }
vec2 rad(float t) { return mix(uK.xy, uK.zw, t) * (1.0 + g(uB.x, uB.y, uW.x, t) + g(uB.z, uB.w, uW.y, t)); }
void main() {
  vec3 l; vec3 n; vF = vec2(0.0);
  if (uMode < 0.5) {
    float t = aP.y; vec2 r = rad(t);
    if (aN.z > 0.5) {
      float t0 = max(t - 0.01, 0.0), t1 = min(t + 0.01, 1.0);
      vec2 d = (rad(t1) - rad(t0)) / ((t1 - t0) * uLen);
      l = vec3(aP.x * r.x, t * uLen, aP.z * r.y);
      n = vec3(aP.x / r.x, -(aP.x * aP.x * d.x / r.x + aP.z * aP.z * d.y / r.y), aP.z / r.y);
    } else {
      float ry = max(0.001, (t < 0.5 ? uC.x : uC.y) * 0.5 * (r.x + r.y));
      l = vec3(aP.x * aN.x * r.x, t * uLen + aN.y * ry, aP.z * aN.x * r.y);
      n = vec3(aP.x * aN.x / r.x, aN.y / ry, aP.z * aN.x / r.y);
    }
  } else if (uMode < 1.5) { vec3 s = vec3(uK.x, uLen, uK.y); l = aP * s; n = aN / s; }
  else { l = vec3(aP.x * uLen, 0.0, aP.z * uLen); n = vec3(0.0, 1.0, 0.0); }
  vec3 w = uR * l + uT; vW = w; vN = uR * n; if (uMode > 1.5) vF = w.xz;
  gl_Position = uVP * vec4(w, 1.0);
}`;
// Lighting: one warm key light from your front and above, cool sky and slate-mat bounce, a little darkening
// near the floor, a soft shine on skin and belt, a faint cool rim. The mat gets soft shadows under the bodies.
// uAlpha is 1 for the mat and for you; uke is drawn see-through (see draw()).
const FS = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec3 uColor; uniform vec2 uMat; uniform float uFMode; uniform vec3 uEye; uniform vec3 uL; uniform vec3 uCen; uniform float uFloorR;
uniform vec4 uSh[12]; uniform vec2 uUke; uniform float uAlpha;
varying vec3 vN; varying vec3 vW; varying vec2 vF;
void main() {
  if (uFMode > 1.5) {
    float d = length(vF - uCen.xz);
    float a = 1.0 - smoothstep(uFloorR * 0.5, uFloorR, d);
    vec2 q2 = abs(fract(vF * vec2(1.0, 0.5) + 0.5) - 0.5);
    float line = 1.0 - smoothstep(0.0, 0.01, min(q2.x, q2.y * 2.0));
    vec3 c = mix(vec3(0.2, 0.25, 0.32), vec3(0.14, 0.18, 0.24), line * 0.5);
    float sh = 0.0;
    for (int i = 0; i < 12; i++) { vec2 q = vF - uSh[i].xy; sh += uSh[i].w * exp(-dot(q, q) / (uSh[i].z * uSh[i].z)); }
    c *= 1.0 - 0.62 * (1.0 - exp(-1.4 * sh));
    float ring = 1.0 - smoothstep(0.0, 0.015, abs(length(vF - uUke) - 0.16));
    c = mix(c, vec3(1.0, 0.83, 0.3), ring * 0.75);
    gl_FragColor = vec4(mix(vec3(0.045, 0.065, 0.095), c, a), 1.0);
    return;
  }
  vec3 N = normalize(vN); vec3 V = normalize(uEye - vW);
  if (dot(N, V) < 0.0) N = -N;
  float wrap = clamp((dot(N, uL) + 0.3) / 1.3, 0.0, 1.0);
  vec3 amb = mix(vec3(0.28, 0.32, 0.4), vec3(0.62, 0.68, 0.8), 0.5 + 0.5 * N.y);
  float ao = 0.72 + 0.28 * smoothstep(0.0, 0.35, vW.y);
  vec3 H = normalize(uL + V);
  float sp = uMat.x * pow(max(dot(N, H), 0.0), uMat.y);
  float ndv = max(dot(N, V), 0.0);
  float rim = pow(1.0 - ndv, 3.0);
  vec3 c = uColor * (amb * 0.5 + vec3(1.0, 0.97, 0.9) * 0.74 * wrap) * ao + vec3(sp) + vec3(0.12, 0.14, 0.22) * rim * 0.6;
  float alpha = uAlpha;
  if (uAlpha < 0.99) {
    float edge = pow(1.0 - ndv, 2.2);
    c = mix(c * 0.85, vec3(0.45, 0.78, 1.0), edge * 0.88);
    alpha = mix(uAlpha * 0.6, 0.92, edge);
  }
  gl_FragColor = vec4(c, alpha);
}`;

export function makeGL(canvas) {
  let gl = null;
  try { gl = canvas.getContext('webgl', { antialias: true, alpha: false, depth: true, stencil: false, powerPreference: 'low-power' }) || canvas.getContext('experimental-webgl'); } catch (_) { gl = null; }
  if (!gl) return null;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  const U = {}; for (const n of ['uVP', 'uR', 'uT', 'uK', 'uB', 'uW', 'uC', 'uLen', 'uMode', 'uFMode', 'uColor', 'uMat', 'uEye', 'uL', 'uCen', 'uFloorR', 'uSh', 'uUke', 'uAlpha']) U[n] = gl.getUniformLocation(prog, n);
  const aP = gl.getAttribLocation(prog, 'aP'), aN = gl.getAttribLocation(prog, 'aN');
  const upload = m => {
    const pb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(m.P), gl.STATIC_DRAW);
    const nb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, nb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(m.N), gl.STATIC_DRAW);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(m.I), gl.STATIC_DRAW);
    return { pb, nb, ib, n: m.I.length };
  };
  const meshes = { tube: upload(capsuleMesh()), ball: upload(sphereMesh()), disc: upload(discMesh()) };
  gl.enableVertexAttribArray(aP); gl.enableVertexAttribArray(aN);
  // Nothing is ever culled: every part is drawn from both sides, so no turn of the body can hide it.
  const state = () => { gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.colorMask(true, true, true, true); gl.depthMask(true); };
  state();
  let bound = null;
  const bind = m => { if (bound === m) return; bound = m; gl.bindBuffer(gl.ARRAY_BUFFER, m.pb); gl.vertexAttribPointer(aP, 3, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ARRAY_BUFFER, m.nb); gl.vertexAttribPointer(aN, 3, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib); };
  const I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const mat3 = R => [R[0][0], R[0][1], R[0][2], R[1][0], R[1][1], R[1][2], R[2][0], R[2][1], R[2][2]];
  return {
    kind: 'webgl',
    draw(scene) {
      if (gl.isContextLost && gl.isContextLost()) return false;
      const W = canvas.width, H = canvas.height;
      bound = null; state();
      gl.viewport(0, 0, W, H); gl.clearColor(0.045, 0.065, 0.095, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix4fv(U.uVP, false, new Float32Array(scene.VP)); gl.uniform3fv(U.uEye, scene.eye); gl.uniform3fv(U.uL, scene.light);
      gl.uniform1f(U.uAlpha, 1);
      // floor, with soft shadows under the bodies (and a ring where uke stands when there is no partner to draw)
      gl.uniform1f(U.uMode, 2); gl.uniform1f(U.uFMode, 2); gl.uniform3fv(U.uCen, scene.cen); gl.uniform1f(U.uFloorR, scene.floorR); gl.uniform1f(U.uLen, scene.floorR);
      gl.uniformMatrix3fv(U.uR, false, I3); gl.uniform3fv(U.uT, [scene.cen[0], 0, scene.cen[2]]);
      gl.uniform4fv(U.uSh, scene.shadows.flat()); gl.uniform2fv(U.uUke, scene.uke);
      // the mat never hides the body: it is drawn first and leaves the depth buffer empty
      gl.depthMask(false); bind(meshes.disc); gl.drawElements(gl.TRIANGLES, meshes.disc.n, gl.UNSIGNED_SHORT, 0); gl.depthMask(true);
      const part = p => {
        gl.uniform3fv(U.uColor, p.color); gl.uniform2fv(U.uMat, p.mat);
        if (p.type === 'ball') {
          gl.uniform1f(U.uMode, 1); gl.uniform1f(U.uFMode, 1); gl.uniform4fv(U.uK, [p.r[0], p.r[2], 0, 0]); gl.uniform1f(U.uLen, p.r[1]);
          gl.uniformMatrix3fv(U.uR, false, p.R ? mat3(p.R) : I3); gl.uniform3fv(U.uT, p.at);
          bind(meshes.ball); gl.drawElements(gl.TRIANGLES, meshes.ball.n, gl.UNSIGNED_SHORT, 0);
        } else {
          const d = sub(p.b, p.a), L = Math.hypot(d[0], d[1], d[2]); if (L < 1e-4) return;
          gl.uniform1f(U.uMode, 0); gl.uniform1f(U.uFMode, 0); gl.uniform1f(U.uLen, L);
          gl.uniform4fv(U.uK, p.K); gl.uniform4fv(U.uB, p.B); gl.uniform2fv(U.uW, p.W); gl.uniform2fv(U.uC, p.caps);
          gl.uniformMatrix3fv(U.uR, false, mat3(basisAlong(d, p.hint || [1, 0, 0]))); gl.uniform3fv(U.uT, p.a);
          bind(meshes.tube); gl.drawElements(gl.TRIANGLES, meshes.tube.n, gl.UNSIGNED_SHORT, 0);
        }
      };
      // you: solid
      for (const p of scene.parts) part(p);
      // uke: see-through. First only the depth of uke's nearest surface, then that surface alone in colour,
      // blended over you and the mat. So uke reads as one clean, faint body: no darker patches where uke's
      // own parts overlap, and your body shows through wherever uke is in front of it.
      if (scene.ghost && scene.ghost.length) {
        gl.colorMask(false, false, false, false); for (const p of scene.ghost) part(p);
        gl.colorMask(true, true, true, true); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.uniform1f(U.uAlpha, scene.ghostAlpha || UKE_ALPHA); for (const p of scene.ghost) part(p);
        gl.uniform1f(U.uAlpha, 1); gl.disable(gl.BLEND); gl.depthMask(true);
      }
      return true;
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
      c.fillStyle = '#0b1018'; c.fillRect(0, 0, W, H);
      c.fillStyle = '#2a3442'; c.beginPath();
      for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2, q = P([scene.cen[0] + Math.cos(a) * scene.floorR * 0.8, 0, scene.cen[2] + Math.sin(a) * scene.floorR * 0.8]); i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); }
      c.fill();
      const item = alpha => p => {
        if (p.type === 'ball') { const q = P(p.at); return { z: q[2], f: () => { c.globalAlpha = alpha; c.fillStyle = css(p.color); c.beginPath(); c.arc(q[0], q[1], px(p.at, (p.r[0] + p.r[1] + p.r[2]) / 3), 0, 7); c.fill(); } }; }
        const a = P(p.a), b = P(p.b), w = px(p.a, (p.K[0] + p.K[1] + p.K[2] + p.K[3]) / 2);
        return { z: (a[2] + b[2]) / 2, f: () => { c.globalAlpha = alpha; c.strokeStyle = css(p.color); c.lineCap = 'round'; c.lineWidth = Math.max(2, w); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); } };
      };
      // uke see-through, drawn after you so you always show
      const items = scene.parts.map(item(1)); items.sort((x, y) => y.z - x.z); for (const it of items) it.f();
      const ghost = (scene.ghost || []).map(item(scene.ghostAlpha || UKE_ALPHA)); ghost.sort((x, y) => y.z - x.z); for (const it of ghost) it.f();
      c.globalAlpha = 1;
    }
  };
}

const finiteJ = J => J && J.every(q => q && Number.isFinite(q[0]) && Number.isFinite(q[1]) && Number.isFinite(q[2]));
// The nearest frame with all its joints finite, so one bad frame shows the body as it was, never a blank.
function goodFrame(motion, f) {
  for (let k = 0; k < motion.n; k++) for (const g of [f - k, f + k]) if (g >= 0 && g < motion.n && finiteJ(motion.J[g])) return motion.J[g];
  return null;
}
const partOK = p => (p.type === 'ball' ? [p.at, p.r] : [p.a, p.b, p.K, p.B, p.W, p.caps]).every(v => v && v.every(Number.isFinite)) && (p.type === 'ball' || Math.hypot(...sub(p.b, p.a)) >= 1e-4);
const FOV = 34 * D2R;
// Camera for one view: it looks at the middle of everything both bodies do in the played part of the
// throw and stands back just far enough that every joint of every frame, yours and uke's, fits inside the
// picture, with a margin. So no step, turn, lean or fall can carry any part out of view, at any width.
// others: more motions that share this camera (Side by side), so both pictures have the same scale and framing.
export function fitCamera(motion, yw, pt, aspect, others = []) {
  const key = [yw.toFixed(3), pt.toFixed(3), aspect.toFixed(3), others.length].join('|');
  motion._fit = motion._fit || new Map();
  if (motion._fit.has(key)) return motion._fit.get(key);
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  const pts = [];
  for (const mo of [motion, ...others]) {
    const [f0, f1] = mo.range || [0, mo.n - 1];
    for (let f = f0; f <= f1; f++) for (const J of [mo.J[f], mo.U && mo.U[f]]) { if (!finiteJ(J)) continue; for (const q of J) { pts.push(q); for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], q[c]); hi[c] = Math.max(hi[c], q[c]); } } }
  }
  if (!pts.length) { lo = [-0.5, 0, -0.5]; hi = [0.5, 1.8, 0.5]; }
  const tgt = [(lo[0] + hi[0]) / 2, (Math.max(0, lo[1]) + hi[1]) / 2, (lo[2] + hi[2]) / 2];
  const back = [Math.sin(yw) * Math.cos(pt), Math.sin(pt), Math.cos(yw) * Math.cos(pt)]; // from the target toward the eye
  const right = norm(cross([0, 1, 0], back)), upv = cross(back, right);
  const fv = 1 / Math.tan(FOV / 2), fh = fv / aspect, margin = 0.86, pad = 0.12; // pad: the body's thickness round each joint
  let dist = 1;
  for (const q of pts.length ? pts : [lo, hi]) {
    const d = sub(q, tgt), x = Math.abs(dot(d, right)) + pad, y = Math.abs(dot(d, upv)) + pad, z = dot(d, back);
    dist = Math.max(dist, z + x * fh / margin, z + y * fv / margin);
  }
  let zmax = 0; for (const q of pts) zmax = Math.max(zmax, dot(sub(q, tgt), back));
  const out = { tgt, dist, near: Math.max(0.05, (dist - zmax - pad) * 0.4), far: dist + 30 };
  if (motion._fit.size > 64) motion._fit.clear();
  motion._fit.set(key, out);
  return out;
}

// One moment of the simulation as a scene: camera matrix, floor, shadows and the body's parts. ft is a
// fractional frame. yaw 45 looks from your front-left (front-right for a left-handed throw). Exported for tests.
// others: motions that share the camera (see fitCamera). tint: { limb name: [r, g, b, mix] } colours your limbs
// (Side by side marks where you drift from the reference).
export function sceneFor(motion, ft, { aspect = 1, yaw = 45, pitch = 14, yawExtra = 0, left = false, others = [], tint = null } = {}) {
  if (!Number.isFinite(ft)) ft = (motion.range || [0])[0];
  if (!(aspect > 0.05 && aspect < 20)) aspect = 1;
  const f0 = Math.max(0, Math.min(motion.n - 1, Math.floor(ft))), f1 = Math.min(motion.n - 1, f0 + 1);
  const A = finiteJ(motion.J[f0]) ? motion.J[f0] : goodFrame(motion, f0), B = finiteJ(motion.J[f1]) ? motion.J[f1] : A;
  const J = lerpJ(A, B, Math.max(0, Math.min(1, ft - f0)));
  const UA = motion.U && finiteJ(motion.U[f0]) ? motion.U[f0] : null, UB = motion.U && finiteJ(motion.U[f1]) ? motion.U[f1] : UA;
  const UJ = UA ? lerpJ(UA, UB, Math.max(0, Math.min(1, ft - f0))) : null;
  const yw = (left ? -yaw : yaw) * D2R + yawExtra, pt = pitch * D2R;
  const cam = fitCamera(motion, yw, pt, aspect, others), tgt = cam.tgt, dist = cam.dist;
  const eye = [tgt[0] + Math.sin(yw) * Math.cos(pt) * dist, tgt[1] + Math.sin(pt) * dist, tgt[2] + Math.cos(yw) * Math.cos(pt) * dist];
  const VP = mul4(perspective(FOV, aspect, cam.near, cam.far), lookAt(eye, tgt, [0, 1, 0]));
  // key light from your front-left and above (front-right for a left-handed throw, so it looks the same)
  const light = norm([left ? -0.5 : 0.5, 0.82, 0.3]);
  // soft shadows: each blob is a body point pushed along the light onto the mat, wider and fainter the higher it is
  const avg = (ids, X = J) => ids.reduce((s, i) => [s[0] + X[i][0] / ids.length, s[1] + X[i][1] / ids.length, s[2] + X[i][2] / ids.length], [0, 0, 0]);
  const blob = (p, r0, k = 1) => [p[0] - 0.35 * light[0] / light[1] * p[1], p[2] - 0.35 * light[2] / light[1] * p[1], r0 + 0.14 * Math.max(0, p[1]), k / (1 + 1.2 * Math.max(0, p[1]))];
  const shadows = [blob(avg([29, 31]), 0.085, 1.5), blob(avg([30, 32]), 0.085, 1.5), blob(J[25], 0.08), blob(J[26], 0.08), blob(avg([23, 24]), 0.12), blob(avg([11, 12]), 0.12), blob(J[0], 0.08), blob(avg([15, 16]), 0.06)];
  const none = [0, 0, 0.1, 0];
  if (UJ) shadows.push(blob(avg([23, 24], UJ), 0.13, 0.8), blob(avg([11, 12], UJ), 0.13, 0.8), blob(avg([27, 28], UJ), 0.1, 0.7), blob(UJ[0], 0.08, 0.6));
  else shadows.push(none, none, none, none);
  const cen = motion.cen || [tgt[0], 0, tgt[2]];
  let parts = bodyParts(J, motion.height).filter(partOK);
  if (tint) parts = parts.map(p => { const k = p.limb && tint[p.limb]; if (!k) return p; const a = k[3]; return { ...p, color: p.color.map((c, i) => c * (1 - a) + k[i] * a) }; });
  return { VP, eye, J, light, near: cam.near, cen: [cen[0], 0, cen[2]], floorR: 2.6, shadows, uke: UJ ? [1e4, 1e4] : (motion.uke || [0, 0.62]), parts,
    UJ, ghost: UJ ? bodyParts(UJ, motion.height, UKE_COLORS).filter(partOK) : [], ghostAlpha: UKE_ALPHA };
}
export { project };

/* ---------- the player ---------- */
// els: { canvas, play, playIcon, scrub, time, phase, note, speed: [buttons with data-simrate], phases: [buttons with data-simph], views: [buttons with data-simview] }
export function mountSim(els) {
  let R = null, motion = null, ph = null, beats = null, left = false, range = [0, 0], t = 0, playing = false, rate = 0.5, raf = 0, last = 0, holdUntil = 0;
  let view = { ...VIEWS.angle }, visible = false, dirty = true, yawExtra = 0;
  const cv = els.canvas;
  let fails = 0, lost = false;
  // A lost GPU context (Safari drops it when memory is short or the tab is in the background) is
  // waited out and rebuilt, instead of leaving a blank or half-drawn body on screen.
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; els.note.textContent = 'The 3D view is paused while the phone frees memory. It comes back by itself.'; }, false);
  cv.addEventListener('webglcontextrestored', () => { lost = false; R = null; fails = 0; els.note.textContent = ''; dirty = true; kick(); }, false);
  function ensure() {
    if (R) return R;
    try { R = makeGL(cv); } catch (e) { R = null; els.note.textContent = 'The 3D view could not start (' + (e.message || e) + '), so a flat version is shown.'; }
    if (!R) R = make2D(cv);
    return R;
  }
  function paint(scene) {
    const r = ensure();
    if (!r || lost) return;
    try { r.draw(scene); fails = 0; }
    catch (e) {
      // one bad draw must not stop the player; after a few in a row, say so plainly
      if (++fails === 3) els.note.textContent = 'The 3D view had trouble drawing this frame (' + (e.message || e) + '). Try another view or reload the page.';
    }
  }
  function size() {
    const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1), w = Math.max(1, Math.round(r.width * d)), h = Math.max(1, Math.round(r.height * d));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; dirty = true; }
  }
  const sceneAt = ft => sceneFor(motion, ft, { aspect: cv.width / cv.height, yaw: view.yaw, pitch: view.pitch, yawExtra, left });
  function render() {
    if (!motion || !visible) return;
    size(); paint(sceneAt(t)); dirty = false;
    const f = Math.round(t), p = phaseAt(f, ph);
    // the beats of the throw (Grips, Pull, Turn in, Drop, Lift, Throw, Finish) when the reference names them
    const beat = beats ? beats.filter(b => b.f <= f).pop() : null, label = beat ? beat.name : p;
    els.phase.textContent = label || '';
    els.phase.hidden = !label;
    if (+els.scrub.value !== f) els.scrub.value = f;
    els.time.textContent = ((f - range[0]) / motion.fps).toFixed(2) + ' s';
    for (const b of els.phases) b.setAttribute('aria-pressed', b.dataset.simph === p);
    if (els.onTime) els.onTime(t);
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
    // frames: the reference as shown on your side (already mirrored for a left-handed throw).
    // extra.partner: uke's frames, mirrored the same way; extra.beats: [{ name, f }] for the label.
    load(frames, fps, phs, startFrame, isLeft, extra = {}) {
      left = !!isLeft; ph = phs; beats = extra.beats && extra.beats.length ? extra.beats : null;
      const m = buildMotion(frames, fps, { startFrame, partner: extra.partner });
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
    // jump to a frame (a beat tapped on the foot map); the map is told even while the 3D view is off screen
    seek(f) { if (!motion) return; setPlaying(false); t = Math.max(range[0], Math.min(range[1], f)); dirty = true; kick(); if (els.onTime) els.onTime(t); },
    get time() { return t; },
    get renderer() { return R ? R.kind : null; }
  };
}
