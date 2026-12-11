// Offline cache for O-Goshi Coach. Only this site's own files and its fonts are cached.
// Clips and recordings are blob: URLs inside the page and never pass through here.
const VERSION = 'ogc-v3';
// The pose engine and model live in their own cache, named for their versions, so app updates don't download them again.
const ENGINE_CACHE = 'ogc-engine-1.2.3-4eaa5eb7';
const SHELL = ['./', './index.html', './app.js', './coach.js', './reference.js', './store.js', './visuals.js', './tipviz.js', './mannequin.js', './sim3d.js', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];
const ENGINE = ['./mediapipe/1.2.3/vision_bundle.mjs', './mediapipe/1.2.3/vision_wasm_internal.js',
  './mediapipe/1.2.3/vision_wasm_internal.wasm', './models/pose_landmarker_full-4eaa5eb7.task'];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    await (await caches.open(VERSION)).addAll(SHELL);
    const ec = await caches.open(ENGINE_CACHE);
    // Reuse a copy an older version of the app already saved, otherwise download it.
    await Promise.all(ENGINE.map(async u => { try { if (await ec.match(u)) return; const old = await caches.match(u); if (old) await ec.put(u, old); else await ec.add(u); } catch (_) {} }));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== ENGINE_CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function cacheFirst(req) {
  const hit = await caches.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) (await caches.open(ENGINE_CACHE)).put(req, res.clone());
  return res;
}
async function networkFirst(req) {
  try {
    const res = await Promise.race([fetch(req), new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), 4000))]);
    if (res.ok) (await caches.open(VERSION)).put(req, res.clone());
    return res;
  } catch (err) {
    const hit = await caches.match(req, { ignoreSearch: true });
    if (hit) return hit;
    throw err;
  }
}
async function fonts(req) {
  const hit = await caches.match(req);
  const net = fetch(req).then(async res => { if (res.ok || res.type === 'opaque') (await caches.open(VERSION)).put(req, res.clone()); return res; }).catch(() => hit);
  return hit || net;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin === location.origin) {
    // Engine and model paths carry their version, so they never change: serve from cache.
    if (u.pathname.includes('/mediapipe/') || u.pathname.includes('/models/')) e.respondWith(cacheFirst(req));
    else e.respondWith(networkFirst(req));
  } else if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') {
    e.respondWith(fonts(req));
  }
});
