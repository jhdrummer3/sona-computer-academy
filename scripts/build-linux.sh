#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
# Sona Computer Academy for Linux: download the newest source from GitHub,
# build it and install it for your user. No root needed.
#
#   curl -fsSL https://raw.githubusercontent.com/jhdrummer3/sona-computer-academy/main/scripts/build-linux.sh | bash
#
# Or save this file and run: bash build-linux.sh
# Set SCA_REF to build a tag instead of main, for example SCA_REF=v1.0.0.
# Set SCA_SOURCE to a folder to build from a copy you already have.
set -euo pipefail

REPO=jhdrummer3/sona-computer-academy
REF=${SCA_REF:-main}
APP=sona-computer-academy
DATA=${XDG_DATA_HOME:-$HOME/.local/share}
BIN=$HOME/.local/bin

say() { printf '%s\n' "$*"; }
die() { say "Error: $*" >&2; exit 1; }

# Run from an unpacked copy of the source? Then build that copy.
HERE=$(dirname "${BASH_SOURCE[0]:-/nonexistent/x}")
if [ -z "${SCA_SOURCE:-}" ] && [ -f "$HERE/../package.nix" ] && [ -d "$HERE/../www" ]; then
  SCA_SOURCE=$HERE/..
fi

WORK=$(mktemp -d "${TMPDIR:-/tmp}/sca-build.XXXXXX")
trap 'rm -rf "$WORK"' EXIT

if [ -n "${SCA_SOURCE:-}" ]; then
  SRC=$(cd "$SCA_SOURCE" && pwd)
  say "Building from $SRC."
