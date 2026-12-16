package com.mkart.store.shared

import android.app.DownloadManager
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.util.concurrent.TimeUnit

actual fun currentTimeMillis(): Long = System.currentTimeMillis()

class AndroidKeyValueStore(context: Context) : KeyValueStore {
    private val prefs = context.getSharedPreferences("mkart_store_prefs", Context.MODE_PRIVATE)
    private val helper = StorePreferencesHelper(this)

    override fun getString(key: String, default: String): String {
        return prefs.getString(key, default) ?: default
    }

    override fun putString(key: String, value: String) {
        prefs.edit().putString(key, value).apply()
    }

    fun loadCart(): List<CartItem> = helper.loadCart()
    fun saveCart(items: List<CartItem>) = helper.saveCart(items)

    fun loadWishlistIds(): Set<String> = helper.loadWishlistIds()
    fun saveWishlistIds(ids: Set<String>) = helper.saveWishlistIds(ids)

    fun loadAddresses(): List<SavedAddress> = helper.loadAddresses()
    fun saveAddresses(list: List<SavedAddress>) = helper.saveAddresses(list)

    fun loadLocalOrders(): List<StoreOrder> = helper.loadLocalOrders()
    fun saveLocalOrders(list: List<StoreOrder>) = helper.saveLocalOrders(list)

    fun loadCachedProducts(): List<StoreProduct> = helper.loadCachedProducts()
    fun saveCachedProducts(list: List<StoreProduct>) = helper.saveCachedProducts(list)

    fun loadRecentlyViewedIds(): List<String> = helper.loadRecentlyViewedIds()
    fun saveRecentlyViewedIds(ids: List<String>) = helper.saveRecentlyViewedIds(ids)

    fun loadRecentSearches(): List<String> = helper.loadRecentSearches()
    fun saveRecentSearches(queries: List<String>) = helper.saveRecentSearches(queries)

    fun loadSelectedPincode(): String = helper.loadSelectedPincode()
    fun saveSelectedPincode(pincode: String) = helper.saveSelectedPincode(pincode)
    fun loadCachedAppConfig(): RemoteAppConfig = helper.loadCachedAppConfig()
    fun saveCachedAppConfig(config: RemoteAppConfig) = helper.saveCachedAppConfig(config)
    fun loadLastSeenPillId(): String = helper.loadLastSeenPillId()
    fun saveLastSeenPillId(id: String) = helper.saveLastSeenPillId(id)
    fun loadKnownOrderStatuses(): Map<String, String> = helper.loadKnownOrderStatuses()
    fun saveKnownOrderStatuses(map: Map<String, String>) = helper.saveKnownOrderStatuses(map)
    fun hasKnownCouponsSeeded(): Boolean = helper.hasKnownCouponsSeeded()
    fun loadKnownCouponCodes(): Set<String> = helper.loadKnownCouponCodes()
    fun saveKnownCouponCodes(codes: Set<String>) = helper.saveKnownCouponCodes(codes)
    fun isSystemNotificationsEnabled(): Boolean = prefs.getBoolean("system_notifications_enabled", true)
    fun setSystemNotificationsEnabled(enabled: Boolean) {
        prefs.edit().putBoolean("system_notifications_enabled", enabled).apply()
    }
    fun loadLastAutoDownloadedVersionCode(): Int = prefs.getInt("last_auto_dl_ver", 0)
    fun saveLastAutoDownloadedVersionCode(versionCode: Int) {
        prefs.edit().putInt("last_auto_dl_ver", versionCode).apply()
    }
    fun loadPendingOrderSyncIds(): Set<String> = helper.loadPendingOrderSyncIds()
    fun markOrderPendingSync(orderId: String) = helper.markOrderPendingSync(orderId)
    fun markOrderCloudSynced(orderId: String) = helper.markOrderCloudSynced(orderId)
    fun clearAllUserData() = helper.clearAllUserData()
}

class AndroidPlatformActions(private val context: Context) : PlatformActions {
    override fun callStore() {
        val intent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:${StoreConfig.STORE_PHONE_E164}"))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        runCatching { context.startActivity(intent) }
    }

