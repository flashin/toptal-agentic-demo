import 'model.dart';

class Scheduler {
  /// Tell the OS when to wake the app to sync (WorkManager / BGTaskScheduler through a plugin).
  /// Returns effects:
  ///   {type: schedule, id, delayMs, constraints: {network: connected | unmetered}}
  ///   {type: cancel, id}
  static List<Json> plan(Ctx ctx) {
    return [
      {'type': 'schedule', 'id': 'sync', 'delayMs': 30000, 'constraints': <String, dynamic>{}}
    ];
  }
}
