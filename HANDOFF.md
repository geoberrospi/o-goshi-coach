# Handoff: O-Goshi Coach 0.9 (wrapping arm kept low, foot-placement map, Side by side)

Publish this folder to the existing public repo `geoberrospi/o-goshi-coach`, branch `main`, on top of the 0.8 commit. The existing workflow deploys it to GitHub Pages. No settings change is needed.

## Message for Jarvis

Please publish O-Goshi Coach 0.9 from `o-goshi-coach-0.9.zip` to `geoberrospi/o-goshi-coach` on `main`, on top of the 0.8 commit. Before you start, check which commit `main` is on now: it should be the 0.8 commit ("O-Goshi Coach 0.8: rigged two-person O-goshi, …"). If `main` is not on 0.8, stop and report what you see.

1. Copy the zip's files over the repo: 10 files changed and 4 files added, nothing removed (exact list below).
2. Run `node --test tests/*.test.mjs` and expect 61 of 61 passing.
3. Commit with the message: `O-Goshi Coach 0.9: wrapping arm kept low at belt level, foot-placement map, and Side by side with drift colours`
4. Push, check that the compare view against 0.8 shows exactly these 14 files, and wait for "Deploy to GitHub Pages" to finish green.
5. Report the commit link and the live site.

Do not add any other file: no videos, video frames, screenshots or reference images, exported JSON, `mediapipe/` or `models/` folders, tokens or notes.

## Exact files vs 0.8: 10 changed, 4 added, 0 removed

Changed:
1. `reference.js`
   - The wrapping arm (right hand for a Right throw) no longer bends up to lift uke. From just before Drop until after Throw, the hand target is uke's lower back, held inside a box in your own trunk's frame (`WRAP`): about belt height, round the far side of uke's waist. The elbow is pointed down and slightly forward, so the forearm stays about level round uke's waist with the elbow below the shoulder. The lift now comes only from the legs and hips: hips rise under uke's pelvis while the arm stays put.
   - The pulling hand (sleeve) is drawn forward and down tighter to your chest, with the elbow down and in, from Drop to Throw.
   - The header comment now matches the `source` field: key poses derived from the Kodokan x IJF Academy O-goshi video, used as a visual reference with the creator's permission. The video and its frames are not in the repo.
   - Mirrors for Left, as before.
2. `mannequin.js`: each body part carries a limb tag (arm L/R, leg L/R, trunk), so Side by side can tint one limb.
3. `sim3d.js`: the camera can be fitted to two motions at once, so both pictures in Side by side share one scale and framing; a per-limb tint option; the player reports its time, so the foot map follows play and scrub, and it can be told to jump to a frame.
4. `app.js`: version 0.9; Simulation tab gets a Reference / Side by side switch; foot map wired to the reference player and to Side by side; each Coach tip gets a "Side by side at this moment" button; Simulation info text updated.
5. `index.html`: Side by side markup (two pictures, drift line, play, scrub, speed, view) and the foot map card (canvas, beat buttons, one summary line, colour key). Pictures stack on a phone held upright and sit side by side in landscape, height-limited so the controls stay on screen. Every new button is at least 44 px.
6. `sw.js`: cache `ogc-v8`, and it caches `footmap.js` and `compare.js` for offline use.
7. `.github/workflows/pages.yml`: the deploy copy line includes `footmap.js` and `compare.js`.
8. `tests/layout.test.mjs`: the new files are cached and deployed; Simulation markup and phone-safe sizes; 44 px rules for the new buttons.
9. `README.md`: foot map and Side by side sections, the arm description, tests line, build order step 12.
10. `HANDOFF.md`: this file.

Added:
11. `footmap.js`: the top-down foot-placement map (model, comparison, drawing).
12. `compare.js`: Side by side (limb drift, colours, shared timeline).
13. `tests/arm.test.mjs`: 8 tests on the arms, Right and Left.
14. `tests/footmap.test.mjs`: 8 tests on the foot map and Side by side.

