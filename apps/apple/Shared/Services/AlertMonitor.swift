import Foundation
import UserNotifications
#if os(iOS)
import BackgroundTasks
#endif

/// Plus: notifications for your location and saved places.
/// - New NWS warnings (tornado, severe thunderstorm, flash flood, hurricane, winter storm...)
/// - Emergency messages (evacuations, shelter in place, child abduction, civil danger...)
/// - "Rain starting soon" at your location, from radar storm motion (15-minute forecast as a backup)
/// - Large hail estimated by radar, new or strengthening tropical storms, and nearby earthquakes
/// Checks run when the app opens, every few minutes while it's open, and in the background on iPhone and iPad
/// (iOS decides exactly when, usually every 15 to 30 minutes).
enum AlertMonitor {
    static let taskID = "io.dialcheck.weather.alerts"
    private static let d = UserDefaults.standard

    /// The user's switch in Settings.
    static var isOn: Bool {
        get { d.bool(forKey: "alertsOn") }
        set { d.set(newValue, forKey: "alertsOn") }
    }
    /// Written by Store whenever the plan changes, so background checks know without StoreKit.
    static var planAllows: Bool { d.integer(forKey: "planLevel") >= Plan.plus.rawValue }
    static var active: Bool { isOn && planAllows }

    /// Ask for permission and turn alerts on. Returns false if the user said no.
    static func enable() async -> Bool {
        let c = UNUserNotificationCenter.current()
        // .criticalAlert only takes effect once Apple grants the Critical Alerts entitlement; until then it's ignored.
        let ok = (try? await c.requestAuthorization(options: [.alert, .sound, .badge, .criticalAlert])) ?? false
        isOn = ok
        if ok { schedule(); await check() }
        return ok
    }
    static func disable() { isOn = false }

    // MARK: background refresh (iPhone / iPad)

    /// Call once at launch, before the app finishes launching.
    static func register() {
        #if os(iOS)
        BGTaskScheduler.shared.register(forTaskWithIdentifier: taskID, using: nil) { task in
            guard let task = task as? BGAppRefreshTask else { return }
            schedule()   // queue the next one
            let work = Task { await check(); task.setTaskCompleted(success: true) }
            task.expirationHandler = { work.cancel() }
        }
        #endif
    }

    static func schedule() {
        #if os(iOS)
        guard active else { return }
        let r = BGAppRefreshTaskRequest(identifier: taskID)
        r.earliestBeginDate = Date(timeIntervalSinceNow: 15 * 60)
        try? BGTaskScheduler.shared.submit(r)
        #endif
    }

    // MARK: the check

    private static func places() -> [Place] {
        func load<T: Decodable>(_ k: String) -> T? { d.data(forKey: k).flatMap { try? JSONDecoder().decode(T.self, from: $0) } }
        var out: [Place] = []
        if let home: Place = load("place") { out.append(home) }
        for p in (load("favorites") as [Place]? ?? []) where !out.contains(where: { abs($0.lat - p.lat) < 0.02 && abs($0.lon - p.lon) < 0.02 }) { out.append(p) }
        return Array(out.prefix(10))
    }

    static func check() async {
        guard active else { return }
        let all = places()
        var seen = Set(d.stringArray(forKey: "alertsSeen") ?? [])
        for p in all {
            guard let url = URL(string: String(format: "https://api.weather.gov/alerts/active?point=%.4f,%.4f", p.lat, p.lon)) else { continue }
            var req = URLRequest(url: url)
            req.setValue(AppConfig.userAgent, forHTTPHeaderField: "User-Agent")
            req.setValue("application/geo+json", forHTTPHeaderField: "Accept")
            req.timeoutInterval = 20
            guard let data = try? await URLSession.shared.data(for: req).0,
                  let j = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                  let feats = j["features"] as? [[String: Any]] else { continue }
            for f in feats {
                guard let pr = f["properties"] as? [String: Any], let id = pr["id"] as? String, let ev = pr["event"] as? String,
                      !seen.contains(id), AlertPrefs.wants(ev) else { continue }
                seen.insert(id)
                // quiet hours: only life-threatening warnings come through
                if AlertPrefs.isQuiet(), !AlertPrefs.breakThrough.contains(ev) { continue }
                let body = (pr["headline"] as? String) ?? String(((pr["description"] as? String) ?? "").prefix(160))
                let critical = ev == "Tornado Warning" || ev == "Extreme Wind Warning" || ev.contains("Flash Flood Emergency") || AlertCategory.emergency.events.contains(ev)
                await post(id: id, title: "\(ev) · \(p.name)", body: body, critical: critical)
            }
        }
        d.set(Array(seen.suffix(300)), forKey: "alertsSeen")
        if let home = all.first { await rainSoon(home) }
        if AlertPrefs.wants(AlertPrefs.hailEvent) { await hail(all) }
        if AlertPrefs.wants(AlertPrefs.tropicsEvent) { await tropics() }
        if AlertPrefs.wants(AlertPrefs.quakeEvent) { await quakes(all) }
        #if os(iOS)
        if let home = all.first { await RainActivity.update(for: home) }
        #endif
    }

