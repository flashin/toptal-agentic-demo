import 'package:fieldco_sync/fieldco_sync.dart';
import 'package:test/test.dart';

// The given tests: the basic send path.
void launch(Engine e, {String net = 'wifi'}) => e.handle({
      'ev': 'launch', 't': 0, 'storage': <String, dynamic>{},
      'session': {'user': 'alice', 'token': 'tok-alice'}, 'net': net, 'app': 'foreground',
    });

List<Map<String, dynamic>> enqueue(Engine e, int t, String kind) => e.handle({
      'ev': 'enqueue', 't': t, 'op': {'jobId': 'J1', 'kind': kind, 'payload': <String, dynamic>{}},
    });

void main() {
  test('online: an enqueued operation is sent', () {
    final e = Engine();
    launch(e);
    expect(enqueue(e, 1000, 'start').any((f) => f['type'] == 'http'), isTrue);
  });

  test('offline: nothing is sent', () {
    final e = Engine();
    launch(e, net: 'offline');
    expect(enqueue(e, 1000, 'start').any((f) => f['type'] == 'http'), isFalse);
  });

  test('a 200 clears the operation (no further requests)', () {
    final e = Engine();
    launch(e);
    final http = enqueue(e, 1000, 'start').firstWhere((f) => f['type'] == 'http');
    final fx = e.handle({'ev': 'result', 't': 1400, 'reqId': http['reqId'], 'status': 200, 'headers': <String, dynamic>{}});
    expect(fx.any((f) => f['type'] == 'http'), isFalse);
  });

  test('requests carry a bearer token and an Idempotency-Key', () {
    final e = Engine();
    launch(e);
    final http = enqueue(e, 1000, 'start').firstWhere((f) => f['type'] == 'http');
    final h = http['headers'] as Map;
    expect(h['Authorization'], 'Bearer tok-alice');
    expect((h['Idempotency-Key'] as String).isNotEmpty, isTrue);
  });
}
