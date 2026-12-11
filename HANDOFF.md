# Handoff: O-Goshi Coach 0.4 (tip pictures, throw simulation, phone layout)

Publish this folder to the existing public repo `geoberrospi/o-goshi-coach`, branch `main`. The existing workflow deploys it to GitHub Pages. No settings change is needed.

## Message for Jarvis

Please replace the contents of `geoberrospi/o-goshi-coach` on `main` with this folder (same layout as before, 7 new files, 8 changed, nothing removed), commit with the message "O-Goshi Coach 0.4: tip pictures, throw simulation, phone layout", push, and check that the "Deploy to GitHub Pages" run in the Actions tab finishes green. Do not add any other file: no videos, exported JSON, `mediapipe/` or `models/` folders, tokens or notes. Report the run result and the commit link.

## Files to commit

Added (7):
- `visuals.js`: chooses the picture for each coach tip: which body part to crop to, which frames to loop, the arrow, line or ring that shows the fix, and when to say no picture can be drawn honestly. No browser code, so it is tested in Node.
- `tipviz.js`: draws those pictures on a small canvas under each tip (your skeleton, the gold reference, arrows, labels).
- `mannequin.js`: turns the reference's 3D landmarks into a moving body: rebuilds the step forward (the landmarks are centred on the hips), stands it on the floor, phase names, body-part sizes.
- `sim3d.js`: the "Proper throw simulation" player. Plain WebGL 1, written for this app, with a flat 2D canvas drawing if WebGL is not available.
- `tests/visuals.test.mjs` (10 tests): cue-to-picture mapping, crop selection, left-handed mirroring, "no honest picture" cases.
- `tests/sim.test.mjs` (6 tests): simulation motion, phases, mirror and camera framing.
- `tests/layout.test.mjs` (4 tests): controls sit under the video, `[hidden]` always hides, safe-area, and every app file is in `sw.js` and the deploy workflow.

Changed (8):
- `index.html`: tip and simulation styles and the simulation card; the camera and tracking controls moved from over the video to under it; replay controls grouped so they only show during replay; buttons under the video for each state; `[hidden]` always hides (this was the cause of the overlapping buttons); room for the iPhone status bar (`viewport-fit=cover` and safe-area padding); smaller title and no subtitle on narrow phones.
- `app.js` (version 0.4): one-state-at-a-time video window (Empty, Camera, Tracking, Replay, Saved); fits the whole skeleton and Ghost inside the window, moving the video with it; Ghost Beside keeps its real size where the window can widen; a picture under each tip, tap to jump the replay there; the simulation card. Clip player, pose tracking, live camera, saving, History, Ghost and Coach are kept.
- `coach.js`: each cue now also carries what it is about and the frame it happened on (used for the pictures and the jump). Fixed: with Throwing side Left, cues named the wrong side of the body ("left hand" for the right hand). Scores are unchanged.
- `reference.js`: a test-only option to make reps with a known mistake. The built-in reference itself is unchanged.
- `sw.js`: cache version `ogc-v3`; caches the four new app files.
- `.github/workflows/pages.yml`: the Assemble step also copies `visuals.js tipviz.js mannequin.js sim3d.js`.
- `README.md`: tip pictures, simulation, tests.
- `HANDOFF.md`: this file.

Unchanged: `.gitignore`, `manifest.webmanifest`, `icons/` (3 PNGs), `scripts/fetch-mediapipe.sh`, `store.js`, `tests/coach.test.mjs`.

No third-party code, library, model or asset was added. The 3D body is built from rounded shapes in code and drawn with the browser's own WebGL. Nothing new is fetched from another site, so it works offline like the rest of the app. This zip holds no binary files other than the 3 existing icons.

Run the tests with `node --test tests/coach.test.mjs tests/visuals.test.mjs tests/sim.test.mjs tests/layout.test.mjs` (Node 20 or newer, no packages). All 32 pass here.

## What was tested here, and what was not

Tested here (Node 22, no real browser):
- All 32 unit tests pass: 12 existing scoring tests plus 20 new ones for tip-to-picture mapping, crop selection, left-handed mirroring, "can't draw honestly" cases, the simulation's motion, phases, mirror and camera, and the page layout.
- Tip pictures for every tip kind were drawn on a stand-in canvas and checked as images, right- and left-handed.
- The mannequin's shapes were checked by running the vertex maths in JavaScript and painting the result, and the 2D fallback was drawn at all views.
- The page was loaded in jsdom (a simulated browser): Empty, Camera, Replay and Saved states each show only their own controls; tips get pictures and jump the replay; the simulation plays, scrubs, jumps to phases and mirrors for Left.