    private static func getJSON(_ s: String) async -> [String: Any]? {
        guard let url = URL(string: s) else { return nil }
        var req = URLRequest(url: url); req.timeoutInterval = 20
        req.setValue(AppConfig.userAgent, forHTTPHeaderField: "User-Agent")
        guard let data = try? await URLSession.shared.data(for: req).0 else { return nil }
        return try? JSONSerialization.jsonObject(with: data) as? [String: Any]
    }

    /// Radar-estimated hail of 1 inch or more within about 10 miles of a place, once an hour per place.
    private static func hail(_ all: [Place]) async {
        guard !AlertPrefs.isQuiet() else { return }
        var last = (d.dictionary(forKey: "hailSent") as? [String: Double]) ?? [:]
        for p in all {
            guard let j = await getJSON(String(format: "%@/api/hail?lat=%.1f&lon=%.1f&km=20", AppConfig.webBase.absoluteString, p.lat, p.lon)),
                  let inches = (j["inches"] as? NSNumber)?.doubleValue, inches >= 1 else { continue }
            let k = String(format: "%.2f,%.2f", p.lat, p.lon), now = Date().timeIntervalSince1970
            if let t = last[k], now - t < 3600 { continue }
            last[k] = now
            await post(id: "hail-\(k)", title: "Hail near \(p.name)", body: String(format: "Radar estimates hail up to %.1f inches within about 10 miles in the last hour.", inches), critical: false)
        }
        d.set(last, forKey: "hailSent")
    }

    /// A new tropical system, or one that strengthens (depression, storm, hurricane).
    private static func tropics() async {
        guard let j = await getJSON("https://www.nhc.noaa.gov/CurrentStorms.json"), let storms = j["activeStorms"] as? [[String: Any]] else { return }
        let rank: [String: Int] = ["TD": 1, "PTC": 1, "STD": 1, "TS": 2, "STS": 2, "HU": 3]
        let prev = d.dictionary(forKey: "tropicsSeen") as? [String: Int]
        var next: [String: Int] = [:]
        for s in storms {
            guard let id = s["id"] as? String else { continue }
            let cls = s["classification"] as? String ?? "", name = s["name"] as? String ?? "Storm", r = rank[cls] ?? 1
            next[id] = r
            let kind = cls == "HU" ? "Hurricane" : cls.contains("TS") ? "Tropical Storm" : cls == "PTC" ? "Potential Tropical Cyclone" : "Tropical Depression"
            guard let prev else { continue }   // first run: just remember what's out there
            if prev[id] == nil {
                await post(id: "trop-\(id)", title: "New \(kind): \(name)", body: "The National Hurricane Center is now tracking \(kind) \(name).", critical: false)
            } else if let old = prev[id], r > old {
                await post(id: "trop-\(id)-\(r)", title: "\(name) is now a \(kind)", body: "\(name) strengthened.", critical: false)
            }
        }
        d.set(next, forKey: "tropicsSeen")
    }

