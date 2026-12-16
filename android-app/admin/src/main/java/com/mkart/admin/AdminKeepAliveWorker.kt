package com.mkart.admin

import android.content.Context
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import java.util.concurrent.TimeUnit

class AdminKeepAliveWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val prefs = AdminSessionPrefs(applicationContext)
        if (!prefs.isMonitorEnabled() || prefs.loadSession() == null) {
            return Result.success()
        }
        AdminOrderMonitorService.start(applicationContext)
        val repo = AdminOrderRepository(prefs)
        val ordersRes = repo.fetchOrders()
        ordersRes.onSuccess { orders ->
            AdminOrderMonitorService.processOrdersSnapshot(
                context = applicationContext,
                prefs = prefs,
                orders = orders
            )
        }
        return Result.success()
    }

    companion object {
        private const val UNIQUE_WORK_NAME = "mkart_admin_keep_alive"

        fun schedule(context: Context) {
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()
            val request = PeriodicWorkRequestBuilder<AdminKeepAliveWorker>(
                15,
                TimeUnit.MINUTES
            )
                .setConstraints(constraints)
                .build()
            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                UNIQUE_WORK_NAME,
                ExistingPeriodicWorkPolicy.UPDATE,
                request
            )
        }

        fun cancel(context: Context) {
            WorkManager.getInstance(context).cancelUniqueWork(UNIQUE_WORK_NAME)
        }
    }
}
