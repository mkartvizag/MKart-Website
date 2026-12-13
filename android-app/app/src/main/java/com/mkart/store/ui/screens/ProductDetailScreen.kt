package com.mkart.store.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTransformGestures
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
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Bolt
import androidx.compose.material.icons.filled.Call
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.LocalOffer
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.filled.ZoomIn
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material.icons.outlined.LocalMall
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import coil.compose.AsyncImage
import com.mkart.store.shared.StoreEngine
import com.mkart.store.shared.StoreProduct
import com.mkart.store.ui.components.HorizontalProductRailCard
import com.mkart.store.ui.theme.AmazonAmber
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
import com.mkart.store.ui.theme.MyntraPink
import kotlinx.coroutines.launch
import java.util.Locale
import kotlin.math.roundToInt

@Composable
fun ProductDetailScreen(
    product: StoreProduct,
    allProducts: List<StoreProduct>,
    isWishlisted: Boolean,
    inCartQty: Int,
    defaultPincode: String,
    cartQuantities: Map<String, Int>,
    onBack: () -> Unit,
    onToggleWishlist: () -> Unit,
    onAddToCart: () -> Unit,
    onBuyNow: () -> Unit,
    onGoToBag: () -> Unit,
    onOpenRelated: (StoreProduct) -> Unit,
    onAddRelatedToCart: (StoreProduct) -> Unit,
    onShareProduct: () -> Unit,
    onCallStore: () -> Unit,
    modifier: Modifier = Modifier
) {
    val images = remember(product) {
        product.images.ifEmpty { listOf(product.image) }.distinct()
    }
    val pagerState = rememberPagerState(pageCount = { images.size })
    val scope = rememberCoroutineScope()
    var zoomImageUrl by remember { mutableStateOf<String?>(null) }
    var pincodeInput by remember(defaultPincode) { mutableStateOf(defaultPincode) }
    var pincodeResult by remember(product.id, defaultPincode) {
        mutableStateOf(StoreEngine.checkPincode(defaultPincode, product.isAvailable))
    }

    val relatedProducts = remember(product.id, allProducts) {
        allProducts
            .filter { it.id != product.id && it.category.equals(product.category, ignoreCase = true) }
            .ifEmpty { allProducts.filter { it.id != product.id } }
            .take(8)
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
                        .padding(horizontal = 12.dp, vertical = 10.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    OutlinedButton(
                        onClick = { if (inCartQty > 0) onGoToBag() else onAddToCart() },
                        enabled = inCartQty > 0 || product.isAvailable,
                        modifier = Modifier
                            .weight(1f)
                            .height(48.dp),
                        shape = RoundedCornerShape(10.dp),
                        border = BorderStroke(1.5.dp, if (inCartQty > 0) MKartGreen else MKartDark)
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.LocalMall,
                            contentDescription = null,
                            tint = if (inCartQty > 0) MKartGreen else MKartDark,
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(
                            text = if (inCartQty > 0) "Go to Bag ($inCartQty)" else "Add to Bag",
                            fontWeight = FontWeight.ExtraBold,
                            color = if (inCartQty > 0) MKartGreen else MKartDark
                        )
                    }

                    Button(
                        onClick = onBuyNow,
                        enabled = product.isAvailable,
                        modifier = Modifier
                            .weight(1f)
                            .height(48.dp),
                        shape = RoundedCornerShape(10.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = MKartRed,
                            disabledContainerColor = MKartBorder
                        )
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Bolt,
                            contentDescription = null,
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(modifier = Modifier.width(4.dp))
                        Text(
                            text = if (product.isAvailable) "Buy Now" else "Out of Stock",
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
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            // 1. Edge-to-Edge Gallery + Floating Action Bar
            item {
                Column(modifier = Modifier.background(Color.White)) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(340.dp)
                            .background(Color(0xFFF8FAFC))
                    ) {
                        HorizontalPager(
                            state = pagerState,
                            modifier = Modifier.fillMaxSize()
                        ) { page ->
                            val url = StoreEngine.resolveImageUrl(images[page])
                            AsyncImage(
                                model = url,
                                contentDescription = product.title,
                                modifier = Modifier
                                    .fillMaxSize()
                                    .clickable { zoomImageUrl = url }
                                    .padding(22.dp),
                                contentScale = ContentScale.Fit
                            )
                        }

                        // Floating Top Navigation
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 12.dp, vertical = 12.dp),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Surface(
                                shape = CircleShape,
                                color = Color.White.copy(alpha = 0.94f),
                                shadowElevation = 3.dp
                            ) {
                                IconButton(onClick = onBack, modifier = Modifier.size(40.dp)) {
                                    Icon(
                                        imageVector = Icons.AutoMirrored.Filled.ArrowBack,
                                        contentDescription = "Back",
                                        tint = MKartDark
                                    )
                                }
                            }
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Surface(
                                    shape = CircleShape,
                                    color = Color.White.copy(alpha = 0.94f),
                                    shadowElevation = 3.dp
                                ) {
                                    IconButton(onClick = onShareProduct, modifier = Modifier.size(40.dp)) {
                                        Icon(
                                            imageVector = Icons.Filled.Share,
                                            contentDescription = "Share",
                                            tint = MKartDark,
                                            modifier = Modifier.size(20.dp)
                                        )
                                    }
                                }
                                Surface(
                                    shape = CircleShape,
                                    color = Color.White.copy(alpha = 0.94f),
                                    shadowElevation = 3.dp
                                ) {
                                    IconButton(onClick = onToggleWishlist, modifier = Modifier.size(40.dp)) {
                                        Icon(
                                            imageVector = if (isWishlisted) Icons.Filled.Favorite else Icons.Outlined.FavoriteBorder,
                                            contentDescription = "Wishlist",
                                            tint = if (isWishlisted) MyntraPink else MKartDark,
                                            modifier = Modifier.size(20.dp)
                                        )
                                    }
                                }
                            }
                        }

                        // Rating Pill Bottom Left
                        Surface(
                            modifier = Modifier
                                .align(Alignment.BottomStart)
                                .padding(12.dp),
                            shape = RoundedCornerShape(8.dp),
                            color = Color.White.copy(alpha = 0.95f),
                            border = BorderStroke(1.dp, MKartBorder)
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = String.format(Locale.US, "%.1f", product.rating),
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.ExtraBold,
                                    color = MKartDark
                                )
                                Icon(
                                    imageVector = Icons.Filled.Star,
                                    contentDescription = null,
                                    tint = AmazonAmber,
                                    modifier = Modifier
                                        .padding(horizontal = 2.dp)
                                        .size(13.dp)
                                )
                                Text(
                                    text = "| ${product.ratingCount} Ratings",
                                    fontSize = 11.sp,
                                    color = MKartMuted
                                )
                            }
                        }

                        // Zoom Hint Pill Bottom Right
                        Surface(
                            modifier = Modifier
                                .align(Alignment.BottomEnd)
                                .padding(12.dp)
                                .clip(RoundedCornerShape(8.dp))
                                .clickable {
                                    zoomImageUrl = StoreEngine.resolveImageUrl(images[pagerState.currentPage])
                                },
                            shape = RoundedCornerShape(8.dp),
                            color = MKartDark.copy(alpha = 0.78f)
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.ZoomIn,
                                    contentDescription = "Zoom",
                                    tint = Color.White,
                                    modifier = Modifier.size(14.dp)
                                )
                                Spacer(modifier = Modifier.width(4.dp))
                                Text("Tap to Zoom", color = Color.White, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                            }
                        }
                    }

                    // Dots & Thumbnails
                    if (images.size > 1) {
                        LazyRow(
                            contentPadding = PaddingValues(horizontal = 14.dp, vertical = 10.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            itemsIndexed(images) { idx, img ->
                                val selected = idx == pagerState.currentPage
                                Box(
                                    modifier = Modifier
                                        .size(58.dp)
                                        .clip(RoundedCornerShape(8.dp))
                                        .background(Color(0xFFF8FAFC))
                                        .border(
                                            width = if (selected) 2.dp else 1.dp,
                                            color = if (selected) MKartRed else MKartBorder,
                                            shape = RoundedCornerShape(8.dp)
                                        )
                                        .clickable {
                                            scope.launch { pagerState.animateScrollToPage(idx) }
                                        }
                                        .padding(4.dp)
                                ) {
                                    AsyncImage(
                                        model = StoreEngine.resolveImageUrl(img),
                                        contentDescription = "Thumb ${idx + 1}",
                                        modifier = Modifier.fillMaxSize(),
                                        contentScale = ContentScale.Fit
                                    )
                                }
                            }
                        }
                    }
                }
            }

            // 2. Title, Pricing & Savings Card
            item {
                Surface(color = Color.White, modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "${product.brand.uppercase(Locale.getDefault())} • ${product.category}",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = FlipkartBlue
                            )
                            Surface(
                                shape = RoundedCornerShape(6.dp),
                                color = if (product.isAvailable) MKartGreenBg else MKartRedBg
                            ) {
                                Text(
                                    text = if (product.isAvailable) "In Stock • Ready for Pickup" else "Out of Stock",
                                    color = if (product.isAvailable) MKartGreen else MKartRed,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                                )
                            }
                        }

                        Spacer(modifier = Modifier.height(6.dp))
                        Text(
                            text = product.title,
                            fontSize = 19.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = MKartDark,
                            lineHeight = 24.sp
                        )

                        Spacer(modifier = Modifier.height(10.dp))
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Text(
                                text = StoreEngine.formatPrice(product.sellingPrice),
                                fontSize = 24.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = MKartDark
                            )
                            if (product.mrp > product.sellingPrice) {
                                Text(
                                    text = StoreEngine.formatPrice(product.mrp),
                                    fontSize = 15.sp,
                                    color = MKartMuted,
                                    textDecoration = TextDecoration.LineThrough
                                )
                            }
                            if (product.discountPercent > 0) {
                                Surface(
                                    shape = RoundedCornerShape(6.dp),
                                    color = MKartGreenBg
                                ) {
                                    Text(
                                        text = "${product.discountPercent}% OFF",
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.ExtraBold,
                                        color = MKartGreen,
                                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                                    )
                                }
                            }
                        }
                        if (product.mrp > product.sellingPrice) {
                            val save = (product.mrp - product.sellingPrice).roundToInt()
                            Text(
                                text = "You Save ₹$save directly on this purchase! Inclusive of all taxes.",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = MKartGreen,
                                modifier = Modifier.padding(top = 4.dp)
                            )
                        }
                    }
                }
            }

            // 3. Available Store & Coupon Offers
            item {
                Surface(color = Color.White, modifier = Modifier.fillMaxWidth()) {
                    Column(
                        modifier = Modifier.padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(
                                imageVector = Icons.Filled.LocalOffer,
                                contentDescription = null,
                                tint = MKartRed,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(modifier = Modifier.width(6.dp))
                            Text(
                                text = "Available Store & Bank Offers",
                                fontSize = 15.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = MKartDark
                            )
                        }

                        if (product.offerTag.isNotBlank()) {
                            OfferBullet(title = "Featured Deal:", body = product.offerTag)
                        }
                        OfferBullet(
                            title = "App Coupon:",
                            body = "Use code MKART50 in Bag for ₹50 OFF on orders ₹599+, or UPI30 for ₹30 OFF on ₹349+."
                        )
                        OfferBullet(
                            title = "Combo Deal:",
                            body = "Buy any Case + Tempered Glass together for flat ₹50 off in-store."
                        )
                        OfferBullet(
                            title = "Free Fitting:",
                            body = "Bubble-free screen protector installation at our Gajuwaka shop."
                        )
                    }
                }
            }

            // 4. Delivery & Store Pickup Pincode Checker
            item {
                Surface(color = Color.White, modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(
                                imageVector = Icons.Filled.LocationOn,
                                contentDescription = null,
                                tint = FlipkartBlue,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(modifier = Modifier.width(6.dp))
                            Text(
                                text = "Check Delivery & Store Pickup",
                                fontSize = 15.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = MKartDark
                            )
                        }
                        Spacer(modifier = Modifier.height(10.dp))
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            OutlinedTextField(
                                value = pincodeInput,
                                onValueChange = {
                                    if (it.length <= 6 && it.all(Char::isDigit)) pincodeInput = it
                                },
                                placeholder = { Text("Enter 6-digit PIN") },
                                singleLine = true,
                                modifier = Modifier.weight(1f)
                            )
                            Button(
                                onClick = {
                                    pincodeResult = StoreEngine.checkPincode(pincodeInput, product.isAvailable)
                                },
                                colors = ButtonDefaults.buttonColors(containerColor = MKartDark),
                                modifier = Modifier.height(52.dp),
                                shape = RoundedCornerShape(10.dp)
                            ) {
                                Text("Check", fontWeight = FontWeight.Bold)
                            }
                        }

                        Spacer(modifier = Modifier.height(10.dp))
                        Surface(
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(10.dp),
                            color = if (pincodeResult.isValid) BlueTintBg else MKartRedBg
                        ) {
                            Column(modifier = Modifier.padding(12.dp)) {
                                Text(
                                    text = pincodeResult.headline,
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.ExtraBold,
                                    color = if (pincodeResult.isValid) FlipkartBlue else MKartRed
                                )
                                Spacer(modifier = Modifier.height(2.dp))
                                Text(
                                    text = pincodeResult.details,
                                    fontSize = 12.sp,
                                    color = MKartDark
                                )
                            }
                        }

                        Spacer(modifier = Modifier.height(10.dp))
                        OutlinedButton(
                            onClick = onCallStore,
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(10.dp)
                        ) {
                            Icon(Icons.Filled.Call, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(6.dp))
                            Text("Call Gajuwaka Store for Model Compatibility", fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }

            // 5. Key Highlights & Description
            if (product.highlights.isNotEmpty() || product.description.isNotBlank()) {
                item {
                    Surface(color = Color.White, modifier = Modifier.fillMaxWidth()) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Text(
                                text = "Key Highlights",
                                fontSize = 15.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = MKartDark
                            )
                            product.highlights.forEach { bullet ->
                                Row(verticalAlignment = Alignment.Top) {
                                    Icon(
                                        imageVector = Icons.Filled.CheckCircle,
                                        contentDescription = null,
                                        tint = MKartGreen,
                                        modifier = Modifier
                                            .padding(top = 2.dp)
                                            .size(15.dp)
                                    )
                                    Spacer(modifier = Modifier.width(8.dp))
                                    Text(
                                        text = bullet,
                                        fontSize = 13.sp,
                                        color = MKartDark,
                                        lineHeight = 18.sp
                                    )
                                }
                            }
                            if (product.description.isNotBlank()) {
                                HorizontalDivider(color = MKartBorder, modifier = Modifier.padding(vertical = 4.dp))
                                Text(
                                    text = product.description,
                                    fontSize = 13.sp,
                                    color = MKartMuted,
                                    lineHeight = 19.sp
                                )
                            }
                        }
                    }
                }
            }

            // 6. Specifications & Store Policy Table
            if (product.specs.isNotEmpty()) {
                item {
                    Surface(color = Color.White, modifier = Modifier.fillMaxWidth()) {
                        Column(modifier = Modifier.padding(16.dp)) {
                            Text(
                                text = "Specifications & Store Policies",
                                fontSize = 15.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = MKartDark
                            )
                            Spacer(modifier = Modifier.height(10.dp))
                            product.specs.entries.forEachIndexed { idx, (k, v) ->
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .background(if (idx % 2 == 0) MKartBg else Color.White)
                                        .padding(horizontal = 10.dp, vertical = 8.dp)
                                ) {
                                    Text(
                                        text = k,
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.SemiBold,
                                        color = MKartMuted,
                                        modifier = Modifier.weight(0.42f)
                                    )
                                    Text(
                                        text = v,
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.SemiBold,
                                        color = MKartDark,
                                        modifier = Modifier.weight(0.58f)
                                    )
                                }
                            }
                        }
                    }
                }
            }

            // 7. Similar Accessories Rail
            if (relatedProducts.isNotEmpty()) {
                item {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(Color.White)
                            .padding(vertical = 14.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Text(
                            text = "Similar Accessories",
                            fontSize = 16.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = MKartDark,
                            modifier = Modifier.padding(horizontal = 16.dp)
                        )
                        LazyRow(
                            contentPadding = PaddingValues(horizontal = 14.dp),
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            items(relatedProducts, key = { "rel_${it.id}" }) { rel ->
                                HorizontalProductRailCard(
                                    product = rel,
                                    inCartQty = cartQuantities[rel.id] ?: 0,
                                    onOpenDetail = { onOpenRelated(rel) },
                                    onAddToCart = { onAddRelatedToCart(rel) }
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    // Pinch-to-Zoom Lightbox Dialog
    if (zoomImageUrl != null) {
        var scale by remember { mutableFloatStateOf(1f) }
        var offset by remember { mutableStateOf(Offset.Zero) }

        Dialog(
            onDismissRequest = { zoomImageUrl = null },
            properties = DialogProperties(usePlatformDefaultWidth = false)
        ) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color.Black.copy(alpha = 0.94f))
                    .pointerInput(Unit) {
                        detectTransformGestures { _, pan, zoom, _ ->
                            val nextScale = (scale * zoom).coerceIn(1f, 4f)
                            scale = nextScale
                            offset = if (nextScale > 1f) offset + pan else Offset.Zero
                        }
                    }
            ) {
                AsyncImage(
                    model = zoomImageUrl,
                    contentDescription = product.title,
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(20.dp)
                        .graphicsLayer(
                            scaleX = scale,
                            scaleY = scale,
                            translationX = offset.x,
                            translationY = offset.y
                        ),
                    contentScale = ContentScale.Fit
                )
                IconButton(
                    onClick = { zoomImageUrl = null },
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .padding(16.dp)
                        .clip(CircleShape)
                        .background(Color.White.copy(alpha = 0.16f))
                ) {
                    Icon(
                        imageVector = Icons.Filled.Close,
                        contentDescription = "Close Zoom",
                        tint = Color.White
                    )
                }
                Text(
                    text = "Pinch to zoom • Drag to pan",
                    color = Color.White.copy(alpha = 0.7f),
                    fontSize = 12.sp,
                    modifier = Modifier
                        .align(Alignment.BottomCenter)
                        .padding(bottom = 24.dp)
                )
            }
        }
    }
}

@Composable
private fun OfferBullet(title: String, body: String) {
    Row(verticalAlignment = Alignment.Top) {
        Surface(
            shape = CircleShape,
            color = MKartGreenBg,
            modifier = Modifier
                .padding(top = 4.dp)
                .size(8.dp)
        ) {}
        Spacer(modifier = Modifier.width(8.dp))
        Column {
            Text(text = title, fontSize = 12.sp, fontWeight = FontWeight.Bold, color = MKartDark)
            Text(text = body, fontSize = 12.sp, color = MKartMuted, lineHeight = 17.sp)
        }
    }
}
