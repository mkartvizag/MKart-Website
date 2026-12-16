import SwiftUI
import MKartShared

struct HomeView: View {
    @EnvironmentObject var viewModel: MKartStoreViewModel
    @State private var showFilterSheet = false
    @State private var showPincodeAlert = false
    @State private var pincodeInput = ""
    @State private var bannerIndex = 0

    private var flashDeals: [StoreProduct] {
        viewModel.products
            .filter { $0.isAvailable && $0.discountPercent >= 35 }
            .sorted { $0.discountPercent > $1.discountPercent }
            .prefix(8)
            .map { $0 }
    }

    private var pincodeEstimate: PincodeEstimate {
        StoreEngine.shared.checkPincode(pincode: viewModel.selectedPincode, isAvailable: true)
    }

    var body: some View {
        ScrollView {
            LazyVStack(spacing: 12) {
                // 1. Vizag Express / Pincode Delivery Bar
                Button {
                    pincodeInput = viewModel.selectedPincode
                    showPincodeAlert = true
                } label: {
                    HStack(spacing: 6) {
                        Image(systemName: "location.fill")
                            .font(.system(size: 13))
                            .foregroundColor(.flipkartBlue)

                        Text(
                            pincodeEstimate.isVizagExpress
                            ? "Vizag Express (\(viewModel.selectedPincode)) • 15m Pickup / Same-Day"
                            : "Delivering to \(viewModel.selectedPincode) • 2-3 Day Courier"
                        )
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundColor(.mkartDark)
                        .lineLimit(1)

                        Spacer()

                        Text("Change")
                            .font(.system(size: 11, weight: .bold))
                            .foregroundColor(.flipkartBlue)
                        Image(systemName: "chevron.down")
                            .font(.system(size: 10, weight: .bold))
                            .foregroundColor(.flipkartBlue)
                    }
                    .padding(.horizontal, 14)
                    .padding(.vertical, 9)
                    .background(Color.blueTintBg)
                }

                // 1b. Live Store Status / Admin Announcement Banner
                if !viewModel.appConfig.storeOpen {
                    HStack(spacing: 8) {
                        Image(systemName: "clock.badge.exclamationmark")
                            .font(.system(size: 16, weight: .bold))
                            .foregroundColor(.mkartRed)
                        VStack(alignment: .leading, spacing: 2) {
                            Text("Store Currently Closed for Instant Pickup")
                                .font(.system(size: 12, weight: .heavy))
                                .foregroundColor(.mkartRed)
                            let timings = viewModel.appConfig.storeTimings.isEmpty ? StoreConfig.shared.STORE_TIMINGS : viewModel.appConfig.storeTimings
                            Text("Orders placed now will be processed when store reopens (\(timings))")
                                .font(.system(size: 11))
                                .foregroundColor(.mkartDark)
                        }
                        Spacer()
                    }
                    .padding(12)
                    .background(Color.mkartRedBg)
                    .cornerRadius(12)
                    .overlay(RoundedRectangle(cornerRadius: 12).stroke(Color.mkartRed.opacity(0.4)))
                    .padding(.horizontal, 12)
                } else if !viewModel.appConfig.announcementBanner.isEmpty {
                    HStack(spacing: 8) {
                        Image(systemName: "megaphone.fill")
                            .font(.system(size: 14))
                            .foregroundColor(.mkartRed)
                        Text(viewModel.appConfig.announcementBanner)
                            .font(.system(size: 12, weight: .bold))
                            .foregroundColor(.mkartDark)
                            .lineLimit(2)
                        Spacer()
                    }
                    .padding(.horizontal, 12)
                    .padding(.vertical, 9)
                    .background(Color.dealYellowBg)
                    .cornerRadius(12)
                    .overlay(RoundedRectangle(cornerRadius: 12).stroke(Color.amazonAmber.opacity(0.55)))
                    .padding(.horizontal, 12)
                }

                // 2. Active Search Chip (when searching from top bar icon)
                if !viewModel.query.isEmpty {
                    HStack(spacing: 8) {
                        Image(systemName: "magnifyingglass")
                            .font(.system(size: 13))
                            .foregroundColor(.mkartRed)
                        Text("Showing results for \"\(viewModel.query)\"")
                            .font(.system(size: 12, weight: .semibold))
                            .foregroundColor(.mkartDark)
                            .lineLimit(1)
                        Spacer()
                        Button {
                            viewModel.submitSearchQuery("")
                        } label: {
                            Image(systemName: "xmark.circle.fill")
                                .foregroundColor(.mkartMuted)
                        }
                    }
                    .padding(.horizontal, 12)
                    .padding(.vertical, 9)
                    .background(Color.white)
                    .cornerRadius(10)
                    .overlay(RoundedRectangle(cornerRadius: 10).stroke(Color.mkartRed.opacity(0.35)))
                    .padding(.horizontal, 12)
                    .onTapGesture { viewModel.isSearchSheetOpen = true }
                }

                // 3. Offline / Error Banner
                if let err = viewModel.loadError {
                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(viewModel.isOfflineCached ? "Showing saved catalog (offline mode)" : "Could not reach MKart Store")
                                .font(.system(size: 12, weight: .bold))
                                .foregroundColor(.mkartDark)
                            Text(err)
                                .font(.system(size: 11))
                                .foregroundColor(.mkartMuted)
                                .lineLimit(1)
                        }
                        Spacer()
                        Button("Retry") {
                            viewModel.refreshStoreProducts(notify: true)
                        }
                        .font(.system(size: 12, weight: .bold))
                        .foregroundColor(.mkartRed)
                    }
                    .padding(12)
                    .background(viewModel.isOfflineCached ? Color.dealYellowBg : Color.mkartRedBg)
                    .cornerRadius(12)
                    .overlay(
                        RoundedRectangle(cornerRadius: 12)
                            .stroke(viewModel.isOfflineCached ? Color.amazonAmber : Color.mkartRed)
                    )
                    .padding(.horizontal, 12)
                }

                // 4. Hero Deal Carousel & Trust Strip
                if viewModel.query.isEmpty && viewModel.category == "All" && viewModel.maxPrice == nil {
                    heroCarousel

                    HStack(spacing: 8) {
                        trustPill(icon: "bolt.fill", title: "15m Pickup", color: .flipkartBlue)
                        trustPill(icon: "storefront.fill", title: "Gajuwaka Shop", color: .mkartRed)
                        trustPill(icon: "checkmark.seal.fill", title: "Best Prices", color: .mkartGreen)
                    }
                    .padding(.horizontal, 12)
                }

                // 5. Top Steal Deals Horizontal Rail
                if !flashDeals.isEmpty && viewModel.query.isEmpty && viewModel.category == "All" && viewModel.maxPrice == nil {
                    VStack(alignment: .leading, spacing: 8) {
                        HStack {
                            HStack(spacing: 4) {
                                Image(systemName: "bolt.fill")
                                    .foregroundColor(.mkartRed)
                                Text("Top Steal Deals")
                                    .font(.system(size: 16, weight: .heavy))
                                    .foregroundColor(.mkartDark)
                            }
                            Spacer()
                            Button("40%+ OFF") {
                                viewModel.minDiscountPercent = 40
                            }
                            .font(.system(size: 11, weight: .bold))
                            .foregroundColor(.mkartRed)
                        }
                        .padding(.horizontal, 14)

                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 10) {
                                ForEach(flashDeals, id: \.id) { product in
                                    HorizontalProductRailCard(
                                        product: product,
                                        inCartQty: viewModel.cartQuantities[product.id] ?? 0,
                                        onOpenDetail: { viewModel.openProductDetail(product) },
                                        onAddToCart: { viewModel.addToCart(product) }
                                    )
                                }
                            }
                            .padding(.horizontal, 12)
                        }
                    }
                }

                // 6. Explore Accessories Header + Sort & Filter
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(viewModel.category == "All" ? "Explore Accessories" : viewModel.category)
                            .font(.system(size: 17, weight: .heavy))
                            .foregroundColor(.mkartDark)
                        Text("\(viewModel.filteredProducts.count) items • \(viewModel.sortOption.label)")
                            .font(.system(size: 11))
                            .foregroundColor(.mkartMuted)
                    }

                    Spacer()

                    if viewModel.activeFilterCount > 0 || !viewModel.query.isEmpty {
                        Button("Reset") {
                            viewModel.resetFilters()
                        }
                        .font(.system(size: 11, weight: .bold))
                        .foregroundColor(.mkartRed)
                        .padding(.horizontal, 10)
                        .padding(.vertical, 6)
                        .background(Color.white)
                        .cornerRadius(8)
                        .overlay(RoundedRectangle(cornerRadius: 8).stroke(Color.mkartBorder))
                    }

                    Button {
                        showFilterSheet = true
                    } label: {
                        HStack(spacing: 4) {
                            Image(systemName: "slider.horizontal.3")
                                .font(.system(size: 12, weight: .bold))
                            Text("Sort & Filter")
                                .font(.system(size: 11, weight: .bold))
                        }
                        .foregroundColor(.mkartDark)
                        .padding(.horizontal, 10)
                        .padding(.vertical, 7)
                        .background(Color.white)
                        .cornerRadius(8)
                        .overlay(RoundedRectangle(cornerRadius: 8).stroke(Color.mkartBorder))
                    }
                }
                .padding(.horizontal, 14)

                // 7. Product Grid or Loading / Empty State
                if viewModel.isLoadingProducts && viewModel.products.isEmpty {
                    ProgressView("Loading MKart catalog...")
                        .padding(.vertical, 40)
                } else if viewModel.filteredProducts.isEmpty {
                    VStack(spacing: 8) {
                        Text("No matching accessories found")
                            .font(.system(size: 16, weight: .bold))
                            .foregroundColor(.mkartDark)
                        Text("Try clearing your search or filters to see all MKart products.")
                            .font(.system(size: 13))
                            .foregroundColor(.mkartMuted)
                            .multilineTextAlignment(.center)
                        Button("Show All Products") {
                            viewModel.resetFilters()
                        }
                        .font(.system(size: 13, weight: .bold))
                        .foregroundColor(.white)
                        .padding(.horizontal, 18)
                        .padding(.vertical, 10)
                        .background(Color.mkartRed)
                        .cornerRadius(10)
                    }
                    .padding(24)
                    .frame(maxWidth: .infinity)
                    .background(Color.white)
                    .cornerRadius(16)
                    .overlay(RoundedRectangle(cornerRadius: 16).stroke(Color.mkartBorder))
                    .padding(.horizontal, 14)
                } else {
                    LazyVGrid(
                        columns: [GridItem(.flexible(), spacing: 10), GridItem(.flexible(), spacing: 10)],
                        spacing: 10
                    ) {
                        ForEach(viewModel.filteredProducts, id: \.id) { product in
                            StoreProductGridCard(
                                product: product,
                                isWishlisted: viewModel.wishlistIds.contains(product.id),
                                inCartQty: viewModel.cartQuantities[product.id] ?? 0,
                                onOpenDetail: { viewModel.openProductDetail(product) },
                                onToggleWishlist: { viewModel.toggleWishlist(product) },
                                onAddToCart: { viewModel.addToCart(product) },
                                onDecrementCart: {
                                    let current = Int32(viewModel.cartQuantities[product.id] ?? 0)
                                    viewModel.updateCartItemQuantity(productId: product.id, newQty: current - 1)
                                }
                            )
                        }
                    }
                    .padding(.horizontal, 12)
                }
            }
            .padding(.bottom, 24)
        }
        .background(Color.mkartBg)
        .refreshable {
            viewModel.refreshStoreProducts(notify: true)
        }
        .sheet(isPresented: $showFilterSheet) {
            FilterSortSheetView()
        }
        .alert("Check Delivery & Pickup", isPresented: $showPincodeAlert) {
            TextField("6-Digit PIN Code", text: $pincodeInput)
                .keyboardType(.numberPad)
            Button("Apply") {
                let digits = pincodeInput.filter { $0.isNumber }
                if digits.count == 6 {
                    viewModel.updatePincode(digits)
                } else {
                    viewModel.showToast("Please enter a valid 6-digit PIN code.")
                }
            }
            Button("Cancel", role: .cancel) {}
        } message: {
            Text("Enter your 6-digit PIN code. Vizag (530xxx) qualifies for 15-Min Store Pickup & Same-Day delivery.")
        }
    }

    private var heroCarousel: some View {
        let banners = viewModel.appConfig.heroBanners.isEmpty ? StoreConfig.shared.HERO_BANNERS : viewModel.appConfig.heroBanners
        let hasImageOnlyBanner = banners.contains { $0.imageOnly || ($0.title.isEmpty && $0.subtitle.isEmpty) }
        return VStack(spacing: 8) {
            TabView(selection: $bannerIndex) {
                ForEach(Array(banners.enumerated()), id: \.offset) { idx, banner in
                    let isImageOnlyBanner = banner.imageOnly || (banner.title.isEmpty && banner.subtitle.isEmpty)
                    Group {
                        if isImageOnlyBanner {
                            RemoteProductImage(rawUrl: banner.imagePath, contentMode: .fit)
                                .frame(maxWidth: .infinity, maxHeight: 220)
                                .cornerRadius(16)
                        } else {
                            HStack(spacing: 8) {
                                VStack(alignment: .leading, spacing: 5) {
                                    Text(banner.tag)
                                        .font(.system(size: 10, weight: .heavy))
                                        .foregroundColor(.white)
                                        .padding(.horizontal, 8)
                                        .padding(.vertical, 3)
                                        .background(Color.white.opacity(0.18))
                                        .cornerRadius(6)

                                    Text(banner.title)
                                        .font(.system(size: 18, weight: .heavy))
                                        .foregroundColor(.white)
                                        .lineLimit(2)

                                    Text(banner.subtitle)
                                        .font(.system(size: 11))
                                        .foregroundColor(.white.opacity(0.88))
                                        .lineLimit(2)

                                    Text("\(banner.ctaText) →")
                                        .font(.system(size: 11, weight: .heavy))
                                        .foregroundColor(.mkartDark)
                                        .padding(.horizontal, 10)
                                        .padding(.vertical, 5)
                                        .background(Color.white)
                                        .cornerRadius(8)
                                        .padding(.top, 2)
                                }
                                Spacer()
                                RemoteProductImage(rawUrl: banner.imagePath)
                                    .frame(width: 98, height: 98)
                                    .padding(8)
                                    .background(Color.white.opacity(0.12))
                                    .cornerRadius(12)
                            }
                            .padding(16)
                            .frame(height: 156)
                        }
                    }
                    .background(
                        Group {
                            if !isImageOnlyBanner {
                                LinearGradient(
                                    colors: [colorFromHex(banner.gradientStartHex), colorFromHex(banner.gradientEndHex)],
                                    startPoint: .leading,
                                    endPoint: .trailing
                                )
                            } else {
                                Color.clear
                            }
                        }
                    )
                    .cornerRadius(16)
                    .padding(.horizontal, 12)
                    .tag(idx)
                    .onTapGesture {
                        viewModel.selectCategory(banner.targetCategory)
                    }
                }
            }
            .frame(height: hasImageOnlyBanner ? 224 : 156)
            .tabViewStyle(.page(indexDisplayMode: .never))

            HStack(spacing: 6) {
                ForEach(0..<banners.count, id: \.self) { idx in
                    Capsule()
                        .fill(bannerIndex == idx ? Color.mkartRed : Color.mkartBorder)
                        .frame(width: bannerIndex == idx ? 20 : 6, height: 6)
                }
            }
        }
    }

    private func trustPill(icon: String, title: String, color: Color) -> some View {
        HStack(spacing: 4) {
            Image(systemName: icon)
                .font(.system(size: 12))
                .foregroundColor(color)
            Text(title)
                .font(.system(size: 10, weight: .bold))
                .foregroundColor(.mkartDark)
                .lineLimit(1)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 8)
        .padding(.horizontal, 6)
        .background(Color.white)
        .cornerRadius(10)
        .overlay(RoundedRectangle(cornerRadius: 10).stroke(Color.mkartBorder))
    }

    private func colorFromHex(_ hex: Int64) -> Color {
        let r = Double((hex >> 16) & 0xFF) / 255.0
        let g = Double((hex >> 8) & 0xFF) / 255.0
        let b = Double(hex & 0xFF) / 255.0
        return Color(red: r, green: g, blue: b)
    }
}

