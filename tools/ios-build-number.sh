#!/usr/bin/env bash
# Set the iPhone build number (CURRENT_PROJECT_VERSION) for the App and the Watch together, from the commit count.
# Every TestFlight upload needs a higher number than the last, and the commit count only goes up. build:ios runs this.
#   tools/ios-build-number.sh [number]
# The change to project.pbxproj does not need committing. PBXPROJ=<path> overrides the project file path.
set -euo pipefail
root=$(git rev-parse --show-toplevel)
n=${1:-$(git -C "$root" rev-list --count HEAD)}
case "$n" in ''|*[!0-9]*) echo "build number must be digits: $n" >&2; exit 1;; esac
proj=${PBXPROJ:-$root/apps/web/ios/App/App.xcodeproj/project.pbxproj}
perl -pi -e "s/CURRENT_PROJECT_VERSION = \d+;/CURRENT_PROJECT_VERSION = $n;/" "$proj"
echo "iOS build number: $n"
