import Capacitor
import Foundation
import HealthKit

// Apple Health for VEKT (spec docs/superpowers/specs/2026-12-06-apple-health-design.md §3).
// Writes a gym session as an indoor Climbing workout and reads heart rate in a session's window. Reads climbing
// workouts too, so a session the Watch (or another app) already recorded isn't saved a second time.
// Nothing here talks to the network: Health data stays on the phone. JS times are ms since 1970.
@objc(VektHealthPlugin)
public class VektHealthPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "VektHealthPlugin"
    public let jsName = "VektHealth"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestAuthorization", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saveWorkout", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "heartRate", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "overlappingWorkouts", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "deleteWorkout", returnType: CAPPluginReturnPromise),
    ]

    private let store = HKHealthStore()
    private let workoutType = HKObjectType.workoutType()
    private let heartRateType = HKQuantityType(.heartRate)

    /// HealthKit tells an app whether it may write a type, but never whether it may read one.
    private func currentStatus() -> String {
        guard HKHealthStore.isHealthDataAvailable() else { return "unavailable" }
        switch store.authorizationStatus(for: workoutType) {
        case .sharingAuthorized: return "authorized"
        case .sharingDenied: return "denied"
        default: return "notDetermined"
        }
    }

    private static func date(_ ms: Double) -> Date { Date(timeIntervalSince1970: ms / 1000) }

    @objc func status(_ call: CAPPluginCall) {
        call.resolve(["status": currentStatus()])
    }

    @objc func requestAuthorization(_ call: CAPPluginCall) {
        guard HKHealthStore.isHealthDataAvailable() else { return call.resolve(["status": "unavailable"]) }
        store.requestAuthorization(toShare: [workoutType], read: [heartRateType, workoutType]) { [weak self] _, error in
            if let error { return call.reject(error.localizedDescription) }
            call.resolve(["status": self?.currentStatus() ?? "unavailable"])
        }
    }

    @objc func saveWorkout(_ call: CAPPluginCall) {
        guard let syncId = call.getString("syncId"), let version = call.getInt("version"),
              let start = call.getDouble("start"), let end = call.getDouble("end"), end > start
        else { return call.reject("syncId, version, start and end (after start) are required") }
        let brand = call.getString("brand") ?? ""

        let config = HKWorkoutConfiguration()
        config.activityType = .climbing
        config.locationType = .indoor
        let builder = HKWorkoutBuilder(healthStore: store, configuration: config, device: .local())
        var metadata: [String: Any] = [
            HKMetadataKeyIndoorWorkout: true,
            // The same sync id with a higher version replaces the earlier workout instead of adding a second one.
            HKMetadataKeySyncIdentifier: syncId,
            HKMetadataKeySyncVersion: version,
        ]
        if !brand.isEmpty { metadata[HKMetadataKeyWorkoutBrandName] = brand }

        Task {
            do {
                try await builder.beginCollection(at: Self.date(start))
                try await builder.addMetadata(metadata)
                try await builder.endCollection(at: Self.date(end))
                _ = try await builder.finishWorkout()
                call.resolve()
            } catch {
                builder.discardWorkout()
                call.reject(error.localizedDescription)
            }
        }
    }

    @objc func heartRate(_ call: CAPPluginCall) {
        guard let start = call.getDouble("start"), let end = call.getDouble("end"), end > start
        else { return call.reject("start and end (after start) are required") }
        let window = HKQuery.predicateForSamples(withStart: Self.date(start), end: Self.date(end), options: [])
        let query = HKStatisticsQuery(quantityType: heartRateType, quantitySamplePredicate: window, options: [.discreteAverage, .discreteMax]) { _, stats, _ in
            // No samples, or read access refused (HealthKit can't tell them apart): an empty answer.
            let bpm = HKUnit.count().unitDivided(by: .minute())
            var out: [String: Any] = [:]
            if let avg = stats?.averageQuantity()?.doubleValue(for: bpm) { out["avg"] = Int(avg.rounded()) }
            if let max = stats?.maximumQuantity()?.doubleValue(for: bpm) { out["max"] = Int(max.rounded()) }
            call.resolve(out)
        }
        store.execute(query)
    }

    /// Climbing workouts from any app that overlap the window: `{ workouts: [{ start, end, syncId? }] }`.
    @objc func overlappingWorkouts(_ call: CAPPluginCall) {
        guard let start = call.getDouble("start"), let end = call.getDouble("end"), end > start
        else { return call.reject("start and end (after start) are required") }
        let predicate = NSCompoundPredicate(andPredicateWithSubpredicates: [
            HKQuery.predicateForWorkouts(activityPredicate: HKQuery.predicateForWorkoutActivities(workoutActivityType: .climbing)),
            // No options: any sample that overlaps the window.
            HKQuery.predicateForSamples(withStart: Self.date(start), end: Self.date(end), options: []),
        ])
        let query = HKSampleQuery(sampleType: workoutType, predicate: predicate, limit: HKObjectQueryNoLimit, sortDescriptors: nil) { _, samples, _ in
            // Read access refused looks the same as none: an empty list.
            let workouts: [[String: Any]] = (samples ?? []).map { s in
                var w: [String: Any] = ["start": s.startDate.timeIntervalSince1970 * 1000, "end": s.endDate.timeIntervalSince1970 * 1000]
                if let id = s.metadata?[HKMetadataKeySyncIdentifier] as? String { w["syncId"] = id }
                return w
            }
            call.resolve(["workouts": workouts])
        }
        store.execute(query)
    }

    /// Deletes this app's own workout with the sync id. HealthKit never lets it delete another app's samples.
    @objc func deleteWorkout(_ call: CAPPluginCall) {
        guard let syncId = call.getString("syncId") else { return call.reject("syncId is required") }
        let predicate = NSCompoundPredicate(andPredicateWithSubpredicates: [
            HKQuery.predicateForObjects(withMetadataKey: HKMetadataKeySyncIdentifier, allowedValues: [syncId]),
            HKQuery.predicateForObjects(from: HKSource.default()),
        ])
        store.deleteObjects(of: workoutType, predicate: predicate) { _, _, error in
            if let error { return call.reject(error.localizedDescription) }
            call.resolve()
        }
    }
}
