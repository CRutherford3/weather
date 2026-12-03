import SwiftUI

@main
struct DopplerIQWatchApp: App {
    var body: some Scene {
        WindowGroup { WatchHome() }
    }
}

struct WatchHome: View {
    @StateObject private var loc = OneLocation()
    @State private var wx: WxNow?
    @State private var loading = false

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 10) {
                    if let w = wx {
                        HStack(alignment: .center) {
                            Image(systemName: WxText.symbol(w.code, day: w.isDay)).symbolRenderingMode(.multicolor).font(.title2)
                            Text("\(Int(w.temp.rounded()))°").font(.system(size: 40, weight: .semibold, design: .rounded))
                        }
                        Text("\(WxText.describe(w.code)) · H \(Int(w.hi.rounded()))° L \(Int(w.lo.rounded()))°").font(.footnote).foregroundStyle(.secondary)
                        ForEach(w.alerts.prefix(3), id: \.self) { a in
                            Label(a, systemImage: "exclamationmark.triangle.fill").font(.footnote.bold()).foregroundStyle(.red)
                        }
                        if let r = w.rainText {
                            Label(r, systemImage: "cloud.rain.fill").font(.footnote).foregroundStyle(.cyan)
                        }
                        if let c = loc.coord, let u = WxLoader.radarURL(c.latitude, c.longitude, w: 360, h: 360, span: 3) {
                            NavigationLink { WatchRadar(lat: c.latitude, lon: c.longitude) } label: {
                                AsyncImage(url: u) { $0.resizable().scaledToFit() } placeholder: { Color.black.frame(height: 120) }
                                    .clipShape(RoundedRectangle(cornerRadius: 10))
                            }.buttonStyle(.plain)
                        }
                        Text("Next hours").font(.footnote.bold()).padding(.top, 4)
                        ForEach(Array(w.hours.prefix(6).enumerated()), id: \.offset) { _, h in
                            HStack {
                                Text(h.time, format: .dateTime.hour()).frame(width: 44, alignment: .leading)
                                Image(systemName: WxText.symbol(h.code)).symbolRenderingMode(.multicolor)
                                Spacer()
                                if h.pop >= 20 { Text("\(h.pop)%").foregroundStyle(.cyan).font(.caption) }
                                Text("\(Int(h.temp.rounded()))°")
                            }.font(.footnote)
                        }
                    } else {
                        ProgressView("Loading…")
                    }
                }
                .padding(.horizontal, 4)
            }
            .navigationTitle("DopplerIQ")
        }
        .onAppear { loc.start() }
        .onChange(of: loc.coord?.latitude) { _, _ in Task { await refresh() } }
        .task {
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(600))
                await refresh()
            }
        }
    }

    private func refresh() async {
        guard let c = loc.coord, !loading else { return }
        loading = true
        wx = await WxLoader.load(c.latitude, c.longitude)
        loading = false
    }
}

/// Full-screen radar; the Digital Crown zooms out.
struct WatchRadar: View {
    let lat: Double, lon: Double
    @State private var span = 3.0
    var body: some View {
        VStack {
            if let u = WxLoader.radarURL(lat, lon, w: 400, h: 400, span: span) {
                AsyncImage(url: u) { $0.resizable().scaledToFit() } placeholder: { ProgressView() }
            }
            Text("\(Int(span * 69)) miles across").font(.caption2).foregroundStyle(.secondary)
        }
        .focusable()
        .digitalCrownRotation($span, from: 1, through: 10, by: 1, sensitivity: .low, isContinuous: false, isHapticFeedbackEnabled: true)
        .navigationTitle("Radar")
    }
}
