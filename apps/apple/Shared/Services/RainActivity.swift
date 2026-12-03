#if os(iOS)
import Foundation
import ActivityKit

/// Starts, updates and ends the "rain starting soon" Live Activity from the radar nowcast.
/// iOS only lets an app start a Live Activity while it's open; once running, background checks keep it updated.
enum RainActivity {
    static var enabled: Bool {
        get { UserDefaults.standard.object(forKey: "rainLiveActivity") as? Bool ?? true }
        set { UserDefaults.standard.set(newValue, forKey: "rainLiveActivity") }
    }

    static func update(for p: Place) async {
        let current = Activity<RainActivityAttributes>.activities.first
        guard enabled, ActivityAuthorizationInfo().areActivitiesEnabled else {
            if let current { await current.end(nil, dismissalPolicy: .immediate) }
            return
        }
        guard let url = URL(string: String(format: "%@/api/nowcast?lat=%.2f&lon=%.2f", AppConfig.webBase.absoluteString, (p.lat * 20).rounded() / 20, (p.lon * 20).rounded() / 20)),
              let data = try? await URLSession.shared.data(from: url).0,
              let j = try? JSONSerialization.jsonObject(with: data) as? [String: Any], j["error"] == nil else { return }
        let raining = j["raining"] as? Bool ?? false
        let starts = (j["startsIn"] as? NSNumber)?.intValue
        let state = RainActivityAttributes.ContentState(text: j["text"] as? String ?? "Rain nearby", startsIn: raining ? nil : starts,
                                                        raining: raining, peak: (j["peak"] as? NSNumber)?.intValue ?? 0, updated: .now)
        let content = ActivityContent(state: state, staleDate: Date(timeIntervalSinceNow: 20 * 60))
        let relevant = raining || (starts ?? 999) <= 60
        if relevant {
            if let current {
                await current.update(content)
            } else {
                _ = try? Activity.request(attributes: RainActivityAttributes(place: p.name), content: content, pushType: nil)
            }
        } else if let current {
            await current.end(ActivityContent(state: state, staleDate: nil), dismissalPolicy: .immediate)
        }
    }
}
#endif
