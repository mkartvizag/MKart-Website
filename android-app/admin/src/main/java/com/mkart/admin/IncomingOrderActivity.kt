package com.mkart.admin

import android.app.KeyguardManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.WindowManager
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.mkart.store.shared.DeliveryType
import com.mkart.store.shared.PaymentMethod
import com.mkart.store.shared.StoreEngine
import com.mkart.store.shared.StoreOrder
import kotlinx.coroutines.launch

class IncomingOrderActivity : ComponentActivity() {

    private lateinit var prefs: AdminSessionPrefs
    private var isTestMode by mutableStateOf(false)
    private var queueOrders by mutableStateOf<List<StoreOrder>>(emptyList())
    private var currentIndex by mutableIntStateOf(0)

    private val queueReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            refreshQueueState()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableLockScreenWake()
        prefs = AdminSessionPrefs(this)
        isTestMode = intent?.getBooleanExtra(EXTRA_IS_TEST, false) ?: false
        refreshQueueState()

        ContextCompat.registerReceiver(
            this,
            queueReceiver,
            IntentFilter(AdminOrderActionReceiver.ACTION_INCOMING_QUEUE_UPDATED),
            ContextCompat.RECEIVER_NOT_EXPORTED
        )

        setContent {
            MaterialTheme {
                val activeOrder = if (isTestMode && queueOrders.isEmpty()) {
                    AdminOrderMonitorService.sampleTestOrder()
                } else {
                    queueOrders.getOrNull(currentIndex.coerceIn(0, (queueOrders.size - 1).coerceAtLeast(0)))
                }

                if (activeOrder == null) {
                    finish()
                } else {
                    IncomingOrderFullScreenUi(
                        order = activeOrder,
                        allQueueOrders = if (isTestMode && queueOrders.isEmpty()) listOf(activeOrder) else queueOrders,
                        queuePosition = if (isTestMode && queueOrders.isEmpty()) 1 else currentIndex + 1,
                        queueSize = if (isTestMode && queueOrders.isEmpty()) 1 else queueOrders.size,
                        isTest = isTestMode && queueOrders.isEmpty(),
                        onSelectQueueIndex = { idx ->
                            if (idx in queueOrders.indices) {
                                currentIndex = idx
                            }
                        },
                        onCallCustomer = { phone ->
                            val clean = phone.filter { it.isDigit() || it == '+' }
                            if (clean.isNotBlank()) {
                                runCatching {
                                    startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:$clean")))
                                }
                            }
                        },
                        onAcceptAndConfirm = { order ->
                            handleOrderDecision(
                                order = order,
                                newStatus = "Confirmed",
                                newPaymentStatus = if (order.paymentMethod == PaymentMethod.UPI_DIRECT) {
                                    "Paid / Verified"
                                } else {
                                    null
                                }
                            )
                        },
                        onNotPaidCancel = { order ->
                            handleOrderDecision(
                                order = order,
                                newStatus = "Cancelled - Payment Not Received",
                                newPaymentStatus = "Payment Not Received"
                            )
                        },
                        onSilenceRing = {
                            AdminRingtonePlayer.stopRinging(this)
                            Toast.makeText(this, "Ringtone silenced", Toast.LENGTH_SHORT).show()
                        },
                        onNextInQueue = {
                            if (queueOrders.size > 1) {
                                currentIndex = (currentIndex + 1) % queueOrders.size
                            }
                        },
                        onOpenAdmin = {
                            AdminRingtonePlayer.stopRinging(this)
                            AdminNotificationHelper.cancelIncomingOrderNotification(this)
                            startActivity(
                                Intent(this, AdminMainActivity::class.java).apply {
                                    flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                                    putExtra(AdminMainActivity.EXTRA_OPEN_ORDERS_TAB, true)
                                }
                            )
                            finish()
                        }
                    )
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        isTestMode = intent.getBooleanExtra(EXTRA_IS_TEST, false)
        refreshQueueState()
    }

    override fun onDestroy() {
        runCatching { unregisterReceiver(queueReceiver) }
        super.onDestroy()
    }

    private fun enableLockScreenWake() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
            val km = getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
            km.requestDismissKeyguard(this, null)
        } else {
            @Suppress("DEPRECATION")
            window.addFlags(
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                    WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON or
                    WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
            )
        }
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    }

