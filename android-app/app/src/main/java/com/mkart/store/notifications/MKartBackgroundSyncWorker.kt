package com.mkart.store.notifications

import android.content.Context
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.mkart.store.shared.AndroidKeyValueStore
import com.mkart.store.shared.AndroidStoreRepository
import java.util.concurrent.TimeUnit

class MKartBackgroundSyncWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val store = AndroidKeyValueStore(applicationContext)
        if (!store.isSystemNotificationsEnabled()) {
            return Result.success()
        }
        if (MKartNotificationHelper.isAppInForeground()) {
            return Result.success()
        }

        val repository = AndroidStoreRepository()

        // 1. Check Remote App Config (Live Offer Broadcasts & New Coupons)
        repository.fetchAppConfig().onSuccess { cfg ->
            store.saveCachedAppConfig(cfg)
            val offerAlerts = MKartNotificationHelper.evaluateOfferChanges(store, cfg)
            offerAlerts.forEach { alert ->
                MKartNotificationHelper.postOfferSystemNotification(applicationContext, alert)
            }
        }

        // 2. Retry any locally queued orders that failed initial cloud sync
        val localOrders = store.loadLocalOrders()
        val pendingIds = store.loadPendingOrderSyncIds()
        pendingIds.forEach { orderId ->
            val pendingOrder = localOrders.firstOrNull { it.orderId == orderId }
            if (pendingOrder == null) {
                store.markOrderCloudSynced(orderId)
            } else {
                repository.submitOrderToCloud(pendingOrder).onSuccess {
                    store.markOrderCloudSynced(orderId)
                }
            }
        }

        // 3. Check Customer Order Status Updates (Confirmed, Ready for Pickup, Out for Delivery, etc.)
        val savedPhone = store.loadAddresses().firstOrNull()?.phone.orEmpty()
        val orderPhone = savedPhone
            .ifBlank { localOrders.firstOrNull()?.customerPhone.orEmpty() }
            .filter { it.isDigit() }
            .takeLast(10)

        if (orderPhone.length == 10) {
            repository.fetchOrdersByPhone(orderPhone).onSuccess { fetched ->
                if (fetched.isNotEmpty()) {
                    fetched.forEach { store.markOrderCloudSynced(it.orderId) }
                    val byId = fetched.associateBy { it.orderId }
                    val updatedLocal = localOrders.map { local ->
                        byId[local.orderId]?.let { cloud ->
                            local.copy(
                                orderStatus = cloud.orderStatus,
                                paymentStatus = cloud.paymentStatus
                            )
                        } ?: local
                    }
                    store.saveLocalOrders(updatedLocal)

                    val orderAlerts = MKartNotificationHelper.evaluateOrderChanges(
                        store = store,
                        fetchedOrders = fetched,
                        localOrdersSnapshot = localOrders
                    )
                    orderAlerts.forEach { alert ->
                        MKartNotificationHelper.postOrderSystemNotification(applicationContext, alert)
                    }
                }
            }
        }

        return Result.success()
    }

    companion object {
        private const val UNIQUE_PERIODIC_WORK_NAME = "mkart_background_notification_sync"
        private const val UNIQUE_FOLLOWUP_WORK_NAME = "mkart_order_followup_sync"

        fun schedulePeriodic(context: Context) {
            MKartNotificationHelper.ensureChannels(context)
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()

            val request = PeriodicWorkRequestBuilder<MKartBackgroundSyncWorker>(
                15,
                TimeUnit.MINUTES
            )
                .setConstraints(constraints)
                .build()

            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                UNIQUE_PERIODIC_WORK_NAME,
                ExistingPeriodicWorkPolicy.KEEP,
                request
            )
        }

        fun scheduleOrderFollowUp(context: Context, delayMinutes: Long = 2L) {
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()

            val request = OneTimeWorkRequestBuilder<MKartBackgroundSyncWorker>()
                .setInitialDelay(delayMinutes, TimeUnit.MINUTES)
                .setConstraints(constraints)
                .build()

            WorkManager.getInstance(context).enqueueUniqueWork(
                UNIQUE_FOLLOWUP_WORK_NAME,
                ExistingWorkPolicy.REPLACE,
                request
            )
        }
    }
}
