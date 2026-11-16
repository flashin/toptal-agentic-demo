# iOS / Swift stack. AUTHORED, NOT RUN (no Swift toolchain was available when this was written)

```
swift test         # given tests (XCTest)
./verify.sh        # verify: 3 checks; expected 0/3 on the starter (builds FieldSyncHost, then runs the harness)
```
Swift 5.7+, macOS or Linux, Foundation only. `Sources/FieldSyncEngine/` the engine and its policy modules;
`Sources/FieldSyncHost/main.swift` the harness host (no logic); `FieldCoApp/SyncCoordinator.swift` how the effects map to
BGTaskScheduler / URLSession / NWPathMonitor (sketch, not in the package). If the package does not build for a reason that
has nothing to do with your change, tell us: it is a port that nobody has compiled yet.
