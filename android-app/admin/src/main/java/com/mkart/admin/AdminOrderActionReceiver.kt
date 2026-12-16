package com.mkart.admin

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.mkart.store.shared.PaymentMethod
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

class AdminOrderActionReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent?) {
        val action = intent?.action ?: return
        val prefs = AdminSessionPrefs(context)

        when (action) {
            ACTION_SILENCE_RING -> {
                AdminRingtonePlayer.stopRinging(context)
            }

            ACTION_TEST_ALERT -> {
                AdminOrderMonitorService.triggerTestAlert(context)
            }

            ACTION_ACCEPT_ORDER,
            ACTION_REJECT_NOT_PAID -> {
                val orderId = intent.getStringExtra(EXTRA_ORDER_ID).orEmpty()
                val paymentMethod = intent.getStringExtra(EXTRA_PAYMENT_METHOD).orEmpty()
                val isTest = intent.getBooleanExtra(EXTRA_IS_TEST, false)

                if (isTest || orderId.isBlank()) {
                    AdminRingtonePlayer.stopRinging(context)
                    AdminNotificationHelper.cancelIncomingOrderNotification(context)
                    context.sendBroadcast(
                        Intent(ACTION_INCOMING_QUEUE_UPDATED).setPackage(context.packageName)
                    )
                    return
                }

                val pendingResult = goAsync()
                CoroutineScope(Dispatchers.IO).launch {
                    try {
                        val repo = AdminOrderRepository(prefs)
                        val res = if (action == ACTION_ACCEPT_ORDER) {
                            val newPaymentStatus = if (paymentMethod == PaymentMethod.UPI_DIRECT.name) {
                                "Paid / Verified"
                            } else {
                                null
                            }
                            repo.updateOrderStatus(
                                orderId = orderId,
                                orderStatus = "Confirmed",
                                paymentStatus = newPaymentStatus
                            )
                        } else {
                            repo.updateOrderStatus(
                                orderId = orderId,
                                orderStatus = "Cancelled - Payment Not Received",
                                paymentStatus = "Payment Not Received"
                            )
                        }

                        if (res.isSuccess) {
                            prefs.removeFromIncomingQueue(orderId)
                            val remaining = prefs.loadIncomingQueue()
                            if (remaining.isEmpty()) {
                                AdminRingtonePlayer.stopRinging(context)
                                AdminNotificationHelper.cancelIncomingOrderNotification(context)
                            } else {
                                AdminNotificationHelper.showIncomingOrderFullScreenNotification(
                                    context = context,
                                    order = remaining.first(),
                                    queueCount = remaining.size,
                                    isTest = false,
                                    allQueueOrders = remaining
                                )
                            }
                            context.sendBroadcast(
                                Intent(ACTION_INCOMING_QUEUE_UPDATED).setPackage(context.packageName)
                            )
                            context.sendBroadcast(
                                Intent(ACTION_ORDERS_CHANGED_FOR_WEB).setPackage(context.packageName)
                            )
                        }
                    } finally {
                        pendingResult.finish()
                    }
                }
            }
        }
    }

    companion object {
        const val ACTION_ACCEPT_ORDER = "com.mkart.admin.ACTION_ACCEPT_ORDER"
        const val ACTION_REJECT_NOT_PAID = "com.mkart.admin.ACTION_REJECT_NOT_PAID"
        const val ACTION_SILENCE_RING = "com.mkart.admin.ACTION_SILENCE_RING"
        const val ACTION_TEST_ALERT = "com.mkart.admin.ACTION_TEST_ALERT"

        const val ACTION_INCOMING_QUEUE_UPDATED = "com.mkart.admin.ACTION_INCOMING_QUEUE_UPDATED"
        const val ACTION_ORDERS_CHANGED_FOR_WEB = "com.mkart.admin.ACTION_ORDERS_CHANGED_FOR_WEB"
        const val ACTION_MONITOR_STATUS_CHANGED = "com.mkart.admin.ACTION_MONITOR_STATUS_CHANGED"

        const val EXTRA_ORDER_ID = "extra_order_id"
        const val EXTRA_PAYMENT_METHOD = "extra_payment_method"
        const val EXTRA_IS_TEST = "extra_is_test"
    }
}
