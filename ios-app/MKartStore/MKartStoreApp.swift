import SwiftUI

@main
struct MKartStoreApp: App {
    @StateObject private var viewModel = MKartStoreViewModel()
    @Environment(\.scenePhase) private var scenePhase

    init() {
        MKartNotificationService.shared.configureOnLaunch()
    }

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environmentObject(viewModel)
                .preferredColorScheme(.light)
                .onAppear {
                    MKartNotificationService.shared.onDeepLinkTarget = { target in
                        viewModel.handleNotificationTarget(target)
                    }
                }
                .onChange(of: scenePhase) { newPhase in
                    if newPhase == .background {
                        MKartNotificationService.shared.scheduleNextBackgroundRefresh()
                    } else if newPhase == .active {
                        viewModel.syncInBackground()
                    }
                }
        }
    }
}
