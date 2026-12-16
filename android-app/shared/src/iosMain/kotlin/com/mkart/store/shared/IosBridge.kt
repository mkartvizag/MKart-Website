package com.mkart.store.shared

import kotlinx.cinterop.ExperimentalForeignApi
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import platform.Foundation.NSDate
import platform.Foundation.NSHTTPURLResponse
import platform.Foundation.NSMutableURLRequest
import platform.Foundation.NSString
import platform.Foundation.NSURL
import platform.Foundation.NSURLSession
import platform.Foundation.NSUTF8StringEncoding
import platform.Foundation.NSUserDefaults
import platform.Foundation.create
import platform.Foundation.dataTaskWithRequest
import platform.Foundation.dataUsingEncoding
import platform.Foundation.setHTTPBody
import platform.Foundation.setHTTPMethod
import platform.Foundation.setValue
import platform.Foundation.timeIntervalSince1970
import platform.UIKit.UIActivityViewController
import platform.UIKit.UIApplication
import platform.UIKit.UIViewController
import platform.darwin.dispatch_async
import platform.darwin.dispatch_get_main_queue
import kotlin.coroutines.resume

actual fun currentTimeMillis(): Long = (NSDate().timeIntervalSince1970 * 1000.0).toLong()

class IosKeyValueStore : KeyValueStore {
    private val defaults = NSUserDefaults.standardUserDefaults

    override fun getString(key: String, default: String): String {
        return defaults.stringForKey(key) ?: default
    }

    override fun putString(key: String, value: String) {
        defaults.setObject(value, forKey = key)
    }
}

class IosPlatformActions : PlatformActions {
    override fun callStore() {
        openUrl("tel:${StoreConfig.STORE_PHONE_E164}")
    }

    override fun openMapsToStore() {
        val q = StoreEngine.urlEncode("MKart Mobile Accessories Gajuwaka Visakhapatnam")
        openUrl("https://maps.apple.com/?q=$q")
    }

    override fun openUpiApp(upiUri: String): Boolean {
        val app = UIApplication.sharedApplication
        val queryPart = upiUri.substringAfter("?", "")
        val candidates = buildList {
            add(upiUri)
            if (queryPart.isNotEmpty()) {
                add("tez://upi/pay?$queryPart")
                add("phonepe://pay?$queryPart")
                add("paytmmp://pay?$queryPart")
            }
        }
        for (raw in candidates) {
            val url = NSURL.URLWithString(raw) ?: continue
            if (app.canOpenURL(url)) {
                dispatch_async(dispatch_get_main_queue()) {
                    app.openURL(url, options = emptyMap<Any?, Any>(), completionHandler = null)
                }
                return true
            }
        }
        return false
    }

    override fun openUrl(url: String) {
        val nsUrl = NSURL.URLWithString(url) ?: return
        dispatch_async(dispatch_get_main_queue()) {
            UIApplication.sharedApplication.openURL(
                nsUrl,
                options = emptyMap<Any?, Any>(),
                completionHandler = null
            )
        }
    }

    override fun openWhatsApp(message: String) {
        val encoded = StoreEngine.urlEncode(message)
        openUrl("https://wa.me/${StoreConfig.WHATSAPP_NUMBER}?text=$encoded")
    }

    override fun shareText(title: String, text: String) {
        dispatch_async(dispatch_get_main_queue()) {
            val controller = UIActivityViewController(
                activityItems = listOf(text),
                applicationActivities = null
            )
            topViewController()?.presentViewController(controller, animated = true, completion = null)
        }
    }

    private fun topViewController(): UIViewController? {
        val keyWindow = UIApplication.sharedApplication.keyWindow
        var top = keyWindow?.rootViewController
        while (top?.presentedViewController != null) {
            top = top.presentedViewController
        }
        return top
    }
}

