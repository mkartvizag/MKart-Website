import SwiftUI
import MKartShared

struct ContentView: View {
    @EnvironmentObject var viewModel: MKartStoreViewModel
    @Environment(\.scenePhase) private var scenePhase
    @State private var showLaunchSplash = true

    var body: some View {
        ZStack {
            Group {
                if viewModel.isSearchSheetOpen {
                    SearchOverlayView()
                } else if let checkoutItems = viewModel.checkoutItems {
                    CheckoutView(items: checkoutItems)
                } else if let detailProduct = viewModel.activeDetailProduct {
                    ProductDetailView(product: detailProduct)
                } else {
                    mainShell
                }
            }

            if let toast = viewModel.toastMessage {
                VStack {
                    Spacer()
                    Text(toast)
                        .font(.system(size: 13, weight: .bold))
                        .foregroundColor(.white)
                        .padding(.horizontal, 16)
                        .padding(.vertical, 10)
                        .background(Color.mkartDark.opacity(0.94))
                        .cornerRadius(24)
                        .shadow(radius: 8)
                        .padding(.bottom, 76)
                }
                .transition(.move(edge: .bottom).combined(with: .opacity))
                .zIndex(50)
            }

            if showLaunchSplash {
                MKartLaunchView()
                    .transition(.opacity)
                    .zIndex(100)
            }
        }
        .animation(.easeInOut(duration: 0.35), value: showLaunchSplash)
        .task {
            try? await Task.sleep(nanoseconds: 2_000_000_000)
            showLaunchSplash = false
        }
        .onChange(of: viewModel.selectedTab) { _ in
            viewModel.syncInBackground()
        }
        .onChange(of: scenePhase) { phase in
            if phase == .active {
                viewModel.syncInBackground()
            }
        }
    }

    private var mainShell: some View {
        VStack(spacing: 0) {
            // Top Brand Bar (Original MKart Logo + Search + Wishlist Badge + Refresh)
            HStack(spacing: 10) {
                Image("MKartLogo")
                    .resizable()
                    .scaledToFit()
                    .frame(width: 34, height: 34)
                    .cornerRadius(8)

                VStack(alignment: .leading, spacing: 1) {
                    HStack(spacing: 0) {
                        Text("Mkart")
                            .font(.system(size: 18, weight: .heavy))
                            .foregroundColor(.white)
                        Text(".")
                            .font(.system(size: 18, weight: .heavy))
                            .foregroundColor(.mkartRed)
                    }
                    Text("Mobile Accessories & Gadgets")
                        .font(.system(size: 10, weight: .medium))
                        .foregroundColor(.white.opacity(0.75))
                }

                Spacer()

                Button {
                    viewModel.isSearchSheetOpen = true
                } label: {
                    Image(systemName: "magnifyingglass")
                        .font(.system(size: 17, weight: .semibold))
                        .foregroundColor(.white)
                        .padding(8)
                }

                Button {
                    viewModel.selectTab(.account)
                } label: {
                    ZStack(alignment: .topTrailing) {
                        Image(systemName: viewModel.wishlistIds.isEmpty ? "heart" : "heart.fill")
                            .font(.system(size: 17, weight: .semibold))
                            .foregroundColor(viewModel.wishlistIds.isEmpty ? .white : .myntraPink)
                            .padding(8)

                        if !viewModel.wishlistIds.isEmpty {
                            Text("\(viewModel.wishlistIds.count)")
                                .font(.system(size: 9, weight: .heavy))
                                .foregroundColor(.white)
                                .padding(.horizontal, 5)
                                .padding(.vertical, 1)
                                .background(Color.myntraPink)
                                .clipShape(Capsule())
                                .offset(x: 2, y: 2)
                        }
                    }
                }
            }
            .padding(.horizontal, 12)
            .padding(.vertical, 8)
            .background(Color.mkartDark)

            if let pendingUpdate = viewModel.availableUpdateConfig,
               pendingUpdate.latestVersionCode > viewModel.dismissedUpdateVersionCode {
                HStack(spacing: 10) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("New App Update v\(pendingUpdate.latestVersionName) Ready")
                            .font(.system(size: 12, weight: .heavy))
                            .foregroundColor(.mkartDark)
                        Text(pendingUpdate.updateNotes.isEmpty ? "Tap Update to install the latest release" : pendingUpdate.updateNotes)
                            .font(.system(size: 11))
                            .foregroundColor(.mkartMuted)
                            .lineLimit(1)
                    }
                    Spacer()
                    Button("Update") {
                        let url = pendingUpdate.iosUpdateUrl.isEmpty ? StoreConfig.shared.IOS_UPDATE_URL : pendingUpdate.iosUpdateUrl
                        viewModel.bridge.actions.openUrl(url: url)
                    }
                    .font(.system(size: 12, weight: .heavy))
                    .foregroundColor(.flipkartBlue)

                    Button {
                        viewModel.dismissUpdatePrompt()
                    } label: {
                        Image(systemName: "xmark")
                            .font(.system(size: 12, weight: .semibold))
                            .foregroundColor(.mkartMuted)
                    }
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 8)
                .background(Color.blueTintBg)
                .overlay(Rectangle().frame(height: 1).foregroundColor(Color.flipkartBlue.opacity(0.35)), alignment: .bottom)
            }