struct FilterSortSheetView: View {
    @EnvironmentObject var viewModel: MKartStoreViewModel
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            List {
                Section("Sort By") {
                    ForEach([SortOption.featured, .priceLowHigh, .priceHighLow, .biggestDiscount, .topRated], id: \.self) { option in
                        Button {
                            viewModel.sortOption = option
                        } label: {
                            HStack {
                                Text(option.label)
                                    .foregroundColor(.mkartDark)
                                Spacer()
                                if viewModel.sortOption == option {
                                    Image(systemName: "checkmark")
                                        .foregroundColor(.mkartRed)
                                }
                            }
                        }
                    }
                }

                Section("Category") {
                    ForEach(StoreConfig.shared.CATEGORIES, id: \.self) { cat in
                        Button {
                            viewModel.category = cat
                        } label: {
                            HStack {
                                Text(cat)
                                    .foregroundColor(.mkartDark)
                                Spacer()
                                if viewModel.category == cat {
                                    Image(systemName: "checkmark")
                                        .foregroundColor(.mkartRed)
                                }
                            }
                        }
                    }
                }

                Section("Budget & Stock") {
                    ForEach(StoreConfig.shared.BUDGET_CHIPS, id: \.label) { chip in
                        let selected = viewModel.maxPrice == chip.maxPrice?.doubleValue &&
                            viewModel.minDiscountPercent == chip.minDiscountPercent?.intValue
                        Button {
                            viewModel.maxPrice = chip.maxPrice?.doubleValue
                            viewModel.minDiscountPercent = chip.minDiscountPercent?.intValue
                        } label: {
                            HStack {
                                Text(chip.label)
                                    .foregroundColor(.mkartDark)
                                Spacer()
                                if selected {
                                    Image(systemName: "checkmark")
                                        .foregroundColor(.mkartRed)
                                }
                            }
                        }
                    }

                    Toggle("In-Stock Only", isOn: $viewModel.inStockOnly)
                        .tint(.mkartRed)
                }
            }
            .navigationTitle("Sort & Filter")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Reset") {
                        viewModel.resetFilters()
                        dismiss()
                    }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Apply") {
                        dismiss()
                    }
                    .fontWeight(.bold)
                }
            }
        }
    }
}
