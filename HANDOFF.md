# Handoff: O-Goshi Coach 0.7 (real O-goshi with a see-through uke, glass restyle)

Publish this folder to the existing public repo `geoberrospi/o-goshi-coach`, branch `main`, on top of the 0.6 commit (8c9f6a3). The existing workflow deploys it to GitHub Pages. No settings change is needed.

## Message for Jarvis

Please replace the contents of `geoberrospi/o-goshi-coach` on `main` with this folder (same layout as 0.6; 13 files changed, nothing added, nothing removed), commit with the message "O-Goshi Coach 0.7: O-goshi with see-through uke and glass tab layout", push, and check that the "Deploy to GitHub Pages" run in the Actions tab finishes green. Do not add any other file: no videos, video frames, screenshots, exported JSON, `mediapipe/` or `models/` folders, tokens or notes. Report the run result and the commit link.

## Files to commit

Changed (13):
- `reference.js`: the built-in throw is rebuilt around real O-goshi mechanics, and a partner (uke) is generated with it.
  - Beats: Grips (sleeve and lapel), Pull (kuzushi: uke drawn forward and up onto the toes), Turn in (right foot steps in, pivot, back into uke), Drop, Lift, Throw (kake), Finish. Still one flowing motion: keys are joined by smooth curves and springs, with no stop at each pose.
  - Hands: the right hand lets go of the lapel, goes round uke's side at belt level and sits flat on uke's lower back; the left hand pulls uke's sleeve tight across and down to your chest and keeps it to the finish.
  - Drop: your feet inside uke's stance, staggered, knees deeply bent, hips about 23 cm below uke's belt, pelvis against uke, uke's chest on your back, head low and tucked.
  - Lift and kake: legs extend from the squat while the trunk stays bent forward; uke turns over your hip with the legs going up and apart, then lands on the side and back; you finish standing, staggered, holding the sleeve and looking down. No straight-up lift and no gap between the bodies.
  - Uke is kept in a separate `partner` field, frame for frame with you. Coach, Ghost, History and export never read it, so scoring is against your body only.
  - New phase times for Coach and Ghost: onset 2.2 s, entry 2.47 s, mid-turn 2.63 s, turn done 2.93 s, kake end 4.43 s. The reference scored against itself is all green with no tips.
  - Source and licence note in the file header (see below).
- `mannequin.js`: builds uke's motion with the same smoothing, turning, step and floor steps as yours; adds uke's gi colours (light blue).
- `sim3d.js`: draws uke see-through (45% solid) after you, so your hips, arms and grips show through uke; uke's shadow on the mat; a new "Back ¾" view (behind you and to your left, where the load reads best); the camera fit includes uke, so neither body leaves the picture; the beat name (Grips, Pull, Turn in, Drop, Lift, Throw, Finish) shows on the picture; slate mat and background to match the new look.
- `index.html`: restyled (see "New look" below), plus the Back ¾ view button and the bottom tab bar.
- `app.js`: version 0.7; the tab bar (one section at a time, arrow keys move between tabs); tapping a phase or a tip in Coach, or Replay in History, opens Replay at that moment; a small dot on the Coach tab shows the worst phase colour once a rep is scored; space and arrow keys step the video only in Replay; passes uke to the simulation, mirrored for Left.
- `manifest.webmanifest`: background and theme colour #0a0f17.
- `sw.js`: cache version `ogc-v6`, so phones fetch the new files.
- `README.md`: layout, uke, Back ¾ view, reference note, build order step 10.
- `tests/motion.test.mjs`: uke stays in view at every view, shape and side; the wrapping hand is flat on uke's lower back at the deepest load; one new test: your hips below uke's belt and uke's chest on your back at the load, the sleeve held from the load to the finish, uke turns over your hip with legs up and lands on the mat, and you finish standing.
- `tests/layout.test.mjs`: the four tabs in order, every section in exactly one tab, the bar above the home indicator with room left for it, 54 px tab buttons.
- `tests/sim.test.mjs`, `tests/visuals.test.mjs`: updated for the new step forward and the new timing.
- `HANDOFF.md`: this file.

Unchanged: `.gitignore`, `.github/workflows/pages.yml`, `icons/` (3 PNGs), `scripts/fetch-mediapipe.sh`, `coach.js`, `store.js`, `visuals.js`, `tipviz.js`, `tests/coach.test.mjs`.

No third-party code, library, model, font or asset was added. This zip holds no binary files other than the 3 existing icons.

Run the tests with `node --test tests/*.test.mjs` (Node 20 or newer, no packages). All 44 pass here: coach 12, visuals 10, simulation 8, layout 7, motion 7.

## Source and licence of the motion

- The two YouTube shorts you sent were used only as a visual guide while setting the key poses by hand. Nothing from them was downloaded, copied, traced or measured into the app, and no frames or video are in the repo.
- Both bodies are written for this app in code, from hand-set key poses and timings. No video, motion capture, landmark data or other outside material is in it, so it carries no outside licence terms.

