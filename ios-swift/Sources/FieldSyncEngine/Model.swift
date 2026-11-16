import Foundation

public typealias JSON = [String: Any]

func num(_ v: Any?) -> Int64 { (v as? NSNumber)?.int64Value ?? 0 }

func jsonString(_ obj: Any) -> String {
    guard let d = try? JSONSerialization.data(withJSONObject: obj, options: []),
          let s = String(data: d, encoding: .utf8) else { return "[]" }
    return s
}

func jsonParse(_ s: String) -> Any? {
    guard let d = s.data(using: .utf8) else { return nil }
    return try? JSONSerialization.jsonObject(with: d, options: [])
}

/// The person logged in on the device right now.
struct Session {
    let user: String
    let token: String
}

/// One recorded operation waiting to be delivered.
final class Op {
    let jobId: String
    let kind: String
    let payload: JSON
    let owner: String?
    let key: String
    var attempts: Int
    var nextAt: Int64
    var sending = false

    init(jobId: String, kind: String, payload: JSON, owner: String?, key: String, attempts: Int = 0, nextAt: Int64 = 0) {
        self.jobId = jobId; self.kind = kind; self.payload = payload
        self.owner = owner; self.key = key; self.attempts = attempts; self.nextAt = nextAt
    }

    func toJSON() -> JSON {
        ["jobId": jobId, "kind": kind, "payload": payload, "owner": owner.map { $0 as Any } ?? NSNull(),
         "key": key, "attempts": attempts, "nextAt": nextAt]
    }

    static func from(_ m: JSON) -> Op? {
        guard let jobId = m["jobId"] as? String, let kind = m["kind"] as? String, let key = m["key"] as? String else { return nil }
        return Op(jobId: jobId, kind: kind, payload: (m["payload"] as? JSON) ?? [:], owner: m["owner"] as? String,
                  key: key, attempts: Int(num(m["attempts"])), nextAt: num(m["nextAt"]))
    }
}

/// What the engine knows when it asks a policy module for a decision.
struct Ctx {
    let now: Int64
    let session: Session?
    let net: String
    let ops: [Op]
}

/// Outcome of a failed request.
enum Decision {
    case retry(nextAt: Int64)
    case dead
}
