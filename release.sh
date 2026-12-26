#!/bin/bash
# ./release.sh 3.6 "What changed, in one short sentence"
# Builds updates/Lying-<version>.zip and updates/latest.json. Pushing them to main ships the update.
set -euo pipefail; cd "$(dirname "$0")"
V="$1"; NOTES="$2"; [[ "$V" =~ ^[0-9]+(\.[0-9]+){1,3}$ ]] || { echo "bad version"; exit 1; }
printf '%s' "$V" > lying/version.txt
sed -i 's/^  "version": ".*"/  "version": "'"$V"'"/' lying/roblox/manifest.json # so the browser picks up changes
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
mkdir "$T/firefox"; ./build.sh "$T/firefox"
mkdir -p updates; rm -f updates/Lying-*.zip
(cd "$T"; zip -qr -X "$OLDPWD/updates/Lying-$V.zip" firefox)
node -e 'const fs=require("fs"),[v,n]=process.argv.slice(1);fs.writeFileSync("updates/latest.json",JSON.stringify({version:v,sha256:require("crypto").createHash("sha256").update(fs.readFileSync(`updates/Lying-${v}.zip`)).digest("hex"),notes:n},null,2)+"\n")' "$V" "$NOTES"
cat updates/latest.json
