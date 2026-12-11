# Handoff: O-Goshi Coach 0.5 (judoka simulation body, phone layout polish)

Publish this folder to the existing public repo `geoberrospi/o-goshi-coach`, branch `main`, on top of the 0.4 commit (ecd7c61). The existing workflow deploys it to GitHub Pages. No settings change is needed.

## Message for Jarvis

Please replace the contents of `geoberrospi/o-goshi-coach` on `main` with this folder (same layout as 0.4: no new files, 10 changed, nothing removed), commit with the message "O-Goshi Coach 0.5: judoka mannequin and phone layout polish", push, and check that the "Deploy to GitHub Pages" run in the Actions tab finishes green. Do not add any other file: no videos, exported JSON, `mediapipe/` or `models/` folders, tokens or notes. Report the run result and the commit link.

## Files to commit

Added: none.

Changed (10):
- `mannequin.js`: the simulation body is rebuilt as a judoka in a white gi. Every part is now a smooth tapered capsule or a rounded ellipsoid instead of tubes joined by balls: jacket torso that narrows to the belt, rounded shoulders, standing collar and crossed lapels (left over right), sleeves to the forearm, trousers to the shin, dark belt with knot and two tails, bare forearms, hands with thumb and fingers, bare feet, neck, head with jaw, nose, ears and hair. Parts overlap at the elbows and knees, so no joint balls show. The motion (step rebuild, floor, phases, mirror) is unchanged.
- `sim3d.js`: new shaders for those shapes: per-part shape in the vertex shader, soft wrap lighting with sky and floor bounce, a faint sheen that differs for cloth, skin and belt, a cool rim light, and up to 8 soft contact shadows on the mat under the feet, knees, hips, shoulders, head and hands. The mat gets faint tatami lines. Play, pause, scrub, speed, phases, views, drag to walk around, Left mirror, Reduce Motion and the 2D fallback behave as before.
- `index.html`: page order is now video and replay controls first, then Coach (phases, tips, settings), then Save, then the simulation, then History, then a "Tracking and display" card for skeleton style, frame rate, summary, colour key and Engine details. Cleaner cards, spacing, type and buttons; every button, chip, select and slider is at least 44 px tall; tip pictures are larger (up to 560 px wide); one colour key used everywhere (you red and blue, Ghost gold, phases green, yellow, red, grey) with a small key under the replay and under the phases; title fits below the status bar and the subtitle is hidden on narrow phones; settings rows stack on the narrowest phones. Google Fonts are no longer loaded: the page uses the iPhone's own fonts, so it looks the same offline and makes no request to another site. Colours no longer need Safari 17.5 for dark mode.
- `app.js` (version 0.5): the status line under the video shows only in the Empty state or when something is wrong; the row of buttons under the video hides when it is empty; the frame badge is shorter ("Saved · 75 / 130", tag "Estimate") so badge and tag never overlap on a narrow phone; simulation description updated. Tracking, saving, History, Ghost, Coach and live camera are unchanged.
- `tipviz.js`: larger, bolder labels on the tip pictures, on a darker backing so they read on any frame.
- `sw.js`: cache version `ogc-v4`; no longer caches Google Fonts.
- `tests/sim.test.mjs` (now 8 tests): updated for the new shapes, plus "the mannequin reads as a judoka" (no ball at elbows or knees, gi, lapel, belt, skin and hair parts present, lapels sit on the jacket front) and "the capsule mesh is closed" (shape matches the profile, normals face outward, ends are rounded).
- `tests/layout.test.mjs` (now 7 tests): adds page order (video, replay, Coach, tips, Save, simulation, History, Tracking and display), one colour key across `index.html`, `app.js` and `tipviz.js`, and 44 px tap targets with no outside fonts or scripts.
- `README.md`: simulation description, build order step 8, filled-frame tag name.
- `HANDOFF.md`: this file.

Unchanged: `.gitignore`, `.github/workflows/pages.yml`, `manifest.webmanifest`, `icons/` (3 PNGs), `scripts/fetch-mediapipe.sh`, `coach.js`, `reference.js`, `store.js`, `visuals.js`, `tests/coach.test.mjs`, `tests/visuals.test.mjs`.

No third-party code, library, model, font or asset was added. The body is built from shapes in code and drawn with the browser's own WebGL. This zip holds no binary files other than the 3 existing icons.

