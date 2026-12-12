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
  for (const f of ['app.js', 'coach.js', 'reference.js', 'store.js', 'visuals.js', 'tipviz.js', 'mannequin.js', 'sim3d.js', 'footmap.js', 'compare.js']) {
    assert.ok(sw.includes("'" + f + "'") || sw.includes('"' + f + '"') || sw.includes('./' + f), 'sw.js caches ' + f);
    assert.ok(wf.includes(' ' + f), 'pages.yml copies ' + f);
  }
});

test('one section at a time: a bottom glass tab bar for Replay, Coach, Simulation and History', () => {
  const at = id => { const i = html.indexOf('id="' + id + '"'); assert.ok(i > 0, id); return i; };
  const order = ['screen', 'replayCtl', 'coachCard', 'cueList', 'saveCard', 'simCard', 'histCard', 'poseCard'].map(at);
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  // the clip's speed and Ghost choices sit with the replay controls, under the video
  const replay = html.slice(at('replayCtl'), at('acts'));
  for (const k of ['data-rate="1"', 'data-ghost="beside"', 'id="play"', 'id="scrub"']) assert.ok(replay.includes(k), k);
  // every section belongs to exactly one tab, and the tabs are the four the user asked for, in order
  const tabs = [...html.matchAll(/<button class="tab" role="tab" data-tab="(\w+)"[^>]*>[\s\S]*?<\/svg>([^<]+)<\/button>/g)].map(m => [m[1], m[2]]);
  assert.deepEqual(tabs, [['replay', 'Replay'], ['coach', 'Coach'], ['sim', 'Simulation'], ['hist', 'History']]);
  const pane = id => { const i = at(id), tag = html.lastIndexOf('<', i); return (/data-pane="(\w+)"/.exec(html.slice(tag, html.indexOf('>', i))) || [])[1]; };
  assert.equal(pane('coachCard'), 'coach'); assert.equal(pane('simCard'), 'sim'); assert.equal(pane('histCard'), 'hist');
  for (const id of ['saveCard', 'poseCard']) assert.equal(pane(id), 'replay', id);
  assert.match(html, /<section class="stage" data-pane="replay">/);
  assert.match(html, /\.off\{display:none!important\}/);
  // the bar floats above the home indicator and the page leaves room for it, so nothing hides under it
  assert.match(html, /\.tabs\{position:fixed;[^}]*bottom:calc\(10px \+ env\(safe-area-inset-bottom\)\)/);
  assert.match(html, /body\{[^}]*padding-bottom:calc\(136px \+ env\(safe-area-inset-bottom\)\)/);
  assert.match(html, /\.tab\{[^}]*min-height:54px/);
  assert.match(html, /<meta name="theme-color" content="#0a0f17">/);
});

test('one colour legend everywhere: you red and blue, Ghost gold, phases green, yellow, red and gray', () => {
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8'), tv = readFileSync(new URL('../tipviz.js', import.meta.url), 'utf8');
  const v = n => (new RegExp('--' + n + ':(#[0-9a-f]{6})').exec(html) || [])[1];
  assert.equal(v('meL'), '#ff5a4e'); assert.equal(v('meR'), '#72b8ff'); assert.equal(v('gold'), '#ffd34d');
  assert.deepEqual([v('pg'), v('py'), v('pr'), v('pn')], ['#3fbf6f', '#f2c230', '#ff5a4e', '#8a90a8']);
  assert.match(app, /COL = \['#ffffff', '#ff5a4e', '#72b8ff'\]/); assert.match(app, /GHOST = '#ffd34d'/);
  assert.match(app, /green: '#3fbf6f', yellow: '#f2c230', red: '#ff5a4e', gray: '#8a90a8'/);
  assert.match(tv, /COL = \['#ffffff', '#ff5a4e', '#72b8ff'\], GOLD = '#ffd34d'/);
});

test('tap targets are at least 44 px and the page loads nothing from other sites', () => {
  const css = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n');
  for (const m of css.matchAll(/([^{}]+)\{([^}]*)\}/g)) {
    const sel = m[1].trim(), mh = /(?:^|;)min-height:(\d+)px/.exec(m[2]);
    if (mh && /\.(chip|btn|small|tip|tbtn)\b|summary|select/.test(sel)) assert.ok(+mh[1] >= 44, sel + ' min-height ' + mh[1]);
    const w = /(?:^|;)width:(\d+)px/.exec(m[2]);
    if (w && /\.tbtn\b/.test(sel) && !/svg/.test(sel)) assert.ok(+w[1] >= 44, sel + ' width ' + w[1]);
  }
  assert.ok(!/(href|src)="https?:/.test(html), 'no third-party fonts or scripts');
  assert.match(html, /\.tv\{[^}]*max-width:560px/);
});

test('Simulation tab: reference or Side by side, and the foot map under both, with phone-safe sizes', () => {
  const at = id => { const i = html.indexOf('id="' + id + '"'); assert.ok(i > 0, id); return i; };
  const sim = html.slice(at('simCard'), at('histCard'));
  for (const k of ['data-simmode="ref"', 'data-simmode="pair"', 'id="simRef"', 'id="simPair"', 'id="cmpU"', 'id="cmpR"', 'id="cmpScrub"', 'id="footCv"', 'id="footBeats"', 'id="footInfo"']) assert.ok(sim.includes(k), k);
  // the two pictures stack on a phone held upright and sit side by side in landscape, each kept short enough to leave the controls on screen
  assert.match(html, /\.pairv \.simv\{aspect-ratio:4\/3;max-height:31svh/);
  assert.match(html, /@media \(orientation:landscape\)\{\.pairv\{[^}]*grid-template-columns:1fr 1fr/);
  assert.match(html, /\.footmap canvas\{[^}]*aspect-ratio:1\/1;max-height:46svh/);
  // beat chips on the map and the tip's "Side by side at this moment" button are full tap targets
  assert.match(html, /\.footmap \.beats \.chip\{min-height:44px/);
  assert.match(html, /\.cues \.tipx\{[^}]*min-height:44px/);
});
