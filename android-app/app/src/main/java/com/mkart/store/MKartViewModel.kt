package com.mkart.store

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.mkart.store.shared.AndroidKeyValueStore
import com.mkart.store.shared.AndroidPlatformActions
import com.mkart.store.shared.AndroidStoreRepository
import com.mkart.store.shared.CartItem
import com.mkart.store.shared.FilterCriteria
import com.mkart.store.shared.RemoteAppConfig
import com.mkart.store.shared.SavedAddress
import com.mkart.store.shared.SortOption
import com.mkart.store.shared.StoreConfig
import com.mkart.store.shared.StoreEngine
import com.mkart.store.shared.StoreOrder
import com.mkart.store.shared.StoreProduct
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

enum class MainTab {
    HOME,
    CATEGORIES,
    TRENDING,
    CART,
    ACCOUNT
}

data class MKartUiState(
    val selectedTab: MainTab = MainTab.HOME,
    val products: List<StoreProduct> = emptyList(),
    val isLoadingProducts: Boolean = true,
    val loadError: String? = null,
    val isOfflineCached: Boolean = false,
    val criteria: FilterCriteria = FilterCriteria(),
    val cartItems: List<CartItem> = emptyList(),
    val appliedCouponCode: String = "",
    val wishlistIds: Set<String> = emptySet(),
    val savedAddresses: List<SavedAddress> = emptyList(),
    val localOrders: List<StoreOrder> = emptyList(),
    val cloudOrders: List<StoreOrder> = emptyList(),
    val isLoadingCloudOrders: Boolean = false,
    val cloudOrdersPhoneQuery: String = "",
    val cloudOrdersError: String? = null,
    val recentlyViewedIds: List<String> = emptyList(),
    val recentSearches: List<String> = emptyList(),
    val selectedPincode: String = StoreConfig.DEFAULT_PINCODE,
    val activeDetailProduct: StoreProduct? = null,
    val checkoutItems: List<CartItem>? = null,
    val checkoutWasFromCart: Boolean = false,
    val isSearchSheetOpen: Boolean = false,
    val isCheckingUpdate: Boolean = false,
    val availableUpdateConfig: RemoteAppConfig? = null,
    val updatePromptDismissedVersion: Int = 0,
    val appConfig: RemoteAppConfig = RemoteAppConfig()
)

class MKartViewModel(application: Application) : AndroidViewModel(application) {
    private val keyValueStore = AndroidKeyValueStore(application)
    private val repository = AndroidStoreRepository()
    val actions = AndroidPlatformActions(application)

    private val _uiState = MutableStateFlow(
        MKartUiState(
            products = keyValueStore.loadCachedProducts(),
            isLoadingProducts = keyValueStore.loadCachedProducts().isEmpty(),
            isOfflineCached = keyValueStore.loadCachedProducts().isNotEmpty(),
            cartItems = keyValueStore.loadCart(),
            wishlistIds = keyValueStore.loadWishlistIds(),
            savedAddresses = keyValueStore.loadAddresses(),
            localOrders = keyValueStore.loadLocalOrders(),
            recentlyViewedIds = keyValueStore.loadRecentlyViewedIds(),
            recentSearches = keyValueStore.loadRecentSearches(),
            selectedPincode = keyValueStore.loadSelectedPincode(),
            appConfig = keyValueStore.loadCachedAppConfig()
        )
    )
    val uiState: StateFlow<MKartUiState> = _uiState.asStateFlow()

    private val _messages = MutableSharedFlow<String>(extraBufferCapacity = 8)
    val messages: SharedFlow<String> = _messages.asSharedFlow()

    private var lastSyncTimeMs: Long = 0L
    private var isBackgroundSyncing: Boolean = false

    init {
        refreshStoreProducts(notify = false)
        viewModelScope.launch {
            while (isActive) {
                delay(45_000L)
                syncInBackground()
            }
        }
    }

