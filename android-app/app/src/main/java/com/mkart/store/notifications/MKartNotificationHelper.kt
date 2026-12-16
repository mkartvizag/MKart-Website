package com.mkart.store.notifications

import android.Manifest
import android.app.ActivityManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.mkart.store.MainActivity
import com.mkart.store.R
import com.mkart.store.shared.AndroidKeyValueStore
import com.mkart.store.shared.DeliveryType
import com.mkart.store.shared.LiveNotificationPill
import com.mkart.store.shared.RemoteAppConfig
import com.mkart.store.shared.StoreEngine
import com.mkart.store.shared.StoreOrder

data class DetectedOrderAlert(
    val order: StoreOrder,
    val title: String,
    val body: String
)

data class DetectedOfferAlert(
    val id: String,
    val tag: String,
    val title: String,
    val body: String,
    val ctaText: String,
    val targetType: String,
    val tone: String,
    val imageUrl: String = ""
)

object MKartNotificationHelper {
    const val CHANNEL_ORDERS = "mkart_orders"
    const val CHANNEL_OFFERS = "mkart_offers"
    const val EXTRA_NOTIFICATION_TARGET = "mkart_notification_target"

    private const val MKART_ACCENT_COLOR = 0xFFE60000.toInt()
    private const val ORDER_GREEN_COLOR = 0xFF15803D.toInt()

    fun ensureChannels(context: Context) {
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        val ordersChannel = NotificationChannel(
            CHANNEL_ORDERS,
            "Order & Pickup Updates",
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = "Order confirmation, pickup readiness, payment verification, and delivery updates"
            enableVibration(true)
            enableLights(true)
        }
        val offersChannel = NotificationChannel(
            CHANNEL_OFFERS,
            "Offers, Flash Sales & Coupons",
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = "New gadget arrivals, exclusive coupons, and MKart Store announcements"
            enableVibration(true)
        }
        nm.createNotificationChannel(ordersChannel)
        nm.createNotificationChannel(offersChannel)
    }

