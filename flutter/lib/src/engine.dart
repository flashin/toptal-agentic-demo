import 'dispatcher.dart';
import 'idempotency.dart';
import 'model.dart';
import 'outbox.dart';
import 'retry.dart';
import 'scheduler.dart';

/// The sync engine: a pure state machine. It never touches the network, the disk or the clock.
/// It receives events (see _shared/CONTRACT.md) and returns "effects" for the platform layer.
class Engine {
  Session? _session;
  String _net = 'offline';
  String _app = 'foreground';
  List<Op> _ops = [];
  List<Op> _dead = [];
  Map<String, Op> _reqs = {};
  int _n = 0;

  Ctx _ctx(int now) => Ctx(now, _session, _net, _ops);

  List<Json> handle(Json ev) {
    final fx = <Json>[];
    final t = (ev['t'] as num).toInt();
    switch (ev['ev'] as String) {
      case 'launch':
        final s = ev['session'] as Map?;
        _session = s == null ? null : Session(s['user'] as String, s['token'] as String);
        _net = (ev['net'] as String?) ?? 'offline';
        _app = (ev['app'] as String?) ?? 'foreground';
        final storage = <String, String>{};
        ((ev['storage'] as Map?) ?? const {}).forEach((k, v) => storage[k as String] = v as String);
        final restored = Outbox.restore(storage);
        _ops = restored.ops;
        _dead = restored.dead;
        _reqs = {};
        for (final op in _ops) {
          op.sending = false;
        }
        _pump(t, fx);
        break;
      case 'enqueue':
        final o = ev['op'] as Map;
        _ops.add(Op(
          jobId: o['jobId'] as String, kind: o['kind'] as String,
          payload: Map<String, dynamic>.from((o['payload'] as Map?) ?? const {}),
          owner: _session?.user, key: newUuid(),
        ));
        fx.addAll(Outbox.save(_ops, _dead, 'enqueue'));
        _pump(t, fx);
        break;
      case 'net':
        _net = ev['state'] as String;
        _pump(t, fx);
        break;
      case 'app':
        _app = ev['state'] as String;
        fx.addAll(Outbox.save(_ops, _dead, 'app:$_app'));
        break;
      case 'login':
        _session = Session(ev['user'] as String, ev['token'] as String);
        _pump(t, fx);
        break;
      case 'logout':
        _session = null;
        fx.addAll(Scheduler.plan(_ctx(t)));
        break;
      case 'wake':
        _pump(t, fx);
        break;
      case 'result':
        _onResult(t, ev, fx);
        break;
    }
    return fx;
  }

  void _pump(int t, List<Json> fx) {
    final s = _session;
    if (s != null && _net != 'offline') {
      for (final op in Dispatcher.nextBatch(_ops, _ctx(t))) {
        _send(s, op, fx);
      }
    }
    fx.addAll(Scheduler.plan(_ctx(t)));
  }

  void _send(Session s, Op op, List<Json> fx) {
    final reqId = 'r${++_n}';
    op.attempts += 1;
    op.sending = true;
    _reqs[reqId] = op;
    fx.add({
      'type': 'http', 'reqId': reqId, 'method': 'POST', 'path': '/v1/jobs/${op.jobId}/events',
      'headers': {'Authorization': 'Bearer ${s.token}', 'Idempotency-Key': Idempotency.keyFor(op)},
      'body': {'kind': op.kind, 'payload': op.payload},
    });
  }

  void _onResult(int t, Json ev, List<Json> fx) {
    final op = _reqs.remove(ev['reqId'] as String);
    if (op == null) return _pump(t, fx);
    op.sending = false;
    final status = (ev['status'] as num).toInt();
    if (status >= 200 && status < 300) {
      _ops.remove(op);
      fx.addAll(Outbox.save(_ops, _dead, 'result'));
      return _pump(t, fx);
    }
    final headers = <String, String>{};
    ((ev['headers'] as Map?) ?? const {}).forEach((k, v) => headers[k as String] = '$v');
    final d = Retry.decide(op, status, headers, t);
    if (d.isDead) {
      _ops.remove(op);
      _dead.add(op);
      fx.add({'type': 'surface', 'reason': 'rejected', 'jobId': op.jobId, 'kind': op.kind, 'detail': 'HTTP $status'});
    } else {
      op.nextAt = d.nextAt;
    }
    fx.addAll(Outbox.save(_ops, _dead, 'result'));
    _pump(t, fx);
  }
}
