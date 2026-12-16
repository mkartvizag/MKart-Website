package com.mkart.store.shared

import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.builtins.MapSerializer
import kotlinx.serialization.builtins.serializer

open class StorePreferencesHelper(private val store: KeyValueStore) {
    private val json = StoreJsonCodec.json

    fun loadCart(): List<CartItem> {
        val raw = store.getString(KEY_CART, "")
        if (raw.isBlank()) return emptyList()
        return runCatching {
            json.decodeFromString(ListSerializer(CartItem.serializer()), raw)
        }.getOrDefault(emptyList())
    }

    fun saveCart(items: List<CartItem>) {
        store.putString(KEY_CART, json.encodeToString(ListSerializer(CartItem.serializer()), items))
    }

    fun loadWishlistIds(): Set<String> {
        val raw = store.getString(KEY_WISHLIST, "")
        if (raw.isBlank()) return emptySet()
        return runCatching {
            json.decodeFromString(ListSerializer(String.serializer()), raw).toSet()
        }.getOrDefault(emptySet())
    }

    fun saveWishlistIds(ids: Set<String>) {
        store.putString(
            KEY_WISHLIST,
            json.encodeToString(ListSerializer(String.serializer()), ids.toList())
        )
    }

    fun loadAddresses(): List<SavedAddress> {
        val raw = store.getString(KEY_ADDRESSES, "")
        if (raw.isBlank()) return emptyList()
        return runCatching {
            json.decodeFromString(ListSerializer(SavedAddress.serializer()), raw)
        }.getOrDefault(emptyList())
    }

    fun saveAddresses(list: List<SavedAddress>) {
        store.putString(
            KEY_ADDRESSES,
            json.encodeToString(ListSerializer(SavedAddress.serializer()), list)
        )
    }

    fun loadLocalOrders(): List<StoreOrder> {
        val raw = store.getString(KEY_ORDERS, "")
        if (raw.isBlank()) return emptyList()
        return runCatching {
            json.decodeFromString(ListSerializer(StoreOrder.serializer()), raw)
        }.getOrDefault(emptyList())
    }

    fun saveLocalOrders(list: List<StoreOrder>) {
        store.putString(
            KEY_ORDERS,
            json.encodeToString(ListSerializer(StoreOrder.serializer()), list)
        )
    }

    fun loadCachedProducts(): List<StoreProduct> {
        val raw = store.getString(KEY_CACHED_PRODUCTS, "")
        if (raw.isBlank()) return emptyList()
        return runCatching {
            json.decodeFromString(ListSerializer(StoreProduct.serializer()), raw)
        }.getOrDefault(emptyList())
    }

    fun saveCachedProducts(list: List<StoreProduct>) {
        store.putString(
            KEY_CACHED_PRODUCTS,
            json.encodeToString(ListSerializer(StoreProduct.serializer()), list)
        )
    }

    fun loadRecentlyViewedIds(): List<String> {
        val raw = store.getString(KEY_RECENTLY_VIEWED, "")
        if (raw.isBlank()) return emptyList()
        return runCatching {
            json.decodeFromString(ListSerializer(String.serializer()), raw)
        }.getOrDefault(emptyList())
    }

    fun saveRecentlyViewedIds(ids: List<String>) {
        store.putString(
            KEY_RECENTLY_VIEWED,
            json.encodeToString(ListSerializer(String.serializer()), ids.take(12))
        )
    }

    fun loadRecentSearches(): List<String> {
        val raw = store.getString(KEY_RECENT_SEARCHES, "")
        if (raw.isBlank()) return emptyList()
        return runCatching {
            json.decodeFromString(ListSerializer(String.serializer()), raw)
        }.getOrDefault(emptyList())
    }

    fun saveRecentSearches(queries: List<String>) {
        store.putString(
            KEY_RECENT_SEARCHES,
            json.encodeToString(ListSerializer(String.serializer()), queries.take(10))
        )
    }

    fun loadSelectedPincode(): String = store.getString(KEY_PINCODE, StoreConfig.DEFAULT_PINCODE)

    fun saveSelectedPincode(pincode: String) = store.putString(KEY_PINCODE, pincode)

    fun loadCachedAppConfig(): RemoteAppConfig {
        val raw = store.getString(KEY_APP_CONFIG, "")
        if (raw.isBlank()) return RemoteAppConfig()
        return runCatching {
            val decoded = json.decodeFromString(RemoteAppConfig.serializer(), raw)
            decoded.copy(
                merchantUpiId = decoded.merchantUpiId.ifBlank { StoreConfig.DEFAULT_MERCHANT_UPI_ID },
                merchantCode = decoded.merchantCode.ifBlank { StoreConfig.DEFAULT_MERCHANT_CODE }
            )
        }.getOrDefault(RemoteAppConfig())
    }

