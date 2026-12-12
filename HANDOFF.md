# Handoff: O-Goshi Coach 0.6 (smooth throw motion, body always in view during the turn)

Publish this folder to the existing public repo `geoberrospi/o-goshi-coach`, branch `main`, on top of the 0.5 commit (20b2654). The existing workflow deploys it to GitHub Pages. No settings change is needed.

## Message for Jarvis

Please replace the contents of `geoberrospi/o-goshi-coach` on `main` with this folder (same layout as 0.5 plus one new test file, `tests/motion.test.mjs`; 7 files changed, nothing removed), commit with the message "O-Goshi Coach 0.6: smooth throw motion and always-visible simulation", push, and check that the "Deploy to GitHub Pages" run in the Actions tab finishes green. Do not add any other file: no videos, screenshots, exported JSON, `mediapipe/` or `models/` folders, tokens or notes. Report the run result and the commit link.

## Files to commit

Added (1):
- `tests/motion.test.mjs` (6 tests):
  1. The whole body stays in view through Kuzushi, Entry, Turn and Kake: every joint of every frame, at 45°, Side, Front and Above, at phone portrait, landscape and wide screen shapes, with the view dragged round to three different angles, for Right and Left. Every point must be finite, in front of the camera, inside the picture with a margin, and the body must fill at least half the picture's height (except from Above).
  2. The 3D view draws every body part on every frame of the turn, with only finite values (runs the real WebGL code against a stand-in WebGL that records every call).
  3. A broken frame (a landmark that is not a number) never blanks the body: the nearest good frame is drawn instead.
  4. The motion is smooth: no joint moves more than 16 cm in one frame (a fast foot step is about 13 cm), no sudden jolts, and the turn keeps moving instead of stopping at each key pose (hip turn speed never drops below a quarter of its peak between Entry and the end of the turn).
  5. Planted feet stay put: while a foot is on the mat its ball does not slide more than 3 cm (it may pivot on the ball with the heel up), and each foot lands and plants.
  6. The arms follow O-goshi grip paths: the pulling hand stays on its own side or in front, the hip hand stays on its side or behind, neither forearm passes through the trunk, both hands stay between hip and head height, the pulling hand lifts in kuzushi, and the hip hand ends behind the back at belt height.

  Run against the 0.5 motion, tests 4 and 6 fail ("the turn slows to 0.25 of its peak speed" and "arm 16 goes through the trunk at frame 84"), which matches the stiff, step-by-step look and the arm problems you saw.

Changed (7):
- `reference.js`: the built-in reference motion is rewritten so it moves as one throw instead of pose to pose.
  - Keys are joined by smooth curves that keep moving through each key (no stop, no overshoot).
  - Lean, hip drop and weight shift follow springs, so they lag a little, settle and follow through after kake.
  - Small dip and weight shift onto the front of the feet before the step (anticipation), hips drop under uke's in the turn.
  - Hips turn slightly ahead of the shoulders (counter-rotation), the spine follows through into kake.
  - The head stays steadier than the trunk and looks into the turn.
  - Hands move around the torso, not in straight lines: the pulling hand (hikite) lifts uke forward and up, stays in front of the chest through the turn, then pulls round and down in kake; the hip hand slides under uke's arm round to the belt at the back. Elbows point down and out, not through the body.
  - Feet are planted and placed by the ball of the foot: they lift before they travel, land, and pivot on the ball with the heel up, so they no longer slide.
  - New phase times: onset 2.17 s, entry 2.53 s, mid-turn 2.73 s, turn done 2.97 s, kake end 3.70 s. Coach and Ghost use this updated reference.
  - Source and licence note added in the file header.
- `mannequin.js`: the step forward is rebuilt by keeping the planted foot's contact point still (its heel, or its ball when the heel is up), so a pivoting foot no longer drags the body. The play range is stored for the camera fit. The judoka gi body is unchanged.
- `sim3d.js`: the body can no longer disappear (see "Why the body vanished" below). The camera is fitted to every frame of the throw for each view, screen shape and drag angle, with near and far planes set from that; depth test on and back-face culling off on every draw; the mat is drawn without writing depth, so it can never cover the body; high precision in the shader where the GPU has it; body parts with bad numbers are skipped, and a frame with bad numbers is replaced by the nearest good one; a lost GPU context (Safari can drop it when memory is short) is waited out with a short note and rebuilt; one failed draw no longer stops the player. Views, scrub, speed, phases, drag, Left mirror, Reduce Motion and the 2D fallback behave as before.
- `app.js`: version 0.6. Nothing else.
- `sw.js`: cache version `ogc-v5`, so phones fetch the new files.
- `README.md`: motion and simulation description, how a future reference from an openly licensed clip would work, test command, build order step 9.
- `HANDOFF.md`: this file.

Unchanged: `.gitignore`, `.github/workflows/pages.yml`, `index.html`, `manifest.webmanifest`, `icons/` (3 PNGs), `scripts/fetch-mediapipe.sh`, `coach.js`, `store.js`, `visuals.js`, `tipviz.js`, `tests/coach.test.mjs`, `tests/visuals.test.mjs`, `tests/sim.test.mjs`, `tests/layout.test.mjs`.

No third-party code, library, model, font or asset was added. This zip holds no binary files other than the 3 existing icons.

