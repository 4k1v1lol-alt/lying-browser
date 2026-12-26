#!/bin/bash
# build.sh <unpacked firefox folder>: adds Lying's files next to an unmodified Firefox
set -e; cd "$(dirname "$0")"; F="$1"
rm -rf "$F/lying"; cp -r lying "$F/lying"; mkdir -p "$F/distribution" "$F/defaults/pref"
cp config/mozilla.cfg "$F/"; cp config/lying-prefs.js "$F/defaults/pref/"; cp config/policies.json "$F/distribution/"

