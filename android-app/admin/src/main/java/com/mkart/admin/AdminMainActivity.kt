package com.mkart.admin

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.DownloadManager
import android.content.BroadcastReceiver
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.PowerManager
import android.provider.MediaStore
import android.provider.Settings
import android.view.ViewGroup
import android.webkit.DownloadListener
import android.webkit.JavascriptInterface
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import com.mkart.store.shared.StoreConfig
import java.io.File
import java.io.FileOutputStream

class AdminMainActivity : ComponentActivity() {

    private lateinit var prefs: AdminSessionPrefs
    private var webViewRef: WebView? = null
    private var pendingOpenOrdersTab = false

    private var monitorEnabledState by mutableStateOf(true)
    private var monitorRunningState by mutableStateOf(false)
    private var ringMutedState by mutableStateOf(false)
    private var hasSessionState by mutableStateOf(false)
    private var lastSyncMsgState by mutableStateOf("")
    private var incomingCountState by mutableStateOf(0)
    private var permissionTick by mutableStateOf(0)

    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private var cameraOutputUri: Uri? = null

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val callback = filePathCallback
        filePathCallback = null
        if (callback == null) return@registerForActivityResult

        val uris: Array<Uri>? = when {
            result.resultCode != Activity.RESULT_OK -> null
            result.data?.clipData != null -> {
                val clip = result.data!!.clipData!!
                Array(clip.itemCount) { idx -> clip.getItemAt(idx).uri }
            }
            result.data?.data != null -> arrayOf(result.data!!.data!!)
            cameraOutputUri != null -> arrayOf(cameraOutputUri!!)
            else -> null
        }
        cameraOutputUri = null
        callback.onReceiveValue(uris)
    }

    private val statusReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            syncLocalUiState()
            if (intent?.action == AdminOrderActionReceiver.ACTION_ORDERS_CHANGED_FOR_WEB) {
                runOnUiThread {
                    webViewRef?.evaluateJavascript(
                        "if (typeof loadOrders === 'function') { loadOrders(false); }",
                        null
                    )
                }
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        prefs = AdminSessionPrefs(this)
        AdminNotificationHelper.ensureChannels(this)
        pendingOpenOrdersTab = intent?.getBooleanExtra(EXTRA_OPEN_ORDERS_TAB, false) ?: false

        syncLocalUiState()
        if (prefs.isMonitorEnabled() && prefs.loadSession() != null) {
            AdminOrderMonitorService.start(this, syncNow = true)
            AdminKeepAliveWorker.schedule(this)
        }

        val filter = IntentFilter().apply {
            addAction(AdminOrderActionReceiver.ACTION_MONITOR_STATUS_CHANGED)
            addAction(AdminOrderActionReceiver.ACTION_ORDERS_CHANGED_FOR_WEB)
            addAction(AdminOrderActionReceiver.ACTION_INCOMING_QUEUE_UPDATED)
        }
        ContextCompat.registerReceiver(this, statusReceiver, filter, ContextCompat.RECEIVER_NOT_EXPORTED)

        setContent {
            MaterialTheme {
                AdminMainScreen()
            }
        }
    }

    override fun onResume() {
        super.onResume()
        permissionTick++
        syncLocalUiState()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (intent.getBooleanExtra(EXTRA_OPEN_ORDERS_TAB, false)) {
            pendingOpenOrdersTab = true
            webViewRef?.evaluateJavascript(
                "if (typeof switchMobileTab === 'function') { switchMobileTab('orders'); } if (typeof loadOrders === 'function') { loadOrders(false); }",
                null
            )
        }
    }

    override fun onDestroy() {
        runCatching { unregisterReceiver(statusReceiver) }
        webViewRef?.destroy()
        webViewRef = null
        super.onDestroy()
    }

    private fun syncLocalUiState() {
        monitorEnabledState = prefs.isMonitorEnabled()
        monitorRunningState = AdminOrderMonitorService.isRunning
        ringMutedState = prefs.isRingMuted()
        hasSessionState = prefs.loadSession() != null
        lastSyncMsgState = prefs.getLastSyncMessage()
        incomingCountState = prefs.loadIncomingQueue().size
    }

    @Composable
    private fun AdminMainScreen() {
        val context = LocalContext.current
        var isPageLoading by remember { mutableStateOf(true) }
        var pageError by remember { mutableStateOf<String?>(null) }

        val notifPermLauncher = rememberLauncherForActivityResult(
            ActivityResultContracts.RequestPermission()
        ) {
            permissionTick++
        }

        // Recompute permission checks whenever lifecycle resumes or permission dialog closes.
        val hasNotifPerm = remember(permissionTick) { AdminNotificationHelper.hasNotificationPermission(context) }
        val hasFullScreenPerm = remember(permissionTick) { AdminNotificationHelper.canUseFullScreenIntent(context) }
        val hasOverlayPerm = remember(permissionTick) {
            Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(context)
        }
        val isBatteryExempt = remember(permissionTick) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) true
            else {
                val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
                pm.isIgnoringBatteryOptimizations(context.packageName)
            }
        }

        BackHandler {
            val wv = webViewRef
            if (wv != null && wv.canGoBack()) {
                wv.goBack()
            } else {
                finish()
            }
        }

        Column(modifier = Modifier.fillMaxSize().background(Color(0xFFF1F5F9))) {
            // Native Top Control Bar
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(Color(0xFF0A1F44))
                    .padding(horizontal = 12.dp, vertical = 8.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            text = "MKart Admin",
                            color = Color.White,
                            fontSize = 16.sp,
                            fontWeight = FontWeight.ExtraBold
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                        val pillBg = when {
                            !hasSessionState -> Color(0xFF475569)
                            monitorEnabledState && monitorRunningState -> Color(0xFF15803D)
                            monitorEnabledState -> Color(0xFFD97706)
                            else -> Color(0xFF991B1B)
                        }
                        val pillText = when {
                            !hasSessionState -> "SIGN IN"
                            monitorEnabledState && monitorRunningState -> "24/7 LIVE"
                            monitorEnabledState -> "STARTING"
                            else -> "PAUSED"
                        }
                        Surface(
                            color = pillBg,
                            shape = RoundedCornerShape(50),
                            modifier = Modifier.clickable {
                                val next = !monitorEnabledState
                                prefs.setMonitorEnabled(next)
                                if (next) {
                                    AdminOrderMonitorService.start(context, syncNow = true)
                                    AdminKeepAliveWorker.schedule(context)
                                    Toast.makeText(context, "24/7 Order Monitor enabled", Toast.LENGTH_SHORT).show()
                                } else {
                                    AdminOrderMonitorService.stop(context)
                                    AdminKeepAliveWorker.cancel(context)
                                    Toast.makeText(context, "Background Monitor paused", Toast.LENGTH_SHORT).show()
                                }
                                syncLocalUiState()
                            }
                        ) {
                            Text(
                                text = pillText,
                                color = Color.White,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                            )
                        }
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                        if (incomingCountState > 0) {
                            BarChip(
                                label = "Alert ($incomingCountState)",
                                bg = Color(0xFFEA580C),
                                onClick = {
                                    startActivity(Intent(context, IncomingOrderActivity::class.java))
                                }
                            )
                        }
                        BarChip(
                            label = "Test Ring",
                            bg = Color(0xFF2563EB),
                            onClick = {
                                AdminOrderMonitorService.triggerTestAlert(context)
                            }
                        )
                        BarChip(
                            label = if (ringMutedState) "Muted" else "Sound ON",
                            bg = if (ringMutedState) Color(0xFF64748B) else Color(0xFF0F766E),
                            onClick = {
                                val next = !ringMutedState
                                prefs.setRingMuted(next)
                                if (next) AdminRingtonePlayer.stopRinging(context)
                                syncLocalUiState()
                            }
                        )
                        BarChip(
                            label = "Sync",
                            bg = Color(0xFF1E293B),
                            onClick = {
                                if (prefs.isMonitorEnabled() && prefs.loadSession() != null) {
                                    AdminOrderMonitorService.start(context, syncNow = true)
                                }
                                webViewRef?.reload()
                            }
                        )
                    }
                }

                if (lastSyncMsgState.isNotBlank()) {
                    Text(
                        text = lastSyncMsgState,
                        color = Color(0xFF93C5FD),
                        fontSize = 11.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.padding(top = 4.dp)
                    )
                }

                if (!hasNotifPerm || !hasFullScreenPerm || !hasOverlayPerm || !isBatteryExempt) {
                    Spacer(modifier = Modifier.height(6.dp))
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        if (!hasNotifPerm && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                            BarChip(
                                label = "⚠ Allow Notifications",
                                bg = Color(0xFFB45309),
                                onClick = { notifPermLauncher.launch(Manifest.permission.POST_NOTIFICATIONS) }
                            )
                        }
                        if (!hasFullScreenPerm && Build.VERSION.SDK_INT >= 34) {
                            BarChip(
                                label = "⚠ Allow Full-Screen Alert",
                                bg = Color(0xFFB45309),
                                onClick = {
                                    val i = Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT).apply {
                                        data = Uri.parse("package:${context.packageName}")
                                    }
                                    runCatching { context.startActivity(i) }
                                }
                            )
                        }
                        if (!hasOverlayPerm && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                            BarChip(
                                label = "⚠ Display Over Other Apps",
                                bg = Color(0xFF7C3AED),
                                onClick = {
                                    val i = Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION).apply {
                                        data = Uri.parse("package:${context.packageName}")
                                    }
                                    runCatching { context.startActivity(i) }
                                }
                            )
                        }
                        if (!isBatteryExempt && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                            BarChip(
                                label = "⚠ Allow 24/7 Background",
                                bg = Color(0xFF0369A1),
                                onClick = {
                                    val i = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                                        data = Uri.parse("package:${context.packageName}")
                                    }
                                    runCatching { context.startActivity(i) }
                                }
                            )
                        }
                    }
                }
            }

            if (isPageLoading) {
                LinearProgressIndicator(
                    modifier = Modifier.fillMaxWidth().height(3.dp),
                    color = Color(0xFFEA580C),
                    trackColor = Color(0xFFCBD5E1)
                )
            }

            Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
                AndroidView(
                    modifier = Modifier.fillMaxSize(),
                    factory = { ctx ->
                        createConfiguredWebView(
                            ctx = ctx,
                            onLoadingChanged = { loading -> isPageLoading = loading },
                            onErrorChanged = { err -> pageError = err }
                        ).also { wv ->
                            webViewRef = wv
                        }
                    }
                )

                if (pageError != null) {
                    Column(
                        modifier = Modifier
                            .fillMaxSize()
                            .background(Color.White)
                            .padding(24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Center
                    ) {
                        Text(
                            text = "Could not load MKart Admin",
                            fontSize = 18.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFF0F172A)
                        )
                        Spacer(modifier = Modifier.height(6.dp))
                        Text(
                            text = pageError.orEmpty(),
                            fontSize = 13.sp,
                            color = Color(0xFF64748B)
                        )
                        Spacer(modifier = Modifier.height(14.dp))
                        Surface(
                            color = Color(0xFF0A1F44),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.clickable {
                                pageError = null
                                webViewRef?.reload()
                            }
                        ) {
                            Text(
                                text = "Retry Connection",
                                color = Color.White,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(horizontal = 18.dp, vertical = 10.dp)
                            )
                        }
                    }
                }
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun createConfiguredWebView(
        ctx: Context,
        onLoadingChanged: (Boolean) -> Unit,
        onErrorChanged: (String?) -> Unit
    ): WebView {
        return WebView(ctx).apply {
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
                allowFileAccess = true
                allowContentAccess = true
                useWideViewPort = true
                loadWithOverviewMode = true
                mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            }

            addJavascriptInterface(AdminWebBridge(), "MKartAdminNative")

            webViewClient = object : WebViewClient() {
                override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                    super.onPageStarted(view, url, favicon)
                    onLoadingChanged(true)
                    onErrorChanged(null)
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    onLoadingChanged(false)
                    // Ensure native session is synced if the user already has a saved session in WebView storage.
                    view?.evaluateJavascript(
                        """
                        (function() {
                            try {
                                var raw = localStorage.getItem('mkart_sb_session') || sessionStorage.getItem('mkart_sb_session') || '';
                                if (raw && window.MKartAdminNative) { window.MKartAdminNative.syncSession(raw); }
                            } catch (e) {}
                        })();
                        """.trimIndent(),
                        null
                    )
                    if (pendingOpenOrdersTab) {
                        pendingOpenOrdersTab = false
                        view?.evaluateJavascript(
                            "if (typeof switchMobileTab === 'function') { switchMobileTab('orders'); }",
                            null
                        )
                    }
                }

                override fun onReceivedError(
                    view: WebView?,
                    request: WebResourceRequest?,
                    error: android.webkit.WebResourceError?
                ) {
                    super.onReceivedError(view, request, error)
                    if (request?.isForMainFrame == true) {
                        onLoadingChanged(false)
                        onErrorChanged(error?.description?.toString() ?: "Offline or unreachable")
                    }
                }

                override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                    val uri = request?.url ?: return false
                    val scheme = uri.scheme?.lowercase().orEmpty()
                    if (scheme == "tel" || scheme == "mailto" || scheme == "whatsapp") {
                        runCatching { startActivity(Intent(Intent.ACTION_VIEW, uri)) }
                        return true
                    }
                    val host = uri.host?.lowercase().orEmpty()
                    if (host == "mkartvizag.in" || host == "www.mkartvizag.in") {
                        return false
                    }
                    runCatching { startActivity(Intent(Intent.ACTION_VIEW, uri)) }
                    return true
                }
            }

            webChromeClient = object : WebChromeClient() {
                override fun onShowFileChooser(
                    webView: WebView?,
                    filePathCallback: ValueCallback<Array<Uri>>?,
                    fileChooserParams: FileChooserParams?
                ): Boolean {
                    this@AdminMainActivity.filePathCallback?.onReceiveValue(null)
                    this@AdminMainActivity.filePathCallback = filePathCallback

                    val takePictureIntent = createCameraCaptureIntent()
                    val galleryIntent = Intent(Intent.ACTION_GET_CONTENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "image/*"
                        putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                    }

                    val chooser = Intent(Intent.ACTION_CHOOSER).apply {
                        putExtra(Intent.EXTRA_INTENT, galleryIntent)
                        putExtra(Intent.EXTRA_TITLE, "Select or Capture Photo")
                        if (takePictureIntent != null) {
                            putExtra(Intent.EXTRA_INITIAL_INTENTS, arrayOf(takePictureIntent))
                        }
                    }

                    return try {
                        fileChooserLauncher.launch(chooser)
                        true
                    } catch (_: Exception) {
                        this@AdminMainActivity.filePathCallback = null
                        cameraOutputUri = null
                        false
                    }
                }
            }

            setDownloadListener(DownloadListener { url, userAgent, contentDisposition, mimeType, _ ->
                if (url.startsWith("blob:", ignoreCase = true) || url.startsWith("data:", ignoreCase = true)) {
                    val guessed = URLUtil.guessFileName(url, contentDisposition, mimeType)
                        .ifBlank { "mkart-export-${System.currentTimeMillis()}.json" }
                    val safeName = guessed.replace("\"", "").replace("'", "")
                    val safeUrl = url.replace("\\", "\\\\").replace("'", "\\'")
                    evaluateJavascript(
                        """
                        (function() {
                            fetch('$safeUrl').then(function(r) { return r.text(); }).then(function(txt) {
                                if (window.MKartAdminNative) {
                                    window.MKartAdminNative.saveExportText('$safeName', txt);
                                }
                            }).catch(function() {});
                        })();
                        """.trimIndent(),
                        null
                    )
                    return@DownloadListener
                }

                runCatching {
                    val dmReq = DownloadManager.Request(Uri.parse(url)).apply {
                        setMimeType(mimeType)
                        addRequestHeader("User-Agent", userAgent)
                        setDescription("Downloading MKart Admin file...")
                        val fileName = URLUtil.guessFileName(url, contentDisposition, mimeType)
                        setTitle(fileName)
                        setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                        setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName)
                    }
                    val dm = getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
                    dm.enqueue(dmReq)
                    Toast.makeText(ctx, "Downloading to Downloads folder...", Toast.LENGTH_SHORT).show()
                }.onFailure {
                    runCatching { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }
                }
            })

            loadUrl("${StoreConfig.SITE_URL}/admin-local.html")
        }
    }

    private fun createCameraCaptureIntent(): Intent? {
        val hasCameraPerm = ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.CAMERA
        ) == PackageManager.PERMISSION_GRANTED
        if (!hasCameraPerm) {
            return null
        }
        return runCatching {
            val file = File.createTempFile("mkart_cam_${System.currentTimeMillis()}_", ".jpg", cacheDir)
            val uri = FileProvider.getUriForFile(this, "${packageName}.fileprovider", file)
            cameraOutputUri = uri
            Intent(MediaStore.ACTION_IMAGE_CAPTURE).apply {
                putExtra(MediaStore.EXTRA_OUTPUT, uri)
                addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
            }
        }.getOrNull()
    }

    private inner class AdminWebBridge {
        @JavascriptInterface
        fun isNativeAdmin(): Boolean = true

        @JavascriptInterface
        fun syncSession(sessionJson: String?) {
            prefs.saveSessionJson(sessionJson)
            runOnUiThread {
                val parsed = prefs.loadSession()
                if (parsed != null && prefs.isMonitorEnabled()) {
                    AdminOrderMonitorService.start(this@AdminMainActivity, syncNow = true)
                    AdminKeepAliveWorker.schedule(this@AdminMainActivity)
                } else if (parsed == null) {
                    AdminOrderMonitorService.stop(this@AdminMainActivity)
                    AdminKeepAliveWorker.cancel(this@AdminMainActivity)
                    AdminRingtonePlayer.stopRinging(this@AdminMainActivity)
                    AdminNotificationHelper.cancelIncomingOrderNotification(this@AdminMainActivity)
                    prefs.clearIncomingQueue()
                }
                syncLocalUiState()
            }
        }

        @JavascriptInterface
        fun stopRingtone() {
            AdminRingtonePlayer.stopRinging(this@AdminMainActivity)
            AdminNotificationHelper.cancelIncomingOrderNotification(this@AdminMainActivity)
        }

        @JavascriptInterface
        fun triggerTestAlert() {
            AdminOrderMonitorService.triggerTestAlert(this@AdminMainActivity)
        }

        @JavascriptInterface
        fun saveExportText(fileName: String, content: String) {
            runCatching {
                val cleanName = fileName.ifBlank { "mkart-backup-${System.currentTimeMillis()}.json" }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    val values = ContentValues().apply {
                        put(MediaStore.Downloads.DISPLAY_NAME, cleanName)
                        put(MediaStore.Downloads.MIME_TYPE, "application/octet-stream")
                        put(MediaStore.Downloads.IS_PENDING, 1)
                    }
                    val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
                    if (uri != null) {
                        contentResolver.openOutputStream(uri)?.use { out ->
                            out.write(content.toByteArray(Charsets.UTF_8))
                        }
                        values.clear()
                        values.put(MediaStore.Downloads.IS_PENDING, 0)
                        contentResolver.update(uri, values, null, null)
                    }
                } else {
                    @Suppress("DEPRECATION")
                    val dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
                    if (!dir.exists()) dir.mkdirs()
                    FileOutputStream(File(dir, cleanName)).use { out ->
                        out.write(content.toByteArray(Charsets.UTF_8))
                    }
                }
                runOnUiThread {
                    Toast.makeText(this@AdminMainActivity, "Saved $cleanName to Downloads", Toast.LENGTH_SHORT).show()
                }
            }
        }
    }

    companion object {
        const val EXTRA_OPEN_ORDERS_TAB = "extra_open_orders_tab"
    }
}

@Composable
private fun BarChip(label: String, bg: Color, onClick: () -> Unit) {
    Surface(
        color = bg,
        shape = RoundedCornerShape(8.dp),
        modifier = Modifier.clickable(onClick = onClick)
    ) {
        Text(
            text = label,
            color = Color.White,
            fontSize = 11.sp,
            fontWeight = FontWeight.Bold,
            modifier = Modifier.padding(horizontal = 9.dp, vertical = 5.dp)
        )
    }
}
