package com.mkart.store.ui.screens

import androidx.compose.animation.animateContentSize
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
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Bolt
import androidx.compose.material.icons.filled.Campaign
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Storefront
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material.icons.filled.Verified
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.mkart.store.shared.FilterCriteria
import com.mkart.store.shared.HeroBanner
import com.mkart.store.shared.RemoteAppConfig
import com.mkart.store.shared.StoreConfig
import com.mkart.store.shared.StoreEngine
import com.mkart.store.shared.StoreProduct
import com.mkart.store.ui.components.FilterSortBottomSheet
import com.mkart.store.ui.components.HorizontalProductRailCard
import com.mkart.store.ui.components.ShimmerProductGrid
import com.mkart.store.ui.components.StoreProductGridCard
import com.mkart.store.ui.theme.AmazonAmber
import com.mkart.store.ui.theme.DealYellowBg
import com.mkart.store.ui.theme.FlipkartBlue
import com.mkart.store.ui.theme.MKartBg
import com.mkart.store.ui.theme.MKartBorder
import com.mkart.store.ui.theme.MKartDark
import com.mkart.store.ui.theme.MKartGreen
import com.mkart.store.ui.theme.MKartMuted
import com.mkart.store.ui.theme.MKartRed
import com.mkart.store.ui.theme.MKartRedBg
import kotlinx.coroutines.delay

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun HomeScreen(
    allProducts: List<StoreProduct>,
    filteredProducts: List<StoreProduct>,
    isLoading: Boolean,
    loadError: String?,
    isOfflineCached: Boolean,
    criteria: FilterCriteria,
    selectedPincode: String,
    wishlistIds: Set<String>,
    cartQuantities: Map<String, Int>,
    onRefresh: () -> Unit,
    onOpenSearch: () -> Unit,
    onClearQuery: () -> Unit,
    onUpdateCriteria: (FilterCriteria) -> Unit,
    onSelectCategory: (String) -> Unit,
    onSelectBudgetChip: (Double?, Int?) -> Unit,
    onResetFilters: () -> Unit,
    onUpdatePincode: (String) -> Unit,
    onOpenProduct: (StoreProduct) -> Unit,
    onToggleWishlist: (StoreProduct) -> Unit,
    onAddToCart: (StoreProduct) -> Unit,
    onDecrementCart: (StoreProduct) -> Unit,
    appConfig: RemoteAppConfig = RemoteAppConfig(),
    modifier: Modifier = Modifier
) {
    var showFilterSheet by remember { mutableStateOf(false) }
    var showPincodeDialog by remember { mutableStateOf(false) }

    val flashDeals = remember(allProducts) {
        allProducts
            .filter { it.isAvailable && it.discountPercent >= 35 }
            .sortedByDescending { it.discountPercent }
            .take(8)
    }
    val productRows = remember(filteredProducts) { filteredProducts.chunked(2) }
    val pincodeEstimate = remember(selectedPincode) { StoreEngine.checkPincode(selectedPincode, true) }

    LazyColumn(
        modifier = modifier
            .fillMaxSize()
            .background(MKartBg),
        contentPadding = PaddingValues(bottom = 24.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // 1. Flipkart-style Delivery Location Bar
        item {
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable { showPincodeDialog = true },
                color = Color(0xFFEFF6FF)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 14.dp, vertical = 9.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(
                        imageVector = Icons.Filled.LocationOn,
                        contentDescription = null,
                        tint = FlipkartBlue,
                        modifier = Modifier.size(16.dp)
                    )
                    Spacer(modifier = Modifier.width(6.dp))
                    Text(
                        text = if (pincodeEstimate.isVizagExpress) {
                            "Vizag Express ($selectedPincode) • 15m Pickup / Same-Day"
                        } else {
                            "Delivering to $selectedPincode • 2-3 Day Courier"
                        },
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = MKartDark,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f)
                    )
                    Text(
                        text = "Change",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        color = FlipkartBlue
                    )
                    Icon(
                        imageVector = Icons.Filled.KeyboardArrowDown,
                        contentDescription = null,
                        tint = FlipkartBlue,
                        modifier = Modifier.size(16.dp)
                    )
                }
            }
        }

        // 1b. Live Store Status / Admin Announcement Banner
        if (!appConfig.storeOpen) {
            item {
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 12.dp),
                    shape = RoundedCornerShape(12.dp),
                    color = MKartRedBg,
                    border = BorderStroke(1.dp, MKartRed.copy(alpha = 0.4f))
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Schedule,
                            contentDescription = null,
                            tint = MKartRed,
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "Store Currently Closed for Instant Pickup",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = MKartRed
                            )
                            Text(
                                text = "Orders placed now will be processed when store reopens (${appConfig.storeTimings.ifBlank { StoreConfig.STORE_TIMINGS }})",
                                fontSize = 11.sp,
                                color = MKartDark
                            )
                        }
                    }
                }
            }
        } else if (appConfig.announcementBanner.isNotBlank()) {
            item {
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 12.dp),
                    shape = RoundedCornerShape(12.dp),
                    color = DealYellowBg,
                    border = BorderStroke(1.dp, AmazonAmber.copy(alpha = 0.55f))
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Campaign,
                            contentDescription = null,
                            tint = MKartRed,
                            modifier = Modifier.size(17.dp)
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(
                            text = appConfig.announcementBanner,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            color = MKartDark,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
            }
        }

        // 2. Active Search Chip (shown only after searching from the top header search icon)
        if (criteria.query.isNotBlank()) {
            item {
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 12.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .clickable(onClick = onOpenSearch),
                    shape = RoundedCornerShape(10.dp),
                    color = Color.White,
                    border = BorderStroke(1.dp, MKartRed.copy(alpha = 0.35f))
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 12.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Search,
                            contentDescription = "Search",
                            tint = MKartRed,
                            modifier = Modifier.size(16.dp)
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(
                            text = "Showing results for \"${criteria.query}\"",
                            fontSize = 12.sp,
                            color = MKartDark,
                            fontWeight = FontWeight.SemiBold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f)
                        )
                        IconButton(
                            onClick = onClearQuery,
                            modifier = Modifier.size(24.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Close,
                                contentDescription = "Clear search",
                                tint = MKartMuted,
                                modifier = Modifier.size(15.dp)
                            )
                        }
                    }
                }
            }
        }

        // 3. Offline / Error Banner (when fetch fails)
        if (loadError != null) {
            item {
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 12.dp),
                    shape = RoundedCornerShape(12.dp),
                    color = if (isOfflineCached) DealYellowBg else MKartRedBg,
                    border = BorderStroke(1.dp, if (isOfflineCached) AmazonAmber else MKartRed)
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = if (isOfflineCached) {
                                    "Showing saved catalog (offline mode)"
                                } else {
                                    "Could not reach MKart Store"
                                },
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                                color = MKartDark
                            )
                            Text(
                                text = loadError,
                                fontSize = 11.sp,
                                color = MKartMuted,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                        TextButton(onClick = onRefresh) {
                            Icon(Icons.Filled.Refresh, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(modifier = Modifier.width(4.dp))
                            Text("Retry", fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }

        // 4. Auto-Scrolling Hero Deal Carousel
        if (criteria.query.isBlank() && criteria.category == "All" && criteria.maxPrice == null) {
            item {
                HeroDealCarousel(
                    banners = appConfig.heroBanners.ifEmpty { StoreConfig.HERO_BANNERS },
                    onBannerClick = { banner -> onSelectCategory(banner.targetCategory) }
                )
            }

            // 6. Store Trust Strip
            item {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 12.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    TrustPill(
                        icon = Icons.Filled.Bolt,
                        label = "15m Pickup",
                        tint = FlipkartBlue,
                        modifier = Modifier.weight(1f)
                    )
                    TrustPill(
                        icon = Icons.Filled.Storefront,
                        label = "Gajuwaka Shop",
                        tint = MKartRed,
                        modifier = Modifier.weight(1f)
                    )
                    TrustPill(
                        icon = Icons.Filled.Verified,
                        label = "Best Prices",
                        tint = MKartGreen,
                        modifier = Modifier.weight(1f)
                    )
                }
            }
        }

        // 8. Flash Deals Horizontal Rail (only on default browse)
        if (flashDeals.isNotEmpty() && criteria.query.isBlank() && criteria.category == "All" && criteria.maxPrice == null) {
            item {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 14.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(
                                imageVector = Icons.Filled.Bolt,
                                contentDescription = null,
                                tint = MKartRed,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(modifier = Modifier.width(4.dp))
                            Text(
                                text = "Top Steal Deals",
                                fontSize = 16.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = MKartDark
                            )
                        }
                        Text(
                            text = "40%+ OFF",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = MKartRed,
                            modifier = Modifier.clickable { onSelectBudgetChip(null, 40) }
                        )
                    }

                    LazyRow(
                        contentPadding = PaddingValues(horizontal = 12.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        items(flashDeals, key = { "flash_${it.id}" }) { product ->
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

        // 9. Catalog Header + Sort Trigger
        item {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 14.dp, vertical = 2.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column {
                    Text(
                        text = if (criteria.category == "All") "Explore Accessories" else criteria.category,
                        fontSize = 17.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = MKartDark
                    )
                    Text(
                        text = "${filteredProducts.size} items • ${criteria.sortOption.label}",
                        fontSize = 11.sp,
                        color = MKartMuted
                    )
                }

                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    if (criteria.activeFilterCount > 0 || criteria.query.isNotBlank()) {
                        OutlinedButton(
                            onClick = onResetFilters,
                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 0.dp),
                            modifier = Modifier.height(32.dp)
                        ) {
                            Text("Reset", fontSize = 11.sp, color = MKartRed)
                        }
                    }
                    Surface(
                        modifier = Modifier
                            .height(32.dp)
                            .clip(RoundedCornerShape(8.dp))
                            .clickable { showFilterSheet = true },
                        shape = RoundedCornerShape(8.dp),
                        color = Color.White,
                        border = BorderStroke(1.dp, MKartBorder)
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Tune,
                                contentDescription = null,
                                tint = MKartDark,
                                modifier = Modifier.size(14.dp)
                            )
                            Spacer(modifier = Modifier.width(4.dp))
                            Text("Sort & Filter", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = MKartDark)
                        }
                    }
                }
            }
        }

        // 11. Loading Skeleton / Empty State / 2-Column Product Grid
        if (isLoading && allProducts.isEmpty()) {
            item {
                ShimmerProductGrid()
            }
        } else if (filteredProducts.isEmpty()) {
            item {
                Surface(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 14.dp),
                    shape = RoundedCornerShape(16.dp),
                    color = Color.White,
                    border = BorderStroke(1.dp, MKartBorder)
                ) {
                    Column(
                        modifier = Modifier.padding(24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Text(
                            text = "No matching accessories found",
                            fontSize = 16.sp,
                            fontWeight = FontWeight.Bold,
                            color = MKartDark
                        )
                        Spacer(modifier = Modifier.height(6.dp))
                        Text(
                            text = "Try clearing your search or budget filters to see all MKart products.",
                            fontSize = 13.sp,
                            color = MKartMuted,
                            textAlign = TextAlign.Center
                        )
                        Spacer(modifier = Modifier.height(14.dp))
                        Button(
                            onClick = onResetFilters,
                            colors = ButtonDefaults.buttonColors(containerColor = MKartRed)
                        ) {
                            Text("Show All Products", fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        } else {
            items(productRows, key = { row -> row.joinToString("_") { it.id } }) { rowProducts ->
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 12.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    rowProducts.forEach { product ->
                        StoreProductGridCard(
                            product = product,
                            isWishlisted = wishlistIds.contains(product.id),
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

    if (showFilterSheet) {
        FilterSortBottomSheet(
            currentCriteria = criteria,
            onApply = {
                onUpdateCriteria(it)
                showFilterSheet = false
            },
            onDismiss = { showFilterSheet = false }
        )
    }

    if (showPincodeDialog) {
        var pinInput by remember { mutableStateOf(selectedPincode) }
        AlertDialog(
            onDismissRequest = { showPincodeDialog = false },
            title = { Text("Check Delivery & Pickup", fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = "Enter your 6-digit PIN code. Vizag (530xxx) qualifies for 15-Min Store Pickup & Same-Day delivery.",
                        fontSize = 13.sp,
                        color = MKartMuted
                    )
                    OutlinedTextField(
                        value = pinInput,
                        onValueChange = { if (it.length <= 6 && it.all(Char::isDigit)) pinInput = it },
                        label = { Text("6-Digit PIN Code") },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        if (pinInput.length == 6) {
                            onUpdatePincode(pinInput)
                            showPincodeDialog = false
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = MKartRed)
                ) {
                    Text("Apply")
                }
            },
            dismissButton = {
                TextButton(onClick = { showPincodeDialog = false }) {
                    Text("Cancel")
                }
            }
        )
    }
}

@Composable
private fun HeroDealCarousel(
    banners: List<HeroBanner>,
    onBannerClick: (HeroBanner) -> Unit
) {
    val pagerState = rememberPagerState(pageCount = { banners.size })

    LaunchedEffect(banners.size) {
        while (true) {
            delay(4200)
            val next = (pagerState.currentPage + 1) % banners.size
            pagerState.animateScrollToPage(next)
        }
    }

    Column(
        modifier = Modifier.fillMaxWidth(),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        HorizontalPager(
            state = pagerState,
            contentPadding = PaddingValues(horizontal = 12.dp),
            pageSpacing = 10.dp,
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier
                .fillMaxWidth()
                .animateContentSize()
        ) { page ->
            val banner = banners[page]
            val isImageOnlyBanner = banner.imageOnly || (banner.title.isBlank() && banner.subtitle.isBlank())
            if (isImageOnlyBanner) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .wrapContentHeight()
                        .clip(RoundedCornerShape(16.dp))
                        .clickable { onBannerClick(banner) }
                ) {
                    AsyncImage(
                        model = StoreEngine.resolveImageUrl(banner.imagePath),
                        contentDescription = null,
                        modifier = Modifier
                            .fillMaxWidth()
                            .wrapContentHeight()
                            .heightIn(min = 100.dp, max = 420.dp),
                        contentScale = ContentScale.Fit
                    )
                }
            } else {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(156.dp)
                        .clip(RoundedCornerShape(16.dp))
                        .background(
                            Brush.horizontalGradient(
                                colors = listOf(
                                    Color(banner.gradientStartHex),
                                    Color(banner.gradientEndHex)
                                )
                            )
                        )
                        .clickable { onBannerClick(banner) }
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(16.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                    Column(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.Center
                    ) {
                        Surface(
                            shape = RoundedCornerShape(6.dp),
                            color = Color.White.copy(alpha = 0.18f)
                        ) {
                            Text(
                                text = banner.tag,
                                color = Color.White,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.ExtraBold,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                            )
                        }
                        Spacer(modifier = Modifier.height(6.dp))
                        Text(
                            text = banner.title,
                            color = Color.White,
                            fontSize = 19.sp,
                            fontWeight = FontWeight.ExtraBold,
                            lineHeight = 23.sp,
                            maxLines = 2
                        )
                        Spacer(modifier = Modifier.height(4.dp))
                        Text(
                            text = banner.subtitle,
                            color = Color.White.copy(alpha = 0.88f),
                            fontSize = 11.sp,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis
                        )
                        Spacer(modifier = Modifier.height(8.dp))
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = Color.White
                        ) {
                            Text(
                                text = "${banner.ctaText} →",
                                color = MKartDark,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.ExtraBold,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                            )
                        }
                    }

                    Spacer(modifier = Modifier.width(8.dp))
                    AsyncImage(
                        model = StoreEngine.resolveImageUrl(banner.imagePath),
                        contentDescription = banner.title,
                        modifier = Modifier
                            .size(106.dp)
                            .clip(RoundedCornerShape(12.dp))
                            .background(Color.White.copy(alpha = 0.12f))
                            .padding(8.dp),
                        contentScale = ContentScale.Fit
                    )
                    }
                }
            }
        }

        Spacer(modifier = Modifier.height(8.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            repeat(banners.size) { idx ->
                val active = pagerState.currentPage == idx
                Box(
                    modifier = Modifier
                        .height(6.dp)
                        .width(if (active) 20.dp else 6.dp)
                        .clip(CircleShape)
                        .background(if (active) MKartRed else MKartBorder)
                )
            }
        }
    }
}

@Composable
private fun TrustPill(
    icon: ImageVector,
    label: String,
    tint: Color,
    modifier: Modifier = Modifier
) {
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(10.dp),
        color = Color.White,
        border = BorderStroke(1.dp, MKartBorder)
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.Center
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = tint,
                modifier = Modifier.size(14.dp)
            )
            Spacer(modifier = Modifier.width(4.dp))
            Text(
                text = label,
                fontSize = 10.sp,
                fontWeight = FontWeight.Bold,
                color = MKartDark,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}
