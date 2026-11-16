import 'dart:convert';
import 'dart:math';

typedef Json = Map<String, dynamic>;

final Random _rng = Random.secure();

/// A random version-4 UUID (no package needed).
String newUuid() {
  final b = List<int>.generate(16, (_) => _rng.nextInt(256));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  String h(int i) => b[i].toRadixString(16).padLeft(2, '0');
  final s = List.generate(16, h).join();
  return '${s.substring(0, 8)}-${s.substring(8, 12)}-${s.substring(12, 16)}-${s.substring(16, 20)}-${s.substring(20)}';
}

String jsonString(Object? o) => jsonEncode(o);
Object? jsonParse(String s) => jsonDecode(s);

/// The person logged in on the device right now.
class Session {
  final String user;
  final String token;
  const Session(this.user, this.token);
}

/// One recorded operation waiting to be delivered.
class Op {
  final String jobId;
  final String kind;
  final Json payload;
  final String? owner;
  final String key;
  int attempts;
  int nextAt;
  bool sending = false;

  Op({required this.jobId, required this.kind, required this.payload, required this.owner, required this.key,
      this.attempts = 0, this.nextAt = 0});

  Json toJson() => {
        'jobId': jobId, 'kind': kind, 'payload': payload, 'owner': owner,
        'key': key, 'attempts': attempts, 'nextAt': nextAt,
      };

  static Op fromJson(Json m) => Op(
        jobId: m['jobId'] as String, kind: m['kind'] as String,
        payload: Map<String, dynamic>.from((m['payload'] as Map?) ?? const {}),
        owner: m['owner'] as String?, key: m['key'] as String,
        attempts: (m['attempts'] as num?)?.toInt() ?? 0, nextAt: (m['nextAt'] as num?)?.toInt() ?? 0,
      );
}

/// What the engine knows when it asks a policy module for a decision.
class Ctx {
  final int now;
  final Session? session;
  final String net;
  final List<Op> ops;
  const Ctx(this.now, this.session, this.net, this.ops);
}

/// Outcome of a failed request: retry no earlier than [nextAt], or give up ([isDead]).
class Decision {
  final bool isDead;
  final int nextAt;
  const Decision.retry(this.nextAt) : isDead = false;
  const Decision.dead()
      : isDead = true,
        nextAt = 0;
}
