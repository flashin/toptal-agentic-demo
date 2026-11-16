import 'model.dart';

class Idempotency {
  /// The Idempotency-Key header value sent with a request.
  static String keyFor(Op op) => newUuid();
}