    override fun openMapsToStore() {
        val q = StoreEngine.urlEncode("MKart Mobile Accessories Gajuwaka Visakhapatnam")
        openUrl("https://maps.google.com/?q=$q")
    }

    override fun openUpiApp(upiUri: String): Boolean {
        return try {
            val baseIntent = Intent(Intent.ACTION_VIEW, Uri.parse(upiUri))
            val chooser = Intent.createChooser(baseIntent, "Pay with UPI App")
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(chooser)
            true
        } catch (_: ActivityNotFoundException) {
            false
        } catch (_: Exception) {
            try {
                val fallback = Intent(Intent.ACTION_VIEW, Uri.parse(upiUri))
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                context.startActivity(fallback)
                true
            } catch (_: Exception) {
                false
            }
        }
    }

    override fun openUrl(url: String) {
        val action = if (url.startsWith("tel:", ignoreCase = true)) {
            Intent.ACTION_DIAL
        } else {
            Intent.ACTION_VIEW
        }
        val intent = Intent(action, Uri.parse(url))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        runCatching { context.startActivity(intent) }
    }

    fun enqueueApkDownload(url: String, versionName: String): Boolean {
        return runCatching {
            val dm = context.getSystemService(Context.DOWNLOAD_SERVICE) as? DownloadManager
                ?: return false
            val fileName = "MKartStore-v${versionName.replace("[^0-9A-Za-z._-]".toRegex(), "")}.apk"
            val request = DownloadManager.Request(Uri.parse(url))
                .setTitle("MKart Store v$versionName Update")
                .setDescription("Tap notification after download to install latest update")
                .setMimeType("application/vnd.android.package-archive")
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                .setAllowedOverMetered(true)
                .setAllowedOverRoaming(true)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName)
            } else {
                request.setDestinationInExternalFilesDir(context, Environment.DIRECTORY_DOWNLOADS, fileName)
            }
            dm.enqueue(request)
            true
        }.getOrDefault(false)
    }

    override fun openWhatsApp(message: String) {
        val encoded = StoreEngine.urlEncode(message)
        openUrl("https://wa.me/${StoreConfig.WHATSAPP_NUMBER}?text=$encoded")
    }

    override fun shareText(title: String, text: String) {
        val sendIntent = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_SUBJECT, title)
            putExtra(Intent.EXTRA_TEXT, text)
        }
        val chooser = Intent.createChooser(sendIntent, title)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        runCatching { context.startActivity(chooser) }
    }
}

class AndroidStoreRepository : StoreRepository {
    private val client = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .build()
    private val jsonMedia = "application/json; charset=utf-8".toMediaType()

    override suspend fun fetchProducts(): Result<List<StoreProduct>> = withContext(Dispatchers.IO) {
        runCatching {
            val request = Request.Builder()
                .url("${StoreConfig.SUPABASE_URL}/rest/v1/products?select=*&order=created_at.desc")
                .get()
                .addHeader("apikey", StoreConfig.SUPABASE_ANON_KEY)
                .addHeader("Authorization", "Bearer ${StoreConfig.SUPABASE_ANON_KEY}")
                .build()

            client.newCall(request).execute().use { response ->
                val body = response.body?.string().orEmpty()
                if (!response.isSuccessful) {
                    error("HTTP ${response.code}: ${response.message}")
                }
                StoreJsonCodec.parseProductsArray(body)
            }
        }
    }

    override suspend fun fetchAppConfig(): Result<RemoteAppConfig> = withContext(Dispatchers.IO) {
        runCatching {
            val request = Request.Builder()
                .url("${StoreConfig.SUPABASE_URL}/rest/v1/app_config?id=eq.mobile_store_config&select=*")
                .get()
                .addHeader("apikey", StoreConfig.SUPABASE_ANON_KEY)
                .addHeader("Authorization", "Bearer ${StoreConfig.SUPABASE_ANON_KEY}")
                .build()

            client.newCall(request).execute().use { response ->
                val body = response.body?.string().orEmpty()
                if (!response.isSuccessful) {
                    error("HTTP ${response.code}: ${response.message}")
                }
                StoreJsonCodec.parseAppConfig(body)
            }
        }
    }

