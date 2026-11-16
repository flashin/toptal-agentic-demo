# Flutter / Dart stack. AUTHORED, NOT RUN (no Dart SDK was available when this was written)

The engine is a pure Dart package (no Flutter, no pub dependencies at runtime) so it runs under `dart` alone.
```
dart test          # given tests (package:test)
./verify.sh        # verify: 3 checks; expected 0/3 on the starter (dart pub get, then the harness runs bin/host.dart)
```
Dart 3.0+. `lib/src/` the engine and its policy modules; `bin/host.dart` the harness host (no logic);
`flutter_app/sync_adapter.dart` how the effects map to workmanager / shared_preferences / http (sketch, not in the package).
If the package does not analyze or run for a reason that has nothing to do with your change, tell us: it is a port that
nobody has run yet.
