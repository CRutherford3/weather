// Shared by the app (starts and updates it) and the widget extension (draws it).
#if os(iOS)
import Foundation
import ActivityKit

/// "Rain starting in 12 min" on the Lock Screen and in the Dynamic Island.
struct RainActivityAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        var text: String          // "Moderate rain starting in about 12 min"
        var startsIn: Int?        // minutes, nil when it's already raining
        var raining: Bool
        var peak: Int             // strongest radar return expected (dBZ)
        var updated: Date
    }
    var place: String
}
#endif
