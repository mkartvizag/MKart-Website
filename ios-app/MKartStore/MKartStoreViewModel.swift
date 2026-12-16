import Foundation
import SwiftUI
import MKartShared

enum IosMainTab: Int, CaseIterable {
    case home
    case categories
    case trending
    case cart
    case account
}

@MainActor
final class MKartStoreViewModel: ObservableObject {
    let bridge = MKartIosBridge()

    @Published var selectedTab: IosMainTab = .home
    @Published var products: [StoreProduct] = []
    @Published var isLoadingProducts: Bool = true
    @Published var loadError: String? = nil
    @Published var isOfflineCached: Bool = false

    @Published var query: String = ""
    @Published var category: String = "All"
    @Published var maxPrice: Double? = nil
    @Published var minDiscountPercent: Int? = nil
    @Published var inStockOnly: Bool = false
    @Published var sortOption: SortOption = .featured

    @Published var cartItems: [CartItem] = []
    @Published var appliedCouponCode: String = ""
    @Published var wishlistIds: Set<String> = []
    @Published var savedAddresses: [SavedAddress] = []
    @Published var localOrders: [StoreOrder] = []
    @Published var cloudOrders: [StoreOrder] = []
    @Published var isLoadingCloudOrders: Bool = false
    @Published var cloudOrdersError: String? = nil
    @Published var recentlyViewedIds: [String] = []
    @Published var recentSearches: [String] = []
    @Published var selectedPincode: String = StoreConfig.shared.DEFAULT_PINCODE

    @Published var activeDetailProduct: StoreProduct? = nil
    @Published var checkoutItems: [CartItem]? = nil
    @Published var checkoutWasFromCart: Bool = false
    @Published var isSearchSheetOpen: Bool = false
    @Published var isCheckingUpdate: Bool = false
    @Published var availableUpdateConfig: RemoteAppConfig? = nil
    @Published var dismissedUpdateVersionCode: Int32 = 0
    @Published var toastMessage: String? = nil
    @Published var appConfig: RemoteAppConfig

    private var lastSyncDate: Date = .distantPast
    private var isBackgroundSyncing: Bool = false
    private var autoSyncTask: Task<Void, Never>? = nil

