import SwiftUI

@main
struct DopplerIQTVApp: App {
    var body: some Scene {
        WindowGroup { TVHome() }
    }
}

/// Big-screen radar loop with the current conditions, alerts and 7-day forecast beside it.
struct TVHome: View {
    @StateObject private var loc = OneLocation()
    @State private var wx: WxNow?
    @State private var frame = 6          // 0...6 -> 60, 50, ... 0 minutes ago
    @State private var span = 4.0
    @State private var now = Date()
    private let agos = [60, 50, 40, 30, 20, 10, 0]
    private let tick = Timer.publish(every: 0.8, on: .main, in: .common).autoconnect()

    var body: some View {
        HStack(spacing: 0) {
            ZStack(alignment: .bottomLeading) {
                Color.black
                if let c = loc.coord {
                    ZStack {   // keep every frame loaded so the loop doesn't flicker
                        ForEach(agos.indices, id: \.self) { i in
                            AsyncImage(url: WxLoader.radarURL(c.latitude, c.longitude, w: 1280, h: 1080, span: span, ago: agos[i], now: now)) { img in
                                img.resizable().scaledToFit()
                            } placeholder: { Color.clear }
                            .opacity(i == frame ? 1 : 0)
                        }
                    }
                }
                HStack(spacing: 18) {
                    Text(agos[frame] == 0 ? "Now" : "\(agos[frame]) min ago").font(.title3.bold())
                    Button("Zoom in") { span = max(1, span - 1) }
                    Button("Zoom out") { span = min(12, span + 1) }
                }
                .padding(30)
            }
            .frame(maxWidth: .infinity)
            .onReceive(tick) { _ in frame = (frame + 1) % agos.count }

            VStack(alignment: .leading, spacing: 18) {
                Text("DopplerIQ").font(.headline).foregroundStyle(.secondary)
                if let w = wx {
                    HStack {
                        Image(systemName: WxText.symbol(w.code, day: w.isDay)).symbolRenderingMode(.multicolor).font(.system(size: 64))
                        Text("\(Int(w.temp.rounded()))°").font(.system(size: 96, weight: .semibold, design: .rounded))
                    }
                    Text("\(WxText.describe(w.code)) · Feels \(Int(w.feels.rounded()))° · Wind \(Int(w.wind.rounded())) mph").font(.title3).foregroundStyle(.secondary)
                    ForEach(w.alerts.prefix(3), id: \.self) { a in
                        Label(a, systemImage: "exclamationmark.triangle.fill").font(.title3.bold()).foregroundStyle(.red)
                    }
                    if let r = w.rainText { Label(r, systemImage: "cloud.rain.fill").font(.title3).foregroundStyle(.cyan) }
                    Divider()
                    ForEach(Array(w.days.prefix(7).enumerated()), id: \.offset) { _, d in
                        HStack {
                            Text(d.date, format: .dateTime.weekday(.abbreviated)).frame(width: 90, alignment: .leading)
                            Image(systemName: WxText.symbol(d.code)).symbolRenderingMode(.multicolor).frame(width: 50)
                            Text(d.pop >= 20 ? "\(d.pop)%" : "").foregroundStyle(.cyan).frame(width: 70, alignment: .trailing)
                            Spacer()
                            Text("\(Int(d.lo.rounded()))°").foregroundStyle(.secondary)
                            Text("\(Int(d.hi.rounded()))°").bold().frame(width: 70, alignment: .trailing)
                        }.font(.title3)
                    }
                } else {
                    ProgressView()
                }
                Spacer()
            }
            .padding(50)
            .frame(width: 620)
            .background(Color(white: 0.08))
        }
        .ignoresSafeArea()
        .onAppear { loc.start() }
        .onChange(of: loc.coord?.latitude) { _, _ in Task { await refresh() } }
        .task {
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(300))
                now = Date()
                await refresh()
            }
        }
    }

    private func refresh() async {
        guard let c = loc.coord else { return }
        wx = await WxLoader.load(c.latitude, c.longitude)
    }
}