@OptIn(ExperimentalForeignApi::class)
class IosStoreRepository : StoreRepository {
    override suspend fun fetchProducts(): Result<List<StoreProduct>> = runCatching {
        val body = performHttpRequest(
            urlString = "${StoreConfig.SUPABASE_URL}/rest/v1/products?select=*&order=created_at.desc",
            method = "GET",
            headers = mapOf(
                "apikey" to StoreConfig.SUPABASE_ANON_KEY,
                "Authorization" to "Bearer ${StoreConfig.SUPABASE_ANON_KEY}"
            ),
            body = null
        )
        StoreJsonCodec.parseProductsArray(body)
    }

    override suspend fun fetchAppConfig(): Result<RemoteAppConfig> = runCatching {
        val body = performHttpRequest(
            urlString = "${StoreConfig.SUPABASE_URL}/rest/v1/app_config?id=eq.mobile_store_config&select=*",
            method = "GET",
            headers = mapOf(
                "apikey" to StoreConfig.SUPABASE_ANON_KEY,
                "Authorization" to "Bearer ${StoreConfig.SUPABASE_ANON_KEY}"
            ),
            body = null
        )
        StoreJsonCodec.parseAppConfig(body)
    }

    override suspend fun submitOrderToCloud(order: StoreOrder): Result<Unit> = runCatching {
        val payload = StoreJsonCodec.buildOrderPayloadJson(order)
        val rpcPayload = StoreJsonCodec.buildOrderRpcPayloadJson(order)
        val rpcRes = runCatching {
            performHttpRequest(
                urlString = "${StoreConfig.SUPABASE_URL}/rest/v1/rpc/place_mkart_order",
                method = "POST",
                headers = mapOf(
                    "apikey" to StoreConfig.SUPABASE_ANON_KEY,
                    "Authorization" to "Bearer ${StoreConfig.SUPABASE_ANON_KEY}",
                    "Content-Type" to "application/json"
                ),
                body = """{"p_order":$rpcPayload}"""
            )
        }
        if (rpcRes.isSuccess) return@runCatching
        val errMsg = rpcRes.exceptionOrNull()?.message.orEmpty()
        if (errMsg.contains("HTTP 409")) return@runCatching
        if (!errMsg.contains("HTTP 404")) throw rpcRes.exceptionOrNull()!!

        val directRes = runCatching {
            performHttpRequest(
                urlString = "${StoreConfig.SUPABASE_URL}/rest/v1/orders",
                method = "POST",
                headers = mapOf(
                    "apikey" to StoreConfig.SUPABASE_ANON_KEY,
                    "Authorization" to "Bearer ${StoreConfig.SUPABASE_ANON_KEY}",
                    "Content-Type" to "application/json",
                    "Prefer" to "return=minimal"
                ),
                body = payload
            )
        }
        if (directRes.isFailure) {
            val directErr = directRes.exceptionOrNull()?.message.orEmpty()
            if (!directErr.contains("HTTP 409")) throw directRes.exceptionOrNull()!!
        }
    }

    override suspend fun fetchOrdersByPhone(phone: String): Result<List<StoreOrder>> = runCatching {
        val cleanPhone = phone.trim()
        val rpcRes = runCatching {
            performHttpRequest(
                urlString = "${StoreConfig.SUPABASE_URL}/rest/v1/rpc/get_orders_by_phone",
                method = "POST",
                headers = mapOf(
                    "apikey" to StoreConfig.SUPABASE_ANON_KEY,
                    "Authorization" to "Bearer ${StoreConfig.SUPABASE_ANON_KEY}",
                    "Content-Type" to "application/json"
                ),
                body = """{"p_phone":"$cleanPhone"}"""
            )
        }
        if (rpcRes.isSuccess) {
            return@runCatching StoreJsonCodec.parseOrdersArray(rpcRes.getOrThrow())
        }
        val errMsg = rpcRes.exceptionOrNull()?.message.orEmpty()
        if (!errMsg.contains("HTTP 404")) throw rpcRes.exceptionOrNull()!!

        val encodedPhone = StoreEngine.urlEncode(cleanPhone)
        val body = performHttpRequest(
            urlString = "${StoreConfig.SUPABASE_URL}/rest/v1/orders?phone=eq.$encodedPhone&order=created_at.desc",
            method = "GET",
            headers = mapOf(
                "apikey" to StoreConfig.SUPABASE_ANON_KEY,
                "Authorization" to "Bearer ${StoreConfig.SUPABASE_ANON_KEY}"
            ),
            body = null
        )
        StoreJsonCodec.parseOrdersArray(body)
    }