Run the tests with `node --test tests/*.test.mjs` (Node 20 or newer, no packages). All 43 pass here: coach 12, visuals 10, simulation 8, layout 7, motion 6.

## Source and licence of the motion

- The built-in reference is written for this app in code, from hand-set key poses and timings for a right-handed O-goshi done solo. No video, motion capture, landmark data or other outside material was downloaded, used or copied, so it carries no outside licence terms.
- Key poses were set from the textbook description of O-goshi (kuzushi forward and up with the pulling hand, step in, turn with hips under uke, hip hand round the back at the belt, kake). No openly licensed clip was found and used for this pass, so nothing needs crediting.
- Future option, not built in this pass: make a cleaned skeleton JSON from an openly licensed clip with MediaPipe on a computer, record its source and licence in the file's `source` fields, and import it in History as the reference. Only the derived landmarks go into the JSON, never the video, and nothing needs your own video. The importer already requires `source.license`.

## Why the body vanished, and what was done

I could not make it vanish here. On the 0.5 code, with the built-in reference, Right and Left, all four views and phone screen shapes, every joint was a valid number, every body part was in front of the camera and well inside the picture, and a software copy of the drawing showed the whole body through the turn. So the cause is most likely in how the iPhone's GPU or Safari handled the drawing, which can't be run here (I couldn't run a real browser with a GPU in this workspace). The likely causes, and the fix for each:
- The camera was fitted to the hips' path and a fixed body size, not to the body itself, so a wide or high limb in the turn could leave the frame or cross the near plane: the camera is now fitted to every joint of every frame, and near and far are set from that.
- Drawing state was left to the browser's defaults, and the mat wrote depth: depth test and no culling are set on every draw, and the mat can't cover the body.
- Medium shader precision on some iPhone GPUs can break the shapes far from the centre: high precision is used where available.
- A frame with a missing or bad number, or a dropped GPU context, could blank the picture: bad frames and parts are replaced or skipped, and a lost context shows a note and comes back.

If it still vanishes on your iPhone, a screenshot with the view, speed, side and phase, and whether the 3D picture goes fully blank or only the body goes, will tell me which of these is left.

## What was tested here, and what was not

Tested here (Node 22, no real browser):
- All 43 unit tests pass, including the 6 new motion tests above.
- Screenshots: the body was drawn with a software copy of the app's shape and lighting maths (not a real GPU) at Start, Entry, Mid-turn and Finish in all four views for Right and Left, plus a strip of every second or third frame through the turn. The whole body is in view in every picture. They are in `o-goshi-coach-0.6-screenshots.png`, which is outside the zip and is not for the repo.
- The page was loaded in jsdom (a simulated browser): the states, replay, Coach tips and the simulation behave as in 0.5, and Engine details says "O-Goshi Coach 0.6".

Not tested: real iPhone Safari, the real GPU drawing, real smoothness and heat, and touch dragging. The checklist below covers these.

## iPhone Safari test checklist

Before you start: open https://geoberrospi.github.io/o-goshi-coach/ in Safari while online and wait for "Pose model ready." If the page still looks like 0.5, close the tab or Home Screen app fully and open it again. Engine details (in "Tracking and display", near the bottom) starts with "O-Goshi Coach 0.6".

Body always in view (the main bug)
1. In the simulation card, play the throw at 1×, ½× and ¼× in each view (45°, Side, Front, Above). The whole body stays on screen the whole time, through Kuzushi, Entry, Turn and Kake. Nothing goes blank or flickers.
2. Repeat with Throwing side set to Left.
3. Scrub slowly back and forth through the turn by hand, then drag sideways to walk round the body mid-turn. The body stays whole.
4. Rotate the phone to landscape and back while it plays. The body stays in view.
5. Switch to another app for a minute and come back. The simulation is still drawn (or shows "paused while the phone frees memory" briefly, then comes back).

Motion quality
6. The throw reads as one movement: a small dip and lean before the step, the hips drop and turn a little before the shoulders, the trunk keeps leaning into kake and settles.
7. The pulling hand lifts uke's sleeve forward and up, then stays in front of the chest through the turn. The other hand goes round to the belt at the back. No arm swings through the body or swaps sides.
8. The head stays fairly steady and looks into the turn.
9. The feet stay planted on the mat when down: no sliding. The turning foot pivots on its ball with the heel up.
10. No sudden jumps between frames at any speed.

Kept from before (quick check)
11. The judoka in the white gi looks the same as in 0.5.
12. Reduce Motion on: the simulation does not autoplay. With WebGL off, the flat drawing still shows.
13. Track a 5 s rep: Coach scores and tips appear; Ghost Off, Beside and Over work. Save skeleton, clear video; History Replay, Export, Import and Delete work. Nothing is uploaded.
14. In airplane mode, from the Home Screen app, the page and the simulation still load.

## Screenshot checklist (iPhone, portrait)

In the simulation card, use the phase buttons and the timeline to take these, first with Throwing side Right, then Left:
1. Start (before Kuzushi), 45° view.
2. Entry (tap Entry), 45° view.
3. Mid-turn (tap Turn, or scrub to the middle of the turn), in each of 45°, Side, Front and Above.
4. Finish (tap Kake, then let it play to the end), 45° view.

In each, the whole body should be visible, from head to feet, with no part missing. Compare them with `o-goshi-coach-0.6-screenshots.png`.
