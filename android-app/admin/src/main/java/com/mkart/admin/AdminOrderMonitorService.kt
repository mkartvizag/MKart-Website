package com.mkart.admin

import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.provider.Settings
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import com.mkart.store.shared.DeliveryType
import com.mkart.store.shared.OrderItemSnapshot
import com.mkart.store.shared.PaymentMethod
import com.mkart.store.shared.StoreEngine
import com.mkart.store.shared.StoreOrder
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class AdminOrderMonitorService : Service() {

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var pollJob: Job? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        isRunning = true
        AdminNotificationHelper.ensureChannels(this)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val prefs = AdminSessionPrefs(this)
        val initialStatus = prefs.getLastSyncMessage().ifBlank { "Starting 24/7 order monitor..." }
        promoteToForeground(initialStatus)

        when (intent?.action) {
            ACTION_STOP -> {
                pollJob?.cancel()
                ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
                stopSelf()
                return START_NOT_STICKY
            }

            ACTION_TEST_ALERT -> {
                val testOrder = sampleTestOrder()
                triggerIncomingOrderUiAndSound(
                    context = this,
                    prefs = prefs,
                    isTest = true,
                    testOrder = testOrder
                )
            }
        }

        if (!prefs.isMonitorEnabled()) {
            pollJob?.cancel()
            ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
            stopSelf()
            return START_NOT_STICKY
        }

        ensurePollingLoop(forceImmediate = intent?.action == ACTION_SYNC_NOW)
        return START_STICKY
    }

    override fun onDestroy() {
        isRunning = false
        pollJob?.cancel()
        serviceScope.cancel()
        sendBroadcast(Intent(AdminOrderActionReceiver.ACTION_MONITOR_STATUS_CHANGED).setPackage(packageName))
        super.onDestroy()
    }

    private fun promoteToForeground(statusText: String) {
        val notification = AdminNotificationHelper.buildMonitorForegroundNotification(this, statusText)
        val fgType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
        } else {
            0
        }
        ServiceCompat.startForeground(
            this,
            AdminNotificationHelper.NOTIF_ID_MONITOR,
            notification,
            fgType
        )
    }

    private fun updateMonitorNotification(statusText: String) {
        val prefs = AdminSessionPrefs(this)
        prefs.setLastSyncMessage(statusText)
        val notification = AdminNotificationHelper.buildMonitorForegroundNotification(this, statusText)
        runCatching {
            NotificationManagerCompat.from(this).notify(AdminNotificationHelper.NOTIF_ID_MONITOR, notification)
        }
        sendBroadcast(Intent(AdminOrderActionReceiver.ACTION_MONITOR_STATUS_CHANGED).setPackage(packageName))
    }

    private fun ensurePollingLoop(forceImmediate: Boolean) {
        if (pollJob?.isActive == true && !forceImmediate) return
        pollJob?.cancel()
        pollJob = serviceScope.launch {
            val prefs = AdminSessionPrefs(this@AdminOrderMonitorService)
            val repo = AdminOrderRepository(prefs)
            while (isActive) {
                if (!prefs.isMonitorEnabled()) {
                    stopSelf()
                    break
                }
                val session = prefs.loadSession()
                if (session == null) {
                    updateMonitorNotification("Sign in to Admin inside the app to enable alerts")
                    delay(10_000L)
                    continue
                }

                val result = repo.fetchOrders()
                result.onSuccess { orders ->
                    val newCount = processOrdersSnapshot(
                        context = this@AdminOrderMonitorService,
                        prefs = prefs,
                        orders = orders
                    )
                    val timeLabel = SimpleDateFormat("HH:mm:ss", Locale.getDefault()).format(Date())
                    val pendingCount = orders.count { it.orderStatus.equals("Order Placed", ignoreCase = true) }
                    val statusMsg = "Synced $timeLabel • ${orders.size} orders ($pendingCount waiting)"
                    updateMonitorNotification(statusMsg)
                    if (newCount > 0) {
                        sendBroadcast(
                            Intent(AdminOrderActionReceiver.ACTION_ORDERS_CHANGED_FOR_WEB)
                                .setPackage(packageName)
                        )
                    }
                }.onFailure { err ->
                    val errText = err.message?.take(42).orEmpty().ifBlank { "network error" }
                    updateMonitorNotification("Sync retry: $errText")
                }

                delay(POLL_INTERVAL_MS)
            }
        }
    }

    companion object {
        private const val ACTION_START = "com.mkart.admin.monitor.START"
        private const val ACTION_STOP = "com.mkart.admin.monitor.STOP"
        private const val ACTION_SYNC_NOW = "com.mkart.admin.monitor.SYNC_NOW"
        private const val ACTION_TEST_ALERT = "com.mkart.admin.monitor.TEST_ALERT"
        private const val POLL_INTERVAL_MS = 8_000L

        @Volatile
        var isRunning: Boolean = false
            private set

        fun start(context: Context, syncNow: Boolean = false) {
            val appCtx = context.applicationContext
            val intent = Intent(appCtx, AdminOrderMonitorService::class.java).apply {
                action = if (syncNow) ACTION_SYNC_NOW else ACTION_START
            }
            ContextCompat.startForegroundService(appCtx, intent)
        }

        fun stop(context: Context) {
            val appCtx = context.applicationContext
            val intent = Intent(appCtx, AdminOrderMonitorService::class.java).apply {
                action = ACTION_STOP
            }
            if (isRunning) {
                runCatching { appCtx.startService(intent) }
            }
        }

        fun triggerTestAlert(context: Context) {
            val appCtx = context.applicationContext
            val intent = Intent(appCtx, AdminOrderMonitorService::class.java).apply {
                action = ACTION_TEST_ALERT
            }
            ContextCompat.startForegroundService(appCtx, intent)
        }

        fun processOrdersSnapshot(
            context: Context,
            prefs: AdminSessionPrefs,
            orders: List<StoreOrder>
        ): Int {
            val allIds = orders.map { it.orderId }
            val wasSeeded = prefs.hasKnownOrdersSeeded()
            val knownIds = prefs.loadKnownOrderIds()

            if (!wasSeeded) {
                prefs.saveKnownOrderIds(allIds)
                return 0
            }

            // Prune incoming alert queue if an order was already handled on desktop/another device.
            val byId = orders.associateBy { it.orderId }
            val existingQueue = prefs.loadIncomingQueue()
            val stillWaiting = existingQueue.filter { queued ->
                val latest = byId[queued.orderId]
                latest != null && latest.orderStatus.equals("Order Placed", ignoreCase = true)
            }
            if (stillWaiting.size != existingQueue.size) {
                prefs.saveIncomingQueue(stillWaiting)
                if (stillWaiting.isEmpty()) {
                    AdminRingtonePlayer.stopRinging(context)
                    AdminNotificationHelper.cancelIncomingOrderNotification(context)
                } else {
                    AdminNotificationHelper.showIncomingOrderFullScreenNotification(
                        context = context,
                        order = stillWaiting.first(),
                        queueCount = stillWaiting.size,
                        isTest = false,
                        allQueueOrders = stillWaiting
                    )
                }
                context.sendBroadcast(
                    Intent(AdminOrderActionReceiver.ACTION_INCOMING_QUEUE_UPDATED)
                        .setPackage(context.packageName)
                )
            }

            val newlyPlaced = orders.filter { order ->
                order.orderId !in knownIds &&
                    order.orderStatus.equals("Order Placed", ignoreCase = true)
            }

            prefs.saveKnownOrderIds((allIds + knownIds).distinct().take(300))

            if (newlyPlaced.isNotEmpty()) {
                prefs.enqueueIncomingOrders(newlyPlaced)
                triggerIncomingOrderUiAndSound(
                    context = context,
                    prefs = prefs,
                    isTest = false
                )
            }
            return newlyPlaced.size
        }

        fun triggerIncomingOrderUiAndSound(
            context: Context,
            prefs: AdminSessionPrefs,
            isTest: Boolean = false,
            testOrder: StoreOrder? = null
        ) {
            val queue = prefs.loadIncomingQueue()
            val targetOrder = testOrder ?: queue.firstOrNull() ?: return
            val queueCount = if (isTest) 1 else queue.size

            AdminNotificationHelper.showIncomingOrderFullScreenNotification(
                context = context,
                order = targetOrder,
                queueCount = queueCount,
                isTest = isTest,
                allQueueOrders = if (isTest) listOf(targetOrder) else queue
            )

            AdminRingtonePlayer.startRinging(context)

            context.sendBroadcast(
                Intent(AdminOrderActionReceiver.ACTION_INCOMING_QUEUE_UPDATED)
                    .setPackage(context.packageName)
            )

            // Launch full-screen alert directly when foreground/overlay permits; on lockscreen
            // setFullScreenIntent handles wake + launch as well.
            val canOverlay = Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(context)
            if (canOverlay || isTest || AdminMainActivity.isForegroundVisible) {
                val activityIntent = Intent(context, IncomingOrderActivity::class.java).apply {
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                        Intent.FLAG_ACTIVITY_SINGLE_TOP or
                        Intent.FLAG_ACTIVITY_CLEAR_TOP
                    putExtra(IncomingOrderActivity.EXTRA_IS_TEST, isTest)
                }
                runCatching { context.startActivity(activityIntent) }
            }
        }

        fun sampleTestOrder(): StoreOrder {
            return StoreOrder(
                orderId = "TEST-" + StoreEngine.generateOrderId().takeLast(6),
                createdAtDisplay = "Just now",
                items = listOf(
                    OrderItemSnapshot(
                        productId = "demo-1",
                        title = "MagSafe Fast Wireless Power Bank 10000mAh",
                        image = "",
                        unitPrice = 1299.0,
                        quantity = 1
                    ),
                    OrderItemSnapshot(
                        productId = "demo-2",
                        title = "Tempered Glass Guard 9H",
                        image = "",
                        unitPrice = 200.0,
                        quantity = 1
                    )
                ),
                totalAmount = 1499.0,
                deliveryType = DeliveryType.STORE_PICKUP,
                paymentMethod = PaymentMethod.UPI_DIRECT,
                paymentStatus = "UPI Verification Pending",
                utrRef = "UTR 429183710294",
                orderStatus = "Order Placed",
                customerName = "Test Customer (Swiggy Alert Demo)",
                customerPhone = "9000000000",
                formattedAddress = "Old Gajuwaka Junction, Visakhapatnam - 530026",
                couponCode = "MKART50",
                createdAtEpochMs = System.currentTimeMillis()
            )
        }
    }
}