    private fun refreshQueueState() {
        val loaded = prefs.loadIncomingQueue()
        queueOrders = loaded
        if (currentIndex >= loaded.size) {
            currentIndex = 0
        }
        if (loaded.isEmpty() && !isTestMode) {
            AdminRingtonePlayer.stopRinging(this)
            AdminNotificationHelper.cancelIncomingOrderNotification(this)
            finish()
        }
    }

    private suspend fun applyDecisionRemote(
        order: StoreOrder,
        newStatus: String,
        newPaymentStatus: String?
    ): Result<Unit> {
        if (isTestMode && queueOrders.isEmpty()) {
            return Result.success(Unit)
        }
        val repo = AdminOrderRepository(prefs)
        return repo.updateOrderStatus(
            orderId = order.orderId,
            orderStatus = newStatus,
            paymentStatus = newPaymentStatus
        )
    }

    private fun handleOrderDecision(
        order: StoreOrder,
        newStatus: String,
        newPaymentStatus: String?
    ) {
        // Triggered from composable scope; see IncomingOrderFullScreenUi wrapper below.
    }

    suspend fun performDecision(
        order: StoreOrder,
        newStatus: String,
        newPaymentStatus: String?
    ): String? {
        val result = applyDecisionRemote(order, newStatus, newPaymentStatus)
        if (result.isFailure) {
            return result.exceptionOrNull()?.message ?: "Failed to update order"
        }

        if (isTestMode && queueOrders.isEmpty()) {
            AdminRingtonePlayer.stopRinging(this)
            AdminNotificationHelper.cancelIncomingOrderNotification(this)
            Toast.makeText(this, "Test alert handled: $newStatus", Toast.LENGTH_SHORT).show()
            finish()
            return null
        }

        prefs.removeFromIncomingQueue(order.orderId)
        sendBroadcast(Intent(AdminOrderActionReceiver.ACTION_ORDERS_CHANGED_FOR_WEB).setPackage(packageName))
        val remaining = prefs.loadIncomingQueue()
        queueOrders = remaining
        currentIndex = 0
        if (remaining.isEmpty()) {
            AdminRingtonePlayer.stopRinging(this)
            AdminNotificationHelper.cancelIncomingOrderNotification(this)
            Toast.makeText(this, "Order #${order.orderId} marked $newStatus", Toast.LENGTH_SHORT).show()
            finish()
        } else {
            AdminNotificationHelper.showIncomingOrderFullScreenNotification(
                context = this,
                order = remaining.first(),
                queueCount = remaining.size,
                isTest = false,
                allQueueOrders = remaining
            )
            Toast.makeText(
                this,
                "Order #${order.orderId} updated! ${remaining.size} more waiting.",
                Toast.LENGTH_SHORT
            ).show()
        }
        return null
    }

    companion object {
        const val EXTRA_IS_TEST = "extra_is_test"
    }
}

