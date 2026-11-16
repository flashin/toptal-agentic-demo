#!/usr/bin/env bash
# The verify script for this stack. Needs kotlinc (or set KOTLINC) and a JDK.
cd "$(dirname "$0")" && exec python3 ../_shared/verify/verify.py --engine "bash run-host.sh" --cwd . "$@"