    fun saveCachedAppConfig(config: RemoteAppConfig) {
        store.putString(KEY_APP_CONFIG, json.encodeToString(RemoteAppConfig.serializer(), config))
    }

    fun loadLastSeenPillId(): String = store.getString(KEY_LAST_SEEN_PILL_ID, "")

    fun saveLastSeenPillId(id: String) {
        store.putString(KEY_LAST_SEEN_PILL_ID, id)
    }

    fun loadKnownOrderStatuses(): Map<String, String> {
        val raw = store.getString(KEY_ORDER_STATUS_MAP, "")
        if (raw.isBlank()) return emptyMap()
        return runCatching {
            json.decodeFromString(MapSerializer(String.serializer(), String.serializer()), raw)
        }.getOrDefault(emptyMap())
    }

    fun saveKnownOrderStatuses(map: Map<String, String>) {
        store.putString(
            KEY_ORDER_STATUS_MAP,
            json.encodeToString(MapSerializer(String.serializer(), String.serializer()), map)
        )
    }

    fun hasKnownCouponsSeeded(): Boolean = store.getString(KEY_KNOWN_COUPONS, "").isNotBlank()

    fun loadKnownCouponCodes(): Set<String> {
        val raw = store.getString(KEY_KNOWN_COUPONS, "")
        if (raw.isBlank()) return emptySet()
        return runCatching {
            json.decodeFromString(ListSerializer(String.serializer()), raw).toSet()
        }.getOrDefault(emptySet())
    }

    fun saveKnownCouponCodes(codes: Set<String>) {
        store.putString(
            KEY_KNOWN_COUPONS,
            json.encodeToString(ListSerializer(String.serializer()), codes.toList())
        )
    }

    fun loadPendingOrderSyncIds(): Set<String> {
        val raw = store.getString(KEY_PENDING_ORDER_SYNC_IDS, "")
        if (raw.isBlank()) return emptySet()
        return runCatching {
            json.decodeFromString(ListSerializer(String.serializer()), raw).toSet()
        }.getOrDefault(emptySet())
    }

    fun savePendingOrderSyncIds(ids: Set<String>) {
        store.putString(
            KEY_PENDING_ORDER_SYNC_IDS,
            json.encodeToString(ListSerializer(String.serializer()), ids.toList())
        )
    }

    fun markOrderPendingSync(orderId: String) {
        if (orderId.isBlank()) return
        val next = loadPendingOrderSyncIds().toMutableSet()
        next.add(orderId)
        savePendingOrderSyncIds(next)
    }

    fun markOrderCloudSynced(orderId: String) {
        if (orderId.isBlank()) return
        val current = loadPendingOrderSyncIds()
        if (orderId in current) {
            savePendingOrderSyncIds(current - orderId)
        }
    }

    fun clearAllUserData() {
        store.putString(KEY_CART, "[]")
        store.putString(KEY_WISHLIST, "[]")
        store.putString(KEY_ADDRESSES, "[]")
        store.putString(KEY_ORDERS, "[]")
        store.putString(KEY_RECENTLY_VIEWED, "[]")
        store.putString(KEY_RECENT_SEARCHES, "[]")
        store.putString(KEY_PINCODE, StoreConfig.DEFAULT_PINCODE)
        store.putString(KEY_PENDING_ORDER_SYNC_IDS, "[]")
    }

    companion object {
        private const val KEY_CART = "cart_items"
        private const val KEY_WISHLIST = "wishlist_ids"
        private const val KEY_ADDRESSES = "saved_addresses"
        private const val KEY_ORDERS = "local_orders"
        private const val KEY_CACHED_PRODUCTS = "cached_products"
        private const val KEY_RECENTLY_VIEWED = "recently_viewed_ids"
        private const val KEY_RECENT_SEARCHES = "recent_searches"
        private const val KEY_PINCODE = "selected_pincode"
        private const val KEY_APP_CONFIG = "cached_app_config"
        private const val KEY_LAST_SEEN_PILL_ID = "last_seen_pill_id"
        private const val KEY_ORDER_STATUS_MAP = "known_order_status_map"
        private const val KEY_KNOWN_COUPONS = "known_coupon_codes"
        private const val KEY_PENDING_ORDER_SYNC_IDS = "pending_order_sync_ids"
    }
}
