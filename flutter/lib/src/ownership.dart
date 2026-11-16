import 'model.dart';

class Ownership {
  /// May this operation be sent in the current session?
  static bool mayHandle(Op op, Session? session) => session != null;
}
