# Handoff: publish O-Goshi Coach on GitHub Pages

Goal: a public GitHub repo whose `main` branch holds exactly the files in this folder, deployed to GitHub Pages by the included workflow.

1. Create a **public** repository named `o-goshi-coach` under the GitHub account geoberrospi. No README, license or .gitignore from GitHub (this folder has its own).
2. Add every file in this folder, keeping paths, including the hidden ones:
   `.gitignore`, `.github/workflows/pages.yml`, `index.html`, `app.js`, `sw.js`, `manifest.webmanifest`, `icons/` (3 PNGs), `scripts/fetch-mediapipe.sh` (keep it executable), `README.md`, `HANDOFF.md`.
   Commit nothing else: no videos, no `mediapipe/` or `models/` folders, no tokens, no notes.
3. Push to `main`.
4. Repo Settings → Pages → Build and deployment → Source: **GitHub Actions**.
5. Actions tab: wait for "Deploy to GitHub Pages" to finish green (re-run it once if it ran before step 4).
6. Report back the site address (expected `https://geoberrospi.github.io/o-goshi-coach/`) and whether the workflow passed. If it failed, copy the failing step's log lines.

The workflow downloads the MediaPipe engine (npm `@mediapipe/tasks-vision@1.2.3`) and the pose model (Google's MediaPipe model storage) at deploy time and checks their SHA-256, so no binary files are ever committed.