            // Active Tab Content
            TabView(selection: $viewModel.selectedTab) {
                HomeView()
                    .tag(IosMainTab.home)
                    .tabItem {
                        Label("Home", systemImage: "house.fill")
                    }

                CategoriesView()
                    .tag(IosMainTab.categories)
                    .tabItem {
                        Label("Categories", systemImage: "square.grid.2x2.fill")
                    }

                TrendingView()
                    .tag(IosMainTab.trending)
                    .tabItem {
                        Label("Trending", systemImage: "flame.fill")
                    }

                CartView()
                    .tag(IosMainTab.cart)
                    .badge(viewModel.totalCartCount)
                    .tabItem {
                        Label("Bag", systemImage: "bag.fill")
                    }

                AccountView()
                    .tag(IosMainTab.account)
                    .tabItem {
                        Label("Account", systemImage: "person.fill")
                    }
            }
            .tint(.mkartRed)
        }
    }
}

struct MKartLaunchView: View {
    @State private var logoScale: CGFloat = 0.84
    @State private var opacity: Double = 0.0

    var body: some View {
        ZStack {
            LinearGradient(
                colors: [
                    Color(red: 10/255, green: 10/255, blue: 12/255),
                    Color.mkartLogoBg,
                    Color(red: 26/255, green: 16/255, blue: 20/255)
                ],
                startPoint: .top,
                endPoint: .bottom
            )
            .ignoresSafeArea()

            VStack(spacing: 16) {
                Image("MKartLogo")
                    .resizable()
                    .scaledToFit()
                    .frame(width: 118, height: 118)
                    .cornerRadius(26)
                    .overlay(
                        RoundedRectangle(cornerRadius: 26)
                            .stroke(Color.white.opacity(0.08), lineWidth: 1)
                    )
                    .shadow(color: .black.opacity(0.45), radius: 14, y: 6)

                HStack(spacing: 0) {
                    Text("Mkart")
                        .font(.system(size: 30, weight: .heavy))
                        .foregroundColor(.white)
                    Text(".")
                        .font(.system(size: 30, weight: .heavy))
                        .foregroundColor(.mkartRed)
                }
            }
            .scaleEffect(logoScale)
            .opacity(opacity)

            VStack(spacing: 6) {
                Spacer()
                Text("Welcome to")
                    .font(.system(size: 14, weight: .medium))
                    .foregroundColor(.white.opacity(0.75))

                Text(StoreConfig.shared.STORE_NAME)
                    .font(.system(size: 18, weight: .heavy))
                    .foregroundColor(.white)
                    .multilineTextAlignment(.center)

                Text("Gajuwaka • Visakhapatnam")
                    .font(.system(size: 11, weight: .semibold))
                    .foregroundColor(.mkartRed)
                    .padding(.top, 2)

                ProgressView()
                    .progressViewStyle(.linear)
                    .tint(.mkartRed)
                    .frame(width: 96)
                    .padding(.top, 10)
            }
            .padding(.horizontal, 24)
            .padding(.bottom, 34)
            .opacity(opacity)
        }
        .onAppear {
            withAnimation(.easeOut(duration: 0.5)) {
                logoScale = 1.0
                opacity = 1.0
            }
        }
    }
}

struct SearchOverlayView: View {
    @EnvironmentObject var viewModel: MKartStoreViewModel
    @State private var draftQuery: String = ""

