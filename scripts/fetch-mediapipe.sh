#!/usr/bin/env bash
# Fetches the MediaPipe pose engine and model from their official sources into a site folder,
# and checks each file against a pinned SHA-256, so the deployed site serves them same-origin.
#   Engine: npm package @mediapipe/tasks-vision (Apache-2.0), from registry.npmjs.org
#   Model:  pose_landmarker_full (Apache-2.0), from Google's MediaPipe model storage
# Usage: scripts/fetch-mediapipe.sh <site-folder>
set -euo pipefail
SITE="${1:?usage: fetch-mediapipe.sh <site-folder>}"
MP_VER="1.2.3"
MODEL_URL="https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task"

declare -A SHA=(
  [vision_bundle.mjs]=fb0c02c296f44ce0cc324ba16bd646d8773eb4a7847db4019cc4d0430db7a9b5
  [vision_wasm_internal.js]=2aa5fd3fdd3d8208cd7587df0bb19fb6925c4ea16a76dd025aedc1f64d6a6309
  [vision_wasm_internal.wasm]=225bc06c0f51a9cf31fea0e9e0b0243e9e01fb5ef332cc1a7fa6656dbdfdaabf
)
MODEL_SHA=4eaa5eb7a98365221087693fcc286334cf0858e2eb6e15b506aa4a7ecdcec4ad

check() { # file expected-sha
  local got; got=$(sha256sum "$1" | cut -d' ' -f1)
  if [ "$got" != "$2" ]; then echo "Checksum mismatch for $1: got $got, expected $2" >&2; exit 1; fi
}

TMP=$(mktemp -d)
trap 'rm -rf -- "$TMP"' EXIT
( cd "$TMP" && npm pack "@mediapipe/tasks-vision@${MP_VER}" --silent >/dev/null && tar xzf mediapipe-tasks-vision-${MP_VER}.tgz )

OUT="$SITE/mediapipe/$MP_VER"
mkdir -p "$OUT" "$SITE/models"
cp "$TMP/package/vision_bundle.mjs" "$OUT/"
cp "$TMP/package/wasm/vision_wasm_internal.js" "$TMP/package/wasm/vision_wasm_internal.wasm" "$OUT/"
for f in LICENSE NOTICE; do [ -f "$TMP/package/$f" ] && cp "$TMP/package/$f" "$OUT/$f"; done
for f in "${!SHA[@]}"; do check "$OUT/$f" "${SHA[$f]}"; done

curl -fsSL -o "$SITE/models/pose_landmarker_full-4eaa5eb7.task" "$MODEL_URL"
check "$SITE/models/pose_landmarker_full-4eaa5eb7.task" "$MODEL_SHA"
echo "MediaPipe ${MP_VER} engine and pose model ready in $SITE"
