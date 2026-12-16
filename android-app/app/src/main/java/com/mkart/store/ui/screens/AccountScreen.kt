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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Call
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.ErrorOutline
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.NotificationsActive
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Storefront
import androidx.compose.material.icons.filled.SupportAgent
import androidx.compose.material.icons.outlined.DeleteSweep
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.History
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material.icons.outlined.LocalShipping
import androidx.compose.material.icons.outlined.PrivacyTip
import androidx.compose.material.icons.outlined.SystemUpdate
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.mkart.store.BuildConfig
import com.mkart.store.shared.RemoteAppConfig
import com.mkart.store.shared.SavedAddress
import com.mkart.store.shared.StoreConfig
import com.mkart.store.shared.StoreEngine
import com.mkart.store.shared.StoreOrder
import com.mkart.store.shared.StoreProduct
import com.mkart.store.ui.components.HorizontalProductRailCard
import com.mkart.store.ui.components.StoreProductGridCard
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
import com.mkart.store.ui.theme.MKartRedDark

@Composable
fun AccountScreen(
    orders: List<StoreOrder>,
    cloudOrders: List<StoreOrder>,
    isLoadingCloudOrders: Boolean,
    cloudOrdersError: String?,
    wishlistProducts: List<StoreProduct>,
    recentlyViewedProducts: List<StoreProduct>,
    savedAddresses: List<SavedAddress>,
    cartQuantities: Map<String, Int>,
    onLookupOrdersByPhone: (String) -> Unit,
    onOpenProduct: (StoreProduct) -> Unit,
    onToggleWishlist: (StoreProduct) -> Unit,
    onAddToCart: (StoreProduct) -> Unit,
    onDecrementCart: (StoreProduct) -> Unit,
    onSaveAddress: (SavedAddress) -> Unit,
    onDeleteAddress: (String) -> Unit,
    onSendOrderWhatsApp: (StoreOrder) -> Unit,
    onCallStore: () -> Unit,
    onWhatsAppSupport: () -> Unit,
    onOpenMaps: () -> Unit,
    onOpenUrl: (String) -> Unit,
    onClearUserData: () -> Unit,
    isCheckingUpdate: Boolean = false,
    onCheckForUpdate: () -> Unit = {},
    onDownloadUpdate: () -> Unit = {},
    systemNotificationsEnabled: Boolean = true,
    hasNotificationPermission: Boolean = true,
    onToggleSystemNotifications: (Boolean) -> Unit = {},
    onOpenNotificationSettings: () -> Unit = {},
    onSendTestNotification: () -> Unit = {},
    appConfig: RemoteAppConfig = RemoteAppConfig(),
    modifier: Modifier = Modifier
) {
    var selectedSubTab by remember { mutableIntStateOf(0) }
    var phoneLookupInput by remember {
        mutableStateOf(savedAddresses.firstOrNull()?.phone ?: "")
    }
    var showAddressDialog by remember { mutableStateOf(false) }
    var editingAddress by remember { mutableStateOf<SavedAddress?>(null) }
    var pendingDeleteAddress by remember { mutableStateOf<SavedAddress?>(null) }
    var activePolicyDialog by remember { mutableStateOf<LegalDialogContent?>(null) }
    var showClearDataDialog by remember { mutableStateOf(false) }
    var showUpdateDialog by remember { mutableStateOf(false) }

    val currentVersionCode = BuildConfig.VERSION_CODE
    val currentVersionName = BuildConfig.VERSION_NAME
    val hasNewUpdate = StoreEngine.isUpdateAvailable(
        currentVersionCode = currentVersionCode,
        latestVersionCode = appConfig.latestVersionCode
    )

    val mergedOrders = remember(orders, cloudOrders) {
        val seen = LinkedHashMap<String, StoreOrder>()
        // Cloud orders take precedence so Admin updates override stale local statuses
        cloudOrders.forEach { seen[it.orderId] = it }
        orders.forEach { if (!seen.containsKey(it.orderId)) seen[it.orderId] = it }
        seen.values.toList()
    }
    val wishlistRows = remember(wishlistProducts) { wishlistProducts.chunked(2) }

    LazyColumn(
        modifier = modifier
            .fillMaxSize()
            .background(MKartBg),
        contentPadding = PaddingValues(12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // 1. Profile & Store Loyalty Banner
        item {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(16.dp))
                    .background(
                        Brush.horizontalGradient(listOf(MKartDark, Color(0xFF1E293B)))
                    )
                    .padding(16.dp)
            ) {
                Column {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Surface(
                            shape = CircleShape,
                            color = MKartRed,
                            modifier = Modifier.size(44.dp)
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Icon(
                                    imageVector = Icons.Filled.Storefront,
                                    contentDescription = null,
                                    tint = Color.White
                                )
                            }
                        }
                        Spacer(modifier = Modifier.width(12.dp))
                        Column {
                            Text(
                                text = StoreConfig.STORE_NAME,
                                color = Color.White,
                                fontSize = 15.sp,
                                fontWeight = FontWeight.ExtraBold
                            )
                            Text(
                                text = StoreConfig.STORE_TIMINGS,
                                color = Color.White.copy(alpha = 0.8f),
                                fontSize = 11.sp
                            )
                        }
                    }

                    Spacer(modifier = Modifier.height(14.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        StatBadge("Orders", "${mergedOrders.size}", Modifier.weight(1f)) { selectedSubTab = 0 }
                        StatBadge("Wishlist", "${wishlistProducts.size}", Modifier.weight(1f)) { selectedSubTab = 1 }
                        StatBadge("Addresses", "${savedAddresses.size}", Modifier.weight(1f)) { selectedSubTab = 2 }
                    }
                }
            }
        }

        // 2. Sub-tab Switcher
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                AccountSubTab(
                    label = "Orders (${mergedOrders.size})",
                    selected = selectedSubTab == 0,
                    onClick = { selectedSubTab = 0 },
                    modifier = Modifier.weight(1f)
                )
                AccountSubTab(
                    label = "Wishlist (${wishlistProducts.size})",
                    selected = selectedSubTab == 1,
                    onClick = { selectedSubTab = 1 },
                    modifier = Modifier.weight(1f)
                )
                AccountSubTab(
                    label = "Addresses (${savedAddresses.size})",
                    selected = selectedSubTab == 2,
                    onClick = { selectedSubTab = 2 },
                    modifier = Modifier.weight(1f)
                )
            }
        }

        // 3. Sub-tab Content
        when (selectedSubTab) {
            0 -> {
                // Track Cloud Orders by Phone (wires fetchOrdersByPhone!)
                item {
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = Color.White,
                        border = BorderStroke(1.dp, MKartBorder),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(
                            modifier = Modifier.padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Text(
                                text = "Sync Cloud Orders by Phone",
                                fontSize = 13.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = MKartDark
                            )
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                OutlinedTextField(
                                    value = phoneLookupInput,
                                    onValueChange = {
                                        if (it.length <= 10 && it.all(Char::isDigit)) phoneLookupInput = it
                                    },
                                    placeholder = { Text("10-digit mobile number") },
                                    singleLine = true,
                                    modifier = Modifier.weight(1f)
                                )
                                Button(
                                    onClick = { onLookupOrdersByPhone(phoneLookupInput) },
                                    enabled = !isLoadingCloudOrders,
                                    colors = ButtonDefaults.buttonColors(containerColor = FlipkartBlue),
                                    modifier = Modifier.height(52.dp),
                                    shape = RoundedCornerShape(10.dp)
                                ) {
                                    if (isLoadingCloudOrders) {
                                        CircularProgressIndicator(
                                            color = Color.White,
                                            strokeWidth = 2.dp,
                                            modifier = Modifier.size(18.dp)
                                        )
                                    } else {
                                        Icon(Icons.Filled.Search, contentDescription = null, modifier = Modifier.size(16.dp))
                                        Spacer(modifier = Modifier.width(4.dp))
                                        Text("Find", fontWeight = FontWeight.Bold)
                                    }
                                }
                            }
                            if (cloudOrdersError != null) {
                                Text(
                                    text = cloudOrdersError,
                                    fontSize = 11.sp,
                                    color = MKartRed
                                )
                            }
                        }
                    }
                }

                if (mergedOrders.isEmpty()) {
                    item {
                        EmptySectionNote(
                            title = "No Orders Yet",
                            subtitle = "Place an order from your bag or look up past orders using your mobile number above."
                        )
                    }
                } else {
                    items(mergedOrders, key = { it.orderId }) { order ->
                        val statusLower = order.orderStatus.lowercase()
                        val payLower = order.paymentStatus.lowercase()
                        val isCancelled = statusLower.contains("cancel") || statusLower.contains("declined")
                        val isNotReceived = statusLower.contains("not received") || payLower.contains("not received")
                        val isDeclined = statusLower.contains("declined") || payLower.contains("declined") || payLower.contains("failed")
                        val isPayIssue = isNotReceived || isDeclined
                        val isDelivered = statusLower == "delivered"
                        val pillBg = when {
                            isDelivered -> MKartGreenBg
                            isCancelled || isPayIssue -> MKartRedBg
                            else -> BlueTintBg
                        }
                        val pillText = when {
                            isDelivered -> MKartGreen
                            isCancelled || isPayIssue -> MKartRedDark
                            else -> FlipkartBlue
                        }
                        val alertTitle = when {
                            isNotReceived -> "Order Cancelled: Payment Not Received"
                            isDeclined -> "Order Cancelled: Payment Declined"
                            isCancelled -> "Order Cancelled"
                            else -> ""
                        }
                        val alertSub = when {
                            isNotReceived -> "Payment was not received or verified for this order. If money was debited, tap WhatsApp Support with your UPI screenshot."
                            isDeclined -> "Your payment was declined or failed verification. Place a new order or tap WhatsApp Support if debited."
                            isCancelled -> "${order.paymentStatus}. Tap WhatsApp Support if you need help."
                            else -> ""
                        }

                        Surface(
                            shape = RoundedCornerShape(14.dp),
                            color = if (isCancelled || isPayIssue) Color(0xFFFFFAFA) else Color.White,
                            border = BorderStroke(1.dp, if (isCancelled || isPayIssue) Color(0xFFFECACA) else MKartBorder),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier.padding(14.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = "Order ${order.orderId}",
                                        fontSize = 14.sp,
                                        fontWeight = FontWeight.ExtraBold,
                                        color = MKartDark
                                    )
                                    Surface(
                                        shape = RoundedCornerShape(6.dp),
                                        color = pillBg
                                    ) {
                                        Text(
                                            text = order.orderStatus,
                                            color = pillText,
                                            fontSize = 10.sp,
                                            fontWeight = FontWeight.Bold,
                                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                                        )
                                    }
                                }
                                Text(
                                    text = "${order.createdAtDisplay} • ${order.deliveryType.title}",
                                    fontSize = 11.sp,
                                    color = MKartMuted
                                )
                                if (alertTitle.isNotEmpty()) {
                                    Surface(
                                        shape = RoundedCornerShape(10.dp),
                                        color = Color(0xFFFEF2F2),
                                        border = BorderStroke(1.dp, Color(0xFFFECACA)),
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(10.dp),
                                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                                            verticalAlignment = Alignment.Top
                                        ) {
                                            Icon(
                                                imageVector = Icons.Filled.ErrorOutline,
                                                contentDescription = null,
                                                tint = MKartRedDark,
                                                modifier = Modifier.size(18.dp)
                                            )
                                            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                                Text(
                                                    text = alertTitle,
                                                    fontSize = 12.sp,
                                                    fontWeight = FontWeight.ExtraBold,
                                                    color = Color(0xFF991B1B)
                                                )
                                                Text(
                                                    text = alertSub,
                                                    fontSize = 11.sp,
                                                    color = Color(0xFF7F1D1D),
                                                    lineHeight = 15.sp
                                                )
                                            }
                                        }
                                    }
                                }
                                HorizontalDivider(color = MKartBorder)
                                order.items.forEach { item ->
                                    Text(
                                        text = "• ${item.title} x${item.quantity} (${StoreEngine.formatPrice(item.unitPrice * item.quantity)})",
                                        fontSize = 12.sp,
                                        color = MKartDark,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column {
                                        Text(
                                            text = "Total: ${StoreEngine.formatPrice(order.totalAmount)}",
                                            fontSize = 14.sp,
                                            fontWeight = FontWeight.ExtraBold,
                                            color = MKartDark
                                        )
                                        if (order.paymentStatus.isNotBlank()) {
                                            Text(
                                                text = order.paymentStatus,
                                                fontSize = 11.sp,
                                                fontWeight = if (isPayIssue) FontWeight.Bold else FontWeight.Normal,
                                                color = if (isPayIssue) MKartRedDark else MKartMuted
                                            )
                                        }
                                    }
                                    OutlinedButton(
                                        onClick = { onSendOrderWhatsApp(order) },
                                        shape = RoundedCornerShape(8.dp),
                                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 0.dp),
                                        modifier = Modifier.height(34.dp)
                                    ) {
                                        Text("WhatsApp Update", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                    }
                                }
                            }
                        }
                    }
                }
            }

            1 -> {
                if (wishlistProducts.isEmpty()) {
                    item {
                        EmptySectionNote(
                            title = "Your Wishlist is Empty",
                            subtitle = "Tap the heart icon on any accessory to save it here for quick buying."
                        )
                    }
                } else {
                    items(wishlistRows, key = { row -> row.joinToString("_") { "w_${it.id}" } }) { rowProducts ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            rowProducts.forEach { product ->
                                StoreProductGridCard(
                                    product = product,
                                    isWishlisted = true,
                                    inCartQty = cartQuantities[product.id] ?: 0,
                                    onOpenDetail = { onOpenProduct(product) },
                                    onToggleWishlist = { onToggleWishlist(product) },
                                    onAddToCart = { onAddToCart(product) },
                                    onDecrementCart = { onDecrementCart(product) },
                                    modifier = Modifier.weight(1f)
                                )
                            }
                            if (rowProducts.size == 1) {
                                Spacer(modifier = Modifier.weight(1f))
                            }
                        }
                    }
                }
            }

            else -> {
                item {
                    OutlinedButton(
                        onClick = {
                            editingAddress = null
                            showAddressDialog = true
                        },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(46.dp),
                        shape = RoundedCornerShape(12.dp),
                        border = BorderStroke(1.dp, FlipkartBlue)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Add,
                            contentDescription = null,
                            tint = FlipkartBlue,
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(
                            text = "Add New Address",
                            color = FlipkartBlue,
                            fontWeight = FontWeight.ExtraBold,
                            fontSize = 13.sp
                        )
                    }
                }

                if (savedAddresses.isEmpty()) {
                    item {
                        EmptySectionNote(
                            title = "No Saved Addresses",
                            subtitle = "Tap \"Add New Address\" above or save an address during checkout for one-tap reuse."
                        )
                    }
                } else {
                    items(savedAddresses, key = { it.id }) { addr ->
                        Surface(
                            shape = RoundedCornerShape(14.dp),
                            color = Color.White,
                            border = BorderStroke(1.dp, MKartBorder),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier.padding(14.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                                        modifier = Modifier.weight(1f)
                                    ) {
                                        Text(
                                            text = addr.fullName,
                                            fontSize = 14.sp,
                                            fontWeight = FontWeight.ExtraBold,
                                            color = MKartDark,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                        Surface(
                                            shape = RoundedCornerShape(6.dp),
                                            color = BlueTintBg
                                        ) {
                                            Text(
                                                text = addr.label.uppercase(),
                                                fontSize = 10.sp,
                                                fontWeight = FontWeight.Bold,
                                                color = FlipkartBlue,
                                                modifier = Modifier.padding(horizontal = 7.dp, vertical = 2.dp)
                                            )
                                        }
                                    }

                                    Row(horizontalArrangement = Arrangement.spacedBy(2.dp)) {
                                        IconButton(
                                            onClick = {
                                                editingAddress = addr
                                                showAddressDialog = true
                                            },
                                            modifier = Modifier.size(34.dp)
                                        ) {
                                            Icon(
                                                imageVector = Icons.Filled.Edit,
                                                contentDescription = "Edit address",
                                                tint = FlipkartBlue,
                                                modifier = Modifier.size(18.dp)
                                            )
                                        }
                                        IconButton(
                                            onClick = { pendingDeleteAddress = addr },
                                            modifier = Modifier.size(34.dp)
                                        ) {
                                            Icon(
                                                imageVector = Icons.Filled.DeleteOutline,
                                                contentDescription = "Delete address",
                                                tint = MKartRed,
                                                modifier = Modifier.size(19.dp)
                                            )
                                        }
                                    }
                                }

                                val landmarkText = if (addr.landmark.isNotBlank()) " (Near ${addr.landmark})" else ""
                                Text(
                                    text = "${addr.addressLine}$landmarkText, ${addr.area}, ${addr.city} - ${addr.pincode}",
                                    fontSize = 12.sp,
                                    color = MKartMuted
                                )
                                Text(
                                    text = "Mobile: ${addr.phone}",
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = MKartDark
                                )
                            }
                        }
                    }
                }
            }
        }

        // 4. Recently Viewed Products Rail
        if (recentlyViewedProducts.isNotEmpty()) {
            item {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 2.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.History,
                            contentDescription = null,
                            tint = MKartMuted,
                            modifier = Modifier.size(17.dp)
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(
                            text = "Recently Viewed",
                            fontSize = 15.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = MKartDark
                        )
                    }

                    LazyRow(
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        items(recentlyViewedProducts, key = { "account_recent_${it.id}" }) { product ->
                            HorizontalProductRailCard(
                                product = product,
                                inCartQty = cartQuantities[product.id] ?: 0,
                                onOpenDetail = { onOpenProduct(product) },
                                onAddToCart = { onAddToCart(product) }
                            )
                        }
                    }
                }
            }
        }

        // 5. Store Help & Gajuwaka Branch Actions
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
                        text = "MKart Gajuwaka Store & Support",
                        fontSize = 14.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = MKartDark
                    )
                    Text(
                        text = appConfig.storeAddress.ifBlank { StoreConfig.STORE_ADDRESS },
                        fontSize = 12.sp,
                        color = MKartMuted
                    )
                    Text(
                        text = "Timings: ${appConfig.storeTimings.ifBlank { StoreConfig.STORE_TIMINGS }}",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = MKartDark
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(
                            onClick = onCallStore,
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(10.dp)
                        ) {
                            Icon(Icons.Filled.Call, contentDescription = null, modifier = Modifier.size(15.dp))
                            Spacer(modifier = Modifier.width(4.dp))
                            Text("Call", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        }
                        Button(
                            onClick = onWhatsAppSupport,
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(10.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = MKartGreen)
                        ) {
                            Icon(Icons.Filled.SupportAgent, contentDescription = null, modifier = Modifier.size(15.dp))
                            Spacer(modifier = Modifier.width(4.dp))
                            Text("WhatsApp", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        }
                        OutlinedButton(
                            onClick = onOpenMaps,
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(10.dp)
                        ) {
                            Icon(Icons.Filled.LocationOn, contentDescription = null, modifier = Modifier.size(15.dp))
                            Spacer(modifier = Modifier.width(4.dp))
                            Text("Maps", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }

        // 6. About, Legal & Data Privacy (Play Store & App Store Compliance)
        item {
            Surface(
                shape = RoundedCornerShape(14.dp),
                color = Color.White,
                border = BorderStroke(1.dp, MKartBorder),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(vertical = 6.dp)) {
                    Text(
                        text = "About, Legal & Data Privacy",
                        fontSize = 14.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = MKartDark,
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp)
                    )
                    HorizontalDivider(color = MKartBorder)

                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 14.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.NotificationsActive,
                            contentDescription = null,
                            tint = if (hasNotificationPermission && systemNotificationsEnabled) MKartGreen else MKartRed,
                            modifier = Modifier.size(20.dp)
                        )
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "System Background Notifications",
                                fontSize = 13.sp,
                                fontWeight = FontWeight.Bold,
                                color = MKartDark
                            )
                            Text(
                                text = when {
                                    !hasNotificationPermission -> "OS permission blocked • Tap Switch or Test to allow alerts"
                                    systemNotificationsEnabled -> "Order Confirmed, Ready for Pickup & New Offer Alerts Active"
                                    else -> "Paused • Turn on for background status bar alerts"
                                },
                                fontSize = 11.sp,
                                color = if (!hasNotificationPermission) MKartRed else MKartMuted
                            )
                            Spacer(modifier = Modifier.height(6.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedButton(
                                    onClick = onSendTestNotification,
                                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                                    shape = RoundedCornerShape(8.dp),
                                    modifier = Modifier.height(30.dp)
                                ) {
                                    Text("Test Alert", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = FlipkartBlue)
                                }
                                if (!hasNotificationPermission) {
                                    OutlinedButton(
                                        onClick = onOpenNotificationSettings,
                                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                                        shape = RoundedCornerShape(8.dp),
                                        modifier = Modifier.height(30.dp)
                                    ) {
                                        Text("OS Settings", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = MKartDark)
                                    }
                                }
                            }
                        }
                        Switch(
                            checked = hasNotificationPermission && systemNotificationsEnabled,
                            onCheckedChange = onToggleSystemNotifications,
                            colors = SwitchDefaults.colors(
                                checkedThumbColor = Color.White,
                                checkedTrackColor = MKartGreen
                            )
                        )
                    }
                    HorizontalDivider(color = MKartBorder, modifier = Modifier.padding(horizontal = 14.dp))

                    LegalMenuRow(
                        icon = Icons.Outlined.SystemUpdate,
                        title = "Update App to Latest Version",
                        subtitle = if (hasNewUpdate) {
                            "New v${appConfig.latestVersionName} available • Tap to update"
                        } else {
                            "Installed: v$currentVersionName • Check for latest APK"
                        },
                        tintColor = if (hasNewUpdate) FlipkartBlue else MKartDark,
                        onClick = {
                            showUpdateDialog = true
                            onCheckForUpdate()
                        }
                    )
                    HorizontalDivider(color = MKartBorder, modifier = Modifier.padding(horizontal = 14.dp))

                    LegalMenuRow(
                        icon = Icons.Outlined.Info,
                        title = "About MKart Store",
                        subtitle = "App v$currentVersionName • Store & contact details",
                        onClick = {
                            activePolicyDialog = LegalDialogContent(
                                title = "About MKart Store",
                                body = StoreConfig.ABOUT_APP_TEXT,
                                webUrl = StoreConfig.SITE_URL,
                                webLabel = "Visit Website"
                            )
                        }
                    )
                    HorizontalDivider(color = MKartBorder, modifier = Modifier.padding(horizontal = 14.dp))

                    LegalMenuRow(
                        icon = Icons.Outlined.PrivacyTip,
                        title = "Privacy Policy",
                        subtitle = "How order & device data is handled",
                        onClick = {
                            activePolicyDialog = LegalDialogContent(
                                title = "Privacy Policy",
                                body = StoreConfig.PRIVACY_POLICY_TEXT,
                                webUrl = StoreConfig.PRIVACY_POLICY_URL,
                                webLabel = "Open Full Web Policy"
                            )
                        }
                    )
                    HorizontalDivider(color = MKartBorder, modifier = Modifier.padding(horizontal = 14.dp))

                    LegalMenuRow(
                        icon = Icons.Outlined.Description,
                        title = "Terms & Conditions",
                        subtitle = "Pricing, pickup, payments & terms of use",
                        onClick = {
                            activePolicyDialog = LegalDialogContent(
                                title = "Terms & Conditions",
                                body = StoreConfig.TERMS_AND_CONDITIONS_TEXT,
                                webUrl = StoreConfig.TERMS_URL,
                                webLabel = "Open Full Web Terms"
                            )
                        }
                    )
                    HorizontalDivider(color = MKartBorder, modifier = Modifier.padding(horizontal = 14.dp))

                    LegalMenuRow(
                        icon = Icons.Outlined.LocalShipping,
                        title = "Shipping, Return & Refund Policy",
                        subtitle = "Delivery, store pickup, warranty & refund rules",
                        onClick = {
                            activePolicyDialog = LegalDialogContent(
                                title = "Shipping, Return & Refund Policy",
                                body = StoreConfig.SHIPPING_RETURN_REFUND_TEXT,
                                webUrl = StoreConfig.REFUND_POLICY_URL,
                                webLabel = "View Policy Online"
                            )
                        }
                    )
                    HorizontalDivider(color = MKartBorder, modifier = Modifier.padding(horizontal = 14.dp))

                    LegalMenuRow(
                        icon = Icons.Outlined.DeleteSweep,
                        title = "Clear App Data & Delete Info",
                        subtitle = "Erase saved addresses, bag, wishlist & request server deletion",
                        tintColor = MKartRed,
                        onClick = { showClearDataDialog = true }
                    )
                }
            }
        }
    }

    if (showAddressDialog) {
        AddressEditorDialog(
            initialAddress = editingAddress,
            onDismiss = {
                showAddressDialog = false
                editingAddress = null
            },
            onSave = { saved ->
                onSaveAddress(saved)
                showAddressDialog = false
                editingAddress = null
            }
        )
    }

    pendingDeleteAddress?.let { addrToDelete ->
        AlertDialog(
            onDismissRequest = { pendingDeleteAddress = null },
            title = { Text("Delete Address?", fontWeight = FontWeight.Bold) },
            text = {
                Text(
                    text = "Remove ${addrToDelete.fullName} (${addrToDelete.label}) from your saved addresses?",
                    fontSize = 13.sp,
                    color = MKartMuted
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        onDeleteAddress(addrToDelete.id)
                        pendingDeleteAddress = null
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = MKartRed)
                ) {
                    Text("Delete", fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                TextButton(onClick = { pendingDeleteAddress = null }) {
                    Text("Cancel")
                }
            }
        )
    }

    activePolicyDialog?.let { policy ->
        AlertDialog(
            onDismissRequest = { activePolicyDialog = null },
            title = {
                Text(
                    text = policy.title,
                    fontWeight = FontWeight.ExtraBold,
                    color = MKartDark
                )
            },
            text = {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .verticalScroll(rememberScrollState())
                ) {
                    Text(
                        text = policy.body,
                        fontSize = 13.sp,
                        lineHeight = 19.sp,
                        color = MKartDark
                    )
                }
            },
            confirmButton = {
                TextButton(onClick = { activePolicyDialog = null }) {
                    Text("Close", fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                policy.webUrl?.let { url ->
                    TextButton(onClick = {
                        activePolicyDialog = null
                        onOpenUrl(url)
                    }) {
                        Text(policy.webLabel ?: "Open Online", fontWeight = FontWeight.Bold, color = FlipkartBlue)
                    }
                }
            }
        )
    }

    if (showClearDataDialog) {
        AlertDialog(
            onDismissRequest = { showClearDataDialog = false },
            title = {
                Text(
                    text = "Clear App Data & Delete Info",
                    fontWeight = FontWeight.ExtraBold,
                    color = MKartDark
                )
            },
            text = {
                Text(
                    text = "Clear all locally saved addresses, shopping bag, wishlist, search history, and order history from this device.\n\nIf you also want past order records removed from our cloud database, tap \"Request Cloud Deletion\".",
                    fontSize = 13.sp,
                    lineHeight = 18.sp,
                    color = MKartMuted
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        onClearUserData()
                        showClearDataDialog = false
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = MKartRed)
                ) {
                    Text("Clear Device Data", fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                Row {
                    TextButton(onClick = {
                        showClearDataDialog = false
                        onOpenUrl(StoreConfig.DATA_DELETION_URL)
                    }) {
                        Text("Request Cloud Deletion", fontSize = 12.sp, color = FlipkartBlue)
                    }
                    TextButton(onClick = { showClearDataDialog = false }) {
                        Text("Cancel", fontSize = 12.sp)
                    }
                }
            }
        )
    }

    if (showUpdateDialog) {
        val updateUrl = appConfig.androidUpdateUrl.ifBlank { StoreConfig.ANDROID_UPDATE_URL }
        AlertDialog(
            onDismissRequest = { showUpdateDialog = false },
            title = {
                Text(
                    text = if (hasNewUpdate) "New Update Available!" else "Update App to Latest Version",
                    fontWeight = FontWeight.ExtraBold,
                    color = MKartDark
                )
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Surface(
                        shape = RoundedCornerShape(10.dp),
                        color = if (hasNewUpdate) BlueTintBg else MKartBg,
                        border = BorderStroke(1.dp, if (hasNewUpdate) FlipkartBlue else MKartBorder),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(
                            modifier = Modifier.padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Text(
                                text = "Installed Version: v$currentVersionName (Build $currentVersionCode)",
                                fontSize = 12.sp,
                                color = MKartMuted,
                                fontWeight = FontWeight.SemiBold
                            )
                            Text(
                                text = "Latest Version: v${appConfig.latestVersionName} (Build ${appConfig.latestVersionCode})",
                                fontSize = 13.sp,
                                color = if (hasNewUpdate) FlipkartBlue else MKartGreen,
                                fontWeight = FontWeight.ExtraBold
                            )
                        }
                    }

                    if (isCheckingUpdate) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(16.dp),
                                strokeWidth = 2.dp,
                                color = FlipkartBlue
                            )
                            Text(
                                text = "Checking MKart server for latest version...",
                                fontSize = 12.sp,
                                color = MKartMuted
                            )
                        }
                    } else if (hasNewUpdate) {
                        Text(
                            text = "A newer version of MKart Store is ready. Tap \"Download & Update\" below to install the latest release.",
                            fontSize = 13.sp,
                            color = MKartDark,
                            lineHeight = 18.sp
                        )
                    } else {
                        Text(
                            text = "You're already running the latest version! You can still tap \"Get Latest APK\" to reinstall anytime.",
                            fontSize = 13.sp,
                            color = MKartMuted,
                            lineHeight = 18.sp
                        )
                    }

                    if (appConfig.updateNotes.isNotBlank()) {
                        Text(
                            text = "What's New:\n${appConfig.updateNotes}",
                            fontSize = 12.sp,
                            color = MKartDark,
                            lineHeight = 17.sp
                        )
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        showUpdateDialog = false
                        onDownloadUpdate()
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = FlipkartBlue)
                ) {
                    Text(
                        text = if (hasNewUpdate) "Download & Update" else "Get Latest APK",
                        fontWeight = FontWeight.Bold
                    )
                }
            },
            dismissButton = {
                Row {
                    TextButton(
                        enabled = !isCheckingUpdate,
                        onClick = onCheckForUpdate
                    ) {
                        Text("Check Again", fontSize = 12.sp, color = FlipkartBlue)
                    }
                    TextButton(onClick = { showUpdateDialog = false }) {
                        Text("Close", fontSize = 12.sp)
                    }
                }
            }
        )
    }
}