    fun hasSystemPermission(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return true
        return ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.POST_NOTIFICATIONS
        ) == PackageManager.PERMISSION_GRANTED
    }

    fun isAppInForeground(): Boolean {
        val info = ActivityManager.RunningAppProcessInfo()
        ActivityManager.getMyMemoryState(info)
        return info.importance == ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND ||
            info.importance == ActivityManager.RunningAppProcessInfo.IMPORTANCE_VISIBLE
    }

    fun formatOrderAlertCopy(order: StoreOrder): Pair<String, String> {
        val status = order.orderStatus.trim()
        val priceText = StoreEngine.formatPrice(order.totalAmount)
        return when {
            status.equals("Confirmed", ignoreCase = true) -> {
                "Order #${order.orderId} Confirmed!" to
                    "Your order ($priceText) has been confirmed and is being packed at MKart Old Gajuwaka."
            }
            status.equals("Ready for Pickup", ignoreCase = true) -> {
                "Ready for Pickup! — Order #${order.orderId}" to
                    "Your items ($priceText) are packed and ready at MKart Old Gajuwaka counter. Come pick them up anytime!"
            }
            status.equals("Out for Delivery", ignoreCase = true) -> {
                "Out for Delivery! — Order #${order.orderId}" to
                    "Your MKart order ($priceText) is on the way. Tap to view live order details."
            }
            status.equals("Delivered", ignoreCase = true) -> {
                "Delivered! — Order #${order.orderId}" to
                    "Your order ($priceText) has been delivered. Thank you for shopping at MKart Store!"
            }
            status.contains("not received", ignoreCase = true) ||
                order.paymentStatus.contains("not received", ignoreCase = true) -> {
                "Order #${order.orderId} Cancelled — Payment Not Received" to
                    "Payment was not received for your order ($priceText). Share your UPI screenshot on WhatsApp if debited."
            }
            status.contains("declined", ignoreCase = true) ||
                order.paymentStatus.contains("declined", ignoreCase = true) ||
                order.paymentStatus.contains("failed", ignoreCase = true) -> {
                "Order #${order.orderId} Cancelled — Payment Declined" to
                    "Payment was declined/failed for your order ($priceText). Place a new order or contact MKart support."
            }
            status.contains("cancel", ignoreCase = true) -> {
                "Order #${order.orderId} Cancelled" to
                    "Status updated (${order.paymentStatus}). Tap to check order details or message MKart support."
            }
            else -> {
                val pickupHint = if (order.deliveryType == DeliveryType.STORE_PICKUP) "Store Pickup" else "Home Delivery"
                "Order #${order.orderId}: $status" to
                    "${order.paymentStatus} • $pickupHint ($priceText)"
            }
        }
    }

    fun evaluateOrderChanges(
        store: AndroidKeyValueStore,
        fetchedOrders: List<StoreOrder>,
        localOrdersSnapshot: List<StoreOrder> = emptyList()
    ): List<DetectedOrderAlert> {
        if (fetchedOrders.isEmpty()) return emptyList()
        val knownStatuses = store.loadKnownOrderStatuses().toMutableMap()
        val localById = localOrdersSnapshot.associateBy { it.orderId }
        val alerts = mutableListOf<DetectedOrderAlert>()
        var dirty = false

        fetchedOrders.forEach { cloud ->
            val sig = "${cloud.orderStatus}||${cloud.paymentStatus}"
            val prev = knownStatuses[cloud.orderId]
            val fallbackLocalSig = localById[cloud.orderId]?.let { "${it.orderStatus}||${it.paymentStatus}" }
            val baseline = prev ?: fallbackLocalSig

            if (baseline != null && baseline != sig) {
                val (title, body) = formatOrderAlertCopy(cloud)
                alerts += DetectedOrderAlert(order = cloud, title = title, body = body)
            }
            if (prev != sig) {
                knownStatuses[cloud.orderId] = sig
                dirty = true
            }
        }
        if (dirty) {
            store.saveKnownOrderStatuses(knownStatuses)
        }
        return alerts
    }

    fun evaluateOfferChanges(
        store: AndroidKeyValueStore,
        cfg: RemoteAppConfig
    ): List<DetectedOfferAlert> {
        val alerts = mutableListOf<DetectedOfferAlert>()
        val pill: LiveNotificationPill? = cfg.livePill
        if (pill != null && pill.enabled && pill.id.isNotBlank() && pill.title.isNotBlank()) {
            val seenPill = store.loadLastSeenPillId()
            if (seenPill != pill.id) {
                store.saveLastSeenPillId(pill.id)
                alerts += DetectedOfferAlert(
                    id = pill.id,
                    tag = pill.tag.ifBlank { "FLASH DEAL" },
                    title = pill.title,
                    body = pill.subtitle.ifBlank { "Limited offer at MKart Old Gajuwaka • Tap to open" },
                    ctaText = pill.ctaText.ifBlank { "View" },
                    targetType = pill.targetType.ifBlank { "tab:trending" },
                    tone = pill.tone,
                    imageUrl = pill.imageUrl
                )
            }
        }

        val activeCodes = cfg.coupons.filter { it.active && it.code.isNotBlank() }
        val currentCodeSet = activeCodes.map { it.code.uppercase() }.toSet()
        if (!store.hasKnownCouponsSeeded()) {
            store.saveKnownCouponCodes(currentCodeSet)
        } else {
            val knownCodes = store.loadKnownCouponCodes()
            val newlyAdded = activeCodes.filter { !knownCodes.contains(it.code.uppercase()) }
            if (newlyAdded.isNotEmpty() || knownCodes != currentCodeSet) {
                store.saveKnownCouponCodes(currentCodeSet)
            }
            newlyAdded.take(2).forEach { cp ->
                val savingLabel = when {
                    cp.flatDiscount > 0 -> "Flat ${StoreEngine.formatPrice(cp.flatDiscount)} OFF"
                    cp.percentDiscount > 0 -> "Extra ${cp.percentDiscount}% OFF"
                    else -> "Special Offer"
                }
                alerts += DetectedOfferAlert(
                    id = "coupon_${cp.code.uppercase()}",
                    tag = "NEW COUPON",
                    title = "New Offer: Use ${cp.code.uppercase()} ($savingLabel)",
                    body = cp.description.ifBlank { "${cp.title} • Tap to apply automatically in Bag" },
                    ctaText = "Apply",
                    targetType = "coupon:${cp.code.uppercase()}",
                    tone = "promo"
                )
            }
        }

        return alerts
    }

    fun postOrderSystemNotification(context: Context, alert: DetectedOrderAlert) {
        val statusLower = alert.order.orderStatus.lowercase()
        val accent = if (statusLower.contains("cancel")) MKART_ACCENT_COLOR else ORDER_GREEN_COLOR
        postSystemNotification(
            context = context,
            channelId = CHANNEL_ORDERS,
            notificationId = 30_000 + (alert.order.orderId.hashCode() and 0x7FFF),
            title = alert.title,
            body = alert.body,
            targetRoute = "orders",
            accentColor = accent
        )
    }

    fun postOfferSystemNotification(context: Context, alert: DetectedOfferAlert) {
        postSystemNotification(
            context = context,
            channelId = CHANNEL_OFFERS,
            notificationId = 40_000 + (alert.id.hashCode() and 0x7FFF),
            title = alert.title,
            body = alert.body,
            targetRoute = alert.targetType.ifBlank { "tab:trending" },
            accentColor = MKART_ACCENT_COLOR
        )
    }

    fun postSampleTestNotification(context: Context): Boolean {
        if (!hasSystemPermission(context)) return false
        postSystemNotification(
            context = context,
            channelId = CHANNEL_ORDERS,
            notificationId = 99_101,
            title = "MKart Alerts Active — Ready for Pickup!",
            body = "Sample notification: You'll receive instant alerts here when orders are Confirmed, Ready for Pickup, or New Offer Sales go live.",
            targetRoute = "orders",
            accentColor = ORDER_GREEN_COLOR
        )
        return true
    }

    private fun postSystemNotification(
        context: Context,
        channelId: String,
        notificationId: Int,
        title: String,
        body: String,
        targetRoute: String,
        accentColor: Int
    ) {
        if (!hasSystemPermission(context)) return
        ensureChannels(context)

        val tapIntent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
            putExtra(EXTRA_NOTIFICATION_TARGET, targetRoute)
        }
        val pendingIntent = PendingIntent.getActivity(
            context,
            notificationId,
            tapIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val largeIcon = runCatching {
            BitmapFactory.decodeResource(context.resources, R.drawable.mkart_logo)
        }.getOrNull()

        val builder = NotificationCompat.Builder(context, channelId)
            .setSmallIcon(R.drawable.ic_stat_mkart)
            .setColor(accentColor)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)

        if (largeIcon != null) {
            builder.setLargeIcon(largeIcon)
        }

        runCatching {
            NotificationManagerCompat.from(context).notify(notificationId, builder.build())
        }
    }
}
