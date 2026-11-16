import 'dart:convert';
import 'dart:io';

import 'package:fieldco_sync/fieldco_sync.dart';

/// Process host: speaks the JSON-lines protocol in _shared/CONTRACT.md over stdin/stdout.
/// One line in (an event), one line out ({"effects": [...]}). Do not put engine logic here.
void main() {
  final engine = Engine();
  while (true) {
    final line = stdin.readLineSync();
    if (line == null) break;
    if (line.trim().isEmpty) continue;
    final fx = engine.handle(jsonDecode(line) as Map<String, dynamic>);
    stdout.writeln(jsonEncode({'effects': fx}));
  }
}
