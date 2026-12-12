# O-Goshi Coach

A solo O-goshi coach that runs entirely in the phone's browser. Record or open a rep, let the page track your 33 body landmarks frame by frame, then step through the rep with a skeleton over the video, a Ghost reference beside or over you, and phase-by-phase coaching. Keep only the skeleton; the video is cleared from the app.

- No backend, no server, no monthly cost. Hosted free on GitHub Pages.
- Pose tracking uses Google's MediaPipe Pose Landmarker (Apache-2.0), running on the phone's GPU.
- Works offline after one visit once it is added to the Home Screen.

## Privacy

- Clips you open and reps you record stay on the phone. The app never uploads video anywhere.
- After tracking, **Save skeleton, clear video** keeps only the landmarks (33 points per frame), timing, scores and your note in this browser's IndexedDB, about 200 KB for a 5 s rep. **Clear video, don't save** keeps nothing. Either way the video is removed from the app; the original stays in Photos or Files, where the app never touches it.
- History export and import are JSON files you move yourself (Files, AirDrop). Nothing is synced or uploaded.
- `.gitignore` also blocks exported `o-goshi-rep-*.json` and `o-goshi-history-*.json` files.
- This repository never holds personal videos, tokens, secrets or private notes. `.gitignore` blocks video and image files, engine binaries and common secret files.

## How the site is built

The repo holds only the app's own source. The pose engine and model are binary files, so they are not committed. On every push to `main`, the GitHub Actions workflow in `.github/workflows/pages.yml`:

1. Copies `index.html`, `app.js`, `coach.js`, `reference.js`, `store.js`, `visuals.js`, `tipviz.js`, `mannequin.js`, `sim3d.js`, `sw.js`, `manifest.webmanifest` and `icons/` into `_site/`.
2. Runs `scripts/fetch-mediapipe.sh`, which downloads
   - `@mediapipe/tasks-vision@1.2.3` from the npm registry (engine code and WebAssembly), and
   - `pose_landmarker_full.task` from Google's MediaPipe model storage,
   and checks every file against a pinned SHA-256 before using it.
3. Publishes `_site/` to GitHub Pages, so the engine and model load from the same site as the app.

If Google updates the model behind its `latest` link, the checksum check fails on purpose. Update `MODEL_SHA` and the model filename in `scripts/fetch-mediapipe.sh`, `app.js` and `sw.js` (including `ENGINE_CACHE`) together.

## GitHub settings

- Repository visibility: public (free GitHub Pages needs a public repo).
- Settings → Pages → Build and deployment → Source: **GitHub Actions**.
- Site address: `https://<github-user>.github.io/<repo>/`

## Testing on iPhone Safari

1. Open the site address in Safari. Wait for "Pose model ready."
2. Tap **Open a clip** and pick a rep from Photos, or **Record with camera** (allow camera access, pick 5, 10 or 15 s, tap Start, and step into place during the 5 s countdown).
3. Wait for "Finding your pose" to reach 100 %.
4. Step through a full 5 s rep. The skeleton should stay on you. The strip under the timeline shows missed frames in red and filled-in frames in amber; the summary lists them.
5. Read the Coach box, then tap **Save skeleton, clear video** or **Clear video, don't save**. Saved reps are in History.
6. For offline use: Share → Add to Home Screen, open it once online, then try it in airplane mode.

If something fails, open **Engine details** at the bottom of the Pose tracking box and tap **Copy details**.

## How the coach works

