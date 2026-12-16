package com.mkart.admin

import android.content.Context
import com.mkart.store.shared.StoreJsonCodec
import com.mkart.store.shared.StoreOrder
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.builtins.serializer

@Serializable
data class AdminAuthSession(
    val access_token: String = "",
    val refresh_token: String = "",
    val expires_at: Long = 0L,
    val email: String = ""
)

class AdminSessionPrefs(context: Context) {
    private val prefs = context.getSharedPreferences("mkart_admin_native_prefs", Context.MODE_PRIVATE)
    private val json = StoreJsonCodec.json

    fun saveSessionJson(raw: String?) {
        if (raw.isNullOrBlank()) {
            prefs.edit().remove(KEY_SESSION_JSON).apply()
        } else {
            prefs.edit().putString(KEY_SESSION_JSON, raw).apply()
        }
    }

    fun loadSessionJson(): String = prefs.getString(KEY_SESSION_JSON, "").orEmpty()

    fun loadSession(): AdminAuthSession? {
        val raw = loadSessionJson()
        if (raw.isBlank()) return null
        return runCatching {
            json.decodeFromString(AdminAuthSession.serializer(), raw)
        }.getOrNull()?.takeIf { it.access_token.isNotBlank() }
    }

    fun saveSession(session: AdminAuthSession) {
        saveSessionJson(json.encodeToString(AdminAuthSession.serializer(), session))
    }

    fun isMonitorEnabled(): Boolean = prefs.getBoolean(KEY_MONITOR_ENABLED, true)

    fun setMonitorEnabled(enabled: Boolean) {
        prefs.edit().putBoolean(KEY_MONITOR_ENABLED, enabled).apply()
    }

    fun isRingMuted(): Boolean = prefs.getBoolean(KEY_RING_MUTED, false)

    fun setRingMuted(muted: Boolean) {
        prefs.edit().putBoolean(KEY_RING_MUTED, muted).apply()
    }

    fun hasKnownOrdersSeeded(): Boolean = prefs.contains(KEY_KNOWN_ORDER_IDS)

    fun loadKnownOrderIds(): Set<String> {
        val raw = prefs.getString(KEY_KNOWN_ORDER_IDS, "").orEmpty()
        if (raw.isBlank()) return emptySet()
        return runCatching {
            json.decodeFromString(ListSerializer(String.serializer()), raw).toSet()
        }.getOrDefault(emptySet())
    }

    fun saveKnownOrderIds(ids: List<String>) {
        prefs.edit().putString(
            KEY_KNOWN_ORDER_IDS,
            json.encodeToString(ListSerializer(String.serializer()), ids.distinct().take(300))
        ).apply()
    }

    fun loadIncomingQueue(): List<StoreOrder> {
        val raw = prefs.getString(KEY_INCOMING_QUEUE, "").orEmpty()
        if (raw.isBlank()) return emptyList()
        return runCatching {
            json.decodeFromString(ListSerializer(StoreOrder.serializer()), raw)
        }.getOrDefault(emptyList())
    }

    fun saveIncomingQueue(orders: List<StoreOrder>) {
        prefs.edit().putString(
            KEY_INCOMING_QUEUE,
            json.encodeToString(ListSerializer(StoreOrder.serializer()), orders)
        ).apply()
    }

    fun enqueueIncomingOrders(newOrders: List<StoreOrder>) {
        if (newOrders.isEmpty()) return
        val existing = loadIncomingQueue().toMutableList()
        val seenIds = existing.map { it.orderId }.toMutableSet()
        newOrders.forEach { order ->
            if (seenIds.add(order.orderId)) {
                existing.add(order)
            }
        }
        saveIncomingQueue(existing)
    }

    fun removeFromIncomingQueue(orderId: String) {
        val next = loadIncomingQueue().filterNot { it.orderId == orderId }
        saveIncomingQueue(next)
    }

    fun clearIncomingQueue() {
        saveIncomingQueue(emptyList())
    }

    fun setLastSyncMessage(msg: String) {
        prefs.edit().putString(KEY_LAST_SYNC_MSG, msg).apply()
    }

    fun getLastSyncMessage(): String =
        prefs.getString(KEY_LAST_SYNC_MSG, "Waiting for admin sign-in").orEmpty()

    fun hasShownPermissionPrompt(): Boolean = prefs.getBoolean(KEY_SHOWN_PERM_PROMPT, false)

    fun setShownPermissionPrompt(shown: Boolean) {
        prefs.edit().putBoolean(KEY_SHOWN_PERM_PROMPT, shown).apply()
    }

    companion object {
        private const val KEY_SESSION_JSON = "sb_session_json"
        private const val KEY_MONITOR_ENABLED = "monitor_enabled"
        private const val KEY_RING_MUTED = "ring_muted"
        private const val KEY_KNOWN_ORDER_IDS = "known_order_ids"
        private const val KEY_INCOMING_QUEUE = "incoming_order_queue"
        private const val KEY_LAST_SYNC_MSG = "last_sync_msg"
        private const val KEY_SHOWN_PERM_PROMPT = "shown_perm_prompt"
    }
}
