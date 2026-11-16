# React Native stack (engine in plain JavaScript, node 18+, no installs)

```
npm test           # given tests (node --test): green on the starter
npm run verify     # verify: 3 checks, 0/3 on the starter
```
`src/engine/` the engine and its policy modules; `src/host.js` the harness host (no logic); `src/platform/rnAdapter.js`
how the effects map to AsyncStorage, NetInfo, AppState and a background-task library (authored, never run; not used by tests or verify).
