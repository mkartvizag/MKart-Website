package com.mkart.admin

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.mkart.store.shared.DeliveryType
import com.mkart.store.shared.StoreEngine
import com.mkart.store.shared.StoreOrder

object AdminNotificationHelper {
    const val CHANNEL_MONITOR_LIVE = "mkart_admin_monitor_live"
    const val CHANNEL_INCOMING_ORDER = "mkart_admin_incoming_orders_v1"
    const val NOTIF_ID_MONITOR = 4101
    const val NOTIF_ID_INCOMING = 4201

    fun ensureChannels(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

        val monitorChannel = NotificationChannel(
            CHANNEL_MONITOR_LIVE,
            "MKart Admin Background Monitor",
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = "Keeps 24/7 new order listening active"
            setShowBadge(false)
        }

        val soundUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
            ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
        val audioAttrs = AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build()

        val incomingChannel = NotificationChannel(
            CHANNEL_INCOMING_ORDER,
            "Incoming Customer Orders (Full Screen)",
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = "Urgent full-screen & heads-up alerts for new MKart orders"
            enableLights(true)
            enableVibration(true)
            vibrationPattern = longArrayOf(0L, 450L, 220L, 450L, 550L)
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            setBypassDnd(true)
            if (soundUri != null) {
                setSound(soundUri, audioAttrs)
            }
        }

        manager.createNotificationChannel(monitorChannel)
        manager.createNotificationChannel(incomingChannel)
    }

    fun hasNotificationPermission(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return true
        return ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.POST_NOTIFICATIONS
        ) == PackageManager.PERMISSION_GRANTED
    }

    fun canUseFullScreenIntent(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < 34) return true
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        return nm.canUseFullScreenIntent()
    }

    fun buildMonitorForegroundNotification(context: Context, statusText: String): Notification {
        ensureChannels(context)
        val openIntent = Intent(context, AdminMainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val openPi = PendingIntent.getActivity(
            context,
            101,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val testIntent = Intent(context, AdminOrderActionReceiver::class.java).apply {
            action = AdminOrderActionReceiver.ACTION_TEST_ALERT
        }
        val testPi = PendingIntent.getBroadcast(
            context,
            102,
            testIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        return NotificationCompat.Builder(context, CHANNEL_MONITOR_LIVE)
            .setSmallIcon(R.drawable.ic_stat_mkart_admin)
            .setContentTitle("MKart Admin Live • Listening for Orders")
            .setContentText(statusText)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setContentIntent(openPi)
            .addAction(0, "Open Admin", openPi)
            .addAction(0, "Test Ring", testPi)
            .build()
    }

    fun showIncomingOrderFullScreenNotification(
        context: Context,
        order: StoreOrder,
        queueCount: Int,
        isTest: Boolean = false
    ) {
        ensureChannels(context)
        if (!hasNotificationPermission(context)) return

        val fullScreenIntent = Intent(context, IncomingOrderActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                Intent.FLAG_ACTIVITY_SINGLE_TOP or
                Intent.FLAG_ACTIVITY_CLEAR_TOP
            putExtra(IncomingOrderActivity.EXTRA_IS_TEST, isTest)
        }
        val fullScreenPi = PendingIntent.getActivity(
            context,
            201,
            fullScreenIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val acceptPi = PendingIntent.getBroadcast(
            context,
            202,
            Intent(context, AdminOrderActionReceiver::class.java).apply {
                action = AdminOrderActionReceiver.ACTION_ACCEPT_ORDER
                putExtra(AdminOrderActionReceiver.EXTRA_ORDER_ID, order.orderId)
                putExtra(AdminOrderActionReceiver.EXTRA_PAYMENT_METHOD, order.paymentMethod.name)
                putExtra(AdminOrderActionReceiver.EXTRA_IS_TEST, isTest)
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val notPaidPi = PendingIntent.getBroadcast(
            context,
            203,
            Intent(context, AdminOrderActionReceiver::class.java).apply {
                action = AdminOrderActionReceiver.ACTION_REJECT_NOT_PAID
                putExtra(AdminOrderActionReceiver.EXTRA_ORDER_ID, order.orderId)
                putExtra(AdminOrderActionReceiver.EXTRA_IS_TEST, isTest)
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val silencePi = PendingIntent.getBroadcast(
            context,
            204,
            Intent(context, AdminOrderActionReceiver::class.java).apply {
                action = AdminOrderActionReceiver.ACTION_SILENCE_RING
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val delLabel = if (order.deliveryType == DeliveryType.STORE_PICKUP) "15m Pickup" else "Home Delivery"
        val priceText = StoreEngine.formatPrice(order.totalAmount)
        val itemsSummary = order.items.joinToString(", ") { "${it.title} x${it.quantity}" }
        val titlePrefix = if (isTest) "TEST ORDER ALERT" else "NEW ORDER #${order.orderId}"
        val queueNote = if (queueCount > 1) " ($queueCount waiting)" else ""
        val bigText = "${order.customerName} (${order.customerPhone}) • $delLabel • ${order.paymentStatus}\n$itemsSummary\n${order.formattedAddress}"

        val notif = NotificationCompat.Builder(context, CHANNEL_INCOMING_ORDER)
            .setSmallIcon(R.drawable.ic_stat_mkart_admin)
            .setContentTitle("$titlePrefix • $priceText$queueNote")
            .setContentText("${order.customerName} • $delLabel • $itemsSummary")
            .setStyle(NotificationCompat.BigTextStyle().bigText(bigText))
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(false)
            .setOngoing(true)
            .setContentIntent(fullScreenPi)
            .setFullScreenIntent(fullScreenPi, true)
            .addAction(0, "Accept & Confirm", acceptPi)
            .addAction(0, "Not Paid", notPaidPi)
            .addAction(0, "Silence", silencePi)
            .build()

        runCatching {
            NotificationManagerCompat.from(context).notify(NOTIF_ID_INCOMING, notif)
        }
    }

    fun cancelIncomingOrderNotification(context: Context) {
        runCatching {
            NotificationManagerCompat.from(context).cancel(NOTIF_ID_INCOMING)
        }
    }
}
