// Guards for the phone layout: controls sit under the video, and hidden things stay hidden.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const screen = html.slice(html.indexOf('<div class="screen" id="screen">'), html.indexOf('<input type="file" id="file"'));

test('only the frame badge, the tracking tag, the countdown and the empty-state buttons sit on the video', () => {
  for (const id of ['camBar', 'prog', 'scrub', 'play', 'acts', 'closeRep', 'closeClip', 'save']) assert.ok(!screen.includes('id="' + id + '"'), id + ' must be below the video, not over it');
  for (const id of ['badge', 'ptag', 'camCount', 'empty']) assert.ok(screen.includes('id="' + id + '"'), id);
});

test('the hidden attribute always wins over display rules', () => {
  assert.match(html, /\[hidden\]\{display:none!important\}/);
});

test('the header leaves room for the iPhone status bar', () => {
  assert.match(html, /viewport-fit=cover/);
  assert.match(html, /env\(safe-area-inset-top\)/);
});

test('the service worker caches every app file and the deploy copies them', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), wf = readFileSync(new URL('../.github/workflows/pages.yml', import.meta.url), 'utf8');
  for (const f of ['app.js', 'coach.js', 'reference.js', 'store.js', 'visuals.js', 'tipviz.js', 'mannequin.js', 'sim3d.js']) {
    assert.ok(sw.includes("'" + f + "'") || sw.includes('"' + f + '"') || sw.includes('./' + f), 'sw.js caches ' + f);
    assert.ok(wf.includes(' ' + f), 'pages.yml copies ' + f);
  }
});
