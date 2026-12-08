import Foundation
import HealthKit

/// Runs one live indoor climbing workout on the Watch: start, live heart rate
/// and energy, end, save to Health. Nothing here talks to the network.
@MainActor
final class WorkoutManager: NSObject, ObservableObject {
    enum Phase: Equatable {
        case idle
        case starting
        case running
        case ending
        case summary
    }

    /// Lets the phone tell a Watch workout apart from its own (spec §4).
    static let sourceKey = "vekt.source"

    @Published private(set) var phase: Phase = .idle
    @Published private(set) var heartRate: Double?
    @Published private(set) var activeEnergy: Double = 0
    @Published private(set) var problem: String?
    @Published private(set) var summary: Summary?

    struct Summary: Equatable {
        let duration: TimeInterval
        let averageHeartRate: Double?
        let activeEnergy: Double
    }

    private let store = HKHealthStore()
    private var session: HKWorkoutSession?
    private var builder: HKLiveWorkoutBuilder?

    private static let heartRateType = HKQuantityType(.heartRate)
    private static let energyType = HKQuantityType(.activeEnergyBurned)
    private static let bpm = HKUnit.count().unitDivided(by: .minute())

    static let accessOff = "Health access is off for VEKT. Turn it on in Settings → Health on your iPhone."

    func elapsed(at date: Date) -> TimeInterval {
        builder?.elapsedTime(at: date) ?? 0
    }

    func start() {
        guard phase == .idle else { return }
        guard HKHealthStore.isHealthDataAvailable() else {
            problem = Self.accessOff
            return
        }
        problem = nil
        phase = .starting
        let share: Set<HKSampleType> = [HKObjectType.workoutType(), Self.heartRateType, Self.energyType]
        let read: Set<HKObjectType> = [Self.heartRateType, Self.energyType]
        store.requestAuthorization(toShare: share, read: read) { [weak self] _, _ in
            Task { @MainActor in self?.beginAfterAuthorization() }
        }
    }

    func end() {
        guard phase == .running, let session else { return }
        phase = .ending
        session.end()
    }

    func reset() {
        session = nil
        builder = nil
        heartRate = nil
        activeEnergy = 0
        summary = nil
        phase = .idle
    }

    private func beginAfterAuthorization() {
        // Saving the workout is the one thing we can't do without; read access is hidden by HealthKit.
        guard store.authorizationStatus(for: HKObjectType.workoutType()) == .sharingAuthorized else {
            fail(Self.accessOff)
            return
        }
        let configuration = HKWorkoutConfiguration()
        configuration.activityType = .climbing
        configuration.locationType = .indoor
        let session: HKWorkoutSession
        do {
            session = try HKWorkoutSession(healthStore: store, configuration: configuration)
        } catch {
            fail(error.localizedDescription)
            return
        }
        let builder = session.associatedWorkoutBuilder()
        builder.dataSource = HKLiveWorkoutDataSource(healthStore: store, workoutConfiguration: configuration)
        session.delegate = self
        builder.delegate = self
        self.session = session
        self.builder = builder

        let now = Date()
        session.startActivity(with: now)
        Task {
            do {
                try await builder.beginCollection(at: now)
                try await builder.addMetadata([
                    HKMetadataKeyIndoorWorkout: true,
                    Self.sourceKey: "watch",
                ])
                phase = .running
            } catch {
                fail(error.localizedDescription)
            }
        }
    }

    private func finish(at date: Date) {
        guard let builder else { return }
        Task {
            do {
                try await builder.endCollection(at: date)
                guard let workout = try await builder.finishWorkout() else {
                    fail("Couldn't save the workout.")
                    return
                }
                let average = builder.statistics(for: Self.heartRateType)?
                    .averageQuantity()?.doubleValue(for: Self.bpm)
                summary = Summary(duration: workout.duration, averageHeartRate: average, activeEnergy: activeEnergy)
                phase = .summary
            } catch {
                fail(error.localizedDescription)
            }
        }
    }

    private func fail(_ message: String) {
        session?.end()
        session = nil
        builder = nil
        problem = message
        phase = .idle
    }

    fileprivate func update(from statistics: HKStatistics) {
        switch statistics.quantityType {
        case Self.heartRateType:
            heartRate = statistics.mostRecentQuantity()?.doubleValue(for: Self.bpm)
        case Self.energyType:
            activeEnergy = statistics.sumQuantity()?.doubleValue(for: .kilocalorie()) ?? 0
        default:
            break
        }
    }
}

extension WorkoutManager: HKWorkoutSessionDelegate {
    nonisolated func workoutSession(
        _ workoutSession: HKWorkoutSession,
        didChangeTo toState: HKWorkoutSessionState,
        from fromState: HKWorkoutSessionState,
        date: Date
    ) {
        guard toState == .ended else { return }
        Task { @MainActor in
            // Only an End tap finishes the workout; a failed start ends without saving.
            if self.phase == .ending { self.finish(at: date) }
        }
    }

    nonisolated func workoutSession(_ workoutSession: HKWorkoutSession, didFailWithError error: Error) {
        Task { @MainActor in self.fail(error.localizedDescription) }
    }
}

extension WorkoutManager: HKLiveWorkoutBuilderDelegate {
    nonisolated func workoutBuilderDidCollectEvent(_ workoutBuilder: HKLiveWorkoutBuilder) {}

    nonisolated func workoutBuilder(_ workoutBuilder: HKLiveWorkoutBuilder, didCollectDataOf collectedTypes: Set<HKSampleType>) {
        let statistics = collectedTypes
            .compactMap { $0 as? HKQuantityType }
            .compactMap { workoutBuilder.statistics(for: $0) }
        Task { @MainActor in
            statistics.forEach { self.update(from: $0) }
        }
    }
}
