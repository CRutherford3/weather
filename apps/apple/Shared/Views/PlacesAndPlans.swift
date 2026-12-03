import SwiftUI
import StoreKit

/// Search for a place, plus saved places.
struct SearchView: View {
    @EnvironmentObject var state: AppState
    @Environment(\.dismiss) private var dismiss
    @State private var q = ""
    @State private var results: [Place] = []

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Button { Task { await state.useMyLocation(); dismiss() } } label: { Label("My location", systemImage: "location.fill") }
                }
                if !results.isEmpty {
                    Section("Results") {
                        ForEach(results) { p in Button(p.name) { state.select(p); dismiss() } }
                    }
                }
                if !state.favorites.isEmpty {
                    Section("My places") {
                        ForEach(state.favorites) { p in Button { state.select(p); dismiss() } label: { Label(p.name, systemImage: "star.fill") } }
                            .onDelete { state.favorites.remove(atOffsets: $0) }
                    }
                }
            }
            .searchable(text: $q, prompt: "City, town or ZIP")
            .task(id: q) {
                let term = q.trimmingCharacters(in: .whitespaces)
                guard term.count >= 2 else { results = []; return }
                try? await Task.sleep(nanoseconds: 250_000_000)
                results = await WeatherService.shared.search(term)
            }
            .navigationTitle("Places")
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } } }
        }
        #if os(macOS)
        .frame(width: 440, height: 540)
        #endif
    }
}

/// Ad slot. Shows a house ad until Google AdMob is connected (iPhone/iPad only; AdMob doesn't support Mac).
/// House ads rotate: ClaimSheet, DialCheck, DopplerIQ Plus.
struct AdBanner: View {
    enum Kind { case banner, inline }
    enum House { case claimSheet, dialCheck, plus }
    var kind: Kind
    @EnvironmentObject var store: Store
    @Environment(\.openURL) private var openURL
    @State private var showPlans = false
    @State private var house = AdBanner.nextHouse()
    @State private var claimPhoto = AdBanner.claimPhotos.randomElement()!
    /// Public domain FEMA/NOAA photos on Wikimedia Commons.
    private static let claimPhotos = [
        "FEMA_-_44359_-_Oklahoma_tornado_destroyed_home.jpg",
        "Effects_of_Hurricane_Charley_from_FEMA_Photo_Library_7.jpg",
        "Hurricane_damage_to_mobile_home_in_Davie_Florida.jpg",
        "Golf_ball_sized_hail_-_NOAA.jpg"
    ].map { URL(string: "https://commons.wikimedia.org/wiki/Special:FilePath/\($0)?width=640")! }
    private static var count = 0
    private static func nextHouse() -> House {
        count += 1
        switch count % 3 { case 1: return .claimSheet; case 2: return .dialCheck; default: return .plus }
    }
    private static let claimSheetURL = URL(string: "https://claimsheet.io/?s=doppleriq-app")!
    private static let dialCheckURL = URL(string: "https://dialcheck.io/?s=doppleriq-app")!

    private var title: String {
        switch house {
        case .claimSheet: return "Storm damage? Don't leave money on the table."
        case .dialCheck: return "Who keeps calling you?"
        case .plus: return "Go ad-free with DopplerIQ Plus"
        }
    }
    private var subtitle: String {
        switch house {
        case .claimSheet: return "List everything you lost with ClaimSheet. Start free."
        case .dialCheck: return "Look up any number free with DialCheck"
        case .plus: return "Every map layer, no ads. From $24.99/yr"
        }
    }
    private var colors: [Color] {
        switch house {
        case .claimSheet: return [.green.opacity(0.25), .blue.opacity(0.15)]
        case .dialCheck: return [.orange.opacity(0.28), .blue.opacity(0.12)]
        case .plus: return [.purple.opacity(0.25), .blue.opacity(0.15)]
        }
    }

    var body: some View {
        Button {
            switch house {
            case .claimSheet: openURL(AdBanner.claimSheetURL)
            case .dialCheck: openURL(AdBanner.dialCheckURL)
            case .plus: showPlans = true
            }
        } label: {
            HStack(spacing: 12) {
                if house == .claimSheet {
                    AsyncImage(url: claimPhoto) { phase in
                        if let img = phase.image { img.resizable().aspectRatio(contentMode: .fill) }
                        else { LinearGradient(colors: [.green.opacity(0.5), .blue.opacity(0.4)], startPoint: .topLeading, endPoint: .bottomTrailing) }
                    }
                    .frame(width: kind == .banner ? 62 : 120, height: kind == .banner ? 40 : 78)
                    .clipShape(RoundedRectangle(cornerRadius: kind == .banner ? 6 : 10))
                } else if house == .dialCheck {
                    Image(systemName: "phone.fill").font(kind == .banner ? .body : .title2)
                        .foregroundStyle(Color(red: 0.10, green: 0.07, blue: 0.02))
                        .frame(width: kind == .banner ? 34 : 52, height: kind == .banner ? 34 : 52)
                        .background(Color(red: 0.95, green: 0.65, blue: 0.09), in: Circle())
                }
                VStack(alignment: house == .plus ? .center : .leading, spacing: 2) {
                    Text("ADVERTISEMENT").font(.system(size: 9, weight: .semibold)).foregroundStyle(.secondary)
                    Text(title).font(.subheadline.bold()).lineLimit(2)
                    if kind == .inline { Text(subtitle).font(.caption).foregroundStyle(.secondary) }
                }
                .frame(maxWidth: house == .plus ? .infinity : nil, alignment: house == .plus ? .center : .leading)
                if house != .plus { Spacer(minLength: 0) }
            }
            .padding(.horizontal, 10).padding(.vertical, 6)
            .frame(maxWidth: .infinity, minHeight: kind == .banner ? 50 : 90)
            .background(LinearGradient(colors: colors, startPoint: .leading, endPoint: .trailing), in: RoundedRectangle(cornerRadius: 12))
        }
        .buttonStyle(.plain)
        .sheet(isPresented: $showPlans) { PlansView().environmentObject(store) }
    }
}