    fun refreshStoreProducts(notify: Boolean = true) {
        viewModelScope.launch {
            repository.fetchAppConfig().onSuccess { cfg ->
                applyFetchedAppConfig(cfg)
            }
        }
        viewModelScope.launch {
            _uiState.update { it.copy(isLoadingProducts = true, loadError = null) }
            val result = repository.fetchProducts()
            result.onSuccess { fetched ->
                lastSyncTimeMs = System.currentTimeMillis()
                keyValueStore.saveCachedProducts(fetched)
                val currentDetailId = _uiState.value.activeDetailProduct?.id
                val updatedDetail = currentDetailId?.let { id -> fetched.firstOrNull { it.id == id } }
                _uiState.update { state ->
                    state.copy(
                        products = fetched,
                        isLoadingProducts = false,
                        loadError = null,
                        isOfflineCached = false,
                        activeDetailProduct = updatedDetail ?: state.activeDetailProduct
                    )
                }
                if (notify) {
                    emitMessage("Store refreshed (${fetched.size} items)")
                }
            }.onFailure { err ->
                val errorText = err.message ?: "Network error"
                _uiState.update { state ->
                    state.copy(
                        isLoadingProducts = false,
                        loadError = errorText,
                        isOfflineCached = state.products.isNotEmpty()
                    )
                }
                if (notify || _uiState.value.products.isEmpty()) {
                    emitMessage("Could not refresh store: $errorText")
                }
            }
        }
    }

    fun syncInBackground(force: Boolean = false) {
        val now = System.currentTimeMillis()
        if (isBackgroundSyncing) return
        if (!force && _uiState.value.products.isNotEmpty() && (now - lastSyncTimeMs) < 12_000L) {
            return
        }
        isBackgroundSyncing = true
        viewModelScope.launch {
            try {
                repository.fetchAppConfig().onSuccess { cfg ->
                    applyFetchedAppConfig(cfg)
                }
                repository.fetchProducts().onSuccess { fetched ->
                    lastSyncTimeMs = System.currentTimeMillis()
                    keyValueStore.saveCachedProducts(fetched)
                    val currentDetailId = _uiState.value.activeDetailProduct?.id
                    val updatedDetail = currentDetailId?.let { id -> fetched.firstOrNull { it.id == id } }
                    _uiState.update { state ->
                        state.copy(
                            products = fetched,
                            isLoadingProducts = false,
                            loadError = null,
                            isOfflineCached = false,
                            activeDetailProduct = updatedDetail ?: state.activeDetailProduct
                        )
                    }
                }
                val orderLookupPhone = _uiState.value.cloudOrdersPhoneQuery
                    .ifBlank { _uiState.value.savedAddresses.firstOrNull()?.phone.orEmpty() }
                    .ifBlank { _uiState.value.localOrders.firstOrNull()?.customerPhone.orEmpty() }
                    .filter { it.isDigit() }
                    .takeLast(10)
                if (orderLookupPhone.length == 10) {
                    repository.fetchOrdersByPhone(orderLookupPhone).onSuccess { cloud ->
                        mergeCloudOrdersIntoState(cloud)
                    }
                }
            } finally {
                isBackgroundSyncing = false
            }
        }
    }

    private fun mergeCloudOrdersIntoState(fetched: List<StoreOrder>) {
        if (fetched.isEmpty()) return
        val byId = fetched.associateBy { it.orderId }
        val updatedLocal = _uiState.value.localOrders.map { local ->
            byId[local.orderId]?.let { cloud ->
                local.copy(
                    orderStatus = cloud.orderStatus,
                    paymentStatus = cloud.paymentStatus
                )
            } ?: local
        }
        keyValueStore.saveLocalOrders(updatedLocal)
        _uiState.update {
            it.copy(
                cloudOrders = fetched,
                localOrders = updatedLocal
            )
        }
    }

    fun selectTab(tab: MainTab) {
        _uiState.update {
            it.copy(
                selectedTab = tab,
                activeDetailProduct = null,
                checkoutItems = null,
                isSearchSheetOpen = false
            )
        }
        syncInBackground(force = (tab == MainTab.ACCOUNT))
    }

    fun openProductDetail(product: StoreProduct) {
        val updatedRecent = (listOf(product.id) + _uiState.value.recentlyViewedIds.filter { it != product.id }).take(12)
        keyValueStore.saveRecentlyViewedIds(updatedRecent)
        _uiState.update {
            it.copy(
                activeDetailProduct = product,
                recentlyViewedIds = updatedRecent,
                isSearchSheetOpen = false
            )
        }
        syncInBackground()
    }