else
  say "Downloading the source ($REF) from GitHub."
  command -v curl >/dev/null || die "curl is missing. Install curl and try again."
  case $REF in
    v[0-9]*) URL=https://github.com/$REPO/archive/refs/tags/$REF.tar.gz ;;
    *) URL=https://github.com/$REPO/archive/refs/heads/$REF.tar.gz ;;
  esac
  curl -fsSL --retry 3 "$URL" | tar xz -C "$WORK"
  SRC=$(echo "$WORK"/*/)
  SRC=${SRC%/}
fi

if command -v nix-build >/dev/null; then
  # Sona and NixOS: build with Nix and install into the user's profile.
  say "Nix found. Building with Nix."
  OUT=$(nix-build -Q "$SRC" --no-out-link)
  NIX="nix --extra-experimental-features nix-command"
  if [ -f "$HOME/.nix-profile/manifest.json" ] && command -v nix >/dev/null; then
    # Newer Nix profile: take out the old copy, then add the new one.
    $NIX profile remove "$APP" >/dev/null 2>&1 || true
    $NIX profile add "$OUT" 2>/dev/null || $NIX profile install "$OUT"
    say "Installed. Open Sona Computer Academy from the Education menu, or run: $APP"
  elif command -v nix-env >/dev/null; then
    nix-env -i "$OUT" >/dev/null
    say "Installed. Open Sona Computer Academy from the Education menu, or run: $APP"
  else
    say "Built. Run: $OUT/bin/$APP"
  fi
  exit 0
fi

# Other Linux: check the parts the program needs, then copy it in place.
# Install what it needs from the system's own packages (Arch, Debian and Ubuntu,
# Fedora), only when something is missing. It asks for your password only when
# there is a terminal to type it in, so Daily Updater never waits.
needs_packages() {
  command -v gjs >/dev/null 2>&1     && gjs -c 'imports.gi.versions.Gtk = "3.0"; imports.gi.Gtk;' >/dev/null 2>&1     && gjs -c 'imports.gi.versions.Gst = "1.0"; imports.gi.Gst;' >/dev/null 2>&1     && command -v python3 >/dev/null 2>&1 && return 1
  return 0
}
if needs_packages; then
  family=$( [ -r /etc/os-release ] && . /etc/os-release; echo " ${ID:-} ${ID_LIKE:-} " )
  case $family in
    *" arch "*) pm="pacman -Sy --needed --noconfirm"; pkgs="gjs gtk3 gst-plugins-base gst-plugins-good python espeak-ng speech-dispatcher" ;;
    *" debian "*|*" ubuntu "*) pm="apt-get install -y"; pkgs="gjs gir1.2-gtk-3.0 gir1.2-gstreamer-1.0 gstreamer1.0-plugins-base gstreamer1.0-plugins-good python3 espeak-ng speech-dispatcher" ;;
    *" fedora "*|*" rhel "*) pm="dnf install -y"; pkgs="gjs gtk3 gstreamer1-plugins-base gstreamer1-plugins-good python3 espeak-ng speech-dispatcher" ;;
    *) pm="" ;;
  esac
  if [ -n "$pm" ]; then
    say "Installing what it needs from your system's packages: $pkgs"
    su=""
    if [ "$(id -u)" != 0 ]; then
      if { true </dev/tty; } 2>/dev/null; then say "This needs your password."; su=sudo; else su="sudo -n"; fi
    fi
    case $pm in apt-get*) $su apt-get update -qq || true ;; esac
    # shellcheck disable=SC2086
    $su $pm $pkgs || say "Could not install them by itself; the list below says what to install."
  fi
fi
say "Checking what the program needs."
missing=()
command -v gjs >/dev/null || missing+=("gjs")
command -v python3 >/dev/null || missing+=("python3")
if command -v gjs >/dev/null; then
  gjs -c 'imports.gi.versions.Gtk="3.0"; imports.gi.Gtk' 2>/dev/null || missing+=("GTK 3 (gir1.2-gtk-3.0 or gtk3)")
  gjs -c 'imports.gi.versions.Gst="1.0"; imports.gi.Gst' 2>/dev/null \
    || say "Note: GStreamer is missing, so the sound effects will be off. Package: gir1.2-gst-plugins-base-1.0 or gstreamer1-plugins-base."
fi
command -v spd-say >/dev/null || command -v espeak-ng >/dev/null \
  || say "Note: no speech found (speech-dispatcher or espeak-ng). Read Aloud will be silent; your screen reader still works."
if [ ${#missing[@]} -gt 0 ]; then
  say "These are missing: ${missing[*]}"
  say "On Debian or Ubuntu: sudo apt install gjs gir1.2-gtk-3.0 gir1.2-gst-plugins-base-1.0 python3 speech-dispatcher"
  say "On Fedora: sudo dnf install gjs gtk3 gstreamer1-plugins-base python3 speech-dispatcher"
  say "On Arch: sudo pacman -S gjs gtk3 gst-plugins-base python speech-dispatcher"
  die "install them, then run this script again."
fi

D=$DATA/$APP
say "Installing into $D."
rm -rf "$D"
mkdir -p "$D/www" "$D/linux" "$BIN" "$DATA/applications" "$DATA/icons/hicolor/scalable/apps"
cp "$SRC/www/course_data.js" "$SRC/www/sounds.js" "$SRC/www/accounts.js" "$D/www/"
cp "$SRC/linux/main.js" "$SRC/linux/speak_helper.py" "$SRC/linux/app_voices.py" "$D/linux/"
cp "$SRC/LICENSE" "$D/"
cat > "$BIN/$APP" <<SH
#!/bin/sh
exec gjs "$D/linux/main.js" "\$@"
SH
chmod +x "$BIN/$APP"
sed "s|^Exec=.*|Exec=$BIN/$APP|" "$SRC/data/org.sona.ComputerAcademy.desktop" \
  > "$DATA/applications/org.sona.ComputerAcademy.desktop"
cp "$SRC/data/org.sona.ComputerAcademy.svg" "$DATA/icons/hicolor/scalable/apps/"
command -v update-desktop-database >/dev/null && update-desktop-database "$DATA/applications" 2>/dev/null || true

say "Installed. Open Sona Computer Academy from the Education menu, or run: $BIN/$APP"
case ":$PATH:" in *":$BIN:"*) ;; *) say "Note: $BIN is not on your PATH, so use the full path above or the menu." ;; esac
