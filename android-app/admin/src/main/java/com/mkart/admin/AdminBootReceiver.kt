package com.mkart.admin

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class AdminBootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        val action = intent?.action ?: return
        if (action == Intent.ACTION_BOOT_COMPLETED || action == Intent.ACTION_MY_PACKAGE_REPLACED) {
            val prefs = AdminSessionPrefs(context)
            if (prefs.isMonitorEnabled() && prefs.loadSession() != null) {
                AdminOrderMonitorService.start(context)
                AdminKeepAliveWorker.schedule(context)
            }
        }
    }
}
