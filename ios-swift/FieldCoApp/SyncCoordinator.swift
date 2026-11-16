// AUTHORED, NOT RUN, NOT PART OF THE SWIFT PACKAGE. It shows how the engine's effects map to iOS.
//   persist  -> write a file atomically (Data.write(options: .atomic)) or a SwiftData/Core Data save
//   http     -> URLSession with timeoutIntervalForRequest; URLError -> status 0
//   schedule -> BGAppRefreshTaskRequest / BGProcessingTaskRequest (requiresNetworkConnectivity) with earliestBeginDate
//   cancel   -> BGTaskScheduler.shared.cancel(taskRequestWithIdentifier:)
// iOS decides when a BGTask actually runs (often hours later, never if the user force-quits the app):
// the harness models a punctual OS, a real device does not.
import BackgroundTasks
import Network
import FieldSyncEngine

final class SyncCoordinator {
    private let engine = Engine()
    private let monitor = NWPathMonitor()

    func start(storage: [String: String], session: [String: Any]?) {
        BGTaskScheduler.shared.register(forTaskWithIdentifier: "com.fieldco.sync", using: nil) { task in
            self.apply(self.engine.handle(["ev": "wake", "t": Int(Date().timeIntervalSince1970 * 1000), "id": "sync"]))
            task.setTaskCompleted(success: true)
        }
        monitor.pathUpdateHandler = { path in
            let state = path.status != .satisfied ? "offline" : (path.usesInterfaceType(.wifi) ? "wifi" : "cellular")
            self.apply(self.engine.handle(["ev": "net", "t": Int(Date().timeIntervalSince1970 * 1000), "state": state]))
        }
        monitor.start(queue: .main)
    }

    private func apply(_ effects: [[String: Any]]) { /* carry out persist / http / schedule / cancel / surface */ }
}
