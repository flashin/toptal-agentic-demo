import XCTest
@testable import FieldSyncEngine

// The given tests: the basic send path.
final class GivenTests: XCTestCase {
    private func launch(_ e: Engine, net: String = "wifi") {
        _ = e.handle(["ev": "launch", "t": 0, "storage": [String: Any](),
                      "session": ["user": "alice", "token": "tok-alice"], "net": net, "app": "foreground"])
    }
    private func enqueue(_ e: Engine, _ t: Int, _ kind: String) -> [[String: Any]] {
        e.handle(["ev": "enqueue", "t": t, "op": ["jobId": "J1", "kind": kind, "payload": [String: Any]()] as [String: Any]])
    }

    func testOnlineEnqueuedOperationIsSent() {
        let e = Engine(); launch(e)
        XCTAssertTrue(enqueue(e, 1000, "start").contains { $0["type"] as? String == "http" })
    }

    func testOfflineNothingIsSent() {
        let e = Engine(); launch(e, net: "offline")
        XCTAssertFalse(enqueue(e, 1000, "start").contains { $0["type"] as? String == "http" })
    }

    func testA200ClearsTheOperation() {
        let e = Engine(); launch(e)
        let http = enqueue(e, 1000, "start").first { $0["type"] as? String == "http" }!
        let fx = e.handle(["ev": "result", "t": 1400, "reqId": http["reqId"]!, "status": 200, "headers": [String: Any]()])
        XCTAssertFalse(fx.contains { $0["type"] as? String == "http" })
    }

    func testRequestsCarryBearerTokenAndIdempotencyKey() {
        let e = Engine(); launch(e)
        let http = enqueue(e, 1000, "start").first { $0["type"] as? String == "http" }!
        let h = http["headers"] as! [String: String]
        XCTAssertEqual(h["Authorization"], "Bearer tok-alice")
        XCTAssertFalse((h["Idempotency-Key"] ?? "").isEmpty)
    }
}