    init() {
        appConfig = bridge.preferences.loadCachedAppConfig()
        let cached = bridge.preferences.loadCachedProducts()
        products = cached
        isLoadingProducts = cached.isEmpty
        isOfflineCached = !cached.isEmpty
        cartItems = bridge.preferences.loadCart()
        wishlistIds = bridge.preferences.loadWishlistIds()
        savedAddresses = bridge.preferences.loadAddresses()
        localOrders = bridge.preferences.loadLocalOrders()
        recentlyViewedIds = bridge.preferences.loadRecentlyViewedIds()
        recentSearches = bridge.preferences.loadRecentSearches()
        selectedPincode = bridge.preferences.loadSelectedPincode()
        refreshStoreProducts(notify: false)
        autoSyncTask = Task { [weak self] in
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 45_000_000_000)
                self?.syncInBackground()
            }
        }
    }

    deinit {
        autoSyncTask?.cancel()
    }

    var filteredProducts: [StoreProduct] {
        bridge.filterProducts(
            products: products,
            query: query,
            category: category,
            maxPrice: maxPrice ?? -1.0,
            minDiscountPercent: Int32(minDiscountPercent ?? -1),
            inStockOnly: inStockOnly,
            sortOption: sortOption
        )
    }

    var activeFilterCount: Int {
        var count = 0
        if category != "All" { count += 1 }
        if maxPrice != nil { count += 1 }
        if minDiscountPercent != nil { count += 1 }
        if inStockOnly { count += 1 }
        if sortOption != .featured { count += 1 }
        return count
    }

    var cartQuantities: [String: Int] {
        Dictionary(uniqueKeysWithValues: cartItems.map { ($0.productId, Int($0.quantity)) })
    }

    var totalCartCount: Int {
        cartItems.reduce(0) { $0 + Int($1.quantity) }
    }

    var wishlistProducts: [StoreProduct] {
        products.filter { wishlistIds.contains($0.id) }
    }

    var recentlyViewedProducts: [StoreProduct] {
        let map = Dictionary(uniqueKeysWithValues: products.map { ($0.id, $0) })
        return recentlyViewedIds.compactMap { map[$0] }
    }

    func showToast(_ message: String) {
        toastMessage = message
        Task {
            try? await Task.sleep(nanoseconds: 2_300_000_000)
            if toastMessage == message {
                toastMessage = nil
            }
        }
    }

    func refreshStoreProducts(notify: Bool = true) {
        bridge.fetchAppConfig(
            onSuccess: { [weak self] cfg in
                self?.applyFetchedAppConfig(cfg)
            },
            onError: { _ in }
        )
        isLoadingProducts = true
        loadError = nil
        bridge.fetchProducts(
            onSuccess: { [weak self] fetched in
                guard let self else { return }
                self.lastSyncDate = Date()
                self.bridge.preferences.saveCachedProducts(list: fetched)
                self.products = fetched
                self.isLoadingProducts = false
                self.loadError = nil
                self.isOfflineCached = false
                if let detailId = self.activeDetailProduct?.id,
                   let updated = fetched.first(where: { $0.id == detailId }) {
                    self.activeDetailProduct = updated
                }
                if notify {
                    self.showToast("Store refreshed (\(fetched.count) items)")
                }
            },
            onError: { [weak self] errorText in
                guard let self else { return }
                self.isLoadingProducts = false
                self.loadError = errorText
                self.isOfflineCached = !self.products.isEmpty
                if notify || self.products.isEmpty {
                    self.showToast("Could not refresh store: \(errorText)")
                }
            }
        )
    }

    func syncInBackground(force: Bool = false) {
        let elapsed = Date().timeIntervalSince(lastSyncDate)
        if isBackgroundSyncing { return }
        if !force && !products.isEmpty && elapsed < 12.0 { return }
        isBackgroundSyncing = true

        bridge.fetchAppConfig(
            onSuccess: { [weak self] cfg in
                self?.applyFetchedAppConfig(cfg)
            },
            onError: { _ in }
        )

        bridge.fetchProducts(
            onSuccess: { [weak self] fetched in
                guard let self else { return }
                self.isBackgroundSyncing = false
                self.lastSyncDate = Date()
                self.bridge.preferences.saveCachedProducts(list: fetched)
                self.products = fetched
                self.isLoadingProducts = false
                self.loadError = nil
                self.isOfflineCached = false
                if let detailId = self.activeDetailProduct?.id,
                   let updated = fetched.first(where: { $0.id == detailId }) {
                    self.activeDetailProduct = updated
                }
                self.syncOrdersInBackground()
            },
            onError: { [weak self] _ in
                self?.isBackgroundSyncing = false
            }
        )
    }

    private func syncPendingOrdersToCloud() {
        let pendingIds = bridge.preferences.loadPendingOrderSyncIds()
        guard !pendingIds.isEmpty else { return }
        for orderId in pendingIds {
            guard let order = localOrders.first(where: { $0.orderId == orderId }) else {
                bridge.preferences.markOrderCloudSynced(orderId: orderId)
                continue
            }
            bridge.submitOrderToCloud(order: order) { [weak self] ok, _ in
                if ok {
                    self?.bridge.preferences.markOrderCloudSynced(orderId: orderId)
                }
            }
        }
    }

    private func syncOrdersInBackground() {
        syncPendingOrdersToCloud()
        let rawPhone = savedAddresses.first?.phone ?? localOrders.first?.customerPhone ?? ""
        let digits = rawPhone.filter { $0.isNumber }
        guard digits.count >= 10 else { return }
        let clean = String(digits.suffix(10))
        bridge.fetchOrdersByPhone(
            phone: clean,
            onSuccess: { [weak self] found in
                guard let self else { return }
                found.forEach { self.bridge.preferences.markOrderCloudSynced(orderId: $0.orderId) }
                self.mergeCloudOrders(found)
            },
            onError: { _ in }
        )
    }

    private func mergeCloudOrders(_ found: [StoreOrder]) {
        guard !found.isEmpty else { return }
        let previousLocal = self.localOrders
        self.cloudOrders = found
        let byId = Dictionary(uniqueKeysWithValues: found.map { ($0.orderId, $0) })
        let updatedLocal = previousLocal.map { local -> StoreOrder in
            if let cloud = byId[local.orderId] {
                return StoreOrder(
                    orderId: local.orderId,
                    createdAtDisplay: local.createdAtDisplay,
                    items: local.items,
                    totalAmount: local.totalAmount,
                    deliveryType: local.deliveryType,
                    paymentMethod: local.paymentMethod,
                    paymentStatus: cloud.paymentStatus,
                    utrRef: cloud.utrRef,
                    orderStatus: cloud.orderStatus,
                    customerName: local.customerName,
                    customerPhone: local.customerPhone,
                    formattedAddress: local.formattedAddress
                )
            }
            return local
        }
        self.localOrders = updatedLocal
        self.bridge.preferences.saveLocalOrders(list: updatedLocal)
        MKartNotificationService.shared.evaluateOrderAlerts(
            found,
            localSnapshot: previousLocal,
            fireSystemNotification: UIApplication.shared.applicationState != .active
        )
    }

    func selectTab(_ tab: IosMainTab) {
        selectedTab = tab
        activeDetailProduct = nil
        checkoutItems = nil
        isSearchSheetOpen = false
        syncInBackground(force: tab == .account)
    }

    func openProductDetail(_ product: StoreProduct) {
        let updated = ([product.id] + recentlyViewedIds.filter { $0 != product.id }).prefix(12).map { $0 }
        recentlyViewedIds = updated
        bridge.preferences.saveRecentlyViewedIds(ids: updated)
        activeDetailProduct = product
        isSearchSheetOpen = false
        syncInBackground()
    }

    func submitSearchQuery(_ newQuery: String) {
        let clean = newQuery.trimmingCharacters(in: .whitespacesAndNewlines)
        if !clean.isEmpty {
            let updated = ([clean] + recentSearches.filter { $0.caseInsensitiveCompare(clean) != .orderedSame })
                .prefix(10)
                .map { $0 }
            recentSearches = updated
            bridge.preferences.saveRecentSearches(queries: updated)
        }
        query = clean
        isSearchSheetOpen = false
        selectedTab = .home
    }

    func clearSearchHistory() {
        recentSearches = []
        bridge.preferences.saveRecentSearches(queries: [])
    }

    func selectCategory(_ newCategory: String) {
        category = newCategory
        activeDetailProduct = nil
    }

    func resetFilters() {
        query = ""
        category = "All"
        maxPrice = nil
        minDiscountPercent = nil
        inStockOnly = false
        sortOption = .featured
    }

    func updatePincode(_ pin: String) {
        let clean = pin.trimmingCharacters(in: .whitespacesAndNewlines)
        selectedPincode = clean
        bridge.preferences.saveSelectedPincode(pincode: clean)
        let estimate = StoreEngine.shared.checkPincode(pincode: clean, isAvailable: true)
        showToast(estimate.headline)
    }

    func toggleWishlist(_ product: StoreProduct) {
        var next = wishlistIds
        let added: Bool
        if next.contains(product.id) {
            next.remove(product.id)
            added = false
        } else {
            next.insert(product.id)
            added = true
        }
        wishlistIds = next
        bridge.preferences.saveWishlistIds(ids: next)
        showToast(added ? "Saved to Wishlist" : "Removed from Wishlist")
    }

    func addToCart(_ product: StoreProduct, qtyDelta: Int32 = 1) {
        if !product.isAvailable {
            showToast("This item is currently out of stock.")
            return
        }
        var next = cartItems
        if let idx = next.firstIndex(where: { $0.productId == product.id }) {
            let current = next[idx]
            let newQty = max(1, current.quantity + qtyDelta)
            next[idx] = CartItem(
                productId: current.productId,
                title: current.title,
                category: current.category,
                image: current.image,
                sellingPrice: current.sellingPrice,
                mrp: current.mrp,
                quantity: newQty
            )
        } else {
            next.append(
                CartItem(
                    productId: product.id,
                    title: product.title,
                    category: product.category,
                    image: product.image,
                    sellingPrice: product.sellingPrice,
                    mrp: product.mrp,
                    quantity: max(1, qtyDelta)
                )
            )
        }
        cartItems = next
        bridge.preferences.saveCart(items: next)
        showToast("\(String(product.title.prefix(28))) added to bag")
    }

    func updateCartItemQuantity(productId: String, newQty: Int32) {
        var next = cartItems
        if newQty <= 0 {
            next.removeAll { $0.productId == productId }
        } else if let idx = next.firstIndex(where: { $0.productId == productId }) {
            let current = next[idx]
            next[idx] = CartItem(
                productId: current.productId,
                title: current.title,
                category: current.category,
                image: current.image,
                sellingPrice: current.sellingPrice,
                mrp: current.mrp,
                quantity: newQty
            )
        }
        cartItems = next
        bridge.preferences.saveCart(items: next)
    }

    func moveCartItemToWishlist(_ item: CartItem) {
        var nextWishlist = wishlistIds
        nextWishlist.insert(item.productId)
        wishlistIds = nextWishlist
        bridge.preferences.saveWishlistIds(ids: nextWishlist)

        let nextCart = cartItems.filter { $0.productId != item.productId }
        cartItems = nextCart
        bridge.preferences.saveCart(items: nextCart)
        showToast("Moved to Wishlist")
    }

    func applyCoupon(_ code: String) {
        let coupons = appConfig.coupons
        let eval = StoreEngine.shared.evaluateCoupon(
            codeInput: code,
            items: cartItems,
            availableCoupons: coupons,
            deliveryType: nil,
            paymentMethod: nil,
            subtotalSellingOverride: nil
        )
        if eval.isValid {
            appliedCouponCode = eval.code
        }
        showToast(eval.message)
    }

    func removeCoupon() {
        appliedCouponCode = ""
        showToast("Coupon removed")
    }

    func startCartCheckout() {
        if cartItems.isEmpty {
            showToast("Your bag is empty.")
            return
        }
        checkoutItems = cartItems
        checkoutWasFromCart = true
        activeDetailProduct = nil
    }

    func startSingleBuyNow(_ product: StoreProduct) {
        if !product.isAvailable {
            showToast("This item is currently out of stock.")
            return
        }
        checkoutItems = [
            CartItem(
                productId: product.id,
                title: product.title,
                category: product.category,
                image: product.image,
                sellingPrice: product.sellingPrice,
                mrp: product.mrp,
                quantity: 1
            )
        ]
        checkoutWasFromCart = false
        activeDetailProduct = nil
    }

    func saveAddress(_ address: SavedAddress) {
        var next = savedAddresses
        let updated: Bool
        if let idx = next.firstIndex(where: { $0.id == address.id }) {
            next[idx] = address
            updated = true
        } else {
            next.insert(address, at: 0)
            updated = false
        }
        savedAddresses = next
        bridge.preferences.saveAddresses(list: next)
        showToast(updated ? "Address updated" : "Address saved")
    }

    func deleteAddress(_ addressId: String) {
        let next = savedAddresses.filter { $0.id != addressId }
        savedAddresses = next
        bridge.preferences.saveAddresses(list: next)
        showToast("Address removed")
    }

    func preSubmitPendingUpiOrder(_ order: StoreOrder) {
        bridge.submitOrderToCloud(order: order) { [weak self] ok, _ in
            if ok {
                self?.bridge.preferences.markOrderCloudSynced(orderId: order.orderId)
            }
        }
    }

    func pollCloudOrdersForCheckout(_ phoneInput: String) {
        let digits = phoneInput.filter { $0.isNumber }
        guard digits.count >= 10 else { return }
        let clean = String(digits.suffix(10))
        bridge.fetchOrdersByPhone(
            phone: clean,
            onSuccess: { [weak self] found in
                guard let self else { return }
                found.forEach { self.bridge.preferences.markOrderCloudSynced(orderId: $0.orderId) }
                if !found.isEmpty {
                    self.cloudOrders = found
                }
            },
            onError: { _ in }
        )
    }

    func completeVerifiedCheckoutOrder(_ cloudOrder: StoreOrder) {
        let nextOrders = [cloudOrder] + localOrders.filter { $0.orderId != cloudOrder.orderId }
        localOrders = nextOrders
        bridge.preferences.saveLocalOrders(list: nextOrders)
        bridge.preferences.markOrderCloudSynced(orderId: cloudOrder.orderId)
        MKartNotificationService.shared.recordPlacedOrderStatus(cloudOrder)

        if checkoutWasFromCart {
            cartItems = []
            appliedCouponCode = ""
            bridge.preferences.saveCart(items: [])
        }
        showToast("Payment Successful! We are preparing your order #\(cloudOrder.orderId).")
    }

    func placeOrder(_ order: StoreOrder) {
        let nextOrders = [order] + localOrders
        localOrders = nextOrders
        bridge.preferences.saveLocalOrders(list: nextOrders)
        bridge.preferences.markOrderPendingSync(orderId: order.orderId)
        MKartNotificationService.shared.recordPlacedOrderStatus(order)

        if checkoutWasFromCart {
            cartItems = []
            appliedCouponCode = ""
            bridge.preferences.saveCart(items: [])
        }

        bridge.submitOrderToCloud(order: order) { [weak self] ok, err in
            if ok {
                self?.bridge.preferences.markOrderCloudSynced(orderId: order.orderId)
            } else if err != nil {
                self?.showToast("Order saved on device — will retry sync, or send on WhatsApp.")
            }
        }
    }

    func finishCheckoutToOrders() {
        checkoutItems = nil
        checkoutWasFromCart = false
        selectedTab = .account
    }

    func lookupOrdersByPhone(_ phoneInput: String) {
        let clean = phoneInput.filter { $0.isNumber }
        if clean.count != 10 {
            cloudOrdersError = "Enter a valid 10-digit mobile number."
            return
        }
        isLoadingCloudOrders = true
        cloudOrdersError = nil
        bridge.fetchOrdersByPhone(
            phone: clean,
            onSuccess: { [weak self] found in
                guard let self else { return }
                self.isLoadingCloudOrders = false
                self.mergeCloudOrders(found)
                self.cloudOrdersError = found.isEmpty ? "No cloud orders found for \(clean)." : nil
            },
            onError: { [weak self] err in
                guard let self else { return }
                self.isLoadingCloudOrders = false
                self.cloudOrdersError = err
            }
        )
    }

    func shareProduct(_ product: StoreProduct) {
        let priceText = StoreEngine.shared.formatPrice(amount: product.sellingPrice)
        let text = "Check out \(product.title) at MKart Store for just \(priceText)! \(StoreConfig.shared.SITE_URL)/product.html?id=\(product.id)"
        bridge.actions.shareText(title: product.title, text: text)
    }

    func clearAllUserData() {
        bridge.clearAllUserData()
        cartItems = []
        appliedCouponCode = ""
        wishlistIds = []
        savedAddresses = []
        localOrders = []
        cloudOrders = []
        cloudOrdersError = nil
        recentlyViewedIds = []
        recentSearches = []
        selectedPincode = StoreConfig.shared.DEFAULT_PINCODE
        showToast("Saved device data cleared")
    }

    private func applyFetchedAppConfig(_ cfg: RemoteAppConfig) {
        bridge.preferences.saveCachedAppConfig(config: cfg)
        appConfig = cfg
        MKartNotificationService.shared.evaluateConfigAlerts(
            cfg,
            fireSystemNotification: UIApplication.shared.applicationState != .active
        )
        let rawBuild = Bundle.main.infoDictionary?["CFBundleVersion"] as? String
        let installedCode = Int32(rawBuild ?? "") ?? StoreConfig.shared.APP_VERSION_CODE
        let hasUpdate = StoreEngine.shared.isUpdateAvailable(
            currentVersionCode: installedCode,
            latestVersionCode: cfg.latestVersionCode
        )
        availableUpdateConfig = hasUpdate ? cfg : nil
    }

    func handleNotificationTarget(_ target: String) {
        let raw = target.trimmingCharacters(in: .whitespacesAndNewlines)
        activeDetailProduct = nil
        checkoutItems = nil
        isSearchSheetOpen = false
        if raw == "orders" || raw == "wishlist" {
            selectedTab = .account
        } else if raw.hasPrefix("tab:") {
            let name = String(raw.dropFirst(4)).lowercased()
            switch name {
            case "categories": selectedTab = .categories
            case "trending": selectedTab = .trending
            case "bag", "cart": selectedTab = .cart
            case "account": selectedTab = .account
            default: selectedTab = .home
            }
        } else if raw.hasPrefix("coupon:") {
            let code = String(raw.dropFirst(7)).uppercased()
            selectedTab = .cart
            if !code.isEmpty { appliedCouponCode = code }
        } else if raw.hasPrefix("product:") {
            let pid = String(raw.dropFirst(8))
            if let match = products.first(where: { $0.id == pid }) {
                openProductDetail(match)
            } else {
                selectedTab = .home
            }
        } else {
            selectedTab = .home
        }
    }

    func dismissUpdatePrompt() {
        if let ver = availableUpdateConfig?.latestVersionCode {
            dismissedUpdateVersionCode = ver
        }
    }

    func checkForAppUpdate() {
        isCheckingUpdate = true
        let rawBuild = Bundle.main.infoDictionary?["CFBundleVersion"] as? String
        let installedCode = Int32(rawBuild ?? "") ?? StoreConfig.shared.APP_VERSION_CODE
        let installedName = (Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String)
            ?? StoreConfig.shared.APP_VERSION_NAME

        bridge.fetchAppConfig(
            onSuccess: { [weak self] cfg in
                guard let self else { return }
                self.isCheckingUpdate = false
                self.applyFetchedAppConfig(cfg)
                if StoreEngine.shared.isUpdateAvailable(
                    currentVersionCode: installedCode,
                    latestVersionCode: cfg.latestVersionCode
                ) {
                    self.showToast("New update v\(cfg.latestVersionName) is available!")
                } else {
                    self.showToast("You are on the latest version (v\(installedName))")
                }
            },
            onError: { [weak self] err in
                guard let self else { return }
                self.isCheckingUpdate = false
                self.showToast("Could not check updates: \(err)")
            }
        )
    }
}