    private var liveMatches: [StoreProduct] {
        let q = draftQuery.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        if q.isEmpty { return [] }
        return viewModel.products.filter {
            $0.title.lowercased().contains(q) ||
            $0.brand.lowercased().contains(q) ||
            $0.category.lowercased().contains(q)
        }.prefix(8).map { $0 }
    }

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 8) {
                Button {
                    viewModel.isSearchSheetOpen = false
                } label: {
                    Image(systemName: "chevron.left")
                        .font(.system(size: 17, weight: .bold))
                        .foregroundColor(.mkartDark)
                        .padding(8)
                }

                HStack {
                    Image(systemName: "magnifyingglass")
                        .foregroundColor(.mkartRed)
                    TextField("Search accessories, brands...", text: $draftQuery)
                        .submitLabel(.search)
                        .onSubmit {
                            viewModel.submitSearchQuery(draftQuery)
                        }
                    if !draftQuery.isEmpty {
                        Button {
                            draftQuery = ""
                        } label: {
                            Image(systemName: "xmark.circle.fill")
                                .foregroundColor(.mkartMuted)
                        }
                    }
                }
                .padding(.horizontal, 12)
                .padding(.vertical, 9)
                .background(Color.mkartBg)
                .cornerRadius(10)
            }
            .padding(12)
            .background(Color.white)

            ScrollView {
                VStack(alignment: .leading, spacing: 12) {
                    if !draftQuery.trimmingCharacters(in: .whitespaces).isEmpty {
                        Button {
                            viewModel.submitSearchQuery(draftQuery)
                        } label: {
                            HStack {
                                Image(systemName: "magnifyingglass")
                                Text("Search all results for \"\(draftQuery)\"")
                                    .font(.system(size: 13, weight: .bold))
                                Spacer()
                            }
                            .foregroundColor(.mkartRed)
                            .padding(12)
                            .background(Color.mkartRedBg)
                            .cornerRadius(10)
                        }

                        ForEach(liveMatches, id: \.id) { product in
                            Button {
                                viewModel.openProductDetail(product)
                            } label: {
                                HStack(spacing: 10) {
                                    RemoteProductImage(rawUrl: product.image)
                                        .frame(width: 48, height: 48)
                                        .padding(4)
                                        .background(Color.mkartBg)
                                        .cornerRadius(8)

                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(product.title)
                                            .font(.system(size: 13, weight: .bold))
                                            .foregroundColor(.mkartDark)
                                            .lineLimit(1)
                                        Text("\(product.category) • \(StoreEngine.shared.formatPrice(amount: product.sellingPrice))")
                                            .font(.system(size: 11))
                                            .foregroundColor(.mkartMuted)
                                    }
                                    Spacer()
                                }
                                .padding(10)
                                .background(Color.white)
                                .cornerRadius(12)
                                .overlay(RoundedRectangle(cornerRadius: 12).stroke(Color.mkartBorder))
                            }
                        }
                    } else {
                        if !viewModel.recentSearches.isEmpty {
                            VStack(alignment: .leading, spacing: 8) {
                                HStack {
                                    Text("RECENT SEARCHES")
                                        .font(.system(size: 11, weight: .heavy))
                                        .foregroundColor(.mkartMuted)
                                    Spacer()
                                    Button("Clear") {
                                        viewModel.clearSearchHistory()
                                    }
                                    .font(.system(size: 11, weight: .bold))
                                    .foregroundColor(.mkartRed)
                                }
                                LazyVGrid(columns: [GridItem(.adaptive(minimum: 110), spacing: 8)], spacing: 8) {
                                    ForEach(viewModel.recentSearches, id: \.self) { term in
                                        Button {
                                            viewModel.submitSearchQuery(term)
                                        } label: {
                                            Text(term)
                                                .font(.system(size: 12, weight: .medium))
                                                .foregroundColor(.mkartDark)
                                                .padding(.horizontal, 12)
                                                .padding(.vertical, 7)
                                                .frame(maxWidth: .infinity)
                                                .background(Color.mkartBg)
                                                .cornerRadius(8)
                                        }
                                    }
                                }
                            }
                            .padding(14)
                            .background(Color.white)
                            .cornerRadius(14)
                            .overlay(RoundedRectangle(cornerRadius: 14).stroke(Color.mkartBorder))
                        }

                        VStack(alignment: .leading, spacing: 8) {
                            Text("TRENDING SEARCHES ON MKART")
                                .font(.system(size: 11, weight: .heavy))
                                .foregroundColor(.mkartMuted)

                            LazyVGrid(columns: [GridItem(.adaptive(minimum: 110), spacing: 8)], spacing: 8) {
                                ForEach(StoreConfig.shared.POPULAR_SEARCHES, id: \.self) { term in
                                    Button {
                                        viewModel.submitSearchQuery(term)
                                    } label: {
                                        Text(term)
                                            .font(.system(size: 12, weight: .medium))
                                            .foregroundColor(.mkartDark)
                                            .padding(.horizontal, 12)
                                            .padding(.vertical, 7)
                                            .frame(maxWidth: .infinity)
                                            .background(Color.mkartBg)
                                            .cornerRadius(8)
                                    }
                                }
                            }
                        }
                        .padding(14)
                        .background(Color.white)
                        .cornerRadius(14)
                        .overlay(RoundedRectangle(cornerRadius: 14).stroke(Color.mkartBorder))
                    }
                }
                .padding(14)
            }
            .background(Color.mkartBg)
        }
        .onAppear {
            draftQuery = viewModel.query
        }
    }
}