    private suspend fun performHttpRequest(
        urlString: String,
        method: String,
        headers: Map<String, String>,
        body: String?
    ): String = suspendCancellableCoroutine { continuation ->
        val nsUrl = NSURL.URLWithString(urlString)
            ?: error("Invalid URL: $urlString")
        val request = NSMutableURLRequest.requestWithURL(nsUrl).apply {
            setHTTPMethod(method)
            headers.forEach { (k, v) -> setValue(v, forHTTPHeaderField = k) }
            if (body != null) {
                val nsBody = (body as NSString).dataUsingEncoding(NSUTF8StringEncoding)
                setHTTPBody(nsBody)
            }
        }

        val task = NSURLSession.sharedSession.dataTaskWithRequest(request) { data, response, error ->
            if (!continuation.isActive) return@dataTaskWithRequest
            if (error != null) {
                continuation.resumeWith(
                    Result.failure(IllegalStateException(error.localizedDescription))
                )
                return@dataTaskWithRequest
            }
            val httpResp = response as? NSHTTPURLResponse
            val statusCode = httpResp?.statusCode?.toInt() ?: 0
            val text = if (data != null) {
                NSString.create(data = data, encoding = NSUTF8StringEncoding)?.toString().orEmpty()
            } else {
                ""
            }
            if (statusCode !in 200..299) {
                continuation.resumeWith(
                    Result.failure(IllegalStateException("HTTP $statusCode"))
                )
            } else {
                continuation.resume(text)
            }
        }
        continuation.invokeOnCancellation { task.cancel() }
        task.resume()
    }
}

class MKartIosBridge {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    val preferences = StorePreferencesHelper(IosKeyValueStore())
    val actions = IosPlatformActions()
    private val repository = IosStoreRepository()

    fun fetchProducts(onSuccess: (List<StoreProduct>) -> Unit, onError: (String) -> Unit) {
        scope.launch {
            repository.fetchProducts()
                .onSuccess { onSuccess(it) }
                .onFailure { onError(it.message ?: "Network error") }
        }
    }

    fun submitOrderToCloud(order: StoreOrder, onComplete: (Boolean, String?) -> Unit) {
        scope.launch {
            repository.submitOrderToCloud(order)
                .onSuccess { onComplete(true, null) }
                .onFailure { onComplete(false, it.message) }
        }
    }

    fun fetchOrdersByPhone(
        phone: String,
        onSuccess: (List<StoreOrder>) -> Unit,
        onError: (String) -> Unit
    ) {
        scope.launch {
            repository.fetchOrdersByPhone(phone)
                .onSuccess { onSuccess(it) }
                .onFailure { onError(it.message ?: "Network error") }
        }
    }

    fun filterProducts(
        products: List<StoreProduct>,
        query: String,
        category: String,
        maxPrice: Double,
        minDiscountPercent: Int,
        inStockOnly: Boolean,
        sortOption: SortOption
    ): List<StoreProduct> {
        return StoreEngine.filterAndSortProducts(
            products = products,
            criteria = FilterCriteria(
                query = query,
                category = category,
                maxPrice = if (maxPrice > 0.0) maxPrice else null,
                minDiscountPercent = if (minDiscountPercent > 0) minDiscountPercent else null,
                inStockOnly = inStockOnly,
                sortOption = sortOption
            )
        )
    }

    fun clearAllUserData() {
        preferences.clearAllUserData()
    }

    fun fetchAppConfig(onSuccess: (RemoteAppConfig) -> Unit, onError: (String) -> Unit) {
        scope.launch {
            repository.fetchAppConfig()
                .onSuccess { onSuccess(it) }
                .onFailure { onError(it.message ?: "Network error") }
        }
    }
}
