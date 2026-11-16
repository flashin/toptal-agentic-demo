import 'model.dart';
import 'ownership.dart';

class Dispatcher {
  /// Which queued operations should go on the wire right now?
  static List<Op> nextBatch(List<Op> ops, Ctx ctx) =>
      ops.where((op) => !op.sending && op.nextAt <= ctx.now && Ownership.mayHandle(op, ctx.session)).toList();
}
