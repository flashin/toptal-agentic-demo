import 'model.dart';

class Retry {
  /// A request failed. Decide what happens to the operation: try again no earlier than some time
  /// (ms on the engine clock), or stop trying.
  /// [status] 0 means no answer. Header names are lower-case.
  static Decision decide(Op op, int status, Map<String, String> headers, int now) => Decision.retry(now);
}
