import Foundation
import FieldSyncEngine

// Process host: speaks the JSON-lines protocol in _shared/CONTRACT.md over stdin/stdout.
// One line in (an event), one line out ({"effects": [...]}). Do not put engine logic here.
let engine = Engine()
while let line = readLine() {
    if line.trimmingCharacters(in: .whitespaces).isEmpty { continue }
    guard let data = line.data(using: .utf8),
          let ev = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { continue }
    let fx = engine.handle(ev)
    let out = (try? JSONSerialization.data(withJSONObject: ["effects": fx])) ?? Data("{\"effects\":[]}".utf8)
    FileHandle.standardOutput.write(out)
    FileHandle.standardOutput.write(Data("\n".utf8))
}
