package com.mkart.admin

import com.mkart.store.shared.StoreConfig
import com.mkart.store.shared.StoreJsonCodec
import com.mkart.store.shared.StoreOrder
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

class AdminOrderRepository(private val prefs: AdminSessionPrefs) {
    private val client = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .build()

    private val jsonMedia = "application/json; charset=utf-8".toMediaType()

    private suspend fun ensureValidSession(forceRefresh: Boolean = false): AdminAuthSession? =
        withContext(Dispatchers.IO) {
            val current = prefs.loadSession() ?: return@withContext null
            val nowSec = System.currentTimeMillis() / 1000L
            val needsRefresh = forceRefresh || (current.expires_at > 0L && nowSec >= (current.expires_at - 60L))
            if (!needsRefresh) return@withContext current
            if (current.refresh_token.isBlank()) return@withContext current

            val bodyJson = buildJsonObject {
                put("refresh_token", current.refresh_token)
            }.toString()

            val req = Request.Builder()
                .url("${StoreConfig.SUPABASE_URL}/auth/v1/token?grant_type=refresh_token")
                .post(bodyJson.toRequestBody(jsonMedia))
                .addHeader("apikey", StoreConfig.SUPABASE_ANON_KEY)
                .addHeader("Content-Type", "application/json")
                .build()

            runCatching {
                client.newCall(req).execute().use { resp ->
                    if (!resp.isSuccessful) return@runCatching null
                    val raw = resp.body?.string().orEmpty()
                    val obj = StoreJsonCodec.json.parseToJsonElement(raw).jsonObject
                    val access = obj["access_token"]?.jsonPrimitive?.content.orEmpty()
                    if (access.isBlank()) return@runCatching null
                    val refresh = obj["refresh_token"]?.jsonPrimitive?.content ?: current.refresh_token
                    val expiresIn = obj["expires_in"]?.jsonPrimitive?.longOrNull ?: 3600L
                    val email = obj["user"]?.jsonObject?.get("email")?.jsonPrimitive?.content ?: current.email
                    val updated = AdminAuthSession(
                        access_token = access,
                        refresh_token = refresh,
                        expires_at = (System.currentTimeMillis() / 1000L) + expiresIn,
                        email = email
                    )
                    prefs.saveSession(updated)
                    updated
                }
            }.getOrNull() ?: if (forceRefresh) null else current
        }

    suspend fun fetchOrders(): Result<List<StoreOrder>> = withContext(Dispatchers.IO) {
        runCatching {
            var session = ensureValidSession() ?: error("Not signed in")
            var req = Request.Builder()
                .url("${StoreConfig.SUPABASE_URL}/rest/v1/orders?select=*&order=created_at.desc&limit=100")
                .get()
                .addHeader("apikey", StoreConfig.SUPABASE_ANON_KEY)
                .addHeader("Authorization", "Bearer ${session.access_token}")
                .build()

            var respTuple = client.newCall(req).execute().use { resp ->
                resp.code to resp.body?.string().orEmpty()
            }

            if (respTuple.first == 401) {
                session = ensureValidSession(forceRefresh = true) ?: error("Session expired — please sign in again")
                req = Request.Builder()
                    .url("${StoreConfig.SUPABASE_URL}/rest/v1/orders?select=*&order=created_at.desc&limit=100")
                    .get()
                    .addHeader("apikey", StoreConfig.SUPABASE_ANON_KEY)
                    .addHeader("Authorization", "Bearer ${session.access_token}")
                    .build()
                respTuple = client.newCall(req).execute().use { resp ->
                    resp.code to resp.body?.string().orEmpty()
                }
            }

            if (respTuple.first !in 200..299) {
                error("HTTP ${respTuple.first}")
            }
            StoreJsonCodec.parseOrdersArray(respTuple.second)
        }
    }

    suspend fun updateOrderStatus(
        orderId: String,
        orderStatus: String,
        paymentStatus: String? = null
    ): Result<Unit> = withContext(Dispatchers.IO) {
        runCatching {
            val session = ensureValidSession() ?: error("Not signed in")
            val bodyJson = buildJsonObject {
                put("order_status", orderStatus)
                if (!paymentStatus.isNullOrBlank()) {
                    put("payment_status", paymentStatus)
                }
            }.toString()
            val encodedId = URLEncoder.encode(orderId, "UTF-8")
            val req = Request.Builder()
                .url("${StoreConfig.SUPABASE_URL}/rest/v1/orders?order_id=eq.$encodedId")
                .patch(bodyJson.toRequestBody(jsonMedia))
                .addHeader("apikey", StoreConfig.SUPABASE_ANON_KEY)
                .addHeader("Authorization", "Bearer ${session.access_token}")
                .addHeader("Content-Type", "application/json")
                .addHeader("Prefer", "return=representation")
                .build()

            client.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) {
                    error("HTTP ${resp.code}")
                }
                val body = resp.body?.string().orEmpty()
                if (body.trim() == "[]") {
                    error("0 rows updated (check admin_users whitelist)")
                }
            }
        }
    }
}
