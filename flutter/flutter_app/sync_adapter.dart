// AUTHORED, NOT RUN, NOT PART OF THE DART PACKAGE. It shows how the engine's effects map to a Flutter app.
//   persist  -> shared_preferences (setString is async; two keys are not written atomically) or sqflite in a transaction
//   http     -> package:http with .timeout(); exceptions -> status 0
//   schedule -> workmanager: Workmanager().registerOneOffTask('sync', 'sync', initialDelay:, constraints: Constraints(networkType:))
//               (on iOS this is BGTaskScheduler underneath: discretionary, may never run if the user force-quits)
//   cancel   -> Workmanager().cancelByUniqueName('sync')
// A WorkManager callback runs in a fresh Dart isolate: rebuild the Engine from storage there; never share memory with the UI isolate.
import 'package:fieldco_sync/fieldco_sync.dart';

@pragma('vm:entry-point')
void callbackDispatcher() {
  // Workmanager().executeTask((task, input) async { final engine = Engine(); /* launch from storage, then wake */ return true; });
}
