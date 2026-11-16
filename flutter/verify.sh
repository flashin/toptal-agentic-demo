#!/usr/bin/env bash
# The verify script for this stack. AUTHORED, NOT RUN. Needs the Dart SDK (bundled with Flutter) 3.0+.
cd "$(dirname "$0")" && dart pub get >&2 && exec python3 ../_shared/verify/verify.py --engine "dart run bin/host.dart" --cwd . "$@"
