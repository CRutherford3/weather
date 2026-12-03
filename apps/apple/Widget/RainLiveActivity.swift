#if os(iOS)
import ActivityKit
import WidgetKit
import SwiftUI

/// Lock Screen and Dynamic Island view for the radar rain heads-up.
struct RainLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: RainActivityAttributes.self) { ctx in
            HStack(spacing: 12) {
                Image(systemName: ctx.state.raining ? "cloud.heavyrain.fill" : "cloud.rain.fill")
                    .font(.title2).foregroundStyle(.cyan)
                VStack(alignment: .leading, spacing: 2) {
                    Text(ctx.attributes.place).font(.caption).foregroundStyle(.secondary)
                    Text(ctx.state.text).font(.headline).lineLimit(2)
                    Text("DopplerIQ radar · updated \(ctx.state.updated, style: .time)").font(.caption2).foregroundStyle(.secondary)
                }
                Spacer(minLength: 4)
                Text(RainLiveActivity.badge(ctx.state)).font(.title3.bold()).monospacedDigit()
            }
            .padding()
            .activityBackgroundTint(Color.black.opacity(0.65))
            .activitySystemActionForegroundColor(.cyan)
        } dynamicIsland: { ctx in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Image(systemName: "cloud.rain.fill").font(.title2).foregroundStyle(.cyan)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Text(RainLiveActivity.badge(ctx.state)).font(.title3.bold()).monospacedDigit()
                }
                DynamicIslandExpandedRegion(.bottom) {
                    Text(ctx.state.text).font(.callout).lineLimit(2)
                }
            } compactLeading: {
                Image(systemName: "cloud.rain.fill").foregroundStyle(.cyan)
            } compactTrailing: {
                Text(RainLiveActivity.badge(ctx.state)).font(.caption.bold()).monospacedDigit()
            } minimal: {
                Image(systemName: "cloud.rain.fill").foregroundStyle(.cyan)
            }
        }
    }

    static func badge(_ s: RainActivityAttributes.ContentState) -> String {
        if s.raining { return "Now" }
        if let m = s.startsIn { return "\(m)m" }
        return ""
    }
}
#endif