    /// Magnitude 4.5+ within 250 miles, or 3+ within 50 miles, in the last 3 hours.
    private static func quakes(_ all: [Place]) async {
        guard let j = await getJSON("https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson"), let fs = j["features"] as? [[String: Any]] else { return }
        var seen = Set(d.stringArray(forKey: "quakesSeen") ?? [])
        func miles(_ a: Double, _ b: Double, _ c: Double, _ e: Double) -> Double {
            let x = (c - a) * .pi / 180, y = (e - b) * .pi / 180
            let h = sin(x / 2) * sin(x / 2) + cos(a * .pi / 180) * cos(c * .pi / 180) * sin(y / 2) * sin(y / 2)
            return 2 * 3959 * asin(min(1, sqrt(h)))
        }
        for f in fs {
            guard let id = f["id"] as? String, !seen.contains(id), let pr = f["properties"] as? [String: Any],
                  let mag = (pr["mag"] as? NSNumber)?.doubleValue, let time = (pr["time"] as? NSNumber)?.doubleValue,
                  Date().timeIntervalSince1970 * 1000 - time < 3 * 3600 * 1000,
                  let g = f["geometry"] as? [String: Any], let c = g["coordinates"] as? [Any], c.count >= 2,
                  let qlon = (c[0] as? NSNumber)?.doubleValue, let qlat = (c[1] as? NSNumber)?.doubleValue else { continue }
            if let p = all.first(where: { let m = miles($0.lat, $0.lon, qlat, qlon); return (mag >= 4.5 && m <= 250) || (mag >= 3 && m <= 50) }) {
                seen.insert(id)
                await post(id: "quake-\(id)", title: String(format: "Earthquake M%.1f near %@", mag, p.name), body: pr["place"] as? String ?? "", critical: false)
            }
        }
        d.set(Array(seen.suffix(200)), forKey: "quakesSeen")
    }

    /// One heads-up per dry spell when rain is expected within 45 minutes.
    private static func rainSoon(_ p: Place) async {
        let level = AlertPrefs.rainLevel
        guard level != .off, !AlertPrefs.isQuiet() else { return }
        // Radar first (US): storm motion gives the arrival time to within a few minutes
        if let j = await getJSON(String(format: "%@/api/nowcast?lat=%.2f&lon=%.2f", AppConfig.webBase.absoluteString, (p.lat * 20).rounded() / 20, (p.lon * 20).rounded() / 20)), j["error"] == nil {
            let raining = j["raining"] as? Bool ?? false, starts = (j["startsIn"] as? NSNumber)?.intValue
            let warned = d.bool(forKey: "rainWarned")
            if !raining, let starts, starts <= 45, !warned {
                await post(id: "rain", title: "Rain starting soon · \(p.name)", body: (j["text"] as? String ?? "Rain is on the way") + ".", critical: false)
                d.set(true, forKey: "rainWarned")
            } else if !raining, starts == nil {
                d.set(false, forKey: "rainWarned")
            }
            return
        }
        guard let url = URL(string: String(format: "https://api.open-meteo.com/v1/forecast?latitude=%.3f&longitude=%.3f&minutely_15=precipitation&forecast_minutely_15=4&past_minutely_15=1", p.lat, p.lon)),
              let data = try? await URLSession.shared.data(from: url).0,
              let j = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let m = j["minutely_15"] as? [String: Any], let pr = (m["precipitation"] as? [Any])?.map({ ($0 as? NSNumber)?.doubleValue ?? 0 }),
              !pr.isEmpty else { return }
        let now = pr[0], soon = pr.dropFirst().firstIndex { $0 >= level.threshold }
        let warned = d.bool(forKey: "rainWarned")
        if now < level.threshold, let soon, !warned {
            await post(id: "rain", title: "Rain starting soon · \(p.name)", body: "Rain is expected within about \(soon * 15) minutes.", critical: false)
            d.set(true, forKey: "rainWarned")
        } else if now < level.threshold, soon == nil {
            d.set(false, forKey: "rainWarned")
        }
    }

    private static func post(id: String, title: String, body: String, critical: Bool) async {
        let c = UNMutableNotificationContent()
        c.title = title; c.body = body
        c.sound = .default
        #if os(iOS)
        if critical {
            c.interruptionLevel = .timeSensitive
            // Critical alerts (sound even on silent) need Apple's entitlement; settings say whether it was granted
            let s = await UNUserNotificationCenter.current().notificationSettings()
            if s.criticalAlertSetting == .enabled { c.interruptionLevel = .critical; c.sound = .defaultCritical }
        }
        #endif
        try? await UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: id, content: c, trigger: nil))
    }
}
