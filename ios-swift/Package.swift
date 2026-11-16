// swift-tools-version:5.7
// AUTHORED, NOT RUN: no Swift toolchain was available where this starter was written.
import PackageDescription

let package = Package(
    name: "FieldSync",
    platforms: [.macOS(.v12), .iOS(.v15)],
    products: [
        .library(name: "FieldSyncEngine", targets: ["FieldSyncEngine"]),
        .executable(name: "FieldSyncHost", targets: ["FieldSyncHost"]),
    ],
    targets: [
        .target(name: "FieldSyncEngine"),
        .executableTarget(name: "FieldSyncHost", dependencies: ["FieldSyncEngine"]),
        .testTarget(name: "FieldSyncEngineTests", dependencies: ["FieldSyncEngine"]),
    ]
)
