// AUTHORED, NOT RUN. The engine is a plain Kotlin/JVM module: no Android classes, so it is unit-testable
// and drivable by the harness. The Android app (android-app/) depends on it.
plugins {
    kotlin("jvm") version "2.0.21"
    application
}
repositories { mavenCentral() }
kotlin { jvmToolchain(17) }
application { mainClass.set("com.fieldco.sync.HostKt") }
tasks.register<JavaExec>("givenTests") {
    classpath = sourceSets["test"].runtimeClasspath
    mainClass.set("com.fieldco.sync.GivenTestsKt")
}