private data class LegalDialogContent(
    val title: String,
    val body: String,
    val webUrl: String? = null,
    val webLabel: String? = null
)

@Composable
private fun LegalMenuRow(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    title: String,
    subtitle: String,
    tintColor: Color = MKartDark,
    onClick: () -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Icon(
            imageVector = icon,
            contentDescription = null,
            tint = tintColor,
            modifier = Modifier.size(20.dp)
        )
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = title,
                fontSize = 13.sp,
                fontWeight = FontWeight.Bold,
                color = tintColor
            )
            Text(
                text = subtitle,
                fontSize = 11.sp,
                color = MKartMuted,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
        Icon(
            imageVector = Icons.Filled.ChevronRight,
            contentDescription = null,
            tint = MKartMuted,
            modifier = Modifier.size(18.dp)
        )
    }
}

@Composable
private fun AddressEditorDialog(
    initialAddress: SavedAddress?,
    onDismiss: () -> Unit,
    onSave: (SavedAddress) -> Unit
) {
    val isEditing = initialAddress != null
    var label by remember(initialAddress) { mutableStateOf(initialAddress?.label?.ifBlank { "Home" } ?: "Home") }
    var fullName by remember(initialAddress) { mutableStateOf(initialAddress?.fullName ?: "") }
    var phone by remember(initialAddress) { mutableStateOf(initialAddress?.phone ?: "") }
    var addressLine by remember(initialAddress) { mutableStateOf(initialAddress?.addressLine ?: "") }
    var landmark by remember(initialAddress) { mutableStateOf(initialAddress?.landmark ?: "") }
    var area by remember(initialAddress) { mutableStateOf(initialAddress?.area ?: "") }
    var city by remember(initialAddress) { mutableStateOf(initialAddress?.city?.ifBlank { "Visakhapatnam" } ?: "Visakhapatnam") }
    var pincode by remember(initialAddress) { mutableStateOf(initialAddress?.pincode ?: StoreConfig.DEFAULT_PINCODE) }
    var validationError by remember { mutableStateOf<String?>(null) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Text(
                text = if (isEditing) "Edit Address" else "Add New Address",
                fontWeight = FontWeight.ExtraBold,
                color = MKartDark
            )
        },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    listOf("Home", "Work", "Other").forEach { option ->
                        val selected = label.equals(option, ignoreCase = true)
                        FilterChip(
                            selected = selected,
                            onClick = { label = option },
                            label = { Text(option, fontSize = 11.sp, fontWeight = FontWeight.Bold) },
                            colors = FilterChipDefaults.filterChipColors(
                                containerColor = Color.White,
                                selectedContainerColor = MKartDark,
                                selectedLabelColor = Color.White
                            )
                        )
                    }
                }

                OutlinedTextField(
                    value = fullName,
                    onValueChange = { fullName = it; validationError = null },
                    label = { Text("Full Name *") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = phone,
                    onValueChange = {
                        if (it.length <= 10 && it.all(Char::isDigit)) {
                            phone = it
                            validationError = null
                        }
                    },
                    label = { Text("10-Digit Mobile *") },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = addressLine,
                    onValueChange = { addressLine = it; validationError = null },
                    label = { Text("House / Flat / Street *") },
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
                OutlinedTextField(
                    value = area,
                    onValueChange = { area = it; validationError = null },
                    label = { Text("Area / Locality *") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = city,
                        onValueChange = { city = it; validationError = null },
                        label = { Text("City *") },
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                    OutlinedTextField(
                        value = pincode,
                        onValueChange = {
                            if (it.length <= 6 && it.all(Char::isDigit)) {
                                pincode = it
                                validationError = null
                            }
                        },
                        label = { Text("PIN Code *") },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        modifier = Modifier.weight(1f)
                    )
                }

                if (validationError != null) {
                    Text(
                        text = validationError!!,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = MKartRed
                    )
                }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    when {
                        fullName.isBlank() -> validationError = "Enter recipient's full name."
                        phone.trim().length != 10 -> validationError = "Enter a valid 10-digit mobile number."
                        addressLine.isBlank() -> validationError = "Enter house/door no. & street address."
                        area.isBlank() -> validationError = "Enter area or locality."
                        city.isBlank() -> validationError = "Enter city."
                        pincode.trim().length != 6 -> validationError = "Enter a valid 6-digit PIN code."
                        else -> {
                            onSave(
                                SavedAddress(
                                    id = initialAddress?.id ?: "addr_${System.currentTimeMillis()}",
                                    label = label.trim().ifBlank { "Home" },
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
                },
                colors = ButtonDefaults.buttonColors(containerColor = MKartRed)
            ) {
                Text(if (isEditing) "Update" else "Save", fontWeight = FontWeight.Bold)
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Cancel")
            }
        }
    )
}

@Composable
private fun StatBadge(
    label: String,
    value: String,
    modifier: Modifier = Modifier,
    onClick: () -> Unit
) {
    Surface(
        modifier = modifier
            .clip(RoundedCornerShape(10.dp))
            .clickable(onClick = onClick),
        shape = RoundedCornerShape(10.dp),
        color = Color.White.copy(alpha = 0.12f)
    ) {
        Column(
            modifier = Modifier.padding(vertical = 8.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text(text = value, color = Color.White, fontSize = 16.sp, fontWeight = FontWeight.ExtraBold)
            Text(text = label, color = Color.White.copy(alpha = 0.8f), fontSize = 10.sp)
        }
    }
}

@Composable
private fun AccountSubTab(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        modifier = modifier
            .height(38.dp)
            .clip(RoundedCornerShape(10.dp))
            .clickable(onClick = onClick),
        shape = RoundedCornerShape(10.dp),
        color = if (selected) MKartDark else Color.White,
        border = BorderStroke(1.dp, if (selected) MKartDark else MKartBorder)
    ) {
        Box(contentAlignment = Alignment.Center, modifier = Modifier.padding(horizontal = 6.dp)) {
            Text(
                text = label,
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold,
                color = if (selected) Color.White else MKartDark,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

@Composable
private fun EmptySectionNote(title: String, subtitle: String) {
    Surface(
        shape = RoundedCornerShape(14.dp),
        color = Color.White,
        border = BorderStroke(1.dp, MKartBorder),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier.padding(22.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text(text = title, fontSize = 15.sp, fontWeight = FontWeight.Bold, color = MKartDark)
            Spacer(modifier = Modifier.height(4.dp))
            Text(text = subtitle, fontSize = 12.sp, color = MKartMuted)
        }
    }
}
