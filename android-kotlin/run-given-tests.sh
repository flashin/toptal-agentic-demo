#!/usr/bin/env bash
# Compiles and runs the given tests (plain main(), no test framework needed).
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
KOTLINC="${KOTLINC:-kotlinc}"
mkdir -p "$HERE/build"
"$KOTLINC" -nowarn -include-runtime -d "$HERE/build/given.jar" "$HERE/engine/src/main/kotlin" "$HERE/engine/src/test/kotlin" >&2
exec java -cp "$HERE/build/given.jar" com.fieldco.sync.GivenTestsKt
