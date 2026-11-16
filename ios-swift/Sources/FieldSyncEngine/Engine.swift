import Foundation

/// The sync engine: a pure state machine. It never touches the network, the disk or the clock.
/// It receives events (see _shared/CONTRACT.md) and returns "effects" for the platform layer.
public final class Engine {
    private var session: Session?
    private var net = "offline"
    private var app = "foreground"
    private var ops: [Op] = []
    private var dead: [Op] = []
    private var reqs: [String: Op] = [:]
    private var n = 0

    public init() {}

    private func ctx(_ now: Int64) -> Ctx { Ctx(now: now, session: session, net: net, ops: ops) }

    public func handle(_ ev: JSON) -> [JSON] {
        var fx: [JSON] = []
        let t = num(ev["t"])
        switch (ev["ev"] as? String) ?? "" {
        case "launch":
            if let s = ev["session"] as? JSON, let u = s["user"] as? String, let tok = s["token"] as? String {
                session = Session(user: u, token: tok)
            } else { session = nil }
            net = (ev["net"] as? String) ?? "offline"
            app = (ev["app"] as? String) ?? "foreground"
            let storage = (ev["storage"] as? [String: Any] ?? [:]).compactMapValues { $0 as? String }
            let restored = Outbox.restore(storage)
            ops = restored.ops
            dead = restored.dead
            reqs = [:]
            for op in ops { op.sending = false }
            pump(t, &fx)
        case "enqueue":
            guard let o = ev["op"] as? JSON, let jobId = o["jobId"] as? String, let kind = o["kind"] as? String else { break }
            ops.append(Op(jobId: jobId, kind: kind, payload: (o["payload"] as? JSON) ?? [:],
                          owner: session?.user, key: UUID().uuidString))
            fx += Outbox.save(ops, dead, "enqueue")
            pump(t, &fx)
        case "net":
            net = (ev["state"] as? String) ?? net
            pump(t, &fx)
        case "app":
            app = (ev["state"] as? String) ?? app
            fx += Outbox.save(ops, dead, "app:" + app)
        case "login":
            session = Session(user: (ev["user"] as? String) ?? "", token: (ev["token"] as? String) ?? "")
            pump(t, &fx)
        case "logout":
            session = nil
            fx += Scheduler.plan(ctx(t))
        case "wake":
            pump(t, &fx)
        case "result":
            onResult(t, ev, &fx)
        default:
            break
        }
        return fx
    }

    private func pump(_ t: Int64, _ fx: inout [JSON]) {
        if let s = session, net != "offline" {
            for op in Dispatcher.nextBatch(ops, ctx(t)) { send(s, op, &fx) }
        }
        fx += Scheduler.plan(ctx(t))
    }

    private func send(_ s: Session, _ op: Op, _ fx: inout [JSON]) {
        n += 1
        let reqId = "r\(n)"
        op.attempts += 1
        op.sending = true
        reqs[reqId] = op
        fx.append([
            "type": "http", "reqId": reqId, "method": "POST", "path": "/v1/jobs/\(op.jobId)/events",
            "headers": ["Authorization": "Bearer \(s.token)", "Idempotency-Key": Idempotency.keyFor(op)],
            "body": ["kind": op.kind, "payload": op.payload] as JSON,
        ])
    }

    private func onResult(_ t: Int64, _ ev: JSON, _ fx: inout [JSON]) {
        guard let reqId = ev["reqId"] as? String, let op = reqs.removeValue(forKey: reqId) else { return pump(t, &fx) }
        op.sending = false
        let status = Int(num(ev["status"]))
        if status >= 200 && status < 300 {
            ops.removeAll { $0 === op }
            fx += Outbox.save(ops, dead, "result")
            return pump(t, &fx)
        }
        var headers: [String: String] = [:]
        for (k, v) in (ev["headers"] as? JSON) ?? [:] { headers[k] = "\(v)" }
        switch Retry.decide(op, status, headers, t) {
        case .dead:
            ops.removeAll { $0 === op }
            dead.append(op)
            fx.append(["type": "surface", "reason": "rejected", "jobId": op.jobId, "kind": op.kind, "detail": "HTTP \(status)"])
        case .retry(let nextAt):
            op.nextAt = nextAt
        }
        fx += Outbox.save(ops, dead, "result")
        pump(t, &fx)
    }
}
