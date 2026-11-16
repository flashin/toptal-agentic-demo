// AUTHORED, NOT RUN. This is the thin layer that carries out the engine's effects in a real React Native app.
// It is NOT used by `npm test` or the harness (they drive src/engine through src/host.js).
// Needs: @react-native-async-storage/async-storage, @react-native-community/netinfo, react-native-background-fetch
// (or a WorkManager / BGTaskScheduler bridge), react-native.
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { AppState } from 'react-native';
import BackgroundFetch from 'react-native-background-fetch';
import { Engine } from '../engine/engine';

const engine = new Engine();
let nextReq = 0;

async function apply(effects, baseUrl) {
  for (const e of effects) {
    if (e.type === 'persist') {
      if (e.value === null) await AsyncStorage.removeItem(e.key); else await AsyncStorage.setItem(e.key, e.value);
    } else if (e.type === 'http') {
      fetch(baseUrl + e.path, { method: e.method, headers: { 'Content-Type': 'application/json', ...e.headers }, body: JSON.stringify(e.body) })
        .then(async (r) => dispatch({ ev: 'result', reqId: e.reqId, status: r.status, headers: Object.fromEntries(r.headers.entries()), body: await r.json().catch(() => ({})) }))
        .catch(() => dispatch({ ev: 'result', reqId: e.reqId, status: 0, error: 'timeout', headers: {}, body: {} }));
    } else if (e.type === 'schedule') {
      // iOS: BGTaskScheduler is discretionary (the OS may run it hours later or never). Android: WorkManager constraints.
      BackgroundFetch.scheduleTask({ taskId: 'com.fieldco.sync', delay: e.delayMs, requiredNetworkType: e.constraints.network === 'unmetered' ? BackgroundFetch.NETWORK_TYPE_UNMETERED : BackgroundFetch.NETWORK_TYPE_ANY, periodic: false, forceAlarmManager: false });
    } else if (e.type === 'cancel') {
      BackgroundFetch.stop('com.fieldco.sync');
    }
  }
}

export async function dispatch(ev) { await apply(engine.handle({ ...ev, t: Date.now() })); }
export async function start(session) {
  const keys = await AsyncStorage.multiGet(['outbox', 'deadletter']);
  const net = await NetInfo.fetch();
  await dispatch({ ev: 'launch', storage: Object.fromEntries(keys.filter(([, v]) => v != null)), session, net: net.isConnected ? (net.type === 'wifi' ? 'wifi' : 'cellular') : 'offline', app: AppState.currentState === 'active' ? 'foreground' : 'background' });
  NetInfo.addEventListener((s) => dispatch({ ev: 'net', state: s.isConnected ? (s.type === 'wifi' ? 'wifi' : 'cellular') : 'offline' }));
  AppState.addEventListener('change', (s) => dispatch({ ev: 'app', state: s === 'active' ? 'foreground' : 'background' }));
}
