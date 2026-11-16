#!/usr/bin/env bash
# The verify script for this stack. AUTHORED, NOT RUN. Needs a Swift 5.7+ toolchain (macOS or Linux).
cd "$(dirname "$0")" && swift build -c release >&2 && exec python3 ../_shared/verify/verify.py --engine ".build/release/FieldSyncHost" --cwd . "$@"
