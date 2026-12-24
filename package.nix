# SPDX-License-Identifier: AGPL-3.0-or-later
{ lib, stdenv, gjs, gtk3, gobject-introspection, wrapGAppsHook3, gst_all_1, at-spi2-core
, gsettings-desktop-schemas, python3, espeak-ng, procps }:

stdenv.mkDerivation {
  pname = "sona-computer-academy";
  version = "1.2.0";
  src = lib.cleanSource ./.;
  nativeBuildInputs = [ wrapGAppsHook3 gobject-introspection ];
  buildInputs = [
    gjs
    gtk3
    at-spi2-core
    gsettings-desktop-schemas
    gst_all_1.gstreamer
    gst_all_1.gst-plugins-base
    gst_all_1.gst-plugins-good
  ];
  dontBuild = true;
  installPhase = ''
    runHook preInstall
    d=$out/share/sona-computer-academy
    mkdir -p $d/www $d/linux $out/bin
    cp www/course_data.js www/sounds.js www/accounts.js www/keyboard.js www/achievements.js www/study.js $d/www/
    cp linux/main.js linux/speak_helper.py linux/app_voices.py $d/linux/
    cat > $out/bin/sona-computer-academy <<SH
#!${stdenv.shell}
exec ${gjs}/bin/gjs $d/linux/main.js "\$@"
SH
    chmod +x $out/bin/sona-computer-academy
    install -Dm644 data/org.sona.ComputerAcademy.desktop $out/share/applications/org.sona.ComputerAcademy.desktop
    install -Dm644 data/org.sona.ComputerAcademy.svg $out/share/icons/hicolor/scalable/apps/org.sona.ComputerAcademy.svg
    runHook postInstall
  '';
  preFixup = ''
    gappsWrapperArgs+=(--prefix PATH : ${lib.makeBinPath [ python3 espeak-ng procps ]})
  '';
  meta = {
    description = "Basic to advanced Windows, Linux (Sona OS), and IT course for blind and sighted learners";
    license = lib.licenses.agpl3Plus;
    mainProgram = "sona-computer-academy";
    platforms = lib.platforms.linux;
  };
}