## New look

- Deep blue-charcoal background, barely-there frosted glass panels with thin light edges, large light type for section titles, system fonts (works offline).
- One section at a time, picked from a glass tab bar at the bottom: Replay, Coach, Simulation, History. The section name sits large at the top.
- Replay: the video is the hero; the timeline, step and play buttons, speed and Ghost choices float under it as glass pills. Keep this rep and Tracking and display are in Replay too.
- Simulation: the 3D throw is the hero, near full width; play and timeline in one glass pill under it, speed, phase and view choices in a glass card below.
- Green, yellow and red appear only as small dots and thin edges in Coach and History. The main buttons are soft white, not red or yellow.
- Every button and tab is at least 44 px tall. In landscape the video, the simulation and the tab bar shrink so nothing is cut off or hidden under the bar.

## What was tested here, and what was not

Tested here (Node 22, no real browser):
- All 44 unit tests pass.
- Throw pictures: both bodies drawn with a software copy of the app's shape and lighting maths (not a real GPU) at Start grips, Pull, Mid-turn, Deep load, Lift, Kake and Finish, in Side and Back ¾ views, for Right and Left. They are in `o-goshi-coach-0.7-screenshots.png`, which is outside the zip and is not for the repo.
- The page was loaded in jsdom (a simulated browser): the empty, camera, tracking and replay states, Coach tips and the simulation behave as in 0.6; the tabs switch sections; Engine details says "O-Goshi Coach 0.7".

Not tested: real iPhone Safari, the real GPU drawing of the see-through uke, the frosted glass blur, touch, and how the new layout looks on the phone. There is no real browser here, so the app screenshots below can't be made here. Once 0.7 is live, I can open the site in my own browser and take the Empty, Replay-style and Simulation screens at a narrow width; the camera and tracking screens need your iPhone.

## iPhone Safari test checklist

Before you start: open https://geoberrospi.github.io/o-goshi-coach/ in Safari while online and wait for "Pose model ready." If the page still looks like 0.6 (white or blue cards, no tab bar), close the tab or Home Screen app fully and open it again. Engine details (Replay tab, Tracking and display) starts with "O-Goshi Coach 0.7".

Throw simulation (Simulation tab)
1. Play at ½×. You see the beats in order on the picture: Grips, Pull, Turn in, Drop, Lift, Throw, Finish, as one flowing movement with no stop at each pose.
2. Grips: your left hand on uke's right sleeve, your right hand on uke's left lapel. Pull: uke tips forward and up onto the toes.
3. Turn in and Drop (try Back ¾ and Side): your feet inside uke's feet, knees bent deep, hips clearly below uke's belt, your back against uke's chest, head low. No gap between the bodies.
4. Your right arm is round uke's waist with the hand on uke's lower back; your left hand keeps uke's sleeve tight to your chest all the way to the finish.
5. Lift and Throw: your legs straighten while you stay bent forward; uke rolls over your hip with the legs going up, then lands on the side and back. You finish standing, holding the sleeve, looking down.
6. Uke is see-through in light blue and you are solid in white, in every view (45°, Side, Back ¾, Front, Above), at 1×, ½× and ¼×. Neither body disappears or cuts through the other in the turn.
7. Repeat 1 to 6 with Throwing side set to Left (Coach tab, Settings): everything is mirrored.
8. Drag sideways on the picture mid-turn; rotate the phone to landscape and back. Both bodies stay whole.

New look
9. Deep blue-charcoal background, frosted glass panels, large section title at the top.
10. The tab bar sits at the bottom above the home indicator. Replay, Coach, Simulation and History each show one section; nothing is hidden under the bar when you scroll to the bottom.
11. In Coach, tap a phase or a tip: the app opens Replay at that moment.
12. After a scored rep, a small coloured dot shows on the Coach tab.
13. Every button is easy to tap; nothing overlaps or is cut off, in portrait and in landscape.

Kept from before (quick check)
14. Track a 5 s rep: Coach scores and tips appear; Ghost Off, Beside and Over work. Save skeleton, clear video; History Replay, Export, Import and Delete work. Nothing is uploaded.
15. Reduce Motion on: the simulation does not autoplay. With WebGL off, the flat drawing still shows both bodies.
16. In airplane mode, from the Home Screen app, the page and the simulation still load.

## Screenshot checklist (iPhone)

Take each in portrait, then in landscape:
1. Empty: Replay tab before opening a clip.
2. Camera: Replay tab after Record with camera, before recording.
3. Tracking: Replay tab while "Finding your pose" runs.
4. Replay: Replay tab with a tracked rep, Ghost Beside.
5. Coach: Coach tab with a scored rep.
6. Simulation: Simulation tab at Drop, Back ¾ view.
7. History: History tab with at least one saved rep.

For the throw itself, compare the Simulation tab with `o-goshi-coach-0.7-screenshots.png` at the same beats (Start grips, Pull, Mid-turn, Deep load, Lift, Kake, Finish, Side and Back ¾, Right and Left).