    fun closeProductDetail() {
        _uiState.update { it.copy(activeDetailProduct = null) }
        syncInBackground()
    }

    fun openSearchOverlay(open: Boolean) {
        _uiState.update { it.copy(isSearchSheetOpen = open) }
        if (!open) syncInBackground()
    }

    fun submitSearchQuery(query: String) {
        val clean = query.trim()
        val updatedSearches = if (clean.isNotBlank()) {
            (listOf(clean) + _uiState.value.recentSearches.filterNot { it.equals(clean, ignoreCase = true) }).take(10)
        } else {
            _uiState.value.recentSearches
        }
        keyValueStore.saveRecentSearches(updatedSearches)
        _uiState.update {
            it.copy(
                criteria = it.criteria.copy(query = clean),
                recentSearches = updatedSearches,
                isSearchSheetOpen = false,
                selectedTab = MainTab.HOME
            )
        }
    }

    fun clearSearchHistory() {
        keyValueStore.saveRecentSearches(emptyList())
        _uiState.update { it.copy(recentSearches = emptyList()) }
    }

    fun updateCriteria(newCriteria: FilterCriteria) {
        _uiState.update { it.copy(criteria = newCriteria) }
    }

    fun selectCategoryAndBrowse(category: String, switchToHome: Boolean = false) {
        _uiState.update {
            it.copy(
                criteria = it.criteria.copy(category = category),
                selectedTab = if (switchToHome) MainTab.HOME else it.selectedTab,
                activeDetailProduct = null
            )
        }
    }

    fun applyBudgetFilter(maxPrice: Double?, minDiscountPercent: Int?) {
        _uiState.update {
            it.copy(
                criteria = it.criteria.copy(
                    maxPrice = maxPrice,
                    minDiscountPercent = minDiscountPercent
                )
            )
        }
    }

    fun updateSortOption(sortOption: SortOption) {
        _uiState.update {
            it.copy(criteria = it.criteria.copy(sortOption = sortOption))
        }
    }

    fun resetFilters() {
        _uiState.update { it.copy(criteria = FilterCriteria()) }
    }

    fun updatePincode(pincode: String) {
        val clean = pincode.trim()
        keyValueStore.saveSelectedPincode(clean)
        _uiState.update { it.copy(selectedPincode = clean) }
        val estimate = StoreEngine.checkPincode(clean, true)
        emitMessage(estimate.headline)
    }

    fun toggleWishlist(product: StoreProduct) {
        val current = _uiState.value.wishlistIds.toMutableSet()
        val added = if (current.contains(product.id)) {
            current.remove(product.id)
            false
        } else {
            current.add(product.id)
            true
        }
        keyValueStore.saveWishlistIds(current)
        _uiState.update { it.copy(wishlistIds = current) }
        emitMessage(if (added) "Saved to Wishlist" else "Removed from Wishlist")
    }

    fun addToCart(product: StoreProduct, qtyDelta: Int = 1) {
        if (!product.isAvailable) {
            emitMessage("This item is currently out of stock.")
            return
        }
        val list = _uiState.value.cartItems.toMutableList()
        val idx = list.indexOfFirst { it.productId == product.id }
        if (idx >= 0) {
            val existing = list[idx]
            val newQty = (existing.quantity + qtyDelta).coerceAtLeast(1)
            list[idx] = existing.copy(quantity = newQty)
        } else {
            list += CartItem(
                productId = product.id,
                title = product.title,
                category = product.category,
                image = product.image,
                sellingPrice = product.sellingPrice,
                mrp = product.mrp,
                quantity = qtyDelta.coerceAtLeast(1)
            )
        }
        keyValueStore.saveCart(list)
        _uiState.update { it.copy(cartItems = list) }
        emitMessage("${product.title.take(28)} added to bag")
    }

    fun updateCartItemQuantity(productId: String, newQty: Int) {
        val list = _uiState.value.cartItems.toMutableList()
        if (newQty <= 0) {
            list.removeAll { it.productId == productId }
        } else {
            val idx = list.indexOfFirst { it.productId == productId }
            if (idx >= 0) {
                list[idx] = list[idx].copy(quantity = newQty)
            }
        }
        keyValueStore.saveCart(list)
        _uiState.update { it.copy(cartItems = list) }
    }