- **Gap filling** (`coach.js` `fillGaps`): a run of missed frames up to 0.1 s long with tracked frames on both sides is filled by straight-line interpolation. Filled frames are marked, drawn dashed with an "Estimate" tag, shown amber in the coverage strip, and saved with an `i: 1` flag. Longer gaps stay missed.
- **Left/right swaps**: a sudden flip of facing direction is treated as the tracker swapping sides; those frames are swapped back and tagged "Left/right fixed".
- **Calibration**: the stillest 2 s at the start sets your height on screen and your standing hip level, so hip drop and step lengths are fractions of your height.
- **Layout**: one section at a time on a deep blue-charcoal background with frosted glass panels; pick Replay, Coach, Simulation or History from the glass tab bar at the bottom. A small dot on the Coach tab shows the worst phase colour once a rep is scored.
- **Phases**: Kuzushi (first movement to first step), Entry (to hips turned 90°), Turn (to 85% of your full turn), Kake (to settled). Kuzushi, Entry and Turn are scored green, yellow or red; Kake is shown but not scored, because a solo rep has no uke's weight.
- **Checks**: pulling hand rises and draws in, hip arm reaches around, step order, hip drop, turn completes, feet set, upright through the turn, plus joint-angle gaps against the reference (time-aligned with DTW) and phase timing. Angles are rounded to 5°, and every threshold is a starting guess listed in `coach.js` `T`.
- **Ghost**: the reference skeleton, turned to face the way you faced at the start, scaled to your height, and drawn beside or over you. "Matched to you" uses the DTW alignment; "Real time" plays it at its own speed from your first movement.
- **Tip pictures** (`visuals.js` picks what to show, `tipviz.js` draws it): under each tip, a small looping window cropped to the body part the tip is about (pulling hand, hip arm, hips, feet, trunk or one joint), your skeleton against the gold reference, timed to the frames around the moment the tip is about, with an arrow or line showing the fix. Most are drawn as the camera saw you; turn, hip-arm and feet tips are drawn from above, rebuilt from the 3D landmarks. Timing tips show time bars instead. When the landmarks around that moment are missing or low-confidence, the tip says so instead of drawing a picture. Tap a tip to jump the main replay to that moment.
- **Proper throw simulation** (`mannequin.js` builds the motion, `sim3d.js` draws it with plain WebGL): the reference throw on a 3D judoka in a white gi (jacket, crossed lapels, sleeves, trousers, dark belt) built from smooth tapered shapes with soft shading and a contact shadow on the mat, moved only by the reference's 3D landmarks. The landmarks are centred on the hips, so the step forward is rebuilt by keeping the planted foot's contact point (heel or ball) still from frame to frame. The camera is fitted to every frame of the throw for each view and screen shape, so the whole body stays in view through the turn; the mat never draws over the body, and a frame with bad numbers is replaced by the nearest good one. A see-through partner (uke, in a blue gi) is drawn with you, so the grips, the pull onto uke's toes, the deep hip load (your hips below uke's belt, uke's chest on your back, your arm round uke's waist, the sleeve held tight to your chest) and uke's roll over your hip to the mat read clearly. The beat name (Grips, Pull, Turn in, Drop, Lift, Throw, Finish) shows on the picture. Play, pause, scrub, 1×, ½× and ¼×, phase buttons, five views (45°, Side, Back ¾, Front, Above), drag sideways to walk around it. It is mirrored when Throwing side is Left. If WebGL is off, a flat drawing of the same body is shown.
- **Foot placement** (`footmap.js`): a top-down mat drawing under the simulation, on the same timeline as the throw (play, scrub and the beat buttons Grips, Pull, Turn in, Drop, Lift, Throw, Finish all move it). Your feet are solid with a red (left) or blue (right) edge and an L or R; uke's feet are see-through; the reference's footprints for this beat and the next are green dashed outlines; arrows show each step and pivot; the dashed box is uke's stance while uke stands. One line under it says, for the beat, whether both feet are inside uke's stance and which foot is ahead. In Side by side the map shows your tracked feet against the reference's, each with a ring: green on target, yellow a little off, red off (thresholds in `footmap.js` `FT`), and the line gives the distance in cm. Mirrored when Throwing side is Left.
- **Side by side** (`compare.js`): after a rep is scored, the Simulation tab can show your tracked rep on a 3D judoka next to the reference (stacked on a phone held upright, side by side in landscape), with one camera so scale and framing match, on one timeline that uses the coach's time alignment, so both are always at the same moment. Play, scrub, speed and view work on both. Your arms, legs and trunk are tinted green, yellow or red where their joint angles drift from the reference's at that moment, using the coach's angle thresholds, and one line names the worst ones. Each tip in Coach has a **Side by side at this moment** button that opens both at that moment.
- **Reference**: the built-in reference is a parametric O-goshi generated from keyframes (`reference.js`). The key poses and timings were derived from the Kodokan x IJF Academy O-goshi video (YouTube yhu1mfy2vJ4), used as a visual reference with the creator's permission, as a derivative animation for this app; the video and its frames are not in the repository. The keys are joined by smooth curves that keep moving through each key; lean, hip drop and weight shift follow springs, so they lag, settle and follow through; hips turn slightly before the shoulders; the head stays steadier than the trunk and looks into the turn; hands move around the torso on O-goshi grip paths (pulling hand lifts the sleeve, then draws it forward and down tight to your chest with the elbow down; the hip hand wraps low round uke's waist with the forearm about level at belt height and the palm on uke's lower back, and stays there through Drop, Lift and Throw, so the lift comes from your legs and hips, never from the arm bending up); feet are planted and pivot on the ball with the heel up. Uke is generated alongside, frame for frame, and kept in a separate `partner` field that Coach, Ghost, History and export never read, so scoring is against your body only. You can import another reference as JSON; it must name its license in `source.license`.
- **Future reference from a real clip**: a cleaned skeleton JSON made with MediaPipe from an openly licensed clip (record its source and license in `source`) can be imported in History and used as the Ghost and Coach reference. Only the derived landmarks go in the JSON, never the video. Nothing here needs your own video.

## Tests

`node --test tests/*.test.mjs` runs the scoring, tip-picture, simulation, motion (visibility, smoothness, foot planting, arm paths), arm (wrapping arm low at belt level, hand on uke's lower back, no upward lift, sleeve held), foot map and Side by side, and layout tests on synthetic reps (Node 20 or newer, no packages needed).

## Build order

1. Shell (clip player): done
2. Eye (pose model + skeleton): done
3. Ghost (reference skeleton beside or over yours): done
4. Coach (phases, checkpoints, colours, cues): done
5. History (skeleton-only reps kept on the device): done
6. Static host, offline PWA, live camera: done
7. Tip pictures, proper throw simulation, one-state phone layout: done (0.4)
8. Judoka-looking simulation body, phone layout polish, offline system fonts: done (0.5)
9. Smooth throw motion, O-goshi arm paths, body always in view during the turn: done (0.6)
10. Real O-goshi mechanics with a see-through uke, Back ¾ view, glass restyle with a bottom tab bar: done (0.7)
11. Rigged two-person O-goshi, Fresnel uke outline, judoka tip pictures, iPhone layout: done (0.8)
12. Wrapping arm kept low at belt level (the lift comes from the legs and hips), foot-placement map, Side by side with drift colours: this version (0.9)

## Credits

MediaPipe Tasks Vision and the Pose Landmarker model © Google, Apache License 2.0.
