# Android / Kotlin stack

The engine is a plain Kotlin/JVM module with no Android classes (`engine/`), so it can be tested and driven by the harness
on any machine with a JDK and `kotlinc` (set `KOTLINC=/path/to/kotlinc` if it is not on PATH).

```
./run-given-tests.sh   # given tests (plain main(), no framework): green on the starter
./verify.sh            # verify: 3 checks, 0/3 on the starter (compiles the engine first, about 20 s)
```
`engine/src/main/kotlin/com/fieldco/sync/` the engine and its policy modules; `Host.kt` the harness host (no logic);
`JsonCodec.kt` a tiny JSON reader so the host has no dependencies; `android-app/` how the effects map to WorkManager / OkHttp / Room
(authored, never compiled). `settings.gradle.kts` and `engine/build.gradle.kts` are authored, not run.
