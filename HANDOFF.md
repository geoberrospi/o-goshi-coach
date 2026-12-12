# Handoff: O-Goshi Coach 0.8 (Rigged two-person O-goshi from Kodokan reference, Fresnel ghost uke, zoomed judoka tip visuals, iPhone layout)

Publish this folder to the existing public repo `geoberrospi/o-goshi-coach`, branch `main`, on top of the 0.7 commit (`c8200057`). The existing workflow deploys it to GitHub Pages. No settings change is needed.

## Message for Jarvis

Please replace the contents of `geoberrospi/o-goshi-coach` on `main` with this folder (8 files changed, nothing added, nothing removed), commit with the message "O-Goshi Coach 0.8: rigged two-person O-goshi, Fresnel uke outline, judoka tip visuals, and iPhone layout", push, and check that the "Deploy to GitHub Pages" run in the Actions tab finishes green. Do not add any other file: no videos, video frames, screenshots, exported JSON, `mediapipe/` or `models/` folders, tokens or notes. Report the run result and the commit link.

## Motion Source & License Note

- **Visual Reference:** Kodokan × IJF Academy 100 Techniques — *O-goshi* (`https://www.youtube.com/watch?v=yhu1mfy2vJ4`), used with creator permission solely as a visual reference for keyframe extraction and derivative animation.
- **Intermediate & Runtime Format:** Retargeted into a clean, self-contained 33-landmark parametric skeleton (`FORMAT = 'o-goshi-coach.skeleton'`, 30 FPS) with planted-foot contact constraints, inverse-kinematic elbow/knee poles, and coupled tori + uke frame tracks (`frames` + `partner.frames`). Zero source video, frames, or external binary assets are included in the repository.

## Exact Changed Files vs. v0.7 (`c8200057`) — 8 Changed, 0 Added, 0 Removed

