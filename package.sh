#!/usr/bin/env bash
# Builds the zip to upload to the Chrome Web Store. The file list is an allowlist rather
# than a list of exclusions, so new directories (.gnosis, .tickets, store/, dist/) can
# never end up in the published extension by accident.
set -euo pipefail

cd "$(dirname "$0")"

version=$(python3 -c 'import json; print(json.load(open("manifest.json"))["version"])')
output="dist/symphony-capture-${version}.zip"

mkdir -p dist
rm -f "$output"
zip -q -r "$output" manifest.json ./*.js ./*.html ./*.css icons fonts LICENSE
echo "$output"
