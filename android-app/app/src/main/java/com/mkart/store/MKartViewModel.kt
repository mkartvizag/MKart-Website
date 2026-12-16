package com.mkart.store

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.mkart.store.notifications.MKartBackgroundSyncWorker
import com.mkart.store.notifications.MKartNotificationHelper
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

enum class PillTone {
    DEAL,
    SUCCESS,
    PROMO,
    WISH,
    INFO,
    ERROR
}

data class DynamicPillState(
    val uid: Long,
    val tag: String,
    val title: String,
    val subtitle: String = "",
    val imageUrl: String = "",
    val tone: PillTone = PillTone.SUCCESS,
    val ctaText: String = "",
    val targetType: String = "",
    val durationMs: Long = 3800L
)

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
    val appConfig: RemoteAppConfig = RemoteAppConfig(),
    val activePill: DynamicPillState? = null,
    val systemNotificationsEnabled: Boolean = true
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
            appConfig = keyValueStore.loadCachedAppConfig(),
            systemNotificationsEnabled = keyValueStore.isSystemNotificationsEnabled()
        )
    )
    val uiState: StateFlow<MKartUiState> = _uiState.asStateFlow()

    private val _messages = MutableSharedFlow<String>(extraBufferCapacity = 8)
    val messages: SharedFlow<String> = _messages.asSharedFlow()

    private var lastSyncTimeMs: Long = 0L
    private var isBackgroundSyncing: Boolean = false
    private var pillUidCounter: Long = 0L

    init {
        MKartNotificationHelper.ensureChannels(application)
        MKartBackgroundSyncWorker.schedulePeriodic(application)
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
                syncPendingOrdersToCloud()
                val orderLookupPhone = _uiState.value.cloudOrdersPhoneQuery
                    .ifBlank { _uiState.value.savedAddresses.firstOrNull()?.phone.orEmpty() }
                    .ifBlank { _uiState.value.localOrders.firstOrNull()?.customerPhone.orEmpty() }
                    .filter { it.isDigit() }
                    .takeLast(10)
                if (orderLookupPhone.length == 10) {
                    repository.fetchOrdersByPhone(orderLookupPhone).onSuccess { cloud ->
                        cloud.forEach { keyValueStore.markOrderCloudSynced(it.orderId) }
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
        val previousLocal = _uiState.value.localOrders
        val byId = fetched.associateBy { it.orderId }
        val updatedLocal = previousLocal.map { local ->
            byId[local.orderId]?.let { cloud ->
                local.copy(
                    orderStatus = cloud.orderStatus,
                    paymentStatus = cloud.paymentStatus
                )
            } ?: local
        }
        keyValueStore.saveLocalOrders(updatedLocal)
        val alerts = MKartNotificationHelper.evaluateOrderChanges(
            store = keyValueStore,
            fetchedOrders = fetched,
            localOrdersSnapshot = previousLocal
        )
        _uiState.update {
            it.copy(
                cloudOrders = fetched,
                localOrders = updatedLocal
            )
        }
        alerts.lastOrNull()?.let { alert ->
            val updated = alert.order
            showDynamicPill(
                tag = "ORDER UPDATE",
                title = alert.title,
                subtitle = alert.body,
                tone = if (
                    updated.orderStatus.contains("cancel", ignoreCase = true) ||
                    updated.orderStatus.contains("declined", ignoreCase = true) ||
                    updated.paymentStatus.contains("declined", ignoreCase = true) ||
                    updated.paymentStatus.contains("not received", ignoreCase = true)
                ) PillTone.ERROR else PillTone.INFO,
                ctaText = "Track",
                targetType = "orders",
                durationMs = 5800L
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
        if (added) {
            showDynamicPill(
                tag = "SAVED TO WISHLIST",
                title = product.title,
                subtitle = "${StoreEngine.formatPrice(product.sellingPrice)} • Saved to favorites",
                imageUrl = product.image,
                tone = PillTone.WISH,
                ctaText = "Wishlist",
                targetType = "wishlist"
            )
        } else {
            showDynamicPill(
                tag = "WISHLIST",
                title = "Removed from Wishlist",
                subtitle = product.title,
                imageUrl = product.image,
                tone = PillTone.INFO,
                durationMs = 2600L
            )
        }
    }

    fun addToCart(product: StoreProduct, qtyDelta: Int = 1) {
        if (!product.isAvailable) {
            showDynamicPill(
                tag = "OUT OF STOCK",
                title = product.title,
                subtitle = "This item is currently unavailable.",
                imageUrl = product.image,
                tone = PillTone.ERROR
            )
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
        val totalInBag = list.sumOf { it.quantity }
        showDynamicPill(
            tag = "ADDED TO BAG",
            title = product.title,
            subtitle = "${StoreEngine.formatPrice(product.sellingPrice)} • $totalInBag item${if (totalInBag > 1) "s" else ""} in bag",
            imageUrl = product.image,
            tone = PillTone.SUCCESS,
            ctaText = "View Bag",
            targetType = "tab:bag"
        )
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
        val eval = StoreEngine.evaluateCoupon(
            codeInput = code,
            items = _uiState.value.cartItems,
            availableCoupons = coupons
        )
        if (eval.isValid) {
            _uiState.update { it.copy(appliedCouponCode = eval.code) }
        }
        showDynamicPill(
            tag = if (eval.isValid) "COUPON APPLIED" else "COUPON NOTICE",
            title = eval.message,
            tone = if (eval.isValid) PillTone.PROMO else PillTone.ERROR
        )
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

    private suspend fun syncPendingOrdersToCloud() {
        val pendingIds = keyValueStore.loadPendingOrderSyncIds()
        if (pendingIds.isEmpty()) return
        val localOrders = _uiState.value.localOrders
        pendingIds.forEach { orderId ->
            val order = localOrders.firstOrNull { it.orderId == orderId } ?: run {
                keyValueStore.markOrderCloudSynced(orderId)
                return@forEach
            }
            repository.submitOrderToCloud(order).onSuccess {
                keyValueStore.markOrderCloudSynced(orderId)
            }
        }
    }

    fun preSubmitPendingUpiOrder(order: StoreOrder) {
        viewModelScope.launch {
            repository.submitOrderToCloud(order)
                .onSuccess {
                    keyValueStore.markOrderCloudSynced(order.orderId)
                }
        }
    }

    fun pollCloudOrdersForCheckout(phone: String) {
        val clean = phone.filter { it.isDigit() }.takeLast(10)
        if (clean.length != 10) return
        viewModelScope.launch {
            repository.fetchOrdersByPhone(clean).onSuccess { fetched ->
                fetched.forEach { keyValueStore.markOrderCloudSynced(it.orderId) }
                if (fetched.isNotEmpty()) {
                    _uiState.update { it.copy(cloudOrders = fetched) }
                }
            }
        }
    }

    fun completeVerifiedCheckoutOrder(cloudOrder: StoreOrder) {
        val orders = listOf(cloudOrder) + _uiState.value.localOrders.filterNot { it.orderId == cloudOrder.orderId }
        keyValueStore.saveLocalOrders(orders)
        keyValueStore.markOrderCloudSynced(cloudOrder.orderId)
        val knownStatuses = keyValueStore.loadKnownOrderStatuses().toMutableMap()
        knownStatuses[cloudOrder.orderId] = "${cloudOrder.orderStatus}||${cloudOrder.paymentStatus}"
        keyValueStore.saveKnownOrderStatuses(knownStatuses)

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
        showDynamicPill(
            tag = "PAYMENT SUCCESSFUL",
            title = "Payment Verified — Order #${cloudOrder.orderId}",
            subtitle = "We are preparing your order!",
            tone = PillTone.SUCCESS,
            durationMs = 6000L
        )
    }

    fun placeOrder(order: StoreOrder) {
        val orders = listOf(order) + _uiState.value.localOrders
        keyValueStore.saveLocalOrders(orders)
        keyValueStore.markOrderPendingSync(order.orderId)
        val knownStatuses = keyValueStore.loadKnownOrderStatuses().toMutableMap()
        knownStatuses[order.orderId] = "${order.orderStatus}||${order.paymentStatus}"
        keyValueStore.saveKnownOrderStatuses(knownStatuses)
        MKartBackgroundSyncWorker.scheduleOrderFollowUp(getApplication(), delayMinutes = 2L)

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
                .onSuccess {
                    keyValueStore.markOrderCloudSynced(order.orderId)
                    showDynamicPill(
                        tag = "ORDER CONFIRMED",
                        title = "Order #${order.orderId} Placed",
                        subtitle = "${StoreEngine.formatPrice(order.totalAmount)} • ${order.paymentStatus}",
                        tone = PillTone.SUCCESS,
                        durationMs = 5000L
                    )
                }
                .onFailure {
                    emitMessage("Order saved on device — will retry syncing, or tap Send Order on WhatsApp.")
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
        val offerAlerts = MKartNotificationHelper.evaluateOfferChanges(keyValueStore, cfg)
        offerAlerts.firstOrNull()?.let { alert ->
            val pillTone = when (alert.tone.lowercase()) {
                "success" -> PillTone.SUCCESS
                "promo" -> PillTone.PROMO
                "wish" -> PillTone.WISH
                "info" -> PillTone.INFO
                "error" -> PillTone.ERROR
                else -> PillTone.DEAL
            }
            showDynamicPill(
                tag = alert.tag,
                title = alert.title,
                subtitle = alert.body,
                imageUrl = alert.imageUrl,
                tone = pillTone,
                ctaText = alert.ctaText,
                targetType = alert.targetType,
                durationMs = 5800L
            )
        }
    }

    fun toggleSystemNotifications(enabled: Boolean) {
        keyValueStore.setSystemNotificationsEnabled(enabled)
        _uiState.update { it.copy(systemNotificationsEnabled = enabled) }
        if (enabled) {
            MKartBackgroundSyncWorker.schedulePeriodic(getApplication())
            emitMessage("Background order & offer alerts enabled")
        } else {
            emitMessage("Background offer & order notifications paused")
        }
    }

    fun sendTestSystemNotification() {
        val sent = MKartNotificationHelper.postSampleTestNotification(getApplication())
        if (sent) {
            emitMessage("Sent sample notification — check your status bar / notification shade!")
        } else {
            emitMessage("Enable Notification permission for MKart Store in Settings to receive background alerts.")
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

    fun showDynamicPill(
        tag: String = "MKART STORE",
        title: String,
        subtitle: String = "",
        imageUrl: String = "",
        tone: PillTone = PillTone.SUCCESS,
        ctaText: String = "",
        targetType: String = "",
        durationMs: Long = 3800L
    ) {
        if (title.isBlank()) return
        val uid = ++pillUidCounter
        _uiState.update {
            it.copy(
                activePill = DynamicPillState(
                    uid = uid,
                    tag = tag,
                    title = title,
                    subtitle = subtitle,
                    imageUrl = imageUrl,
                    tone = tone,
                    ctaText = ctaText,
                    targetType = targetType,
                    durationMs = durationMs.coerceIn(2200L, 9000L)
                )
            )
        }
    }

    fun dismissDynamicPill(uid: Long? = null) {
        _uiState.update { state ->
            val current = state.activePill
            if (current == null || (uid != null && current.uid != uid)) state
            else state.copy(activePill = null)
        }
    }

    fun handleDynamicPillAction(targetType: String) {
        val raw = targetType.trim()
        dismissDynamicPill()
        if (raw.isBlank()) return

        _uiState.update {
            it.copy(
                activeDetailProduct = null,
                checkoutItems = null,
                checkoutWasFromCart = false,
                isSearchSheetOpen = false
            )
        }

        when {
            raw == "orders" || raw == "wishlist" -> selectTab(MainTab.ACCOUNT)
            raw.startsWith("tab:") -> {
                val tab = when (raw.removePrefix("tab:").trim().lowercase()) {
                    "categories" -> MainTab.CATEGORIES
                    "trending" -> MainTab.TRENDING
                    "bag", "cart" -> MainTab.CART
                    "account" -> MainTab.ACCOUNT
                    else -> MainTab.HOME
                }
                selectTab(tab)
            }
            raw.startsWith("category:") -> {
                val cat = raw.removePrefix("category:").trim().ifBlank { "All" }
                selectCategoryAndBrowse(cat, switchToHome = true)
            }
            raw.startsWith("coupon:") -> {
                val code = raw.removePrefix("coupon:").trim().uppercase()
                selectTab(MainTab.CART)
                if (code.isNotBlank()) applyCoupon(code)
            }
            raw.startsWith("product:") -> {
                val pid = raw.removePrefix("product:").trim()
                val match = _uiState.value.products.firstOrNull { it.id == pid }
                if (match != null) {
                    openProductDetail(match)
                } else {
                    selectTab(MainTab.HOME)
                }
            }
            else -> selectTab(MainTab.HOME)
        }
    }

    fun emitMessage(message: String) {
        val lower = message.lowercase()
        val tone = when {
            lower.contains("out of stock") || lower.contains("invalid") || lower.contains("could not") || lower.contains("enter a valid") || lower.contains("empty") -> PillTone.ERROR
            lower.contains("wishlist") -> PillTone.WISH
            lower.contains("coupon") || lower.contains("off") || lower.contains("save") -> PillTone.PROMO
            else -> PillTone.INFO
        }
        val tag = when (tone) {
            PillTone.ERROR -> "NOTICE"
            PillTone.WISH -> "WISHLIST"
            PillTone.PROMO -> "OFFER"
            PillTone.INFO -> "MKART STORE"
            else -> "MKART STORE"
        }
        showDynamicPill(tag = tag, title = message, tone = tone, durationMs = 3400L)
    }
}
