package com.mkart.store.ui.components

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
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
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Bolt
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material.icons.outlined.LocalMall
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.RadioButton
import androidx.compose.material3.RadioButtonDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.mkart.store.shared.FilterCriteria
import com.mkart.store.shared.SortOption
import com.mkart.store.shared.StoreConfig
import com.mkart.store.shared.StoreEngine
import com.mkart.store.shared.StoreProduct
import com.mkart.store.ui.theme.AmazonAmber
import com.mkart.store.ui.theme.FlipkartBlue
import com.mkart.store.ui.theme.MKartBg
import com.mkart.store.ui.theme.MKartBorder
import com.mkart.store.ui.theme.MKartDark
import com.mkart.store.ui.theme.MKartGreen
import com.mkart.store.ui.theme.MKartGreenBg
import com.mkart.store.ui.theme.MKartMuted
import com.mkart.store.ui.theme.MKartRed
import com.mkart.store.ui.theme.MKartRedBg
import com.mkart.store.ui.theme.MyntraPink
import com.mkart.store.ui.theme.ShimmerBase
import com.mkart.store.ui.theme.ShimmerHighlight
import java.util.Locale

@Composable
fun StoreProductGridCard(
    product: StoreProduct,
    isWishlisted: Boolean,
    inCartQty: Int,
    onOpenDetail: () -> Unit,
    onToggleWishlist: () -> Unit,
    onAddToCart: () -> Unit,
    onDecrementCart: (() -> Unit)? = null,
    modifier: Modifier = Modifier
) {
    val heartColor by animateColorAsState(
        targetValue = if (isWishlisted) MyntraPink else MKartMuted,
        label = "wishlistColor"
    )

    Surface(
        modifier = modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(14.dp))
            .clickable(onClick = onOpenDetail),
        shape = RoundedCornerShape(14.dp),
        color = Color.White,
        border = BorderStroke(1.dp, MKartBorder),
        shadowElevation = 1.dp
    ) {
        Column(modifier = Modifier.fillMaxWidth()) {
            // Top Media Area (Myntra/Flipkart style)
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .aspectRatio(1f)
                    .background(Color(0xFFF8FAFC))
            ) {
                AsyncImage(
                    model = StoreEngine.resolveImageUrl(product.image),
                    contentDescription = product.title,
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(10.dp),
                    contentScale = ContentScale.Fit
                )

                // Top-left Badge (Bestseller / Trending / Discount)
                val badgeText = when {
                    !product.isAvailable -> "OUT OF STOCK"
                    product.badge.isNotBlank() -> product.badge.uppercase(Locale.getDefault())
                    product.discountPercent >= 40 -> "${product.discountPercent}% OFF"
                    else -> ""
                }
                if (badgeText.isNotBlank()) {
                    val badgeBg = when {
                        !product.isAvailable -> Color(0xFF475569)
                        badgeText.contains("HOT") || badgeText.contains("TREND") -> MKartRed
                        badgeText.contains("BEST") -> MKartDark
                        else -> FlipkartBlue
                    }
                    Surface(
                        modifier = Modifier
                            .align(Alignment.TopStart)
                            .padding(8.dp),
                        shape = RoundedCornerShape(6.dp),
                        color = badgeBg
                    ) {
                        Text(
                            text = badgeText,
                            color = Color.White,
                            fontSize = 9.sp,
                            fontWeight = FontWeight.ExtraBold,
                            modifier = Modifier.padding(horizontal = 6.dp, vertical = 3.dp),
                            maxLines = 1
                        )
                    }
                }

                // Top-right Wishlist Heart Pill
                Surface(
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .padding(6.dp)
                        .size(32.dp)
                        .clip(CircleShape)
                        .clickable(onClick = onToggleWishlist),
                    shape = CircleShape,
                    color = Color.White.copy(alpha = 0.94f),
                    shadowElevation = 2.dp
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            imageVector = if (isWishlisted) Icons.Filled.Favorite else Icons.Outlined.FavoriteBorder,
                            contentDescription = "Wishlist",
                            tint = heartColor,
                            modifier = Modifier.size(18.dp)
                        )
                    }
                }

                // Bottom-left Myntra-style Rating Pill
                Surface(
                    modifier = Modifier
                        .align(Alignment.BottomStart)
                        .padding(8.dp),
                    shape = RoundedCornerShape(6.dp),
                    color = Color.White.copy(alpha = 0.94f),
                    border = BorderStroke(0.5.dp, MKartBorder)
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 6.dp, vertical = 3.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = String.format(Locale.US, "%.1f", product.rating),
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Bold,
                            color = MKartDark
                        )
                        Spacer(modifier = Modifier.width(2.dp))
                        Icon(
                            imageVector = Icons.Filled.Star,
                            contentDescription = null,
                            tint = AmazonAmber,
                            modifier = Modifier.size(11.dp)
                        )
                        Text(
                            text = " | ${product.ratingCount}",
                            fontSize = 10.sp,
                            color = MKartMuted
                        )
                    }
                }
            }

            // Product Details Area
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 10.dp, vertical = 9.dp)
            ) {
                Text(
                    text = product.brand.uppercase(Locale.getDefault()),
                    fontSize = 10.sp,
                    fontWeight = FontWeight.Bold,
                    color = MKartMuted,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Spacer(modifier = Modifier.height(2.dp))
                Text(
                    text = product.title,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = MKartDark,
                    lineHeight = 17.sp,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.height(34.dp)
                )

                Spacer(modifier = Modifier.height(6.dp))

                // Price + MRP + Discount %
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                ) {
                    Text(
                        text = StoreEngine.formatPrice(product.sellingPrice),
                        fontSize = 15.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = MKartDark
                    )
                    if (product.mrp > product.sellingPrice) {
                        Text(
                            text = StoreEngine.formatPrice(product.mrp),
                            fontSize = 11.sp,
                            color = MKartMuted,
                            textDecoration = TextDecoration.LineThrough
                        )
                    }
                    if (product.discountPercent > 0) {
                        Text(
                            text = "${product.discountPercent}% off",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = MKartGreen,
                            maxLines = 1
                        )
                    }
                }

                Spacer(modifier = Modifier.height(4.dp))

                // Vizag Express / Stock Tag
                Row(verticalAlignment = Alignment.CenterVertically) {
                    if (product.isAvailable) {
                        Icon(
                            imageVector = Icons.Filled.Bolt,
                            contentDescription = null,
                            tint = if (product.isLowStock) AmazonAmber else FlipkartBlue,
                            modifier = Modifier.size(12.dp)
                        )
                        Spacer(modifier = Modifier.width(2.dp))
                        Text(
                            text = if (product.isLowStock) "Few Left • Gajuwaka" else "15m Pickup • Gajuwaka",
                            fontSize = 10.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = if (product.isLowStock) Color(0xFFB45309) else FlipkartBlue,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    } else {
                        Text(
                            text = "Out of Stock",
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Bold,
                            color = MKartRed
                        )
                    }
                }

                Spacer(modifier = Modifier.height(8.dp))

                // Action CTA: Stepper if in cart, otherwise Add to Bag
                if (inCartQty > 0 && product.isAvailable && onDecrementCart != null) {
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(34.dp),
                        shape = RoundedCornerShape(8.dp),
                        color = MKartGreenBg,
                        border = BorderStroke(1.dp, MKartGreen.copy(alpha = 0.4f))
                    ) {
                        Row(
                            modifier = Modifier.fillMaxSize(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            IconButton(
                                onClick = onDecrementCart,
                                modifier = Modifier.size(34.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.Remove,
                                    contentDescription = "Decrease quantity",
                                    tint = MKartGreen,
                                    modifier = Modifier.size(16.dp)
                                )
                            }
                            Text(
                                text = "In Bag ($inCartQty)",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                                color = MKartGreen
                            )
                            IconButton(
                                onClick = onAddToCart,
                                modifier = Modifier.size(34.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.Add,
                                    contentDescription = "Increase quantity",
                                    tint = MKartGreen,
                                    modifier = Modifier.size(16.dp)
                                )
                            }
                        }
                    }
                } else {
                    Button(
                        onClick = onAddToCart,
                        enabled = product.isAvailable,
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(34.dp),
                        shape = RoundedCornerShape(8.dp),
                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 0.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = if (inCartQty > 0) MKartGreen else MKartDark,
                            contentColor = Color.White,
                            disabledContainerColor = Color(0xFFE2E8F0),
                            disabledContentColor = MKartMuted
                        )
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.LocalMall,
                            contentDescription = null,
                            modifier = Modifier.size(14.dp)
                        )
                        Spacer(modifier = Modifier.width(5.dp))
                        Text(
                            text = when {
                                !product.isAvailable -> "Out of Stock"
                                inCartQty > 0 -> "In Bag ($inCartQty) +"
                                else -> "Add to Bag"
                            },
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            maxLines = 1
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun HorizontalProductRailCard(
    product: StoreProduct,
    inCartQty: Int,
    onOpenDetail: () -> Unit,
    onAddToCart: () -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        modifier = modifier
            .width(156.dp)
            .clip(RoundedCornerShape(12.dp))
            .clickable(onClick = onOpenDetail),
        shape = RoundedCornerShape(12.dp),
        color = Color.White,
        border = BorderStroke(1.dp, MKartBorder)
    ) {
        Column(modifier = Modifier.padding(8.dp)) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(112.dp)
                    .clip(RoundedCornerShape(8.dp))
                    .background(Color(0xFFF8FAFC))
            ) {
                AsyncImage(
                    model = StoreEngine.resolveImageUrl(product.image),
                    contentDescription = product.title,
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(6.dp),
                    contentScale = ContentScale.Fit
                )
                if (product.discountPercent > 0) {
                    Surface(
                        modifier = Modifier
                            .align(Alignment.TopStart)
                            .padding(4.dp),
                        shape = RoundedCornerShape(4.dp),
                        color = MKartRed
                    ) {
                        Text(
                            text = "${product.discountPercent}% OFF",
                            color = Color.White,
                            fontSize = 9.sp,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(horizontal = 5.dp, vertical = 2.dp)
                        )
                    }
                }
            }
            Spacer(modifier = Modifier.height(6.dp))
            Text(
                text = product.brand,
                fontSize = 10.sp,
                color = MKartMuted,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = product.title,
                fontSize = 12.sp,
                fontWeight = FontWeight.SemiBold,
                color = MKartDark,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
                lineHeight = 15.sp,
                modifier = Modifier.height(30.dp)
            )
            Spacer(modifier = Modifier.height(4.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    text = StoreEngine.formatPrice(product.sellingPrice),
                    fontSize = 13.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = MKartDark
                )
                Spacer(modifier = Modifier.width(4.dp))
                if (product.mrp > product.sellingPrice) {
                    Text(
                        text = StoreEngine.formatPrice(product.mrp),
                        fontSize = 10.sp,
                        color = MKartMuted,
                        textDecoration = TextDecoration.LineThrough
                    )
                }
            }
            Spacer(modifier = Modifier.height(6.dp))
            OutlinedButton(
                onClick = onAddToCart,
                enabled = product.isAvailable,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(30.dp),
                shape = RoundedCornerShape(7.dp),
                contentPadding = PaddingValues(horizontal = 6.dp, vertical = 0.dp),
                border = BorderStroke(
                    1.dp,
                    if (inCartQty > 0) MKartGreen else MKartRed
                ),
                colors = ButtonDefaults.outlinedButtonColors(
                    contentColor = if (inCartQty > 0) MKartGreen else MKartRed
                )
            ) {
                Text(
                    text = when {
                        !product.isAvailable -> "Sold Out"
                        inCartQty > 0 -> "Added ($inCartQty) +"
                        else -> "+ Add"
                    },
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold
                )
            }
        }
    }
}

