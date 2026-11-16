#!/usr/bin/env bash
# Starts the engine host for the harness. Compiles the engine with kotlinc when the sources changed.
# (With Gradle installed you can equally run:  gradle -q :engine:installDist  and point --engine at the installed script.)
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
KOTLINC="${KOTLINC:-kotlinc}"
JAR="$HERE/build/host.jar"
SRC="$HERE/engine/src/main/kotlin"
if [ ! -f "$JAR" ] || [ -n "$(find "$SRC" -newer "$JAR" -name '*.kt' | head -1)" ]; then
  mkdir -p "$HERE/build"
  "$KOTLINC" -nowarn -include-runtime -d "$JAR" "$SRC" >&2
fi
exec java -Xshare:auto -XX:TieredStopAtLevel=1 -cp "$JAR" com.fieldco.sync.HostKt