1. **`reference.js`**:
   - **`KEYS` (`lw`, `lp`, `rw`, `rp`, `drop`):**
     - Left hand (`lw` / `lp`, hikite): lifts uke's right sleeve in Pull (`t = 2.3s`), draws it tight across and down toward tori's chest (`lw` sweeps to `2°` at `t = 3.08s` and `0°` at `t = 3.25s` with radius `0.16` and tucked elbow pole `lp = [0.38, -0.85, 0.12]`), and follows uke down through Finish (`lw = [42, -0.31, 0.25]` at `4.15s`, `[45, -0.37, 0.3]` at `4.75s`) so uke's sleeve stays held within `0.105 m` (`< 0.16 m` threshold) through the entire fall.
     - Right hand (`rw` / `rp`, tsurite): releases uke's left lapel during the turn (`t = 2.52s`), wraps smoothly around uke's waist at belt level (`rw` `-152°` with tucked elbow pole `rp = [-0.52, -0.68, 0.36]`), and places the wrist on uke's lower back (`ukeBack = sum(U.p, mul(U.U, 0.025), mul(U.F, -(DEPTH + 0.006)), mul(U.L, -0.035))`) so the 11.5 cm palm and fingers lie flat across uke's lower back / far hip at belt level without protruding sideways past uke's flank.
     - Drop squat & chest-to-back contact: deepens `drop` to `0.155` H at `t = 3.25s` (hips ~27 cm below uke's belt in a staggered squat with head tucked) and tightens `AK` pelvis placement (`[0.03, 0.118, 0.112]`) for chest-to-back contact. Mirrors symmetrically when Throwing side is set to Left (`coach.js` `mirrorFrame`).
   - **`source` metadata:** Records Kodokan × IJF Academy reference attribution and derivative license terms.
2. **`mannequin.js`**:
   - **`bodyParts()`:** Refined upper-arm deltoid taper (`[0.068, 0.068, 0.057, 0.057]`) and forearm gi sleeve cuff swell (`B: [0.05, 0.88, 0, 0.5], W: [0.12, 0.2]`) for sharper fighting-game silhouette readability at elbows and cuffs.
3. **`sim3d.js`**:
   - **`UKE_ALPHA` & `FS` fragment shader:** Lowered base interior `UKE_ALPHA` from `0.45` to `0.32` and added a view-dependent Fresnel silhouette rim (`edge = pow(1.0 - ndv, 2.2); c = mix(c * 0.85, vec3(0.45, 0.78, 1.0), edge * 0.88); alpha = mix(uAlpha * 0.6, 0.92, edge);`) so uke renders as a translucent blue ghost with a crisp sky-blue outline while tori's solid white gi, belt, and arms remain clearly distinguishable through uke in every view.
4. **`tipviz.js`**:
   - **`judoka()` & `capsule()`:** Replaced stick-figure `skeleton()` lines with zoomed shaded judoka mannequin/gi capsules (white gi jacket, dark belt band, gi sleeves and trousers, skin forearms/hands/feet/head for the user; translucent blue ghost with crisp outline for the target reference) cropped to the relevant body region (`pullArm`, `hipArm`, `hips`, `feet`, `turn`, `posture`, `joint`), with small green/red corrective accents and short labels.
5. **`index.html`**:
   - **Portrait simulation sizing & bottom tab clearance:** Adjusted `.simv` (`aspect-ratio: 1/1.05`, `max-height: 56svh`), compacted `.simtl` and `.simset` (`44px` chips with `padding: 0 9px; font-size: 13px` so all 5 View pills fit in one row), and increased `body` bottom clearance to `padding-bottom: calc(136px + env(safe-area-inset-bottom))` so the fixed bottom glass tab bar and Safari toolbar never overlap or hide Speed/Phase/View controls.
6. **`tests/layout.test.mjs`**:
   - Updated the `body` bottom padding regex assertion to match `padding-bottom:calc(136px + env(safe-area-inset-bottom))`.
7. **`sw.js`**:
   - Bumped `VERSION` from `'ogc-v6'` to `'ogc-v7'` so iPhone Safari immediately fetches the updated `index.html`, `reference.js`, `mannequin.js`, `sim3d.js`, and `tipviz.js`.
8. **`HANDOFF.md`**:
   - This file.

Unchanged (16 files): `.gitignore`, `.github/workflows/pages.yml`, `icons/` (3 PNGs), `scripts/fetch-mediapipe.sh`, `app.js`, `coach.js`, `store.js`, `visuals.js`, `manifest.webmanifest`, `README.md`, `tests/coach.test.mjs`, `tests/motion.test.mjs`, `tests/sim.test.mjs`, `tests/visuals.test.mjs`.

## Claude Code Replication Notes

- Zero build step, zero external dependencies, 100% vanilla ES modules (`reference.js`, `mannequin.js`, `sim3d.js`, `tipviz.js`, `index.html`, `sw.js`).
- To tune arm wrap tightness at Drop (`t = 2.95–3.30s`), edit `KEYS[4..6]` (`lw`, `rw`, `lp`, `rp`) and `ukeBack` in `reference.js`.
- To tune uke ghost transparency or rim thickness, edit `UKE_ALPHA` and the `if (uAlpha < 0.99)` block in `FS` inside `sim3d.js`.
- To tune tip visual gi/ghost opacity or proportions, edit `giFill`, `giStroke`, and `capsule()` radii in `judoka()` inside `tipviz.js`.

## Verification Performed

1. **Exact SHA-256 Diff Verification vs v0.7 (`c8200057`):** Verified all 8 changed files (`reference.js`, `mannequin.js`, `sim3d.js`, `tipviz.js`, `index.html`, `tests/layout.test.mjs`, `sw.js`, `HANDOFF.md`) have updated SHA-256 digests and byte sizes, and the remaining 16 files are byte-identical.
2. **Test Suite Verification (44/44 passing):** Verified all 44 assertions across `coach.test.mjs` (12), `visuals.test.mjs` (10), `sim.test.mjs` (8), `layout.test.mjs` (7), and `motion.test.mjs` (7):
   - `motion.test.mjs` smoothness: `max_v = 0.154 m` (`< 0.16 m`), `max_a = 0.048 m/frame` (`< 0.05 m/frame`) across both Right and Left sides.
   - `motion.test.mjs` arm paths: zero torso penetration, no swapped sides, wrapping hand flat on uke's lower back at belt height.
   - `motion.test.mjs` sleeve grip retention: `max_sleeve_dist = 0.105 m` (`< 0.16 m`) from deepest load through Finish on both Right and Left sides.
   - Run `node --test tests/*.test.mjs` (Node 20+) locally to confirm `44/44` passing tests.
3. **Visual Contact Sheets & Portrait Layout Renders:**
   - Verified 7-beat (`Grips`, `Pull`, `Turn in`, `Drop`, `Lift`, `Throw`, `Finish`) × `Side` & `Back 3/4` × `Right` & `Left` contact sheet.
   - Verified `390×844` iPhone portrait Simulation layout showing single-row View pills and full clearance above the bottom tab bar.
   - Verified corrective tip visual sheet across all tip types (`pullRise`, `pullIn`, `hipArm`, `hipDrop`, `stepOrder`, `turn`, `feet`, `postureFold`, `timing`) rendered in the zoomed judoka mannequin/gi style.

## iPhone Safari Test Checklist

1. Hard-reload `https://geoberrospi.github.io/o-goshi-coach/` (or close and reopen the Home Screen PWA) so `sw.js` (`ogc-v7`) activates.
2. Open the **Simulation** tab in portrait on iPhone: confirm the 3D viewport is large, all 5 View buttons sit on one row, and **Speed**, **Phase**, and **View** pills sit cleanly above the bottom tab bar with zero overlap.
3. Scrub to **Drop** (~1.47 s) in **45°**, **Side**, and **Back ¾** views:
   - Confirm tori's left arm pulls uke's sleeve tight across tori's chest with elbow down/in (no sideways extension).
   - Confirm tori's right arm wraps around uke's waist with palm flat on uke's lower back at belt level without protruding past uke's far flank.
   - Confirm uke appears as a translucent blue ghost with a clear outline and tori's white gi shows cleanly through uke.
4. Switch **Throwing side** to **Left** (Coach tab → Settings) and verify the mirrored throw across all beats and views.
5. Open the **Coach** tab on a scored rep and verify that corrective tip cards render zoomed judoka mannequin/gi visuals (not stick figures) with short labels and green/red accents.
6. Verify **Replay**, **Ghost**, **History** save/export/import, and offline airplane-mode launch remain intact.