    fun moveCartItemToWishlist(item: CartItem) {
        val wishlist = _uiState.value.wishlistIds.toMutableSet().apply { add(item.productId) }
        val updatedCart = _uiState.value.cartItems.filterNot { it.productId == item.productId }
        keyValueStore.saveWishlistIds(wishlist)
        keyValueStore.saveCart(updatedCart)
        _uiState.update { it.copy(wishlistIds = wishlist, cartItems = updatedCart) }
        emitMessage("Moved to Wishlist")
    }

    fun applyCoupon(code: String) {
        val coupons = _uiState.value.appConfig.coupons
        val summary = StoreEngine.calculateCartSummary(_uiState.value.cartItems, availableCoupons = coupons)
        val eval = StoreEngine.evaluateCoupon(code, summary.totalSelling, coupons)
        if (eval.isValid) {
            _uiState.update { it.copy(appliedCouponCode = eval.code) }
        }
        emitMessage(eval.message)
    }

    fun removeCoupon() {
        _uiState.update { it.copy(appliedCouponCode = "") }
        emitMessage("Coupon removed")
    }

    fun startCartCheckout() {
        val items = _uiState.value.cartItems
        if (items.isEmpty()) {
            emitMessage("Your bag is empty.")
            return
        }
        _uiState.update {
            it.copy(
                checkoutItems = items,
                checkoutWasFromCart = true,
                activeDetailProduct = null
            )
        }
    }

    fun startSingleBuyNow(product: StoreProduct) {
        if (!product.isAvailable) {
            emitMessage("This item is currently out of stock.")
            return
        }
        val singleItem = CartItem(
            productId = product.id,
            title = product.title,
            category = product.category,
            image = product.image,
            sellingPrice = product.sellingPrice,
            mrp = product.mrp,
            quantity = 1
        )
        _uiState.update {
            it.copy(
                checkoutItems = listOf(singleItem),
                checkoutWasFromCart = false,
                activeDetailProduct = null
            )
        }
    }

    fun closeCheckout() {
        _uiState.update { it.copy(checkoutItems = null, checkoutWasFromCart = false) }
    }

    fun saveAddress(address: SavedAddress) {
        val list = _uiState.value.savedAddresses.toMutableList()
        val existingIdx = list.indexOfFirst { it.id == address.id }
        if (existingIdx >= 0) {
            list[existingIdx] = address
        } else {
            list.add(0, address)
        }
        keyValueStore.saveAddresses(list)
        _uiState.update { it.copy(savedAddresses = list) }
        emitMessage(if (existingIdx >= 0) "Address updated" else "Address saved")
    }

    fun deleteAddress(addressId: String) {
        val list = _uiState.value.savedAddresses.filterNot { it.id == addressId }
        keyValueStore.saveAddresses(list)
        _uiState.update { it.copy(savedAddresses = list) }
        emitMessage("Address removed")
    }

    fun placeOrder(order: StoreOrder) {
        val orders = listOf(order) + _uiState.value.localOrders
        keyValueStore.saveLocalOrders(orders)

        val wasFromCart = _uiState.value.checkoutWasFromCart
        if (wasFromCart) {
            keyValueStore.saveCart(emptyList())
        }
        _uiState.update { state ->
            state.copy(
                localOrders = orders,
                cartItems = if (wasFromCart) emptyList() else state.cartItems,
                appliedCouponCode = if (wasFromCart) "" else state.appliedCouponCode
            )
        }

        viewModelScope.launch {
            repository.submitOrderToCloud(order)
                .onFailure {
                    emitMessage("Order saved on device — tap Send Order on WhatsApp to confirm.")
                }
        }
    }

    fun finishCheckoutToOrders() {
        _uiState.update {
            it.copy(
                checkoutItems = null,
                checkoutWasFromCart = false,
                selectedTab = MainTab.ACCOUNT
            )
        }
    }

