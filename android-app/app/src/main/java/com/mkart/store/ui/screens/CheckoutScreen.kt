package com.mkart.store.ui.screens

import androidx.compose.foundation.BorderStroke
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
import androidx.compose.material.icons.filled.LocationOn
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
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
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
    val summary = remember(items, appliedCouponCode, availableCoupons) {
        StoreEngine.calculateCartSummary(items, appliedCouponCode, availableCoupons)
    }
    var step by remember { mutableIntStateOf(1) }
    var deliveryType by remember { mutableStateOf(DeliveryType.HOME_DELIVERY) }
    var paymentMethod by remember {
        mutableStateOf(
            if (deliveryType == DeliveryType.STORE_PICKUP) PaymentMethod.PAY_AT_STORE
            else PaymentMethod.UPI_DIRECT
        )
    }

    val firstAddr = savedAddresses.firstOrNull()
    var fullName by remember { mutableStateOf(firstAddr?.fullName ?: "") }
    var phone by remember { mutableStateOf(firstAddr?.phone ?: "") }
    var addressLine by remember { mutableStateOf(firstAddr?.addressLine ?: "") }
    var landmark by remember { mutableStateOf(firstAddr?.landmark ?: "") }
    var area by remember { mutableStateOf(firstAddr?.area ?: "") }
    var city by remember { mutableStateOf(firstAddr?.city ?: "Visakhapatnam") }
    var pincode by remember { mutableStateOf(firstAddr?.pincode ?: StoreConfig.DEFAULT_PINCODE) }
    var saveThisAddress by remember { mutableStateOf(true) }
    var utrRef by remember { mutableStateOf("") }
    var upiPaymentCompleted by remember { mutableStateOf(false) }
    var confirmedOrder by remember { mutableStateOf<StoreOrder?>(null) }
    val pendingOrderId = remember { StoreEngine.generateOrderId() }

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
                                if (step == 2) step = 1 else onBack()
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
                                    Surface(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clip(RoundedCornerShape(10.dp))
                                            .clickable {
                                                deliveryType = option
                                                if (option == DeliveryType.STORE_PICKUP &&
                                                    paymentMethod == PaymentMethod.UPI_DIRECT
                                                ) {
                                                    paymentMethod = PaymentMethod.PAY_AT_STORE
                                                } else if (paymentMethod == PaymentMethod.CASH_ON_DELIVERY) {
                                                    paymentMethod = PaymentMethod.UPI_DIRECT
                                                }
                                            },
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
                                                onClick = { deliveryType = option },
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
                                    val isUnavailable = method == PaymentMethod.CASH_ON_DELIVERY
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
                                                    text = if (isUnavailable) "${method.title} (Unavailable)" else method.title,
                                                    fontSize = 13.sp,
                                                    fontWeight = FontWeight.Bold,
                                                    color = if (isUnavailable) MKartMuted else MKartDark
                                                )
                                                Text(
                                                    text = if (isUnavailable) "Cash on Delivery is unavailable right now — use UPI or Pay at Store" else method.subtitle,
                                                    fontSize = 11.sp,
                                                    color = MKartMuted
                                                )
                                            }
                                        }
                                    }
                                }

                                if (paymentMethod == PaymentMethod.UPI_DIRECT) {
                                    val clipboardManager = LocalClipboardManager.current
                                    if (merchantUpiId.isNotBlank()) {
                                        OutlinedButton(
                                            onClick = {
                                                upiPaymentCompleted = true
                                                val uri = StoreEngine.buildUpiPayUri(
                                                    upiId = merchantUpiId,
                                                    merchantCode = merchantCode,
                                                    orderId = pendingOrderId,
                                                    amount = summary.finalPayable
                                                )
                                                if (!onLaunchUpiApp(uri)) {
                                                    onMessage("No UPI app detected. Pay to $merchantUpiId or switch to Pay at Store.")
                                                }
                                            },
                                            modifier = Modifier.fillMaxWidth(),
                                            shape = RoundedCornerShape(10.dp),
                                            border = BorderStroke(1.dp, FlipkartBlue)
                                        ) {
                                            Text(
                                                text = "Pay ₹${summary.finalPayable.roundToInt()} via GPay / PhonePe / Paytm",
                                                color = FlipkartBlue,
                                                fontWeight = FontWeight.Bold
                                            )
                                        }
                                        OutlinedButton(
                                            onClick = {
                                                clipboardManager.setText(AnnotatedString(merchantUpiId))
                                                upiPaymentCompleted = true
                                                onMessage("Copied UPI ID: $merchantUpiId")
                                            },
                                            modifier = Modifier.fillMaxWidth(),
                                            shape = RoundedCornerShape(10.dp)
                                        ) {
                                            Text(
                                                text = "Copy SmartHub Vyapar UPI ID ($merchantUpiId)",
                                                fontSize = 12.sp,
                                                color = MKartDark,
                                                fontWeight = FontWeight.SemiBold,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                        }
                                    } else {
                                        Surface(
                                            shape = RoundedCornerShape(8.dp),
                                            color = BlueTintBg,
                                            modifier = Modifier.fillMaxWidth()
                                        ) {
                                            Text(
                                                text = "Instant UPI QR / payment link will be sent to your WhatsApp right after order confirmation.",
                                                fontSize = 12.sp,
                                                color = MKartDark,
                                                modifier = Modifier.padding(10.dp)
                                            )
                                        }
                                    }

                                    if (!upiPaymentCompleted && utrRef.isBlank()) {
                                        Button(
                                            onClick = { upiPaymentCompleted = true },
                                            modifier = Modifier.fillMaxWidth(),
                                            shape = RoundedCornerShape(10.dp),
                                            colors = ButtonDefaults.buttonColors(containerColor = MKartGreen)
                                        ) {
                                            Text(
                                                text = "I Have Completed Payment → Enter UTR",
                                                fontSize = 12.sp,
                                                fontWeight = FontWeight.Bold
                                            )
                                        }
                                    } else {
                                        Text(
                                            text = "Payment Completed? Enter 12-Digit UTR Number",
                                            fontSize = 12.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = MKartGreen
                                        )
                                        OutlinedTextField(
                                            value = utrRef,
                                            onValueChange = { utrRef = it },
                                            label = { Text("12-digit UPI Transaction Ref / UTR") },
                                            singleLine = true,
                                            modifier = Modifier.fillMaxWidth()
                                        )
                                    }

                                    OutlinedButton(
                                        onClick = {
                                            deliveryType = DeliveryType.STORE_PICKUP
                                            paymentMethod = PaymentMethod.PAY_AT_STORE
                                            upiPaymentCompleted = false
                                            utrRef = ""
                                            onMessage("Switched to Pay at Gajuwaka Store (COD unavailable)")
                                        },
                                        modifier = Modifier.fillMaxWidth(),
                                        shape = RoundedCornerShape(10.dp)
                                    ) {
                                        Text(
                                            text = "Payment failed? Switch to Pay at Store (Pickup)",
                                            fontSize = 12.sp,
                                            color = MKartDark,
                                            fontWeight = FontWeight.SemiBold
                                        )
                                    }
                                }

                                Button(
                                    onClick = {
                                        val formattedAddr = if (deliveryType == DeliveryType.STORE_PICKUP) {
                                            "Pickup at ${storeAddress.ifBlank { StoreConfig.STORE_ADDRESS }}"
                                        } else {
                                            val lm = if (landmark.isNotBlank()) " ($landmark)" else ""
                                            "$addressLine$lm, $area, $city - $pincode"
                                        }
                                        val paymentStatus = when (paymentMethod) {
                                            PaymentMethod.CASH_ON_DELIVERY -> "Cash on Delivery"
                                            PaymentMethod.PAY_AT_STORE -> "Pay at Store (Reserved)"
                                            PaymentMethod.UPI_DIRECT -> {
                                                if (utrRef.isNotBlank()) "Paid via UPI (Pending Verification)"
                                                else "UPI Selected (Verify on WhatsApp)"
                                            }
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
                                            paymentMethod = paymentMethod,
                                            paymentStatus = paymentStatus,
                                            utrRef = utrRef.trim(),
                                            orderStatus = "Order Placed",
                                            customerName = fullName.trim(),
                                            customerPhone = phone.trim(),
                                            formattedAddress = formattedAddr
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
                                        text = "Confirm Order (${StoreEngine.formatPrice(summary.finalPayable)})",
                                        fontWeight = FontWeight.ExtraBold
                                    )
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
                                        text = "Order Placed Successfully!",
                                        fontSize = 20.sp,
                                        fontWeight = FontWeight.ExtraBold,
                                        color = MKartDark
                                    )
                                    Text(
                                        text = "Order ID: ${placed.orderId}",
                                        fontSize = 13.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = FlipkartBlue,
                                        modifier = Modifier.padding(top = 4.dp)
                                    )
                                    Spacer(modifier = Modifier.height(14.dp))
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
                                            if (placed.utrRef.isNotBlank()) {
                                                Text(
                                                    text = "UTR / Ref: ${placed.utrRef}",
                                                    fontSize = 12.sp,
                                                    fontWeight = FontWeight.ExtraBold,
                                                    color = MKartGreen
                                                )
                                            }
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