Run the tests with `node --test tests/coach.test.mjs tests/visuals.test.mjs tests/sim.test.mjs tests/layout.test.mjs` (Node 20 or newer, no packages). All 37 pass here.

## What was tested here, and what was not

Tested here (Node 22, no real browser):
- All 37 unit tests pass: the 32 from 0.4 (updated where the body shapes changed) plus 5 new ones for the judoka body, the capsule shapes, page order, colour key and tap targets.
- The new body was drawn by running the same shape and lighting maths in JavaScript and painting the result at 45°, Side, Front and Above, and mirrored for Left. It reads as a person in a white gi with lapels, belt, bare hands and feet, and a soft shadow on the mat.
- The page was loaded in jsdom (a simulated browser): Empty, Camera, Replay and Saved each show only their own controls; tips have pictures and jump the replay; the simulation plays, scrubs, jumps to Turn and mirrors for Left; Engine details says "O-Goshi Coach 0.5".

Not tested: real iPhone Safari, the shaders compiling on a real GPU, real smoothness and heat, touch dragging, and Safari's real layout at phone widths. The checklists below cover these.

## iPhone Safari test checklist

Before you start: open https://geoberrospi.github.io/o-goshi-coach/ in Safari while online and wait for "Pose model ready." If the page still looks like 0.4, close the tab or Home Screen app fully and open it again. Engine details (in "Tracking and display", near the bottom) starts with "O-Goshi Coach 0.5".

Simulation body
1. The simulation card shows a judoka in a white gi on a blue mat: smooth arms and legs that narrow at wrists and ankles, no round balls at elbows or knees, a jacket with crossed lapels, sleeves and trousers, a dark belt with knot and tails, a head with hair, bare hands and feet.
2. There is a soft shadow on the mat under the feet that follows the body, and light shading on the gi (brighter on top, darker underneath).
3. Play, pause, the timeline, 1×, ½× and ¼×, Kuzushi, Entry, Turn and Kake, and 45°, Side, Front and Above all work as in 0.4. Dragging sideways on the picture walks around the body.
4. Throwing side Left: the body throws the other way. Reduce Motion on: the simulation does not autoplay.
5. Playback looks smooth and the phone does not get hot after a minute.
6. In airplane mode, from the Home Screen app, the page and the simulation still load, with the same fonts.

Layout
7. Scrolling down from the top: video and its controls, Coach (phases, Tips, Settings), Save, the simulation, History, then Tracking and display.
8. The title sits below the clock and status bar. On a narrow phone there is no crowded subtitle.
9. Colours match everywhere: you red and blue, Ghost gold, phases green (on track), yellow (look at this), red (fix first), grey (not scored), with small keys under the replay and under the phases.
10. Tip picture windows are wide and their labels are easy to read without zooming.
11. Every button, chip and slider is easy to hit with a thumb, and no text or button overlaps or is cut off.
12. The frame badge top left ("Frame N / T", or "Saved · N / T") and the tag top right never overlap.

Kept from before (quick check)
13. Track a 5 s rep, Save skeleton, clear video; History Replay, Edit note, Export, Import and Delete; Ghost Off, Beside, Over; live camera recording and Save recording to Files. Nothing is uploaded.

## Screenshot checklist (iPhone, portrait)

Take one screenshot in each state, on your phone and, if you can, in Safari's responsive view at 375, 390 and 430 px wide. In each, only the listed items should be in or under the video window, and nothing should overlap or be cut off.

1. Empty (first open, or after Close clip): "Open a clip" and "Record with camera" over the dark window, then the short instruction line under it. Nothing else under the window.
2. Camera setup (Record with camera): the live camera and skeleton; under it only Length 5 s, 10 s, 15 s, "Start in 5 s" and "Close camera".
3. Tracking (right after a clip opens): video, skeleton and frame badge; under it only the progress bar, "Finding your pose · N %" and Stop.
4. Replay (tracking done): video, skeleton and Ghost, frame badge and tag; under it the timeline, tracking strip, phase strip, play and step buttons, Speed and Ghost chips and the colour key, then "Close clip".
5. Saved (after Save, or History → Replay): skeleton and Ghost on a dark window with the "Saved · N / T" badge; under it the timeline and play controls, then "Close saved rep" and "History".
6. Below the video, one screenshot each of: Coach with Tips (a tip picture in full), the simulation card, and History.

Also check the top of the page in each: the title sits below the status bar.
