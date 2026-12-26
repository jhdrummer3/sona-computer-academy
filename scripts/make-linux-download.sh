#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Builds the Linux download for a release: dist/SonaComputerAcademy-Linux.tar.gz
# and dist/SonaComputerAcademy-Linux-Installer.sh.
#   bash scripts/make-linux-download.sh [TAG]     (default: the newest tag)
# The download holds the app's code from TAG, with the Linux installer
# scripts from the current branch. The starter "sona-computer-academy" at the top runs it.
set -euo pipefail
cd "$(dirname "$0")/.."
TAG=${1:-$(git describe --tags --abbrev=0)}
OUT=dist; mkdir -p "$OUT"
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT
git archive --prefix=SonaComputerAcademy/ "$TAG" | tar x -C "$W"
mkdir -p "$W/SonaComputerAcademy/scripts"
cp scripts/build-linux.sh scripts/linux-installer.sh scripts/make-linux-download.sh "$W/SonaComputerAcademy/scripts/"
cp sona-computer-academy "$W/SonaComputerAcademy/sona-computer-academy"
# Only the starter and the .sh scripts may be marked as programs.
find "$W/SonaComputerAcademy" -type f ! -name '*.sh' -exec chmod a-x {} +
chmod +x "$W/SonaComputerAcademy/sona-computer-academy" "$W/SonaComputerAcademy"/scripts/*.sh
tar czf "$OUT/SonaComputerAcademy-Linux.tar.gz" --owner=0 --group=0 --sort=name -C "$W" SonaComputerAcademy
cp scripts/linux-installer.sh "$OUT/SonaComputerAcademy-Linux-Installer.sh"
echo "Made $OUT/SonaComputerAcademy-Linux.tar.gz and $OUT/SonaComputerAcademy-Linux-Installer.sh from $TAG."