@Composable
fun ShimmerProductGrid(modifier: Modifier = Modifier) {
    val transition = rememberInfiniteTransition(label = "shimmer")
    val translate by transition.animateFloat(
        initialValue = 0f,
        targetValue = 900f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 1050, easing = LinearEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "shimmerOffset"
    )
    val brush = Brush.linearGradient(
        colors = listOf(ShimmerBase, ShimmerHighlight, ShimmerBase),
        start = Offset(translate - 300f, 0f),
        end = Offset(translate, 300f)
    )

    Column(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 12.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        repeat(2) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                repeat(2) {
                    Surface(
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(14.dp),
                        color = Color.White,
                        border = BorderStroke(1.dp, MKartBorder)
                    ) {
                        Column(modifier = Modifier.padding(10.dp)) {
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .aspectRatio(1f)
                                    .clip(RoundedCornerShape(10.dp))
                                    .background(brush)
                            )
                            Spacer(modifier = Modifier.height(10.dp))
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth(0.45f)
                                    .height(10.dp)
                                    .clip(RoundedCornerShape(4.dp))
                                    .background(brush)
                            )
                            Spacer(modifier = Modifier.height(6.dp))
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth(0.9f)
                                    .height(14.dp)
                                    .clip(RoundedCornerShape(4.dp))
                                    .background(brush)
                            )
                            Spacer(modifier = Modifier.height(6.dp))
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth(0.55f)
                                    .height(14.dp)
                                    .clip(RoundedCornerShape(4.dp))
                                    .background(brush)
                            )
                            Spacer(modifier = Modifier.height(10.dp))
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(34.dp)
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(brush)
                            )
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun FilterSortBottomSheet(
    currentCriteria: FilterCriteria,
    onApply: (FilterCriteria) -> Unit,
    onDismiss: () -> Unit
) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    var category by remember(currentCriteria) { mutableStateOf(currentCriteria.category) }
    var maxPrice by remember(currentCriteria) { mutableStateOf(currentCriteria.maxPrice) }
    var minDiscount by remember(currentCriteria) { mutableStateOf(currentCriteria.minDiscountPercent) }
    var inStockOnly by remember(currentCriteria) { mutableStateOf(currentCriteria.inStockOnly) }
    var sortOption by remember(currentCriteria) { mutableStateOf(currentCriteria.sortOption) }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = Color.White
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp)
                .padding(bottom = 24.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = "Sort & Filter",
                    fontSize = 18.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = MKartDark
                )
                Row(verticalAlignment = Alignment.CenterVertically) {
                    TextButton(
                        onClick = {
                            category = "All"
                            maxPrice = null
                            minDiscount = null
                            inStockOnly = false
                            sortOption = SortOption.FEATURED
                        }
                    ) {
                        Text("Clear All", color = MKartRed, fontWeight = FontWeight.Bold)
                    }
                    IconButton(onClick = onDismiss) {
                        Icon(Icons.Filled.Close, contentDescription = "Close")
                    }
                }
            }

            HorizontalDivider(color = MKartBorder)
            Spacer(modifier = Modifier.height(12.dp))

            Text(
                text = "SORT BY",
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold,
                color = MKartMuted
            )
            Spacer(modifier = Modifier.height(6.dp))
            SortOption.entries.forEach { option ->
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(8.dp))
                        .clickable { sortOption = option }
                        .padding(vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    RadioButton(
                        selected = sortOption == option,
                        onClick = { sortOption = option },
                        colors = RadioButtonDefaults.colors(selectedColor = MKartRed)
                    )
                    Text(
                        text = option.label,
                        fontSize = 14.sp,
                        fontWeight = if (sortOption == option) FontWeight.Bold else FontWeight.Normal,
                        color = MKartDark
                    )
                }
            }

            Spacer(modifier = Modifier.height(12.dp))
            HorizontalDivider(color = MKartBorder)
            Spacer(modifier = Modifier.height(12.dp))

            Text(
                text = "CATEGORY",
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold,
                color = MKartMuted
            )
            Spacer(modifier = Modifier.height(8.dp))
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                StoreConfig.CATEGORIES.forEach { cat ->
                    val selected = category == cat
                    FilterChip(
                        selected = selected,
                        onClick = { category = cat },
                        label = { Text(cat, fontSize = 12.sp) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = MKartRedBg,
                            selectedLabelColor = MKartRed
                        )
                    )
                }
            }

            Spacer(modifier = Modifier.height(12.dp))
            Text(
                text = "PRICE & DEALS",
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold,
                color = MKartMuted
            )
            Spacer(modifier = Modifier.height(8.dp))
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                StoreConfig.BUDGET_CHIPS.forEach { chip ->
                    val selected = maxPrice == chip.maxPrice && minDiscount == chip.minDiscountPercent
                    FilterChip(
                        selected = selected,
                        onClick = {
                            maxPrice = chip.maxPrice
                            minDiscount = chip.minDiscountPercent
                        },
                        label = { Text(chip.label, fontSize = 12.sp) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = MKartRedBg,
                            selectedLabelColor = MKartRed
                        )
                    )
                }
            }

            Spacer(modifier = Modifier.height(12.dp))
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(10.dp))
                    .background(MKartBg)
                    .padding(horizontal = 12.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column {
                    Text(
                        text = "In-Stock Items Only",
                        fontSize = 14.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = MKartDark
                    )
                    Text(
                        text = "Hide temporarily sold-out accessories",
                        fontSize = 11.sp,
                        color = MKartMuted
                    )
                }
                Switch(
                    checked = inStockOnly,
                    onCheckedChange = { inStockOnly = it },
                    colors = SwitchDefaults.colors(checkedThumbColor = Color.White, checkedTrackColor = MKartRed)
                )
            }

            Spacer(modifier = Modifier.height(18.dp))
            Button(
                onClick = {
                    onApply(
                        currentCriteria.copy(
                            category = category,
                            maxPrice = maxPrice,
                            minDiscountPercent = minDiscount,
                            inStockOnly = inStockOnly,
                            sortOption = sortOption
                        )
                    )
                },
                modifier = Modifier
                    .fillMaxWidth()
                    .height(48.dp),
                shape = RoundedCornerShape(12.dp),
                colors = ButtonDefaults.buttonColors(containerColor = MKartRed)
            ) {
                Text(
                    text = "Apply Filters",
                    fontSize = 15.sp,
                    fontWeight = FontWeight.Bold
                )
            }
        }
    }
}
