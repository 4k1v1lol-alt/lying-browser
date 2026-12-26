#!/bin/bash
# test/setup.sh <release|beta> : downloads that Firefox to /tmp/ff-<name> and makes /tmp/lying-<name> with Lying added
set -euo pipefail; cd "$(dirname "$0")/.."; n="$1"; [ "$n" = beta ] && p=firefox-beta-latest-ssl || p=firefox-latest-ssl
rm -rf "/tmp/ff-$n" "/tmp/lying-$n"; mkdir "/tmp/ff-$n"
curl -fsSL "https://download.mozilla.org/?product=$p&os=linux64&lang=en-US" | tar xJ -C "/tmp/ff-$n" --strip-components=1
cp -r "/tmp/ff-$n" "/tmp/lying-$n"; ./build.sh "/tmp/lying-$n"; grep ^Version "/tmp/ff-$n/application.ini"
