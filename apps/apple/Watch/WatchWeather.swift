import Foundation
import CoreLocation

// Small, self-contained weather loader used by the Apple Watch and Apple TV apps.
// Open-Meteo for conditions and forecast, the National Weather Service for alerts, DopplerIQ for radar pictures.

struct WxNow {
    var temp: Double = 0, feels: Double = 0, hi: Double = 0, lo: Double = 0, wind: Double = 0, code: Int = 0, isDay = true
    var hours: [(time: Date, temp: Double, pop: Int, code: Int)] = []
    var days: [(date: Date, hi: Double, lo: Double, pop: Int, code: Int)] = []
    var alerts: [String] = []
    var rainText: String?
}

enum WxText {
    static func describe(_ c: Int) -> String {
        switch c {
        case 0: return "Clear"
        case 1, 2: return "Partly cloudy"
        case 3: return "Cloudy"
        case 45, 48: return "Fog"
        case 51...57: return "Drizzle"
        case 61...67, 80...82: return "Rain"
        case 71...77, 85, 86: return "Snow"
        case 95...99: return "Thunderstorms"
        default: return "—"
        }
    }
    static func symbol(_ c: Int, day: Bool = true) -> String {
        switch c {
        case 0: return day ? "sun.max.fill" : "moon.stars.fill"
        case 1, 2: return day ? "cloud.sun.fill" : "cloud.moon.fill"
        case 3: return "cloud.fill"
        case 45, 48: return "cloud.fog.fill"
        case 51...57: return "cloud.drizzle.fill"
        case 61...67, 80...82: return "cloud.rain.fill"
        case 71...77, 85, 86: return "cloud.snow.fill"
        case 95...99: return "cloud.bolt.rain.fill"
        default: return "cloud.fill"
        }
    }
}

enum WxLoader {
    static let web = "https://weather.dialcheck.io"
    private static func json(_ s: String, nws: Bool = false) async -> Any? {
        guard let u = URL(string: s) else { return nil }
        var r = URLRequest(url: u); r.timeoutInterval = 20
        if nws { r.setValue("application/geo+json", forHTTPHeaderField: "Accept"); r.setValue("DopplerIQ (support@dialcheck.io)", forHTTPHeaderField: "User-Agent") }
        guard let d = try? await URLSession.shared.data(for: r).0 else { return nil }
        return try? JSONSerialization.jsonObject(with: d)
    }
    private static func nums(_ a: Any?) -> [Double] { (a as? [Any] ?? []).map { ($0 as? NSNumber)?.doubleValue ?? 0 } }

    static func load(_ lat: Double, _ lon: Double) async -> WxNow {
        var w = WxNow()
        let om = String(format: "https://api.open-meteo.com/v1/forecast?latitude=%.3f&longitude=%.3f&timezone=auto&temperature_unit=fahrenheit&wind_speed_unit=mph&forecast_days=7&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,is_day&hourly=temperature_2m,precipitation_probability,weather_code&forecast_hours=12&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code", lat, lon)
        if let j = await json(om) as? [String: Any] {
            if let c = j["current"] as? [String: Any] {
                w.temp = (c["temperature_2m"] as? NSNumber)?.doubleValue ?? 0
                w.feels = (c["apparent_temperature"] as? NSNumber)?.doubleValue ?? w.temp
                w.code = (c["weather_code"] as? NSNumber)?.intValue ?? 0
                w.wind = (c["wind_speed_10m"] as? NSNumber)?.doubleValue ?? 0
                w.isDay = ((c["is_day"] as? NSNumber)?.intValue ?? 1) == 1
            }
            let iso = DateFormatter(); iso.dateFormat = "yyyy-MM-dd'T'HH:mm"
            if let tz = j["timezone"] as? String { iso.timeZone = TimeZone(identifier: tz) }
            if let h = j["hourly"] as? [String: Any], let times = h["time"] as? [String] {
                let t = nums(h["temperature_2m"]), p = nums(h["precipitation_probability"]), c = nums(h["weather_code"])
                for i in times.indices where i < t.count {
                    w.hours.append((iso.date(from: times[i]) ?? .now, t[i], Int(i < p.count ? p[i] : 0), Int(i < c.count ? c[i] : 0)))
                }
            }
            let df = DateFormatter(); df.dateFormat = "yyyy-MM-dd"
            if let dd = j["daily"] as? [String: Any], let times = dd["time"] as? [String] {
                let hi = nums(dd["temperature_2m_max"]), lo = nums(dd["temperature_2m_min"]), p = nums(dd["precipitation_probability_max"]), c = nums(dd["weather_code"])
                for i in times.indices where i < hi.count && i < lo.count {
                    w.days.append((df.date(from: times[i]) ?? .now, hi[i], lo[i], Int(i < p.count ? p[i] : 0), Int(i < c.count ? c[i] : 0)))
                }
                if let first = w.days.first { w.hi = first.hi; w.lo = first.lo }
            }
        }
        if let j = await json(String(format: "https://api.weather.gov/alerts/active?point=%.4f,%.4f", lat, lon), nws: true) as? [String: Any],
           let fs = j["features"] as? [[String: Any]] {
            w.alerts = fs.compactMap { ($0["properties"] as? [String: Any])?["event"] as? String }
        }
        if let j = await json(String(format: "%@/api/nowcast?lat=%.2f&lon=%.2f", web, (lat * 20).rounded() / 20, (lon * 20).rounded() / 20)) as? [String: Any], j["error"] == nil,
           (j["raining"] as? Bool == true) || j["startsIn"] is NSNumber {
            w.rainText = j["text"] as? String
        }
        return w
    }

    /// Radar picture with counties and warnings. `ago` in minutes before `now` (0 = latest).
    static func radarURL(_ lat: Double, _ lon: Double, w: Int, h: Int, span: Double, ago: Int = 0, now: Date = .now) -> URL? {
        var s = String(format: "%@/api/radmap?lat=%.1f&lon=%.1f&w=%d&h=%d&span=%.0f", web, lat, lon, w, h, span)
        if ago > 0 {
            let t = Date(timeIntervalSince1970: (floor(now.timeIntervalSince1970 / 300) * 300) - Double(ago * 60) - 300)
            let f = DateFormatter(); f.dateFormat = "yyyyMMddHHmm"; f.timeZone = TimeZone(identifier: "UTC"); f.locale = Locale(identifier: "en_US_POSIX")
            s += "&ts=" + f.string(from: t)
        } else {
            s += "&_=\(Int(now.timeIntervalSince1970 / 240))"
        }
        return URL(string: s)
    }
}

/// One-shot location with a fallback, for the Watch and TV apps.
final class OneLocation: NSObject, CLLocationManagerDelegate, ObservableObject {
    @Published var coord: CLLocationCoordinate2D?
    private let m = CLLocationManager()
    static let fallback = CLLocationCoordinate2D(latitude: 28.0836, longitude: -80.6081) // Melbourne, FL
    override init() {
        super.init()
        m.delegate = self
        m.desiredAccuracy = kCLLocationAccuracyKilometer
    }
    func start() {
        switch m.authorizationStatus {
        case .notDetermined: m.requestWhenInUseAuthorization()
        case .denied, .restricted: coord = Self.fallback
        default: m.requestLocation()
        }
    }
    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        switch manager.authorizationStatus {
        case .denied, .restricted: coord = Self.fallback
        case .notDetermined: break
        default: manager.requestLocation()
        }
    }
    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        if let l = locations.last { DispatchQueue.main.async { self.coord = l.coordinate } }
    }
    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        DispatchQueue.main.async { if self.coord == nil { self.coord = Self.fallback } }
    }
}