@Composable
private fun IncomingOrderActivity.IncomingOrderFullScreenUi(
    order: StoreOrder,
    allQueueOrders: List<StoreOrder>,
    queuePosition: Int,
    queueSize: Int,
    isTest: Boolean,
    onSelectQueueIndex: (Int) -> Unit,
    onCallCustomer: (String) -> Unit,
    onAcceptAndConfirm: (StoreOrder) -> Unit,
    onNotPaidCancel: (StoreOrder) -> Unit,
    onSilenceRing: () -> Unit,
    onNextInQueue: () -> Unit,
    onOpenAdmin: () -> Unit
) {
    val scope = rememberCoroutineScope()
    var isSubmitting by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }

    var tickNowMs by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(Unit) {
        while (true) {
            kotlinx.coroutines.delay(1000L)
            tickNowMs = System.currentTimeMillis()
        }
    }
    val orderStartMs = remember(order.orderId, order.createdAtEpochMs) {
        if (order.createdAtEpochMs > 0L) order.createdAtEpochMs else System.currentTimeMillis()
    }
    val elapsedSec = ((tickNowMs - orderStartMs) / 1000L).coerceAtLeast(0L)
    val remainSec = (300L - elapsedSec).coerceAtLeast(0L)
    val timerClock = "${(remainSec / 60L).toString().padStart(2, '0')}:${(remainSec % 60L).toString().padStart(2, '0')}"
    val timerProgress = (remainSec / 300f).coerceIn(0f, 1f)

    val pulseTransition = rememberInfiniteTransition(label = "ringPulse")
    val pulseScale by pulseTransition.animateFloat(
        initialValue = 1.0f,
        targetValue = 1.12f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 600),
            repeatMode = RepeatMode.Reverse
        ),
        label = "pulse"
    )

    val deliveryText = if (order.deliveryType == DeliveryType.STORE_PICKUP) {
        "15-Min Store Pickup"
    } else {
        "Home Delivery"
    }
    val paymentMethodText = if (order.paymentMethod == PaymentMethod.UPI_DIRECT) {
        "Direct UPI (${order.paymentStatus})"
    } else {
        "Pay at Store (${order.paymentStatus})"
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(
                    colors = listOf(Color(0xFF0A1F44), Color(0xFF132D5E), Color(0xFF091326))
                )
            )
            .padding(18.dp)
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState()),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Spacer(modifier = Modifier.height(10.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Surface(
                    color = if (isTest) Color(0xFF7C3AED) else Color(0xFFEA580C),
                    shape = RoundedCornerShape(50)
                ) {
                    Text(
                        text = if (isTest) "TEST ALERT DEMO" else "LIVE INCOMING ORDER",
                        color = Color.White,
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 11.sp,
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp)
                    )
                }

                if (queueSize > 1) {
                    Surface(
                        color = Color(0x33FFFFFF),
                        shape = RoundedCornerShape(50),
                        modifier = Modifier.clickable { onNextInQueue() }
                    ) {
                        Text(
                            text = "Order $queuePosition of $queueSize • Next ›",
                            color = Color(0xFFFDE047),
                            fontWeight = FontWeight.Bold,
                            fontSize = 12.sp,
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp)
                        )
                    }
                }
            }

            if (allQueueOrders.size > 1) {
                Spacer(modifier = Modifier.height(10.dp))
                Column(modifier = Modifier.fillMaxWidth()) {
                    Text(
                        text = "${allQueueOrders.size} SIMULTANEOUS ORDERS WAITING (TAP TO SWITCH):",
                        color = Color(0xFFFDE047),
                        fontSize = 10.sp,
                        fontWeight = FontWeight.ExtraBold,
                        modifier = Modifier.padding(bottom = 6.dp)
                    )
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        allQueueOrders.forEachIndexed { idx, qOrder ->
                            val isSelected = qOrder.orderId == order.orderId
                            val qStart = if (qOrder.createdAtEpochMs > 0L) qOrder.createdAtEpochMs else tickNowMs
                            val qRem = (300L - ((tickNowMs - qStart) / 1000L).coerceAtLeast(0L)).coerceAtLeast(0L)
                            val qClock = "${(qRem / 60L).toString().padStart(2, '0')}:${(qRem % 60L).toString().padStart(2, '0')}"
                            Surface(
                                color = if (isSelected) Color(0xFFEA580C) else Color(0xFF1E293B),
                                shape = RoundedCornerShape(10.dp),
                                modifier = Modifier
                                    .border(
                                        width = 1.dp,
                                        color = if (isSelected) Color(0xFFFDE047) else Color(0x44FFFFFF),
                                        shape = RoundedCornerShape(10.dp)
                                    )
                                    .clickable { onSelectQueueIndex(idx) }
                            ) {
                                Text(
                                    text = "#${qOrder.orderId.takeLast(6)} • ${StoreEngine.formatPrice(qOrder.totalAmount)} • $qClock",
                                    color = Color.White,
                                    fontSize = 11.sp,
                                    fontWeight = if (isSelected) FontWeight.ExtraBold else FontWeight.SemiBold,
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp)
                                )
                            }
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(18.dp))

            Box(
                modifier = Modifier
                    .size(72.dp)
                    .scale(pulseScale)
                    .clip(CircleShape)
                    .background(Color(0xFFF59E0B)),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = "🔔",
                    fontSize = 32.sp
                )
            }

            Spacer(modifier = Modifier.height(14.dp))

            Text(
                text = StoreEngine.formatPrice(order.totalAmount),
                color = Color(0xFF4ADE80),
                fontSize = 40.sp,
                fontWeight = FontWeight.Black
            )

            Text(
                text = "Order #${order.orderId}",
                color = Color(0xFFE2E8F0),
                fontSize = 16.sp,
                fontWeight = FontWeight.Bold
            )

            if (order.createdAtDisplay.isNotBlank()) {
                Text(
                    text = order.createdAtDisplay,
                    color = Color(0xFF94A3B8),
                    fontSize = 12.sp,
                    modifier = Modifier.padding(top = 2.dp)
                )
            }

            Spacer(modifier = Modifier.height(12.dp))

            // Live Customer 5-Minute Verification Timer Card
            val timerBg = when {
                remainSec == 0L -> Color(0xFF7F1D1D)
                remainSec <= 60L -> Color(0xFF991B1B)
                else -> Color(0xFF0F294E)
            }
            val timerAccent = when {
                remainSec == 0L -> Color(0xFFFCA5A5)
                remainSec <= 60L -> Color(0xFFFDE047)
                else -> Color(0xFF38BDF8)
            }
            Surface(
                color = timerBg,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, timerAccent.copy(alpha = 0.55f), RoundedCornerShape(14.dp))
            ) {
                Column(modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = if (remainSec > 0L) "⏱ CUSTOMER 5-MIN LIVE TIMER" else "⏱ 5-MIN CUSTOMER TIMER EXPIRED",
                            color = timerAccent,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.ExtraBold
                        )
                        Text(
                            text = timerClock,
                            color = Color.White,
                            fontSize = 22.sp,
                            fontWeight = FontWeight.Black
                        )
                    }
                    Spacer(modifier = Modifier.height(6.dp))
                    LinearProgressIndicator(
                        progress = { timerProgress },
                        modifier = Modifier.fillMaxWidth().height(6.dp).clip(RoundedCornerShape(50)),
                        color = timerAccent,
                        trackColor = Color(0x33FFFFFF)
                    )
                    Text(
                        text = if (remainSec > 0L) {
                            "Synced with customer checkout screen • Accept & Confirm stops their timer instantly"
                        } else {
                            "Customer's 5:00 window ended — verify UTR or tap Not Paid to cancel"
                        },
                        color = Color(0xFFE2E8F0),
                        fontSize = 11.sp,
                        modifier = Modifier.padding(top = 6.dp)
                    )
                }
            }

            Spacer(modifier = Modifier.height(14.dp))

            Surface(
                color = Color(0xFF1E293B),
                shape = RoundedCornerShape(18.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .border(1.dp, Color(0x33FFFFFF), RoundedCornerShape(18.dp))
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = order.customerName.ifBlank { "MKart Customer" },
                                color = Color.White,
                                fontSize = 18.sp,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            Text(
                                text = order.customerPhone.ifBlank { "No phone provided" },
                                color = Color(0xFF38BDF8),
                                fontSize = 14.sp,
                                fontWeight = FontWeight.SemiBold,
                                modifier = Modifier.padding(top = 2.dp)
                            )
                        }
                        if (order.customerPhone.isNotBlank()) {
                            OutlinedButton(
                                onClick = { onCallCustomer(order.customerPhone) },
                                shape = RoundedCornerShape(50),
                                border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFF38BDF8))
                            ) {
                                Text("Call", color = Color(0xFF38BDF8), fontWeight = FontWeight.Bold)
                            }
                        }
                    }

                    Spacer(modifier = Modifier.height(10.dp))

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        StatusChip(label = deliveryText, bg = Color(0xFF0F766E))
                        StatusChip(label = paymentMethodText, bg = Color(0xFF1D4ED8))
                    }

                    if (order.utrRef.isNotBlank() && order.utrRef != "Pending") {
                        Text(
                            text = "UTR / Ref: ${order.utrRef}",
                            color = Color(0xFFFDE047),
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                            modifier = Modifier.padding(top = 8.dp)
                        )
                    }

                    if (order.formattedAddress.isNotBlank()) {
                        Text(
                            text = "Address: ${order.formattedAddress}",
                            color = Color(0xFFCBD5E1),
                            fontSize = 13.sp,
                            modifier = Modifier.padding(top = 8.dp)
                        )
                    }

                    if (order.couponCode.isNotBlank()) {
                        Text(
                            text = "Coupon Applied: ${order.couponCode}",
                            color = Color(0xFF86EFAC),
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Medium,
                            modifier = Modifier.padding(top = 4.dp)
                        )
                    }

                    Spacer(modifier = Modifier.height(12.dp))
                    Text(
                        text = "ITEMS (${order.items.sumOf { it.quantity }})",
                        color = Color(0xFF94A3B8),
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold
                    )
                    Spacer(modifier = Modifier.height(6.dp))
                    order.items.forEach { item ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 3.dp),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(
                                text = "${item.quantity}x ${item.title}",
                                color = Color.White,
                                fontSize = 14.sp,
                                modifier = Modifier.weight(1f)
                            )
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(
                                text = StoreEngine.formatPrice(item.unitPrice * item.quantity),
                                color = Color(0xFFE2E8F0),
                                fontSize = 14.sp,
                                fontWeight = FontWeight.SemiBold
                            )
                        }
                    }
                }
            }

            if (errorMsg != null) {
                Spacer(modifier = Modifier.height(10.dp))
                Text(
                    text = errorMsg.orEmpty(),
                    color = Color(0xFFFCA5A5),
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Medium
                )
            }

            Spacer(modifier = Modifier.height(18.dp))

            Button(
                enabled = !isSubmitting,
                onClick = {
                    isSubmitting = true
                    errorMsg = null
                    scope.launch {
                        val paymentUpdate = if (order.paymentMethod == PaymentMethod.UPI_DIRECT) {
                            "Paid / Verified"
                        } else {
                            null
                        }
                        val err = performDecision(order, "Confirmed", paymentUpdate)
                        if (err != null) {
                            errorMsg = err
                            isSubmitting = false
                        }
                    }
                },
                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF16A34A)),
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(56.dp)
            ) {
                if (isSubmitting) {
                    CircularProgressIndicator(
                        color = Color.White,
                        strokeWidth = 2.dp,
                        modifier = Modifier.size(22.dp)
                    )
                } else {
                    Text(
                        text = "ACCEPT & CONFIRM ORDER",
                        color = Color.White,
                        fontSize = 16.sp,
                        fontWeight = FontWeight.ExtraBold
                    )
                }
            }

            Spacer(modifier = Modifier.height(10.dp))

            Button(
                enabled = !isSubmitting,
                onClick = {
                    isSubmitting = true
                    errorMsg = null
                    scope.launch {
                        val err = performDecision(
                            order,
                            "Cancelled - Payment Not Received",
                            "Payment Not Received"
                        )
                        if (err != null) {
                            errorMsg = err
                            isSubmitting = false
                        }
                    }
                },
                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFDC2626)),
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(50.dp)
            ) {
                Text(
                    text = "NOT PAID • CANCEL ORDER",
                    color = Color.White,
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Bold
                )
            }

            Spacer(modifier = Modifier.height(10.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                OutlinedButton(
                    enabled = !isSubmitting,
                    onClick = onSilenceRing,
                    shape = RoundedCornerShape(12.dp),
                    border = androidx.compose.foundation.BorderStroke(1.dp, Color(0x66FFFFFF)),
                    modifier = Modifier
                        .weight(1f)
                        .height(46.dp)
                ) {
                    Text("Silence Ring", color = Color.White, fontWeight = FontWeight.SemiBold)
                }
                OutlinedButton(
                    enabled = !isSubmitting,
                    onClick = onOpenAdmin,
                    shape = RoundedCornerShape(12.dp),
                    border = androidx.compose.foundation.BorderStroke(1.dp, Color(0xFF38BDF8)),
                    modifier = Modifier
                        .weight(1f)
                        .height(46.dp)
                ) {
                    Text("Open Admin", color = Color(0xFF38BDF8), fontWeight = FontWeight.SemiBold)
                }
            }

            Spacer(modifier = Modifier.height(20.dp))
        }
    }
}

@Composable
private fun StatusChip(label: String, bg: Color) {
    Surface(color = bg, shape = RoundedCornerShape(8.dp)) {
        Text(
            text = label,
            color = Color.White,
            fontSize = 11.sp,
            fontWeight = FontWeight.Bold,
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
        )
    }
}
