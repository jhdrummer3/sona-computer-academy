#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Sona Computer Academy Linux installer. Download it from the GitHub release page, then run:
#   bash SonaComputerAcademy-Linux-Installer.sh
# It downloads the newest SonaComputerAcademy-Linux.tar.gz and installs Sona Computer Academy for you,
# with a menu entry. It works on Arch, Debian, Ubuntu, Fedora and NixOS (Sona).
# It asks for your password with sudo only if something the app needs is missing.
set -euo pipefail
ASSET=SonaComputerAcademy-Linux.tar.gz
say() { printf '%s\n' "$*"; }
[ "$(uname -s)" = Linux ] || { say "This installer is for Linux. Windows has SonaComputerAcademy-Setup.exe on the release page."; exit 1; }
command -v curl >/dev/null || { say "curl is missing. Install curl, then run this again."; exit 1; }
WORK=$(mktemp -d "${TMPDIR:-/tmp}/sona-computer-academy-install.XXXXXX")
trap 'rm -rf "$WORK"' EXIT
say "Downloading the newest Sona Computer Academy for Linux."
got=""
for repo in sona-groop/sona-computer-academy carol-weeks/sona-computer-academy jhdrummer3/sona-computer-academy; do
  if curl -fsSL --retry 3 -o "$WORK/$ASSET" "https://github.com/$repo/releases/latest/download/$ASSET"; then got=$repo; break; fi
done
[ -n "$got" ] || { say "Could not download $ASSET from GitHub. Check the internet connection and try again."; exit 1; }
tar xzf "$WORK/$ASSET" -C "$WORK"
say "Installing."
bash "$WORK/SonaComputerAcademy/scripts/build-linux.sh"
