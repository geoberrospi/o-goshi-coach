# Handoff: O-Goshi Coach update (skeleton saving, History, Ghost, Coach)

Publish this folder to the existing public repo `geoberrospi/o-goshi-coach`, branch `main`. The existing workflow deploys it to GitHub Pages. No settings change is needed.

## Files to commit

Added (4):
- `coach.js`: gap filling, left/right swap fix, calibration, phases, DTW alignment, scoring and cues, compact skeleton format and import checks.
- `reference.js`: the built-in parametric O-goshi reference (generated from keyframes; not a recording of anyone).
- `store.js`: saved skeletons in the browser's IndexedDB.
- `tests/coach.test.mjs`: 12 tests on synthetic reps. Run `node --test tests/coach.test.mjs`.

Changed (7):
- `index.html`: Save card, Coach card, History card, phase strip, new legend entries and styles.
- `app.js`: wires gap filling, saving, History, Ghost and Coach into the page. Clip player, pose tracking, live camera and offline install are kept.
- `sw.js`: cache version `ogc-v2`; caches the three new files; the engine and model move to their own cache so app updates don't download them again.
- `.github/workflows/pages.yml`: the Assemble step also copies `coach.js reference.js store.js`.
- `.gitignore`: also blocks exported `o-goshi-rep-*.json` and `o-goshi-history-*.json`.
- `README.md`: privacy, how the coach works, tests, build order.
- `HANDOFF.md`: this file.

Unchanged: `manifest.webmanifest`, `icons/` (3 PNGs), `scripts/fetch-mediapipe.sh`.

Commit nothing else: no videos, no exported JSON, no `mediapipe/` or `models/` folders, no tokens, no notes. This zip holds no binary files other than the 3 existing icons.

After pushing, check that the "Deploy to GitHub Pages" run in the Actions tab finishes green, then report the result.

## iPhone Safari test checklist

Before you start: open https://geoberrospi.github.io/o-goshi-coach/ in Safari while online and wait for "Pose model ready." If an old version shows (header without "Ghost · Coach · History"), close the tab or Home Screen app fully and open it again.

Save and discard
1. Open a 5 s rep from Photos (stand still for 2 s first, whole body in frame). Wait for tracking to reach 100 %.
2. The Save card appears with a size estimate. Type a short note, tap **Save skeleton, clear video**.
3. Expected: the video disappears, the badge reads "Saved skeleton · Frame …", the skeleton replays on a dark frame, and History shows the rep with date, size, frame count and your note.
4. Open another clip, let it track, tap **Clear video, don’t save**. Expected: back to the empty screen, "Video cleared. Nothing was saved.", History unchanged.
5. In Photos, the original clips are still there (the app never deletes them).

Filled-in frames
6. On a clip with one missed frame (like frame 396), the summary says "Filled in frame 396 …". Step to it: the skeleton is dashed, the tag reads "Filled in · estimate", and the coverage strip has an amber mark there.
7. A gap longer than about 0.1 s stays red and is not filled.

History
8. **Replay** plays and steps the saved rep with no video (play, hold-step arrows, scrubber).
9. **Edit note** changes the note. **Delete** asks first, then removes the rep.
10. **Export** saves one rep as a JSON file; **Export all** saves a history backup. Save them to Files.
11. **Import JSON** each file back. Expected: "Imported 1 rep." and the rep reappears.
12. The line under the buttons shows the total size of saved reps; each rep shows its own size (about 200 KB for 5 s).
13. Tap **Keep history on this phone** and note the message.

Ghost
14. With Ghost on **Beside**, a gold skeleton stands next to you, about your height, facing the same way you faced at the start.
15. Switch to **Over**: the Ghost sits on your hips. Step through Entry and Turn: with "Matched to you" the Ghost's step and turn line up with yours; with "Real time" it runs at its own pace from your first movement.
16. If you throw left-handed, set **Throwing side** to Left: the Ghost mirrors.

Coach
17. The phase strip under the timeline shows Kuzushi, Entry and Turn in green, yellow or red, and Kake in gray.
18. The phase list shows each phase's time, the reference time, which checks passed (✓) or failed (✗), and the biggest angle gap rounded to 5°. Tapping a phase jumps to its first frame.
19. Cues name a body part and a measured number (hip drop as % of height, knee or elbow angle in 5° steps, timing in seconds). Check that each cue matches what you see on the skeleton at that phase.
20. A rep that never stands still at the start shows a note that height and hip level are estimates.

Still working
21. Live camera: **Record with camera**, record 5 s, then tracking, Coach and the Save card follow as for a clip.
22. Offline: after one online visit, add to Home Screen, open it once, then turn on airplane mode. The app opens, tracks a clip, saves, and History replays.

If anything fails, open **Engine details** under Pose tracking, tap **Copy details**, and include the text with the step number.
