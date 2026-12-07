package com.mkart.store.shared

expect fun currentTimeMillis(): Long

interface KeyValueStore {
    fun getString(key: String, default: String): String
    fun putString(key: String, value: String)
}

interface PlatformActions {
    fun callStore()
    fun openMapsToStore()
    fun openUpiApp(upiUri: String): Boolean
    fun openUrl(url: String)
    fun openWhatsApp(message: String)
    fun shareText(title: String, text: String)
}

interface StoreRepository {
    suspend fun fetchProducts(): Result<List<StoreProduct>>
    suspend fun fetchAppConfig(): Result<RemoteAppConfig>
    suspend fun submitOrderToCloud(order: StoreOrder): Result<Unit>
    suspend fun fetchOrdersByPhone(phone: String): Result<List<StoreOrder>>
}
