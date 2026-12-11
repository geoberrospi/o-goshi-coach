# O-Goshi Coach

A solo O-goshi coach that runs entirely in the phone's browser. Record or open a rep, let the page track your 33 body landmarks frame by frame, then step through the rep with a skeleton over the video.

- No backend, no server, no monthly cost. Hosted free on GitHub Pages.
- Pose tracking uses Google's MediaPipe Pose Landmarker (Apache-2.0), running on the phone's GPU.
- Works offline after one visit once it is added to the Home Screen.

## Privacy

- Clips you open and reps you record stay on the phone. The app never uploads video anywhere.
- Saved history (a later step) will be kept on the device only.
- This repository never holds personal videos, tokens, secrets or private notes. `.gitignore` blocks video and image files, engine binaries and common secret files.

## How the site is built

The repo holds only the app's own source. The pose engine and model are binary files, so they are not committed. On every push to `main`, the GitHub Actions workflow in `.github/workflows/pages.yml`:

1. Copies `index.html`, `app.js`, `sw.js`, `manifest.webmanifest` and `icons/` into `_site/`.
2. Runs `scripts/fetch-mediapipe.sh`, which downloads
   - `@mediapipe/tasks-vision@1.2.3` from the npm registry (engine code and WebAssembly), and
   - `pose_landmarker_full.task` from Google's MediaPipe model storage,
   and checks every file against a pinned SHA-256 before using it.
3. Publishes `_site/` to GitHub Pages, so the engine and model load from the same site as the app.

If Google updates the model behind its `latest` link, the checksum check fails on purpose. Update `MODEL_SHA` and the model filename in `scripts/fetch-mediapipe.sh`, `app.js` and `sw.js` together.

## GitHub settings

- Repository visibility: public (free GitHub Pages needs a public repo).
- Settings → Pages → Build and deployment → Source: **GitHub Actions**.
- Site address: `https://<github-user>.github.io/<repo>/`

## Testing on iPhone Safari

1. Open the site address in Safari. Wait for "Pose model ready."
2. Tap **Open a clip** and pick a rep from Photos, or **Record with camera** (allow camera access, pick 5, 10 or 15 s, tap Start, and step into place during the 5 s countdown).
3. Wait for "Finding your pose" to reach 100 %.
4. Step through a full 5 s rep. The skeleton should stay on you. The strip under the timeline shows missed frames in red; the summary lists them.
5. For offline use: Share → Add to Home Screen, open it once online, then try it in airplane mode.

If something fails, open **Engine details** at the bottom of the Pose tracking box and tap **Copy details**.

## Build order

1. Shell (clip player): done
2. Eye (pose model + skeleton): this version
3. Ghost (reference skeleton beside yours)
4. Coach (phases, checkpoints, colours)
5. History (sessions kept on the device)
6. Static host, offline PWA, live camera: this version

## Credits

MediaPipe Tasks Vision and the Pose Landmarker model © Google, Apache License 2.0.
