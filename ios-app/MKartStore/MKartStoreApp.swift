import SwiftUI

@main
struct MKartStoreApp: App {
    @StateObject private var viewModel = MKartStoreViewModel()

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environmentObject(viewModel)
                .preferredColorScheme(.light)
        }
    }
}
