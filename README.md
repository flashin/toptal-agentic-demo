# FieldCo Jobs: the offline sync that works everywhere except a phone

A field-service app records work offline and syncs it later. An AI assistant wrote the sync engine. It passes its
tests and works on a simulator; in the field it double-bills customers, delivers work out of order and drains
batteries. **Start with TASK_BRIEF.md**, then `_shared/docs/`.

You choose ONE stack. The task, the contract and `verify` are identical in all four:

| Folder | Stack | Commands (from that folder) | Status where this starter was authored |
|---|---|---|---|
| `react-native/` | React Native (engine in plain JavaScript) | `npm test` and `npm run verify` | **RUN** with node 22: given tests green, verify 0/3 on the starter. The React Native app layer (`src/platform/`) is authored, not run. |
| `android-kotlin/` | Android, Kotlin | `./run-given-tests.sh` and `./verify.sh` | **RUN** with kotlinc 2.4 and a JDK on the JVM: given tests green, verify 0/3. The Android layer (`android-app/`) and the Gradle files are authored, not run. |
| `ios-swift/` | iOS, Swift | `swift test` and `./verify.sh` | **AUTHORED, NOT RUN.** No Swift toolchain was available. It is a line-for-line port of the Kotlin/JS engine. If it does not build for a reason unrelated to your change, tell us; that is our bug, not yours. |
| `flutter/` | Flutter / Dart | `dart test` and `./verify.sh` | **AUTHORED, NOT RUN.** No Dart SDK was available. Same caveat. |

What "stack" means here: the engine is written in the stack's own language, and the host that connects it to the shared
harness is a few lines. The harness, `_shared/verify/verify.py`, is language-agnostic: it starts your stack's host as a
child process and speaks JSON lines to it (`_shared/CONTRACT.md`). It needs Python 3.8+ and nothing else.

```
cd <your stack>
<given tests>      # must stay green
<verify>           # three checks for the reported problems; 0/3 on the starter
```

## Layout (every stack)
```
_shared/CONTRACT.md          the events, effects and server rules. Read this second.
_shared/docs/                incident log, the AI assistant's design note, the server API
_shared/verify/verify.py     the verify script. DO NOT EDIT.
<stack>/                     the engine: engine + its policy modules + host (do not put logic in it)
                             + given tests + the platform layer (a sketch)
AI_WORKFLOW.md               fill in and submit
```
You may restructure the engine however you like as long as the host protocol is unchanged.