    override suspend fun submitOrderToCloud(order: StoreOrder): Result<Unit> = withContext(Dispatchers.IO) {
        runCatching {
            val payload = StoreJsonCodec.buildOrderPayloadJson(order)
            val rpcPayload = StoreJsonCodec.buildOrderRpcPayloadJson(order)
            // Prefer secure server RPC; fallback to direct table if RPC not yet deployed
            val rpcBody = """{"p_order":$rpcPayload}"""
            val rpcReq = Request.Builder()
                .url("${StoreConfig.SUPABASE_URL}/rest/v1/rpc/place_mkart_order")
                .post(rpcBody.toRequestBody(jsonMedia))
                .addHeader("apikey", StoreConfig.SUPABASE_ANON_KEY)
                .addHeader("Authorization", "Bearer ${StoreConfig.SUPABASE_ANON_KEY}")
                .addHeader("Content-Type", "application/json")
                .build()

            val rpcCode = client.newCall(rpcReq).execute().use { resp ->
                if (resp.isSuccessful || resp.code == 409) return@runCatching
                resp.code
            }
            if (rpcCode != 404) {
                error("Cloud order sync failed (HTTP $rpcCode)")
            }

            val request = Request.Builder()
                .url("${StoreConfig.SUPABASE_URL}/rest/v1/orders")
                .post(payload.toRequestBody(jsonMedia))
                .addHeader("apikey", StoreConfig.SUPABASE_ANON_KEY)
                .addHeader("Authorization", "Bearer ${StoreConfig.SUPABASE_ANON_KEY}")
                .addHeader("Content-Type", "application/json")
                .addHeader("Prefer", "return=minimal")
                .build()

            client.newCall(request).execute().use { response ->
                if (!response.isSuccessful && response.code != 409) {
                    error("Cloud order sync skipped (${response.code})")
                }
            }
        }
    }

    override suspend fun fetchOrdersByPhone(phone: String): Result<List<StoreOrder>> = withContext(Dispatchers.IO) {
        runCatching {
            val cleanPhone = phone.trim()
            val rpcBody = """{"p_phone":"$cleanPhone"}"""
            val rpcReq = Request.Builder()
                .url("${StoreConfig.SUPABASE_URL}/rest/v1/rpc/get_orders_by_phone")
                .post(rpcBody.toRequestBody(jsonMedia))
                .addHeader("apikey", StoreConfig.SUPABASE_ANON_KEY)
                .addHeader("Authorization", "Bearer ${StoreConfig.SUPABASE_ANON_KEY}")
                .addHeader("Content-Type", "application/json")
                .build()

            val rpcResult: Pair<Int, String> = client.newCall(rpcReq).execute().use { resp ->
                resp.code to resp.body?.string().orEmpty()
            }
            if (rpcResult.first in 200..299) {
                return@runCatching StoreJsonCodec.parseOrdersArray(rpcResult.second)
            }
            if (rpcResult.first != 404) {
                error("HTTP ${rpcResult.first}")
            }

            val encodedPhone = StoreEngine.urlEncode(cleanPhone)
            val request = Request.Builder()
                .url("${StoreConfig.SUPABASE_URL}/rest/v1/orders?phone=eq.$encodedPhone&order=created_at.desc")
                .get()
                .addHeader("apikey", StoreConfig.SUPABASE_ANON_KEY)
                .addHeader("Authorization", "Bearer ${StoreConfig.SUPABASE_ANON_KEY}")
                .build()

            client.newCall(request).execute().use { response ->
                val body = response.body?.string().orEmpty()
                if (!response.isSuccessful) {
                    error("HTTP ${response.code}: ${response.message}")
                }
                StoreJsonCodec.parseOrdersArray(body)
            }
        }
    }
}
