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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.LocalOffer
import androidx.compose.material.icons.filled.LocalShipping
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material.icons.outlined.LocalMall
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.mkart.store.shared.CartItem
import com.mkart.store.shared.CouponOffer
import com.mkart.store.shared.StoreConfig
import com.mkart.store.shared.StoreEngine
import com.mkart.store.shared.StoreProduct
import com.mkart.store.ui.components.HorizontalProductRailCard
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
import kotlin.math.roundToInt

@Composable
fun CartScreen(
    cartItems: List<CartItem>,
    allProducts: List<StoreProduct>,
    appliedCouponCode: String,
    onUpdateQuantity: (String, Int) -> Unit,
    onMoveToWishlist: (CartItem) -> Unit,
    onApplyCoupon: (String) -> Unit,
    onRemoveCoupon: () -> Unit,
    onProceedToCheckout: () -> Unit,
    onOpenProduct: (StoreProduct) -> Unit,
    onAddUpsellToCart: (StoreProduct) -> Unit,
    onBrowseStore: () -> Unit,
    availableCoupons: List<CouponOffer> = StoreConfig.COUPONS,
    modifier: Modifier = Modifier
) {
    val activeCoupons = remember(availableCoupons) { availableCoupons.filter { it.active } }
    val summary = remember(cartItems, appliedCouponCode, availableCoupons) {
        StoreEngine.calculateCartSummary(cartItems, appliedCouponCode, availableCoupons)
    }
    val cartIds = remember(cartItems) { cartItems.map { it.productId }.toSet() }
    val upsellProducts = remember(allProducts, cartIds) {
        allProducts
            .filter { it.isAvailable && !cartIds.contains(it.id) }
            .sortedByDescending { it.ratingCount }
            .take(8)
    }
    val cartQuantities = remember(cartItems) { cartItems.associate { it.productId to it.quantity } }
    var couponInput by remember(appliedCouponCode) { mutableStateOf(appliedCouponCode) }

    if (cartItems.isEmpty()) {
        Box(
            modifier = modifier
                .fillMaxSize()
                .background(MKartBg)
                .padding(24.dp),
            contentAlignment = Alignment.Center
        ) {
            Surface(
                shape = RoundedCornerShape(18.dp),
                color = Color.White,
                border = BorderStroke(1.dp, MKartBorder),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(28.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Surface(
                        shape = RoundedCornerShape(20.dp),
                        color = MKartRedBg,
                        modifier = Modifier.size(64.dp)
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(
                                imageVector = Icons.Outlined.LocalMall,
                                contentDescription = null,
                                tint = MKartRed,
                                modifier = Modifier.size(32.dp)
                            )
                        }
                    }
                    Spacer(modifier = Modifier.height(14.dp))
                    Text(
                        text = "Your Shopping Bag is Empty",
                        fontSize = 18.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = MKartDark
                    )
                    Spacer(modifier = Modifier.height(6.dp))
                    Text(
                        text = "Explore MagSafe cases, 65W GaN chargers, smart watches & Vizag steal deals.",
                        fontSize = 13.sp,
                        color = MKartMuted,
                        textAlign = TextAlign.Center
                    )
                    Spacer(modifier = Modifier.height(18.dp))
                    Button(
                        onClick = onBrowseStore,
                        colors = ButtonDefaults.buttonColors(containerColor = MKartRed),
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(46.dp)
                    ) {
                        Text("Start Shopping", fontWeight = FontWeight.ExtraBold)
                    }
                }
            }
        }
        return
    }

    Scaffold(
        modifier = modifier.fillMaxSize(),
        containerColor = MKartBg,
        bottomBar = {
            Surface(
                color = Color.White,
                shadowElevation = 10.dp,
                border = BorderStroke(0.5.dp, MKartBorder)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 14.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column {
                        Text(
                            text = StoreEngine.formatPrice(summary.finalPayable),
                            fontSize = 20.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = MKartDark
                        )
                        if (summary.totalSavings > 0) {
                            Text(
                                text = "You save ₹${summary.totalSavings.roundToInt()}",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                color = MKartGreen
                            )
                        }
                    }

                    Button(
                        onClick = onProceedToCheckout,
                        colors = ButtonDefaults.buttonColors(containerColor = MKartRed),
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier.height(48.dp)
                    ) {
                        Text(
                            text = "Place Order (${summary.totalItems}) →",
                            fontSize = 14.sp,
                            fontWeight = FontWeight.ExtraBold
                        )
                    }
                }
            }
        }
    ) { innerPadding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
            contentPadding = PaddingValues(12.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            // 1. Free Delivery + Coupon Milestone Bar
            item {
                val bestCoupon = activeCoupons
                    .filter { it.minOrderAmount > 0 }
                    .minByOrNull { it.minOrderAmount }
                val couponTarget = bestCoupon?.minOrderAmount ?: 599.0
                val progress = (summary.totalSelling / couponTarget).toFloat().coerceIn(0f, 1f)
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = BlueTintBg,
                    border = BorderStroke(1.dp, FlipkartBlue.copy(alpha = 0.25f)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(12.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(
                                imageVector = Icons.Filled.LocalShipping,
                                contentDescription = null,
                                tint = FlipkartBlue,
                                modifier = Modifier.size(17.dp)
                            )
                            Spacer(modifier = Modifier.width(6.dp))
                            Text(
                                text = if (bestCoupon == null) {
                                    "FREE Delivery & 15-Min Store Pickup Unlocked!"
                                } else if (summary.totalSelling >= couponTarget) {
                                    "Free Delivery + Code ${bestCoupon.code} (${bestCoupon.title}) Unlocked!"
                                } else {
                                    val more = (couponTarget - summary.totalSelling).roundToInt()
                                    "FREE Delivery • Add ₹$more more to unlock ${bestCoupon.title} (${bestCoupon.code})"
                                },
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                                color = MKartDark
                            )
                        }
                        Spacer(modifier = Modifier.height(8.dp))
                        LinearProgressIndicator(
                            progress = { progress },
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(6.dp)
                                .clip(RoundedCornerShape(4.dp)),
                            color = if (progress >= 1f) MKartGreen else FlipkartBlue,
                            trackColor = Color.White
                        )
                    }
                }
            }

            // 2. Cart Item Cards
            items(cartItems, key = { it.productId }) { item ->
                val productObj = allProducts.firstOrNull { it.id == item.productId }
                val discount = StoreEngine.computeDiscountPercent(item.sellingPrice, item.mrp)
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = Color.White,
                    border = BorderStroke(1.dp, MKartBorder),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(12.dp)) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable(enabled = productObj != null) {
                                    if (productObj != null) onOpenProduct(productObj)
                                },
                            verticalAlignment = Alignment.Top
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(84.dp)
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(MKartBg)
                                    .padding(6.dp)
                            ) {
                                AsyncImage(
                                    model = StoreEngine.resolveImageUrl(item.image),
                                    contentDescription = item.title,
                                    modifier = Modifier.fillMaxSize(),
                                    contentScale = ContentScale.Fit
                                )
                            }
                            Spacer(modifier = Modifier.width(12.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = item.category,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = MKartMuted
                                )
                                Text(
                                    text = item.title,
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = MKartDark,
                                    maxLines = 2,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Spacer(modifier = Modifier.height(6.dp))
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    Text(
                                        text = StoreEngine.formatPrice(item.sellingPrice * item.quantity),
                                        fontSize = 16.sp,
                                        fontWeight = FontWeight.ExtraBold,
                                        color = MKartDark
                                    )
                                    if (item.mrp > item.sellingPrice) {
                                        Text(
                                            text = StoreEngine.formatPrice(item.mrp * item.quantity),
                                            fontSize = 12.sp,
                                            color = MKartMuted,
                                            textDecoration = TextDecoration.LineThrough
                                        )
                                    }
                                    if (discount > 0) {
                                        Text(
                                            text = "$discount% off",
                                            fontSize = 11.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = MKartGreen
                                        )
                                    }
                                }
                            }
                        }

                        Spacer(modifier = Modifier.height(10.dp))
                        HorizontalDivider(color = MKartBorder)
                        Spacer(modifier = Modifier.height(8.dp))

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            // Qty Stepper
                            Surface(
                                shape = RoundedCornerShape(8.dp),
                                color = MKartBg,
                                border = BorderStroke(1.dp, MKartBorder)
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    IconButton(
                                        onClick = { onUpdateQuantity(item.productId, item.quantity - 1) },
                                        modifier = Modifier.size(32.dp)
                                    ) {
                                        Icon(
                                            imageVector = Icons.Filled.Remove,
                                            contentDescription = "Decrease",
                                            modifier = Modifier.size(16.dp)
                                        )
                                    }
                                    Text(
                                        text = "${item.quantity}",
                                        fontSize = 13.sp,
                                        fontWeight = FontWeight.ExtraBold,
                                        modifier = Modifier.padding(horizontal = 8.dp)
                                    )
                                    IconButton(
                                        onClick = { onUpdateQuantity(item.productId, item.quantity + 1) },
                                        modifier = Modifier.size(32.dp)
                                    ) {
                                        Icon(
                                            imageVector = Icons.Filled.Add,
                                            contentDescription = "Increase",
                                            modifier = Modifier.size(16.dp)
                                        )
                                    }
                                }
                            }

                            Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                TextButton(
                                    onClick = { onMoveToWishlist(item) },
                                    contentPadding = PaddingValues(horizontal = 8.dp, vertical = 0.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.Outlined.FavoriteBorder,
                                        contentDescription = null,
                                        modifier = Modifier.size(15.dp),
                                        tint = MKartDark
                                    )
                                    Spacer(modifier = Modifier.width(4.dp))
                                    Text("Wishlist", fontSize = 11.sp, color = MKartDark)
                                }
                                TextButton(
                                    onClick = { onUpdateQuantity(item.productId, 0) },
                                    contentPadding = PaddingValues(horizontal = 8.dp, vertical = 0.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.Filled.DeleteOutline,
                                        contentDescription = null,
                                        modifier = Modifier.size(15.dp),
                                        tint = MKartRed
                                    )
                                    Spacer(modifier = Modifier.width(3.dp))
                                    Text("Remove", fontSize = 11.sp, color = MKartRed)
                                }
                            }
                        }
                    }
                }
            }

            // 3. Apply Coupon Section (Myntra style)
            item {
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = Color.White,
                    border = BorderStroke(1.dp, MKartBorder),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(14.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(
                                imageVector = Icons.Filled.LocalOffer,
                                contentDescription = null,
                                tint = MKartRed,
                                modifier = Modifier.size(17.dp)
                            )
                            Spacer(modifier = Modifier.width(6.dp))
                            Text(
                                text = "Apply Coupon",
                                fontSize = 14.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = MKartDark
                            )
                        }

                        Spacer(modifier = Modifier.height(10.dp))

                        if (summary.couponCode.isNotBlank()) {
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = MKartGreenBg,
                                border = BorderStroke(1.dp, MKartGreen.copy(alpha = 0.4f)),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Icon(
                                        imageVector = Icons.Filled.CheckCircle,
                                        contentDescription = null,
                                        tint = MKartGreen,
                                        modifier = Modifier.size(18.dp)
                                    )
                                    Spacer(modifier = Modifier.width(8.dp))
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            text = "${summary.couponCode} Applied",
                                            fontSize = 13.sp,
                                            fontWeight = FontWeight.ExtraBold,
                                            color = MKartGreen
                                        )
                                        Text(
                                            text = "Saving ₹${summary.couponDiscount.roundToInt()} on this bag",
                                            fontSize = 11.sp,
                                            color = MKartDark
                                        )
                                    }
                                    IconButton(onClick = onRemoveCoupon, modifier = Modifier.size(28.dp)) {
                                        Icon(Icons.Filled.Close, contentDescription = "Remove coupon", tint = MKartDark)
                                    }
                                }
                            }
                        } else {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                OutlinedTextField(
                                    value = couponInput,
                                    onValueChange = { couponInput = it.uppercase() },
                                    placeholder = { Text("Enter coupon code") },
                                    singleLine = true,
                                    modifier = Modifier.weight(1f)
                                )
                                Button(
                                    onClick = { onApplyCoupon(couponInput) },
                                    colors = ButtonDefaults.buttonColors(containerColor = MKartDark),
                                    modifier = Modifier.height(52.dp),
                                    shape = RoundedCornerShape(10.dp)
                                ) {
                                    Text("Apply", fontWeight = FontWeight.Bold)
                                }
                            }
                        }

                        Spacer(modifier = Modifier.height(10.dp))
                        if (activeCoupons.isNotEmpty()) {
                            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                items(activeCoupons, key = { it.code }) { offer ->
                                val isApplied = summary.couponCode.equals(offer.code, ignoreCase = true)
                                Surface(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(8.dp))
                                        .clickable {
                                            couponInput = offer.code
                                            onApplyCoupon(offer.code)
                                        },
                                    shape = RoundedCornerShape(8.dp),
                                    color = if (isApplied) MKartGreenBg else MKartBg,
                                    border = BorderStroke(
                                        1.dp,
                                        if (isApplied) MKartGreen else MKartBorder
                                    )
                                ) {
                                    Column(modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp)) {
                                        val ruleHint = StoreEngine.couponRestrictionSummary(offer)
                                        Text(
                                            text = "${offer.code} • ${offer.title}",
                                            fontSize = 11.sp,
                                            fontWeight = FontWeight.ExtraBold,
                                            color = if (isApplied) MKartGreen else MKartDark
                                        )
                                        Text(
                                            text = offer.description,
                                            fontSize = 10.sp,
                                            color = MKartMuted
                                        )
                                        if (ruleHint.isNotBlank()) {
                                            Text(
                                                text = ruleHint,
                                                fontSize = 9.sp,
                                                fontWeight = FontWeight.Bold,
                                                color = MKartRed
                                            )
                                        }
                                    }
                                }
                            }
                            }
                        }
                    }
                }
            }

            // 4. Complete Your Setup Upsell Rail
            if (upsellProducts.isNotEmpty()) {
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(
                            text = "You Might Also Like",
                            fontSize = 15.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = MKartDark,
                            modifier = Modifier.padding(horizontal = 2.dp)
                        )
                        LazyRow(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            items(upsellProducts, key = { "upsell_${it.id}" }) { prod ->
                                HorizontalProductRailCard(
                                    product = prod,
                                    inCartQty = cartQuantities[prod.id] ?: 0,
                                    onOpenDetail = { onOpenProduct(prod) },
                                    onAddToCart = { onAddUpsellToCart(prod) }
                                )
                            }
                        }
                    }
                }
            }

            // 5. Detailed Price Breakdown Card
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
                            text = "PRICE DETAILS (${summary.totalItems} ITEMS)",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = MKartMuted
                        )
                        HorizontalDivider(color = MKartBorder)
                        PriceLine("Total MRP", StoreEngine.formatPrice(summary.totalMrp), MKartDark)
                        if (summary.totalDiscount > 0) {
                            PriceLine(
                                "Discount on MRP",
                                "-${StoreEngine.formatPrice(summary.totalDiscount)}",
                                MKartGreen
                            )
                        }
                        if (summary.couponDiscount > 0) {
                            PriceLine(
                                "Coupon Discount (${summary.couponCode})",
                                "-${StoreEngine.formatPrice(summary.couponDiscount)}",
                                MKartGreen
                            )
                        }
                        PriceLine("Delivery & Pickup Fee", "FREE", MKartGreen)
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
                                color = MKartDark
                            )
                        }
                        if (summary.totalSavings > 0) {
                            Surface(
                                shape = RoundedCornerShape(8.dp),
                                color = MKartGreenBg,
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text(
                                    text = "You will save ${StoreEngine.formatPrice(summary.totalSavings)} on this order!",
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = MKartGreen,
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp)
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun PriceLine(label: String, value: String, valueColor: Color) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Text(text = label, fontSize = 13.sp, color = MKartMuted)
        Text(text = value, fontSize = 13.sp, fontWeight = FontWeight.Bold, color = valueColor)
    }
}
