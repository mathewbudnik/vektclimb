import SwiftUI

/// The one rationed indigo (dark-mode `--indigo`, #7C1FFF), on the Start button only.
private let vektIndigo = Color(red: 0x7C / 255, green: 0x1F / 255, blue: 0xFF / 255)

struct ContentView: View {
    @EnvironmentObject private var workout: WorkoutManager

    var body: some View {
        switch workout.phase {
        case .idle, .starting:
            StartView()
        case .running, .ending:
            LiveView()
        case .summary:
            SummaryView()
        }
    }
}

private struct StartView: View {
    @EnvironmentObject private var workout: WorkoutManager

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                Text("VEKT")
                    .font(.headline)
                Button {
                    workout.start()
                } label: {
                    Text(workout.phase == .starting ? "Starting…" : "Start climbing")
                        .font(.body.weight(.semibold))
                        .frame(maxWidth: .infinity)
                }
                .tint(vektIndigo)
                .buttonStyle(.borderedProminent)
                .disabled(workout.phase == .starting)
                Text("Indoor climbing workout, saved to Apple Health.")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                if let problem = workout.problem {
                    Text(problem)
                        .font(.footnote)
                        .foregroundStyle(.orange)
                }
            }
        }
    }
}

private struct LiveView: View {
    @EnvironmentObject private var workout: WorkoutManager

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            TimelineView(.periodic(from: .now, by: 1)) { context in
                Text(Format.elapsed(workout.elapsed(at: context.date)))
                    .font(.system(.title2, design: .rounded).monospacedDigit().weight(.semibold))
                    .foregroundStyle(.yellow)
            }
            Label {
                Text("\(Format.bpm(workout.heartRate)) bpm")
                    .monospacedDigit()
            } icon: {
                Image(systemName: "heart.fill").foregroundStyle(.red)
            }
            .font(.title3)
            Text("\(Format.kcal(workout.activeEnergy)) kcal")
                .font(.title3)
                .monospacedDigit()
            Spacer(minLength: 6)
            Button(role: .destructive) {
                workout.end()
            } label: {
                Text(workout.phase == .ending ? "Saving…" : "End")
                    .frame(maxWidth: .infinity)
            }
            .disabled(workout.phase == .ending)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

private struct SummaryView: View {
    @EnvironmentObject private var workout: WorkoutManager

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 6) {
                Text("Saved to Health")
                    .font(.headline)
                if let summary = workout.summary {
                    Text(Format.duration(summary.duration))
                        .font(.title3)
                    if summary.averageHeartRate != nil {
                        Text("avg \(Format.bpm(summary.averageHeartRate)) bpm")
                    }
                    Text("\(Format.kcal(summary.activeEnergy)) kcal")
                }
                Button("Done") { workout.reset() }
                    .padding(.top, 6)
            }
        }
    }
}