Not tested: real iPhone Safari, real WebGL shader compiling on a GPU, touch dragging, smoothness, the Tracking state with the real pose model, and Safari's layout at real phone widths. The checklists below cover these.

## iPhone Safari test checklist

Before you start: open https://geoberrospi.github.io/o-goshi-coach/ in Safari while online and wait for "Pose model ready." The new version has a "Proper throw simulation" card under Coach. If it is missing, close the tab or Home Screen app fully and open it again. Engine details (bottom of Pose tracking) starts with "O-Goshi Coach 0.4".

Tip pictures
1. Track a 5 s rep. Under each tip in Coach there is a small dark window that loops a few seconds around that moment, at half speed, with a short pause marked "Key moment".
2. Each window is zoomed to the body part the tip names: pulling hand and shoulder, hips, feet, trunk, or one joint for angle tips. You are in red and blue, the reference in gold, and an arrow or line shows the fix (hand up, hips down, step this foot first, and so on).
3. Turn, hip-arm and feet tips are drawn from above. Timing tips show two time bars instead of a body.
4. Tap a tip or its window: the replay pauses, jumps to that moment, and scrolls up to the video.
5. A tip whose body part was not seen clearly says "No picture: …" with the reason instead of a window.
6. Set Throwing side to Left on a left-handed rep: the tips and pictures name and show the other side.
7. With Settings → Accessibility → Motion → Reduce Motion on, the windows show the key moment still.

Proper throw simulation
8. The card shows a white-gi body on a blue mat, playing the reference O-goshi at ½× with the phase name in the corner.
9. Play and pause work; dragging the timeline scrubs; 1×, ½× and ¼× change speed; Kuzushi, Entry, Turn and Kake jump to each phase's start.
10. 45°, Side, Front and Above change the view; dragging sideways on the picture walks around the body, while dragging up or down still scrolls the page.
11. Set Throwing side to Left: the body throws the other way and the view moves to the front-right.
12. Playback looks smooth and the phone does not get hot after a minute. Scrolling the card off screen stops the animation.
13. In airplane mode, from the Home Screen app, the simulation still plays.

Layout and fit
14. Run the screenshot checklist below at portrait width on your phone. Check no text or button overlaps another in any state.
15. In Replay, the whole skeleton and Ghost are inside the window with a little space around them, including the feet. With Ghost Beside, the Ghost is about your height; the video may sit smaller in the window to make room for it.
16. A saved skeleton is zoomed to fill the window, with the original camera frame drawn as a faint outline.

Kept from before (quick check)
17. Save skeleton, clear video; Clear video, don't save; History Replay, Edit note, Export, Import and Delete; Ghost Off, Beside, Over; Matched to you and Real time; live camera recording and Save recording to Files.

## Screenshot checklist (iPhone, portrait)

Take one screenshot in each state. In each, only the listed items should be in or under the video window.

1. Empty (first open, or after Close clip): "Open a clip" and "Record with camera" over the dark window, plus the short instruction. Nothing under the window.
2. Camera setup (Record with camera): the live camera and skeleton in the window; under it only Length 5 s, 10 s, 15 s and "Start in 5 s", "Close camera". During the countdown and recording, only the big number or "Recording · N s" is on the video.
3. Tracking (right after a clip opens): the video with the skeleton and the frame badge; under it only the progress bar, "Finding your pose · N %" and Stop.
4. Replay and coach (tracking done): video, skeleton and Ghost, the frame badge, and the tag for filled-in frames; under it the timeline, tracking strip, phase strip, play and step buttons, then "Close clip" (and "Save recording to Files" for a camera recording). No upload, camera, length or start controls anywhere on the video.
5. Saved skeleton (after Save, or History → Replay): the skeleton and Ghost on a dark window with "Saved skeleton · Frame N" badge; under it the timeline and play controls, then "Close saved rep" and "History".

Also screenshot the top of the page in each: the title should sit below the status bar, not under the clock.