    fun lookupOrdersByPhone(phone: String) {
        val clean = phone.trim()
        if (!Regex("^\\d{10}$").matches(clean)) {
            emitMessage("Enter a valid 10-digit mobile number.")
            return
        }
        viewModelScope.launch {
            _uiState.update {
                it.copy(
                    isLoadingCloudOrders = true,
                    cloudOrdersPhoneQuery = clean,
                    cloudOrdersError = null
                )
            }
            repository.fetchOrdersByPhone(clean)
                .onSuccess { fetched ->
                    mergeCloudOrdersIntoState(fetched)
                    _uiState.update {
                        it.copy(
                            cloudOrders = fetched,
                            isLoadingCloudOrders = false,
                            cloudOrdersError = null
                        )
                    }
                    if (fetched.isEmpty()) {
                        emitMessage("No cloud orders found for $clean")
                    } else {
                        emitMessage("Found ${fetched.size} order(s) for $clean")
                    }
                }
                .onFailure { err ->
                    _uiState.update {
                        it.copy(
                            isLoadingCloudOrders = false,
                            cloudOrdersError = err.message ?: "Lookup failed"
                        )
                    }
                }
        }
    }

    fun shareProduct(product: StoreProduct) {
        val msg = "Check out ${product.title} at ${StoreEngine.formatPrice(product.sellingPrice)} (${product.discountPercent}% OFF) on MKart Store: ${StoreConfig.SITE_URL}/product.html?id=${product.id}"
        actions.shareText(product.title, msg)
    }

    fun clearAllUserData() {
        keyValueStore.clearAllUserData()
        _uiState.update { state ->
            state.copy(
                cartItems = emptyList(),
                appliedCouponCode = "",
                wishlistIds = emptySet(),
                savedAddresses = emptyList(),
                localOrders = emptyList(),
                cloudOrders = emptyList(),
                cloudOrdersPhoneQuery = "",
                cloudOrdersError = null,
                recentlyViewedIds = emptyList(),
                recentSearches = emptyList(),
                selectedPincode = StoreConfig.DEFAULT_PINCODE
            )
        }
        emitMessage("Saved device data cleared")
    }

    private fun applyFetchedAppConfig(cfg: RemoteAppConfig) {
        keyValueStore.saveCachedAppConfig(cfg)
        val hasUpdate = StoreEngine.isUpdateAvailable(
            currentVersionCode = BuildConfig.VERSION_CODE,
            latestVersionCode = cfg.latestVersionCode
        )
        _uiState.update {
            it.copy(
                appConfig = cfg,
                availableUpdateConfig = if (hasUpdate) cfg else null
            )
        }
    }

    fun downloadAndInstallUpdate(cfg: RemoteAppConfig = _uiState.value.appConfig) {
        val updateUrl = cfg.androidUpdateUrl.ifBlank { StoreConfig.ANDROID_UPDATE_URL }
        val cleanUrl = updateUrl.substringBefore("?").trim()
        val isDirectApk = cleanUrl.endsWith(".apk", ignoreCase = true)
        if (isDirectApk) {
            val started = actions.enqueueApkDownload(updateUrl, cfg.latestVersionName)
            if (started) {
                keyValueStore.saveLastAutoDownloadedVersionCode(cfg.latestVersionCode)
                emitMessage("Downloading MKart v${cfg.latestVersionName} APK... Open the Download notification to install.")
                return
            }
        }
        actions.openUrl(updateUrl)
    }

    fun dismissUpdatePrompt() {
        val ver = _uiState.value.availableUpdateConfig?.latestVersionCode ?: return
        _uiState.update { it.copy(updatePromptDismissedVersion = ver) }
    }

    fun checkForAppUpdate() {
        viewModelScope.launch {
            _uiState.update { it.copy(isCheckingUpdate = true) }
            repository.fetchAppConfig()
                .onSuccess { cfg ->
                    applyFetchedAppConfig(cfg)
                    val available = StoreEngine.isUpdateAvailable(
                        currentVersionCode = BuildConfig.VERSION_CODE,
                        latestVersionCode = cfg.latestVersionCode
                    )
                    _uiState.update { it.copy(isCheckingUpdate = false) }
                    if (available) {
                        emitMessage("New update v${cfg.latestVersionName} is available!")
                    } else {
                        emitMessage("You are on the latest version (v${BuildConfig.VERSION_NAME})")
                    }
                }
                .onFailure { err ->
                    _uiState.update { it.copy(isCheckingUpdate = false) }
                    emitMessage("Could not check updates: ${err.message ?: "Network error"}")
                }
        }
    }

    fun emitMessage(message: String) {
        _messages.tryEmit(message)
    }
}
