package com.mkart.store.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.HourglassTop
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Payments
import androidx.compose.material.icons.filled.Storefront
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.RadioButtonDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import com.mkart.store.shared.CartItem
import com.mkart.store.shared.CouponOffer
import com.mkart.store.shared.DeliveryType
import com.mkart.store.shared.OrderItemSnapshot
import com.mkart.store.shared.PaymentMethod
import com.mkart.store.shared.SavedAddress
import com.mkart.store.shared.StoreConfig
import com.mkart.store.shared.StoreEngine
import com.mkart.store.shared.StoreOrder
import com.mkart.store.ui.theme.BlueTintBg
import com.mkart.store.ui.theme.FlipkartBlue
import com.mkart.store.ui.theme.MKartBg
import com.mkart.store.ui.theme.MKartBorder
import com.mkart.store.ui.theme.MKartDark
import com.mkart.store.ui.theme.MKartGreen
import com.mkart.store.ui.theme.MKartGreenBg
import com.mkart.store.ui.theme.MKartMuted
import com.mkart.store.ui.theme.MKartRed
import com.mkart.store.ui.theme.MKartRedBg
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.roundToInt

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CheckoutScreen(
    items: List<CartItem>,
    savedAddresses: List<SavedAddress>,
    appliedCouponCode: String,
    merchantUpiId: String,
    onBack: () -> Unit,
    onSaveAddress: (SavedAddress) -> Unit,
    onLaunchUpiApp: (String) -> Boolean,
    onPlaceOrder: (StoreOrder) -> Unit,
    onSendWhatsApp: (StoreOrder) -> Unit,
    onDoneToOrders: () -> Unit,
    onMessage: (String) -> Unit,
    availableCoupons: List<CouponOffer> = StoreConfig.COUPONS,
    merchantCode: String = StoreConfig.DEFAULT_MERCHANT_CODE,
    storeAddress: String = StoreConfig.STORE_ADDRESS,
    modifier: Modifier = Modifier
) {
    var step by remember { mutableIntStateOf(1) }
    var deliveryType by remember { mutableStateOf(DeliveryType.HOME_DELIVERY) }
    var paymentMethod by remember {
        mutableStateOf(
            if (deliveryType == DeliveryType.STORE_PICKUP) PaymentMethod.PAY_AT_STORE
            else PaymentMethod.UPI_DIRECT
        )
    }
    var checkoutCouponCode by remember(appliedCouponCode) { mutableStateOf(appliedCouponCode) }
    var checkoutCouponInput by remember(appliedCouponCode) { mutableStateOf(appliedCouponCode) }
    val activeCoupons = remember(availableCoupons) { availableCoupons.filter { it.active } }
    val summary = remember(items, checkoutCouponCode, availableCoupons, deliveryType, paymentMethod, step) {
        StoreEngine.calculateCartSummary(
            items = items,
            couponCode = checkoutCouponCode,
            availableCoupons = availableCoupons,
            deliveryType = deliveryType,
            paymentMethod = if (step == 1) null else paymentMethod
        )
    }

    val activeUpiId = merchantUpiId.ifBlank { StoreConfig.DEFAULT_MERCHANT_UPI_ID }
    val activeMerchantCode = merchantCode.ifBlank { StoreConfig.DEFAULT_MERCHANT_CODE }

    val firstAddr = savedAddresses.firstOrNull()
    var fullName by remember { mutableStateOf(firstAddr?.fullName ?: "") }
    var phone by remember { mutableStateOf(firstAddr?.phone ?: "") }
    var addressLine by remember { mutableStateOf(firstAddr?.addressLine ?: "") }
    var landmark by remember { mutableStateOf(firstAddr?.landmark ?: "") }
    var area by remember { mutableStateOf(firstAddr?.area ?: "") }
    var city by remember { mutableStateOf(firstAddr?.city ?: "Visakhapatnam") }
    var pincode by remember { mutableStateOf(firstAddr?.pincode ?: StoreConfig.DEFAULT_PINCODE) }
    var saveThisAddress by remember { mutableStateOf(true) }
    var paymentLaunched by remember { mutableStateOf(false) }
    var upiStartedAtMs by remember { mutableLongStateOf(0L) }
    var upiNowMs by remember { mutableLongStateOf(System.currentTimeMillis()) }
    var confirmedOrder by remember { mutableStateOf<StoreOrder?>(null) }
    val pendingOrderId = remember { StoreEngine.generateOrderId() }

    LaunchedEffect(step, paymentLaunched, paymentMethod, upiStartedAtMs) {
        if (step == 2 && paymentLaunched && paymentMethod == PaymentMethod.UPI_DIRECT && upiStartedAtMs > 0L) {
            while (true) {
                upiNowMs = System.currentTimeMillis()
                val elapsed = ((upiNowMs - upiStartedAtMs) / 1000L).coerceAtLeast(0L)
                if (elapsed >= 300L) break
                delay(1000L)
            }
        }
    }

    Scaffold(
        modifier = modifier.fillMaxSize(),
        containerColor = MKartBg,
        topBar = {
            TopAppBar(
                title = {
                    Text(
                        text = when (step) {
                            1 -> "Delivery & Pickup"
                            2 -> "Payment Options"
                            else -> "Order Confirmed"
                        },
                        fontWeight = FontWeight.ExtraBold,
                        fontSize = 18.sp
                    )
                },
                navigationIcon = {
                    if (step < 3) {
                        IconButton(
                            onClick = {
                                if (step == 2) {
                                    paymentLaunched = false
                                    upiStartedAtMs = 0L
                                    step = 1
                                } else {
                                    onBack()
                                }
                            }
                        ) {
                            Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                        }
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = Color.White,
                    titleContentColor = MKartDark
                )
            )
        }
    ) { innerPadding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
            contentPadding = PaddingValues(14.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            // Visual 3-Step Progress Stepper
            item {
                CheckoutStepper(currentStep = step)
            }

            when (step) {
                1 -> {
                    // Delivery Mode Toggle
                    item {
                        Surface(
                            shape = RoundedCornerShape(14.dp),
                            color = Color.White,
                            border = BorderStroke(1.dp, MKartBorder),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier.padding(14.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Text(
                                    text = "Select Fulfillment Method",
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.ExtraBold,
                                    color = MKartDark
                                )
                                DeliveryType.entries.forEach { option ->
                                    val selected = deliveryType == option
                                    val selectDeliveryOption = {
                                        deliveryType = option
                                        if (option == DeliveryType.STORE_PICKUP) {
                                            paymentMethod = PaymentMethod.PAY_AT_STORE
                                        } else if (paymentMethod == PaymentMethod.PAY_AT_STORE || paymentMethod == PaymentMethod.CASH_ON_DELIVERY) {
                                            paymentMethod = PaymentMethod.UPI_DIRECT
                                        }
                                    }
                                    Surface(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clip(RoundedCornerShape(10.dp))
                                            .clickable { selectDeliveryOption() },
                                        shape = RoundedCornerShape(10.dp),
                                        color = if (selected) MKartRedBg else MKartBg,
                                        border = BorderStroke(
                                            1.dp,
                                            if (selected) MKartRed else MKartBorder
                                        )
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(10.dp),
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            RadioButton(
                                                selected = selected,
                                                onClick = { selectDeliveryOption() },
                                                colors = RadioButtonDefaults.colors(selectedColor = MKartRed)
                                            )
                                            Column {
                                                Text(
                                                    text = option.title,
                                                    fontSize = 13.sp,
                                                    fontWeight = FontWeight.Bold,
                                                    color = MKartDark
                                                )
                                                Text(
                                                    text = option.subtitle,
                                                    fontSize = 11.sp,
                                                    color = MKartMuted
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // Saved Addresses Quick Picker
                    if (savedAddresses.isNotEmpty() && deliveryType == DeliveryType.HOME_DELIVERY) {
                        item {
                            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                Text(
                                    text = "Saved Addresses",
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = MKartDark
                                )
                                LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    items(savedAddresses, key = { it.id }) { addr ->
                                        Surface(
                                            modifier = Modifier
                                                .width(220.dp)
                                                .clip(RoundedCornerShape(12.dp))
                                                .clickable {
                                                    fullName = addr.fullName
                                                    phone = addr.phone
                                                    addressLine = addr.addressLine
                                                    landmark = addr.landmark
                                                    area = addr.area
                                                    city = addr.city
                                                    pincode = addr.pincode
                                                },
                                            shape = RoundedCornerShape(12.dp),
                                            color = Color.White,
                                            border = BorderStroke(1.dp, FlipkartBlue.copy(alpha = 0.4f))
                                        ) {
                                            Column(modifier = Modifier.padding(10.dp)) {
                                                Text(
                                                    text = "${addr.fullName} • ${addr.label}",
                                                    fontSize = 12.sp,
                                                    fontWeight = FontWeight.Bold,
                                                    color = MKartDark,
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis
                                                )
                                                Text(
                                                    text = "${addr.addressLine}, ${addr.area}, ${addr.pincode}",
                                                    fontSize = 11.sp,
                                                    color = MKartMuted,
                                                    maxLines = 2,
                                                    overflow = TextOverflow.Ellipsis
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // Contact / Address Form
                    item {
                        Surface(
                            shape = RoundedCornerShape(14.dp),
                            color = Color.White,
                            border = BorderStroke(1.dp, MKartBorder),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier.padding(14.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Text(
                                    text = if (deliveryType == DeliveryType.STORE_PICKUP) {
                                        "Pickup Contact Details"
                                    } else {
                                        "Full Delivery Address"
                                    },
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.ExtraBold,
                                    color = MKartDark
                                )

                                OutlinedTextField(
                                    value = fullName,
                                    onValueChange = { fullName = it },
                                    label = { Text("Full Name *") },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth()
                                )
                                OutlinedTextField(
                                    value = phone,
                                    onValueChange = {
                                        if (it.length <= 10 && it.all(Char::isDigit)) phone = it
                                    },
                                    label = { Text("10-Digit Mobile / WhatsApp Number *") },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth()
                                )

                                if (deliveryType == DeliveryType.STORE_PICKUP) {
                                    Surface(
                                        shape = RoundedCornerShape(10.dp),
                                        color = BlueTintBg,
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(12.dp),
                                            verticalAlignment = Alignment.Top
                                        ) {
                                            Icon(
                                                imageVector = Icons.Filled.Storefront,
                                                contentDescription = null,
                                                tint = FlipkartBlue,
                                                modifier = Modifier.size(18.dp)
                                            )
                                            Spacer(modifier = Modifier.width(8.dp))
                                            Text(
                                                text = "Pickup Location: ${StoreConfig.STORE_ADDRESS}",
                                                fontSize = 12.sp,
                                                color = MKartDark
                                            )
                                        }
                                    }
                                } else {
                                    OutlinedTextField(
                                        value = addressLine,
                                        onValueChange = { addressLine = it },
                                        label = { Text("House No. / Flat / Street *") },
                                        singleLine = true,
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                    OutlinedTextField(
                                        value = landmark,
                                        onValueChange = { landmark = it },
                                        label = { Text("Landmark (Optional)") },
                                        singleLine = true,
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        OutlinedTextField(
                                            value = area,
                                            onValueChange = { area = it },
                                            label = { Text("Area / Colony *") },
                                            singleLine = true,
                                            modifier = Modifier.weight(1f)
                                        )
                                        OutlinedTextField(
                                            value = city,
                                            onValueChange = { city = it },
                                            label = { Text("City *") },
                                            singleLine = true,
                                            modifier = Modifier.weight(1f)
                                        )
                                    }
                                    OutlinedTextField(
                                        value = pincode,
                                        onValueChange = {
                                            if (it.length <= 6 && it.all(Char::isDigit)) pincode = it
                                        },
                                        label = { Text("Pincode *") },
                                        singleLine = true,
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        modifier = Modifier.clickable { saveThisAddress = !saveThisAddress }
                                    ) {
                                        Checkbox(
                                            checked = saveThisAddress,
                                            onCheckedChange = { saveThisAddress = it },
                                            colors = CheckboxDefaults.colors(checkedColor = MKartRed)
                                        )
                                        Text(
                                            text = "Save this address for future orders",
                                            fontSize = 12.sp,
                                            color = MKartDark
                                        )
                                    }
                                }

                                Button(
                                    onClick = {
                                        if (fullName.isBlank()) {
                                            onMessage("Please enter your Full Name.")
                                            return@Button
                                        }
                                        if (!Regex("^\\d{10}$").matches(phone.trim())) {
                                            onMessage("Please enter a valid 10-digit mobile number.")
                                            return@Button
                                        }
                                        if (deliveryType == DeliveryType.HOME_DELIVERY) {
                                            if (addressLine.isBlank() || area.isBlank() || city.isBlank()) {
                                                onMessage("Please fill House/Street, Area, and City.")
                                                return@Button
                                            }
                                            if (!Regex("^\\d{6}$").matches(pincode.trim())) {
                                                onMessage("Please enter a valid 6-digit Pincode.")
                                                return@Button
                                            }
                                            if (saveThisAddress) {
                                                onSaveAddress(
                                                    SavedAddress(
                                                        id = "addr-${System.currentTimeMillis()}",
                                                        label = "Home",
                                                        fullName = fullName.trim(),
                                                        phone = phone.trim(),
                                                        addressLine = addressLine.trim(),
                                                        landmark = landmark.trim(),
                                                        area = area.trim(),
                                                        city = city.trim(),
                                                        pincode = pincode.trim()
                                                    )
                                                )
                                            }
                                        }
                                        step = 2
                                    },
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(48.dp),
                                    shape = RoundedCornerShape(10.dp),
                                    colors = ButtonDefaults.buttonColors(containerColor = MKartRed)
                                ) {
                                    Text(
                                        text = "Continue to Payment (${StoreEngine.formatPrice(summary.finalPayable)})",
                                        fontWeight = FontWeight.ExtraBold
                                    )
                                }
                            }
                        }
                    }
                }

                2 -> {
                    // Order Summary Card
                    item {
                        Surface(
                            shape = RoundedCornerShape(14.dp),
                            color = Color.White,
                            border = BorderStroke(1.dp, MKartBorder),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier.padding(14.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Text(
                                    text = "Order Summary • ID $pendingOrderId",
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.ExtraBold,
                                    color = MKartDark
                                )
                                HorizontalDivider(color = MKartBorder)
                                items.forEach { item ->
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween
                                    ) {
                                        Text(
                                            text = "${item.title} x${item.quantity}",
                                            fontSize = 12.sp,
                                            color = MKartDark,
                                            modifier = Modifier.weight(1f),
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                        Spacer(modifier = Modifier.width(8.dp))
                                        Text(
                                            text = StoreEngine.formatPrice(item.sellingPrice * item.quantity),
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = MKartDark
                                        )
                                    }
                                }
                                if (summary.couponDiscount > 0) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween
                                    ) {
                                        Text(
                                            text = "Coupon (${summary.couponCode})",
                                            fontSize = 12.sp,
                                            color = MKartGreen
                                        )
                                        Text(
                                            text = "-${StoreEngine.formatPrice(summary.couponDiscount)}",
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = MKartGreen
                                        )
                                    }
                                }
                                HorizontalDivider(color = MKartBorder)
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Text(
                                        text = "Total Payable",
                                        fontSize = 15.sp,
                                        fontWeight = FontWeight.ExtraBold,
                                        color = MKartDark
                                    )
                                    Text(
                                        text = StoreEngine.formatPrice(summary.finalPayable),
                                        fontSize = 16.sp,
                                        fontWeight = FontWeight.ExtraBold,
                                        color = MKartRed
                                    )
                                }

                                if (activeCoupons.isNotEmpty() || checkoutCouponCode.isNotBlank()) {
                                    HorizontalDivider(color = MKartBorder)
                                    if (activeCoupons.isNotEmpty()) {
                                        LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                            items(activeCoupons, key = { it.code }) { offer ->
                                                val isApplied = summary.couponCode.equals(offer.code, ignoreCase = true)
                                                val ruleHint = StoreEngine.couponRestrictionSummary(offer)
                                                Surface(
                                                    modifier = Modifier
                                                        .clip(RoundedCornerShape(8.dp))
                                                        .clickable {
                                                            checkoutCouponCode = if (checkoutCouponCode.equals(offer.code, ignoreCase = true)) "" else offer.code
                                                            checkoutCouponInput = checkoutCouponCode
                                                            paymentLaunched = false
                                                        },
                                                    shape = RoundedCornerShape(8.dp),
                                                    color = if (isApplied) MKartGreenBg else MKartBg,
                                                    border = BorderStroke(1.dp, if (isApplied) MKartGreen else MKartBorder)
                                                ) {
                                                    Column(modifier = Modifier.padding(horizontal = 8.dp, vertical = 5.dp)) {
                                                        Text(
                                                            text = "${offer.code} • ${offer.title}",
                                                            fontSize = 10.sp,
                                                            fontWeight = FontWeight.ExtraBold,
                                                            color = if (isApplied) MKartGreen else MKartDark
                                                        )
                                                        if (ruleHint.isNotBlank()) {
                                                            Text(
                                                                text = ruleHint,
                                                                fontSize = 9.sp,
                                                                color = MKartMuted
                                                            )
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                    }
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        OutlinedTextField(
                                            value = checkoutCouponInput,
                                            onValueChange = { checkoutCouponInput = it.uppercase() },
                                            placeholder = { Text("Coupon code", fontSize = 12.sp) },
                                            singleLine = true,
                                            modifier = Modifier.weight(1f)
                                        )
                                        Button(
                                            onClick = {
                                                checkoutCouponCode = checkoutCouponInput.trim().uppercase()
                                                paymentLaunched = false
                                            },
                                            colors = ButtonDefaults.buttonColors(containerColor = MKartDark),
                                            shape = RoundedCornerShape(8.dp)
                                        ) {
                                            Text("Apply", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                                        }
                                        if (checkoutCouponCode.isNotBlank()) {
                                            IconButton(
                                                onClick = {
                                                    checkoutCouponCode = ""
                                                    checkoutCouponInput = ""
                                                    paymentLaunched = false
                                                },
                                                modifier = Modifier.size(30.dp)
                                            ) {
                                                Icon(Icons.Filled.Close, contentDescription = "Clear coupon", tint = MKartMuted, modifier = Modifier.size(16.dp))
                                            }
                                        }
                                    }
                                    if (checkoutCouponCode.isNotBlank() && summary.couponMessage.isNotBlank()) {
                                        Text(
                                            text = summary.couponMessage,
                                            fontSize = 11.sp,
                                            fontWeight = FontWeight.SemiBold,
                                            color = if (summary.couponDiscount > 0) MKartGreen else MKartRed
                                        )
                                    }
                                }
                            }
                        }
                    }

                    // Payment Methods Card
                    item {
                        Surface(
                            shape = RoundedCornerShape(14.dp),
                            color = Color.White,
                            border = BorderStroke(1.dp, MKartBorder),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier.padding(14.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Icon(
                                        imageVector = Icons.Filled.Payments,
                                        contentDescription = null,
                                        tint = FlipkartBlue,
                                        modifier = Modifier.size(18.dp)
                                    )
                                    Spacer(modifier = Modifier.width(6.dp))
                                    Text(
                                        text = "Select Payment Method",
                                        fontSize = 14.sp,
                                        fontWeight = FontWeight.ExtraBold,
                                        color = MKartDark
                                    )
                                }

                                PaymentMethod.entries.forEach { method ->
                                    val isCod = method == PaymentMethod.CASH_ON_DELIVERY
                                    val isStoreOnlyMismatch = method == PaymentMethod.PAY_AT_STORE && deliveryType == DeliveryType.HOME_DELIVERY
                                    val isUnavailable = isCod || isStoreOnlyMismatch
                                    val selected = !isUnavailable && paymentMethod == method
                                    Surface(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clip(RoundedCornerShape(10.dp))
                                            .clickable(enabled = !isUnavailable) { paymentMethod = method },
                                        shape = RoundedCornerShape(10.dp),
                                        color = when {
                                            isUnavailable -> Color(0xFFF1F5F9)
                                            selected -> MKartRedBg
                                            else -> MKartBg
                                        },
                                        border = BorderStroke(
                                            1.dp,
                                            if (selected) MKartRed else MKartBorder
                                        )
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(10.dp),
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            RadioButton(
                                                selected = selected,
                                                enabled = !isUnavailable,
                                                onClick = { if (!isUnavailable) paymentMethod = method },
                                                colors = RadioButtonDefaults.colors(selectedColor = MKartRed)
                                            )
                                            Column {
                                                Text(
                                                    text = when {
                                                        isCod -> "${method.title} (Unavailable)"
                                                        isStoreOnlyMismatch -> "${method.title} (Store Pickup Only)"
                                                        else -> method.title
                                                    },
                                                    fontSize = 13.sp,
                                                    fontWeight = FontWeight.Bold,
                                                    color = if (isUnavailable) MKartMuted else MKartDark
                                                )
                                                Text(
                                                    text = when {
                                                        isCod -> "Cash on Delivery is unavailable right now — use UPI or Store Pickup"
                                                        isStoreOnlyMismatch -> "Switch fulfillment above to Store Pickup to pay at our store counter"
                                                        else -> method.subtitle
                                                    },
                                                    fontSize = 11.sp,
                                                    color = MKartMuted
                                                )
                                            }
                                        }
                                    }
                                }

                                if (paymentMethod == PaymentMethod.UPI_DIRECT) {
                                    val upiUri = StoreEngine.buildUpiPayUri(
                                        upiId = activeUpiId,
                                        merchantCode = activeMerchantCode,
                                        orderId = pendingOrderId,
                                        amount = summary.finalPayable
                                    )

                                    if (!paymentLaunched) {
                                        Button(
                                            onClick = {
                                                val startedNow = System.currentTimeMillis()
                                                upiStartedAtMs = startedNow
                                                upiNowMs = startedNow
                                                paymentLaunched = true
                                                if (!onLaunchUpiApp(upiUri)) {
                                                    onMessage("No UPI app found on this device — try Pay at Store or install a UPI app.")
                                                }
                                            },
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .height(50.dp),
                                            shape = RoundedCornerShape(12.dp),
                                            colors = ButtonDefaults.buttonColors(containerColor = FlipkartBlue)
                                        ) {
                                            Icon(Icons.Filled.Lock, contentDescription = null, modifier = Modifier.size(16.dp), tint = Color.White)
                                            Spacer(modifier = Modifier.width(8.dp))
                                            Text(
                                                text = "Pay Now • ${StoreEngine.formatPrice(summary.finalPayable)}",
                                                fontSize = 15.sp,
                                                fontWeight = FontWeight.ExtraBold,
                                                color = Color.White
                                            )
                                        }
                                        Text(
                                            text = "Redirects securely to GPay, PhonePe, Paytm or Any UPI app",
                                            fontSize = 11.sp,
                                            color = MKartMuted,
                                            textAlign = TextAlign.Center,
                                            modifier = Modifier.fillMaxWidth()
                                        )
                                    } else {
                                        val elapsedSec = if (upiStartedAtMs > 0L) {
                                            ((upiNowMs - upiStartedAtMs) / 1000L).toInt().coerceAtLeast(0)
                                        } else 0
                                        val totalRemain = (300 - elapsedSec).coerceAtLeast(0)
                                        val waitRemain = (50 - elapsedSec).coerceAtLeast(0)
                                        val isUnlocked = waitRemain == 0 && totalRemain > 0
                                        val isExpired = totalRemain == 0
                                        val mins = (totalRemain / 60).toString().padStart(2, '0')
                                        val secs = (totalRemain % 60).toString().padStart(2, '0')
                                        val clockText = "$mins:$secs"
                                        val ringFraction = (totalRemain / 300f).coerceIn(0f, 1f)
                                        val ringColor = when {
                                            isExpired -> Color(0xFFEF4444)
                                            isUnlocked -> MKartGreen
                                            else -> Color(0xFF38BDF8)
                                        }

                                        Box(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clip(RoundedCornerShape(16.dp))
                                                .background(
                                                    Brush.linearGradient(
                                                        colors = listOf(Color(0xFF0F172A), Color(0xFF172554))
                                                    )
                                                )
                                                .padding(16.dp)
                                        ) {
                                            Column(
                                                modifier = Modifier.fillMaxWidth(),
                                                horizontalAlignment = Alignment.CenterHorizontally,
                                                verticalArrangement = Arrangement.spacedBy(10.dp)
                                            ) {
                                                Surface(
                                                    shape = RoundedCornerShape(99.dp),
                                                    color = ringColor.copy(alpha = 0.18f),
                                                    border = BorderStroke(1.dp, ringColor.copy(alpha = 0.45f))
                                                ) {
                                                    Text(
                                                        text = when {
                                                            isExpired -> "SESSION EXPIRED"
                                                            isUnlocked -> "READY TO CONFIRM"
                                                            else -> "VERIFYING PAYMENT"
                                                        },
                                                        fontSize = 10.sp,
                                                        fontWeight = FontWeight.ExtraBold,
                                                        letterSpacing = 0.8.sp,
                                                        color = Color.White,
                                                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                                                    )
                                                }

                                                Box(
                                                    modifier = Modifier.size(108.dp),
                                                    contentAlignment = Alignment.Center
                                                ) {
                                                    Canvas(modifier = Modifier.fillMaxSize()) {
                                                        val strokeWidth = 8.dp.toPx()
                                                        drawArc(
                                                            color = Color.White.copy(alpha = 0.15f),
                                                            startAngle = 0f,
                                                            sweepAngle = 360f,
                                                            useCenter = false,
                                                            style = Stroke(width = strokeWidth)
                                                        )
                                                        drawArc(
                                                            color = ringColor,
                                                            startAngle = -90f,
                                                            sweepAngle = 360f * ringFraction,
                                                            useCenter = false,
                                                            style = Stroke(width = strokeWidth, cap = StrokeCap.Round)
                                                        )
                                                    }
                                                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                                        Text(
                                                            text = clockText,
                                                            fontSize = 20.sp,
                                                            fontWeight = FontWeight.Black,
                                                            color = Color.White
                                                        )
                                                        Text(
                                                            text = if (isExpired) "EXPIRED" else "REMAINING",
                                                            fontSize = 9.sp,
                                                            fontWeight = FontWeight.Bold,
                                                            color = Color(0xFF94A3B8)
                                                        )
                                                    }
                                                }

                                                when {
                                                    isExpired -> {
                                                        Text(
                                                            text = "Payment window timed out",
                                                            fontSize = 15.sp,
                                                            fontWeight = FontWeight.ExtraBold,
                                                            color = Color.White
                                                        )
                                                        Text(
                                                            text = "Your 5-minute payment timer expired. Tap below to try again.",
                                                            fontSize = 12.sp,
                                                            color = Color(0xFFCBD5E1),
                                                            textAlign = TextAlign.Center
                                                        )
                                                        Button(
                                                            onClick = {
                                                                val startedNow = System.currentTimeMillis()
                                                                upiStartedAtMs = startedNow
                                                                upiNowMs = startedNow
                                                                onLaunchUpiApp(upiUri)
                                                            },
                                                            modifier = Modifier.fillMaxWidth().height(48.dp),
                                                            shape = RoundedCornerShape(12.dp),
                                                            colors = ButtonDefaults.buttonColors(containerColor = FlipkartBlue)
                                                        ) {
                                                            Text(
                                                                text = "Retry Pay Now • ${StoreEngine.formatPrice(summary.finalPayable)}",
                                                                fontWeight = FontWeight.ExtraBold,
                                                                color = Color.White
                                                            )
                                                        }
                                                    }

                                                    waitRemain > 0 -> {
                                                        Text(
                                                            text = "Verifying your payment... Please wait",
                                                            fontSize = 15.sp,
                                                            fontWeight = FontWeight.ExtraBold,
                                                            color = Color.White,
                                                            textAlign = TextAlign.Center
                                                        )
                                                        Text(
                                                            text = "Complete ${StoreEngine.formatPrice(summary.finalPayable)} in your UPI app & return here. Confirmation unlocks automatically.",
                                                            fontSize = 12.sp,
                                                            color = Color(0xFFCBD5E1),
                                                            textAlign = TextAlign.Center
                                                        )
                                                        Button(
                                                            onClick = {},
                                                            enabled = false,
                                                            modifier = Modifier.fillMaxWidth().height(50.dp),
                                                            shape = RoundedCornerShape(12.dp),
                                                            colors = ButtonDefaults.buttonColors(
                                                                disabledContainerColor = Color.White.copy(alpha = 0.14f),
                                                                disabledContentColor = Color(0xFFE2E8F0)
                                                            )
                                                        ) {
                                                            Icon(Icons.Filled.HourglassTop, contentDescription = null, modifier = Modifier.size(16.dp))
                                                            Spacer(modifier = Modifier.width(6.dp))
                                                            Text(
                                                                text = "Verifying payment... Wait ${waitRemain}s",
                                                                fontSize = 13.sp,
                                                                fontWeight = FontWeight.ExtraBold
                                                            )
                                                        }
                                                    }

                                                    else -> {
                                                        Text(
                                                            text = "Completed payment in your UPI app?",
                                                            fontSize = 15.sp,
                                                            fontWeight = FontWeight.ExtraBold,
                                                            color = Color(0xFF86EFAC),
                                                            textAlign = TextAlign.Center
                                                        )
                                                        Text(
                                                            text = "Tap Payment Done below. We will verify your payment within 2 hours and process your order.",
                                                            fontSize = 12.sp,
                                                            color = Color(0xFFCBD5E1),
                                                            textAlign = TextAlign.Center
                                                        )
                                                        Button(
                                                            onClick = {
                                                                val formattedAddr = if (deliveryType == DeliveryType.STORE_PICKUP) {
                                                                    "Pickup at ${storeAddress.ifBlank { StoreConfig.STORE_ADDRESS }}"
                                                                } else {
                                                                    val lm = if (landmark.isNotBlank()) " ($landmark)" else ""
                                                                    "$addressLine$lm, $area, $city - $pincode"
                                                                }
                                                                val paymentStatus = if (deliveryType == DeliveryType.STORE_PICKUP) {
                                                                    "UPI Paid (Show Screenshot at Store)"
                                                                } else {
                                                                    "UPI Paid (Verification Within 2 Hrs)"
                                                                }
                                                                val timestamp = SimpleDateFormat("dd MMM yyyy, hh:mm a", Locale.getDefault())
                                                                    .format(Date())

                                                                val newOrder = StoreOrder(
                                                                    orderId = pendingOrderId,
                                                                    createdAtDisplay = timestamp,
                                                                    items = items.map {
                                                                        OrderItemSnapshot(
                                                                            productId = it.productId,
                                                                            title = it.title,
                                                                            image = it.image,
                                                                            unitPrice = it.sellingPrice,
                                                                            quantity = it.quantity
                                                                        )
                                                                    },
                                                                    totalAmount = summary.finalPayable,
                                                                    deliveryType = deliveryType,
                                                                    paymentMethod = PaymentMethod.UPI_DIRECT,
                                                                    paymentStatus = paymentStatus,
                                                                    utrRef = "",
                                                                    orderStatus = "Order Placed",
                                                                    customerName = fullName.trim(),
                                                                    customerPhone = phone.trim(),
                                                                    formattedAddress = formattedAddr,
                                                                    couponCode = summary.couponCode
                                                                )
                                                                onPlaceOrder(newOrder)
                                                                confirmedOrder = newOrder
                                                                step = 3
                                                            },
                                                            modifier = Modifier
                                                                .fillMaxWidth()
                                                                .height(50.dp),
                                                            shape = RoundedCornerShape(12.dp),
                                                            colors = ButtonDefaults.buttonColors(containerColor = MKartGreen)
                                                        ) {
                                                            Text(
                                                                text = "✓ Payment Done • ${StoreEngine.formatPrice(summary.finalPayable)}",
                                                                fontSize = 15.sp,
                                                                fontWeight = FontWeight.ExtraBold,
                                                                color = Color.White
                                                            )
                                                        }
                                                    }
                                                }

                                                Row(
                                                    modifier = Modifier.fillMaxWidth(),
                                                    horizontalArrangement = Arrangement.Center
                                                ) {
                                                    TextButton(
                                                        onClick = {
                                                            val startedNow = System.currentTimeMillis()
                                                            upiStartedAtMs = startedNow
                                                            upiNowMs = startedNow
                                                            if (!onLaunchUpiApp(upiUri)) {
                                                                onMessage("No UPI app detected on this phone.")
                                                            }
                                                        }
                                                    ) {
                                                        Text("Retry UPI App", fontSize = 11.sp, color = Color(0xFF93C5FD), fontWeight = FontWeight.Bold)
                                                    }
                                                    Spacer(modifier = Modifier.width(8.dp))
                                                    TextButton(
                                                        onClick = {
                                                            deliveryType = DeliveryType.STORE_PICKUP
                                                            paymentMethod = PaymentMethod.PAY_AT_STORE
                                                            paymentLaunched = false
                                                            upiStartedAtMs = 0L
                                                            onMessage("Switched to Pay at Gajuwaka Store (Pickup)")
                                                        }
                                                    ) {
                                                        Text("Pay at Store", fontSize = 11.sp, color = Color(0xFFCBD5E1), fontWeight = FontWeight.Bold)
                                                    }
                                                }
                                            }
                                        }
                                    }
                                } else {
                                    Button(
                                        onClick = {
                                            val formattedAddr = if (deliveryType == DeliveryType.STORE_PICKUP) {
                                                "Pickup at ${storeAddress.ifBlank { StoreConfig.STORE_ADDRESS }}"
                                            } else {
                                                val lm = if (landmark.isNotBlank()) " ($landmark)" else ""
                                                "$addressLine$lm, $area, $city - $pincode"
                                            }
                                            val paymentStatus = "Pay at Store (Reserved)"
                                            val timestamp = SimpleDateFormat("dd MMM yyyy, hh:mm a", Locale.getDefault())
                                                .format(Date())

                                            val newOrder = StoreOrder(
                                                orderId = pendingOrderId,
                                                createdAtDisplay = timestamp,
                                                items = items.map {
                                                    OrderItemSnapshot(
                                                        productId = it.productId,
                                                        title = it.title,
                                                        image = it.image,
                                                        unitPrice = it.sellingPrice,
                                                        quantity = it.quantity
                                                    )
                                                },
                                                totalAmount = summary.finalPayable,
                                                deliveryType = deliveryType,
                                                paymentMethod = PaymentMethod.PAY_AT_STORE,
                                                paymentStatus = paymentStatus,
                                                utrRef = "",
                                                orderStatus = "Order Placed",
                                                customerName = fullName.trim(),
                                                customerPhone = phone.trim(),
                                                formattedAddress = formattedAddr,
                                                couponCode = summary.couponCode
                                            )
                                            onPlaceOrder(newOrder)
                                            confirmedOrder = newOrder
                                            step = 3
                                        },
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(48.dp),
                                        shape = RoundedCornerShape(10.dp),
                                        colors = ButtonDefaults.buttonColors(containerColor = MKartGreen)
                                    ) {
                                        Text(
                                            text = "Reserve Order — Pay at Store (${StoreEngine.formatPrice(summary.finalPayable)})",
                                            fontWeight = FontWeight.ExtraBold
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                else -> {
                    val placed = confirmedOrder
                    if (placed != null) {
                        item {
                            Surface(
                                shape = RoundedCornerShape(16.dp),
                                color = Color.White,
                                border = BorderStroke(1.dp, MKartGreen.copy(alpha = 0.4f)),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(
                                    modifier = Modifier.padding(20.dp),
                                    horizontalAlignment = Alignment.CenterHorizontally
                                ) {
                                    Surface(
                                        shape = CircleShape,
                                        color = MKartGreenBg,
                                        modifier = Modifier.size(64.dp)
                                    ) {
                                        Box(contentAlignment = Alignment.Center) {
                                            Icon(
                                                imageVector = Icons.Filled.CheckCircle,
                                                contentDescription = null,
                                                tint = MKartGreen,
                                                modifier = Modifier.size(38.dp)
                                            )
                                        }
                                    }
                                    Spacer(modifier = Modifier.height(12.dp))
                                    Text(
                                        text = "Thank You for Your Purchase!",
                                        fontSize = 20.sp,
                                        fontWeight = FontWeight.ExtraBold,
                                        color = MKartDark
                                    )
                                    Text(
                                        text = "Your Order ID is ${placed.orderId}",
                                        fontSize = 14.sp,
                                        fontWeight = FontWeight.ExtraBold,
                                        color = FlipkartBlue,
                                        modifier = Modifier.padding(top = 4.dp)
                                    )
                                    Spacer(modifier = Modifier.height(12.dp))
                                    Surface(
                                        shape = RoundedCornerShape(12.dp),
                                        color = if (placed.deliveryType == DeliveryType.STORE_PICKUP) MKartGreenBg else BlueTintBg,
                                        border = BorderStroke(
                                            1.dp,
                                            if (placed.deliveryType == DeliveryType.STORE_PICKUP) {
                                                MKartGreen.copy(alpha = 0.35f)
                                            } else {
                                                FlipkartBlue.copy(alpha = 0.3f)
                                            }
                                        ),
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Column(
                                            modifier = Modifier.padding(12.dp),
                                            verticalArrangement = Arrangement.spacedBy(4.dp)
                                        ) {
                                            Text(
                                                text = if (placed.deliveryType == DeliveryType.STORE_PICKUP) {
                                                    if (placed.paymentMethod == PaymentMethod.UPI_DIRECT) {
                                                        "Store Pickup Instructions"
                                                    } else {
                                                        "Store Pickup Reserved"
                                                    }
                                                } else {
                                                    "Payment Confirmation Within 2 Hours"
                                                },
                                                fontSize = 13.sp,
                                                fontWeight = FontWeight.ExtraBold,
                                                color = if (placed.deliveryType == DeliveryType.STORE_PICKUP) MKartGreen else FlipkartBlue
                                            )
                                            Text(
                                                text = when {
                                                    placed.deliveryType == DeliveryType.STORE_PICKUP &&
                                                        placed.paymentMethod == PaymentMethod.UPI_DIRECT ->
                                                        "We are verifying your payment (takes up to 2 hours max). Once verified we will process your order, or show your UPI screenshot at our Old Gajuwaka store counter."
                                                    placed.deliveryType == DeliveryType.STORE_PICKUP ->
                                                        "Visit our Old Gajuwaka store counter, complete payment, and collect your order."
                                                    else ->
                                                        "We are verifying your payment. It takes up to 2 hours max — once verified, we will process and dispatch your order."
                                                },
                                                fontSize = 12.sp,
                                                color = MKartDark,
                                                lineHeight = 17.sp
                                            )
                                        }
                                    }
                                    Spacer(modifier = Modifier.height(12.dp))
                                    Surface(
                                        shape = RoundedCornerShape(10.dp),
                                        color = MKartBg,
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Column(
                                            modifier = Modifier.padding(12.dp),
                                            verticalArrangement = Arrangement.spacedBy(4.dp)
                                        ) {
                                            Text(
                                                text = "${placed.deliveryType.title} • ${placed.paymentStatus}",
                                                fontSize = 12.sp,
                                                fontWeight = FontWeight.Bold,
                                                color = MKartDark
                                            )
                                            Text(
                                                text = placed.formattedAddress,
                                                fontSize = 12.sp,
                                                color = MKartMuted
                                            )
                                            Text(
                                                text = "Payable: ${StoreEngine.formatPrice(placed.totalAmount)}",
                                                fontSize = 13.sp,
                                                fontWeight = FontWeight.ExtraBold,
                                                color = MKartGreen
                                            )
                                        }
                                    }

                                    Spacer(modifier = Modifier.height(16.dp))
                                    Button(
                                        onClick = { onSendWhatsApp(placed) },
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(46.dp),
                                        shape = RoundedCornerShape(10.dp),
                                        colors = ButtonDefaults.buttonColors(containerColor = MKartGreen)
                                    ) {
                                        Text("Send Order to WhatsApp", fontWeight = FontWeight.ExtraBold)
                                    }
                                    Spacer(modifier = Modifier.height(8.dp))
                                    OutlinedButton(
                                        onClick = onDoneToOrders,
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(44.dp),
                                        shape = RoundedCornerShape(10.dp)
                                    ) {
                                        Text("View in My Orders", fontWeight = FontWeight.Bold, color = MKartDark)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun CheckoutStepper(currentStep: Int) {
    val labels = listOf("Address", "Payment", "Confirmed")
    Surface(
        shape = RoundedCornerShape(12.dp),
        color = Color.White,
        border = BorderStroke(1.dp, MKartBorder),
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            labels.forEachIndexed { idx, label ->
                val stepNum = idx + 1
                val active = currentStep >= stepNum
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(
                        modifier = Modifier
                            .size(22.dp)
                            .clip(CircleShape)
                            .background(if (active) MKartRed else MKartBorder),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = "$stepNum",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = if (active) Color.White else MKartMuted
                        )
                    }
                    Spacer(modifier = Modifier.width(6.dp))
                    Text(
                        text = label,
                        fontSize = 12.sp,
                        fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
                        color = if (active) MKartDark else MKartMuted
                    )
                }
            }
        }
    }
}
