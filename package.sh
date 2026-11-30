#!/usr/bin/env bash
# Builds the zip to upload to the Chrome Web Store. The file list is an allowlist rather
# than a list of exclusions, so new directories (.gnosis, .tickets, store/, dist/) can
# never end up in the published extension by accident.
#
# Usage: ./package.sh [patch|minor|major]
#
# With no argument it rebuilds the current version, which is what you want after a
# rejected upload: the store refuses a version it has already seen, and bumping on every
# run would make published versions skip numbers. With an argument it pulls, bumps the
# version, builds, then commits and tags the release. Pushing is left to the caller.
set -euo pipefail

cd "$(dirname "$0")"

part="${1:-}"

if [[ -n "$part" ]]; then
    if [[ "$part" != "patch" && "$part" != "minor" && "$part" != "major" ]]; then
        echo "Usage: $0 [patch|minor|major]" >&2
        exit 1
    fi

    # The release commit and tag must match what goes into the zip, so refuse to release
    # on top of uncommitted changes that would be packaged but not tagged.
    if ! git diff --quiet HEAD; then
        echo "Working tree has uncommitted changes; commit or stash them first." >&2
        exit 1
    fi

    # Release on top of the latest upstream, so the bumped version does not collide with
    # one released from another machine. Fast-forward only, because a release should not
    # create a merge commit; if history has diverged, that needs a human.
    git pull -q --ff-only

    # Rewrite only the version line, because loading and dumping the JSON would reformat
    # the whole manifest.
    python3 - "$part" <<'EOF'
import re
import sys

part = sys.argv[1]
path = "manifest.json"
with open(path) as file:
    text = file.read()

match = re.search(r'"version": "(\d+)\.(\d+)\.(\d+)"', text)
if match is None:
    sys.exit("Could not find a major.minor.patch version in manifest.json.")
major, minor, patch = (int(number) for number in match.groups())
if part == "major":
    major, minor, patch = major + 1, 0, 0
elif part == "minor":
    minor, patch = minor + 1, 0
else:
    patch += 1

new_version = f'"version": "{major}.{minor}.{patch}"'
with open(path, "w") as file:
    file.write(text[: match.start()] + new_version + text[match.end() :])
EOF
fi

version=$(python3 -c 'import json; print(json.load(open("manifest.json"))["version"])')
output="dist/symphony-capture-${version}.zip"

mkdir -p dist
rm -f "$output"
zip -q -r "$output" manifest.json ./*.js ./*.html ./*.css icons fonts LICENSE

# Commit only after the zip builds, so a failed build does not leave a release commit
# behind.
if [[ -n "$part" ]]; then
    git commit -q -m "chore: Release ${version}" manifest.json
    git tag "v${version}"
fi

echo "$output"
