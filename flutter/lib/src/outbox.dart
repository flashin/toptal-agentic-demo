import 'model.dart';

/// The outbox: operations waiting to be delivered.
class Outbox {
  /// Rebuild the outbox from what the platform has stored. Called on every process start.
  static ({List<Op> ops, List<Op> dead}) restore(Map<String, String> storage) {
    return (ops: <Op>[], dead: <Op>[]);
  }

  /// Called whenever the outbox changes or the app changes state. [reason] says which.
  static List<Json> save(List<Op> ops, List<Op> dead, String reason) {
    return [];
  }
}