Unchanged (14 files): `.gitignore`, `coach.js`, `icons/` (3 PNGs), `manifest.webmanifest`, `scripts/fetch-mediapipe.sh`, `store.js`, `tests/coach.test.mjs`, `tests/motion.test.mjs`, `tests/sim.test.mjs`, `tests/visuals.test.mjs`, `tipviz.js`, `visuals.js`.

Tracking, Coach scoring, Ghost, History, skeleton-only saving with the video discarded, and offline use are unchanged. Side by side and the foot map only read data already on the phone; nothing is uploaded.

## New arm tests (`tests/arm.test.mjs`, Right and Left, Drop to Throw)

- The wrapping wrist stays in the belt band (just under the hip centre to about a hand above the belt, measured up your trunk), and so does the wrapping elbow.
- The wrapping elbow stays well below the shoulder (along the trunk and above the mat), no higher than the hand above the mat, and at or below the waist.
- The wrapping forearm stays within 35° of level round uke's waist (square to your trunk).
- The wrapping hand stays on uke's lower back (within 22 cm of uke's pelvis).
- No upward arm lift: the wrapping hand does not rise up your trunk faster than 0.35 m/s, while your hips do rise into the throw.
- The sleeve is held (pulling hand within 16 cm of uke's wrist), the pulling hand stays within 26 cm of your chest, and its elbow stays down.
- Left is the mirror of Right.

Measured on this build: wrapping wrist 13 cm up the trunk from Drop to Throw, about 0 m/s up the trunk, forearm tilt 16 to 23°, elbow 24 to 31 cm below the shoulder along the trunk, hand 13 to 17 cm from uke's pelvis.

## Foot map and Side by side tests (`tests/footmap.test.mjs`)

Beats at the reference frames and tap targets; Left mirrors Right (the pivot foot swaps); at Drop both feet inside uke's stance, staggered with the throwing-side foot ahead; hips below uke's belt at Drop and rising into the Throw; the reference against itself is green everywhere; a foot moved off target turns yellow then red; the map draws every beat inside a phone-size canvas; limb drift is zero for the same pose, red for a bent-up arm, and uses the coach's angle thresholds.

## Verification

- `node --test tests/*.test.mjs`: 61 of 61 pass (arm 8, coach 12, foot map 8, layout 8, motion 7, sim 8, visuals 10).
- App wiring checked in a simulated browser (jsdom, no real browser or GPU here): before a rep is scored, Side by side is disabled and the foot map shows the reference; on a scored rep, every tip has a "Side by side at this moment" button that opens Side by side at that moment; each beat button moves both pictures, the labels and the foot map to that beat; play advances both; switching back to Reference works.
- Throw pictures were rendered with a software renderer (no Fresnel outline, uke drawn solid), not in Safari. App screens on a real iPhone still need checking with the list below.

## iPhone Safari test checklist

1. Hard-reload `https://geoberrospi.github.io/o-goshi-coach/` (or close and reopen the Home Screen app) so `ogc-v8` takes over.
2. Simulation tab, Reference: scrub to Drop, Lift and Throw in Side and Back ¾. Your right arm stays low round uke's waist at belt level with the elbow down, and does not bend up; the left hand holds the sleeve tight to your chest; the lift comes from your legs and hips.
3. Under the simulation, the Foot placement map follows play and scrub. Tap each beat (Grips to Finish): the 3D view jumps there too. At Drop the line says both feet are inside uke's stance.
4. Set Throwing side to Left and check steps 2 and 3 mirror.
5. Record or load a rep, let the Coach score it, then on a tip tap "Side by side at this moment". Portrait: the two pictures are stacked with no overlap or clipping and the controls stay above the tab bar. Turn to landscape: they sit side by side. Limbs that drift show yellow or red; the line under them names them.
6. In Side by side, play, scrub, change speed and view: both pictures move together, and the foot map shows rings on your feet against the green targets.
7. Replay, Ghost, Coach, History (save, export, import), Save skeleton and clear video, and airplane-mode launch still work.

## Screenshot checklist (live site)

Portrait and landscape: Simulation Reference with the foot map at Drop; Side by side on a scored rep at Lift; Coach tip with the "Side by side at this moment" button.
