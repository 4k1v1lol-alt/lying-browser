#!/bin/bash
# ./release.sh 2.4 "What changed, in one short sentence"
# Builds updates/Lying-<version>.zip and updates/latest.json. Pushing them to main ships the update.
set -euo pipefail; cd "$(dirname "$0")"
V="$1"; NOTES="$2"; [[ "$V" =~ ^[0-9]+(\.[0-9]+){1,3}$ ]] || { echo "bad version"; exit 1; }
printf '%s' "$V" > lying/version.txt
sed -i 's/^  "version": ".*"/  "version": "'"$V"'"/' lying/roblox/manifest.json # so the browser picks up changes
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
(cd launcher; go vet .; go test .; [ -d node_modules ] || npm install --silent
 GOOS=windows GOARCH=amd64 go build -trimpath -ldflags "-s -w -H windowsgui" -o "$T/raw.exe" .
 node res.js "$T/raw.exe" "$T/Lying.exe" "$V")
rm "$T/raw.exe"; mkdir "$T/firefox"; ./build.sh "$T/firefox"
mkdir -p updates; rm -f updates/Lying-*.zip
(cd "$T"; zip -qr -X "$OLDPWD/updates/Lying-$V.zip" Lying.exe firefox)
node -e 'const fs=require("fs"),[v,n]=process.argv.slice(1);fs.writeFileSync("updates/latest.json",JSON.stringify({version:v,sha256:require("crypto").createHash("sha256").update(fs.readFileSync(`updates/Lying-${v}.zip`)).digest("hex"),notes:n},null,2)+"\n")' "$V" "$NOTES"
cat updates/latest.json
