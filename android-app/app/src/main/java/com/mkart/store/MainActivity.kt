package com.mkart.store

import android.Manifest
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectVerticalDragGestures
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
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Bolt
import androidx.compose.material.icons.filled.Category
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.LocalFireDepartment
import androidx.compose.material.icons.filled.LocalOffer
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.ShoppingBag
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material.icons.outlined.Category
import androidx.compose.material.icons.outlined.FavoriteBorder
import androidx.compose.material.icons.outlined.Home
import androidx.compose.material.icons.outlined.LocalFireDepartment
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.ShoppingBag
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.viewmodel.compose.viewModel
import coil.compose.AsyncImage
import com.mkart.store.notifications.MKartNotificationHelper
import com.mkart.store.shared.StoreConfig
import com.mkart.store.shared.StoreEngine
import com.mkart.store.shared.StoreProduct
import com.mkart.store.ui.screens.AccountScreen
import com.mkart.store.ui.screens.CartScreen
import com.mkart.store.ui.screens.CategoriesScreen
import com.mkart.store.ui.screens.CheckoutScreen
import com.mkart.store.ui.screens.HomeScreen
import com.mkart.store.ui.screens.ProductDetailScreen
import com.mkart.store.ui.screens.TrendingScreen
import com.mkart.store.ui.theme.FlipkartBlue
import com.mkart.store.ui.theme.MKartBg
import com.mkart.store.ui.theme.MKartBorder
import com.mkart.store.ui.theme.MKartDark
import com.mkart.store.ui.theme.MKartGreen
import com.mkart.store.ui.theme.MKartMuted
import com.mkart.store.ui.theme.MKartRed
import com.mkart.store.ui.theme.MKartRedBg
import com.mkart.store.ui.theme.MKartStoreTheme
import com.mkart.store.ui.theme.MyntraPink
import kotlinx.coroutines.delay

class MainActivity : ComponentActivity() {
    private val pendingNotificationTargetState = mutableStateOf<String?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        extractNotificationTarget(intent)
        setContent {
            MKartStoreTheme {
                MKartStoreRoot(
                    pendingNotificationTarget = pendingNotificationTargetState.value,
                    onConsumeNotificationTarget = { pendingNotificationTargetState.value = null }
                )
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        extractNotificationTarget(intent)
    }

    private fun extractNotificationTarget(intent: Intent?) {
        val target = intent?.getStringExtra(MKartNotificationHelper.EXTRA_NOTIFICATION_TARGET)
        if (!target.isNullOrBlank()) {
            pendingNotificationTargetState.value = target
            intent.removeExtra(MKartNotificationHelper.EXTRA_NOTIFICATION_TARGET)
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MKartStoreRoot(
    viewModel: MKartViewModel = viewModel(),
    pendingNotificationTarget: String? = null,
    onConsumeNotificationTarget: () -> Unit = {}
) {
    val state by viewModel.uiState.collectAsState()
    val snackbarHostState = remember { SnackbarHostState() }
    var showLaunchSplash by remember { mutableStateOf(true) }
    val context = LocalContext.current
    var hasNotificationPermission by remember {
        mutableStateOf(MKartNotificationHelper.hasSystemPermission(context))
    }
    val permissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { granted ->
        hasNotificationPermission = granted || MKartNotificationHelper.hasSystemPermission(context)
        if (granted) {
            viewModel.toggleSystemNotifications(true)
        }
    }

    LaunchedEffect(Unit) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            !MKartNotificationHelper.hasSystemPermission(context)
        ) {
            permissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
    }

    LaunchedEffect(pendingNotificationTarget) {
        if (!pendingNotificationTarget.isNullOrBlank()) {
            viewModel.handleDynamicPillAction(pendingNotificationTarget)
            onConsumeNotificationTarget()
        }
    }
    val lifecycleOwner = LocalLifecycleOwner.current

    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                hasNotificationPermission = MKartNotificationHelper.hasSystemPermission(context)
                viewModel.syncInBackground()
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
        }
    }

    LaunchedEffect(Unit) {
        delay(2000)
        showLaunchSplash = false
    }

    LaunchedEffect(Unit) {
        viewModel.messages.collect { msg ->
            snackbarHostState.showSnackbar(msg)
        }
    }

    val filteredProducts = remember(state.products, state.criteria) {
        StoreEngine.filterAndSortProducts(state.products, state.criteria)
    }
    val cartQuantities = remember(state.cartItems) {
        state.cartItems.associate { it.productId to it.quantity }
    }
    val totalCartCount = remember(state.cartItems) {
        state.cartItems.sumOf { it.quantity }
    }
    val wishlistProducts = remember(state.products, state.wishlistIds) {
        state.products.filter { state.wishlistIds.contains(it.id) }
    }
    val recentlyViewedProducts = remember(state.products, state.recentlyViewedIds) {
        val byId = state.products.associateBy { it.id }
        state.recentlyViewedIds.mapNotNull { byId[it] }
    }

    // System Back Handling for Modal Overlays
    BackHandler(
        enabled = state.isSearchSheetOpen ||
            state.checkoutItems != null ||
            state.activeDetailProduct != null ||
            state.selectedTab != MainTab.HOME
    ) {
        when {
            state.isSearchSheetOpen -> viewModel.openSearchOverlay(false)
            state.checkoutItems != null -> viewModel.closeCheckout()
            state.activeDetailProduct != null -> viewModel.closeProductDetail()
            state.selectedTab != MainTab.HOME -> viewModel.selectTab(MainTab.HOME)
        }
    }

    val checkoutItems = state.checkoutItems
    val detailProduct = state.activeDetailProduct

    Box(modifier = Modifier.fillMaxSize()) {
        when {
        state.isSearchSheetOpen -> {
            SearchOverlayScreen(
                initialQuery = state.criteria.query,
                allProducts = state.products,
                recentSearches = state.recentSearches,
                onBack = { viewModel.openSearchOverlay(false) },
                onSubmitSearch = { viewModel.submitSearchQuery(it) },
                onClearHistory = { viewModel.clearSearchHistory() },
                onOpenProduct = { viewModel.openProductDetail(it) }
            )
        }

        checkoutItems != null -> {
            CheckoutScreen(
                items = checkoutItems,
                savedAddresses = state.savedAddresses,
                appliedCouponCode = if (state.checkoutWasFromCart) state.appliedCouponCode else "",
                merchantUpiId = state.appConfig.merchantUpiId.ifBlank { StoreConfig.DEFAULT_MERCHANT_UPI_ID },
                availableCoupons = state.appConfig.coupons,
                merchantCode = state.appConfig.merchantCode.ifBlank { StoreConfig.DEFAULT_MERCHANT_CODE },
                storeAddress = state.appConfig.storeAddress,
                cloudOrders = state.cloudOrders,
                onBack = { viewModel.closeCheckout() },
                onSaveAddress = { viewModel.saveAddress(it) },
                onLaunchUpiApp = { uri -> viewModel.actions.openUpiApp(uri) },
                onPreSubmitUpiOrder = { viewModel.preSubmitPendingUpiOrder(it) },
                onPollCloudOrders = { phone -> viewModel.pollCloudOrdersForCheckout(phone) },
                onCompleteVerifiedOrder = { viewModel.completeVerifiedCheckoutOrder(it) },
                onPlaceOrder = { viewModel.placeOrder(it) },
                onSendWhatsApp = { order ->
                    val rawWa = state.appConfig.whatsappNumber.ifBlank { StoreConfig.WHATSAPP_NUMBER }
                    val wa = rawWa.filter { it.isDigit() }.ifBlank { StoreConfig.WHATSAPP_NUMBER }
                    val msg = StoreEngine.formatWhatsAppOrderMessage(order)
                    viewModel.actions.openUrl("https://wa.me/$wa?text=${StoreEngine.urlEncode(msg)}")
                },
                onDoneToOrders = { viewModel.finishCheckoutToOrders() },
                onMessage = { viewModel.emitMessage(it) }
            )
        }

        detailProduct != null -> {
            ProductDetailScreen(
                product = detailProduct,
                allProducts = state.products,
                isWishlisted = state.wishlistIds.contains(detailProduct.id),
                inCartQty = cartQuantities[detailProduct.id] ?: 0,
                defaultPincode = state.selectedPincode,
                cartQuantities = cartQuantities,
                onBack = { viewModel.closeProductDetail() },
                onToggleWishlist = { viewModel.toggleWishlist(detailProduct) },
                onAddToCart = { viewModel.addToCart(detailProduct) },
                onBuyNow = { viewModel.startSingleBuyNow(detailProduct) },
                onGoToBag = { viewModel.selectTab(MainTab.CART) },
                onOpenRelated = { viewModel.openProductDetail(it) },
                onAddRelatedToCart = { viewModel.addToCart(it) },
                onShareProduct = { viewModel.shareProduct(detailProduct) },
                onCallStore = { viewModel.actions.callStore() }
            )
        }

        else -> {
            Scaffold(
                containerColor = MKartBg,
                snackbarHost = { SnackbarHost(snackbarHostState) },
                topBar = {
                    TopAppBar(
                        colors = TopAppBarDefaults.topAppBarColors(
                            containerColor = MKartDark,
                            titleContentColor = Color.White,
                            actionIconContentColor = Color.White
                        ),
                        title = {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Image(
                                    painter = painterResource(id = R.drawable.mkart_logo),
                                    contentDescription = "MKart Logo",
                                    modifier = Modifier
                                        .size(34.dp)
                                        .clip(RoundedCornerShape(8.dp)),
                                    contentScale = ContentScale.Fit
                                )
                                Spacer(modifier = Modifier.width(9.dp))
                                Column {
                                    Text(
                                        text = buildAnnotatedString {
                                            withStyle(
                                                SpanStyle(
                                                    color = Color.White,
                                                    fontWeight = FontWeight.ExtraBold
                                                )
                                            ) {
                                                append("Mkart")
                                            }
                                            withStyle(
                                                SpanStyle(
                                                    color = MKartRed,
                                                    fontWeight = FontWeight.ExtraBold
                                                )
                                            ) {
                                                append(".")
                                            }
                                        },
                                        fontSize = 18.sp,
                                        maxLines = 1
                                    )
                                    Text(
                                        text = "Mobile Accessories & Gadgets",
                                        fontSize = 10.sp,
                                        color = Color.White.copy(alpha = 0.72f),
                                        maxLines = 1
                                    )
                                }
                            }
                        },
                        actions = {
                            IconButton(onClick = { viewModel.openSearchOverlay(true) }) {
                                Icon(Icons.Filled.Search, contentDescription = "Search")
                            }
                            IconButton(onClick = { viewModel.selectTab(MainTab.ACCOUNT) }) {
                                BadgedBox(
                                    badge = {
                                        if (state.wishlistIds.isNotEmpty()) {
                                            Badge(containerColor = MyntraPink) {
                                                Text("${state.wishlistIds.size}", color = Color.White)
                                            }
                                        }
                                    }
                                ) {
                                    Icon(
                                        imageVector = if (state.wishlistIds.isNotEmpty()) {
                                            Icons.Filled.Favorite
                                        } else {
                                            Icons.Outlined.FavoriteBorder
                                        },
                                        contentDescription = "Wishlist"
                                    )
                                }
                            }
                        }
                    )
                },
                bottomBar = {
                    NavigationBar(
                        containerColor = Color.White,
                        tonalElevation = 4.dp
                    ) {
                        val navColors = NavigationBarItemDefaults.colors(
                            selectedIconColor = MKartRed,
                            selectedTextColor = MKartRed,
                            indicatorColor = MKartRedBg,
                            unselectedIconColor = MKartMuted,
                            unselectedTextColor = MKartMuted
                        )

                        NavigationBarItem(
                            selected = state.selectedTab == MainTab.HOME,
                            onClick = { viewModel.selectTab(MainTab.HOME) },
                            icon = {
                                Icon(
                                    imageVector = if (state.selectedTab == MainTab.HOME) Icons.Filled.Home else Icons.Outlined.Home,
                                    contentDescription = "Home"
                                )
                            },
                            label = { Text("Home", fontSize = 11.sp, fontWeight = FontWeight.SemiBold) },
                            colors = navColors
                        )
                        NavigationBarItem(
                            selected = state.selectedTab == MainTab.CATEGORIES,
                            onClick = { viewModel.selectTab(MainTab.CATEGORIES) },
                            icon = {
                                Icon(
                                    imageVector = if (state.selectedTab == MainTab.CATEGORIES) Icons.Filled.Category else Icons.Outlined.Category,
                                    contentDescription = "Categories"
                                )
                            },
                            label = { Text("Categories", fontSize = 11.sp, fontWeight = FontWeight.SemiBold) },
                            colors = navColors
                        )
                        NavigationBarItem(
                            selected = state.selectedTab == MainTab.TRENDING,
                            onClick = { viewModel.selectTab(MainTab.TRENDING) },
                            icon = {
                                Icon(
                                    imageVector = if (state.selectedTab == MainTab.TRENDING) Icons.Filled.LocalFireDepartment else Icons.Outlined.LocalFireDepartment,
                                    contentDescription = "Trending"
                                )
                            },
                            label = { Text("Trending", fontSize = 11.sp, fontWeight = FontWeight.SemiBold) },
                            colors = navColors
                        )
                        NavigationBarItem(
                            selected = state.selectedTab == MainTab.CART,
                            onClick = { viewModel.selectTab(MainTab.CART) },
                            icon = {
                                BadgedBox(
                                    badge = {
                                        if (totalCartCount > 0) {
                                            Badge(containerColor = MKartRed) {
                                                Text("$totalCartCount", color = Color.White)
                                            }
                                        }
                                    }
                                ) {
                                    Icon(
                                        imageVector = if (state.selectedTab == MainTab.CART) Icons.Filled.ShoppingBag else Icons.Outlined.ShoppingBag,
                                        contentDescription = "Bag"
                                    )
                                }
                            },
                            label = { Text("Bag", fontSize = 11.sp, fontWeight = FontWeight.SemiBold) },
                            colors = navColors
                        )
                        NavigationBarItem(
                            selected = state.selectedTab == MainTab.ACCOUNT,
                            onClick = { viewModel.selectTab(MainTab.ACCOUNT) },
                            icon = {
                                Icon(
                                    imageVector = if (state.selectedTab == MainTab.ACCOUNT) Icons.Filled.Person else Icons.Outlined.Person,
                                    contentDescription = "Account"
                                )
                            },
                            label = { Text("Account", fontSize = 11.sp, fontWeight = FontWeight.SemiBold) },
                            colors = navColors
                        )
                    }
                }
            ) { innerPadding ->
                val pendingUpdate = state.availableUpdateConfig?.takeIf {
                    it.latestVersionCode > state.updatePromptDismissedVersion
                }
                Column(modifier = Modifier.padding(innerPadding).fillMaxSize()) {
                    if (pendingUpdate != null) {
                        Surface(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 12.dp, vertical = 6.dp),
                            shape = RoundedCornerShape(12.dp),
                            color = Color(0xFFEFF6FF),
                            border = BorderStroke(1.dp, Color(0xFF2874F0))
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 12.dp, vertical = 8.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = "New App Update v${pendingUpdate.latestVersionName} Ready",
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.ExtraBold,
                                        color = MKartDark
                                    )
                                    Text(
                                        text = pendingUpdate.updateNotes.ifBlank {
                                            "Auto-downloaded in background • Tap Install to update"
                                        },
                                        fontSize = 11.sp,
                                        color = MKartMuted,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                                TextButton(onClick = { viewModel.downloadAndInstallUpdate(pendingUpdate) }) {
                                    Text("Install", fontWeight = FontWeight.ExtraBold, color = Color(0xFF2874F0))
                                }
                                IconButton(
                                    onClick = { viewModel.dismissUpdatePrompt() },
                                    modifier = Modifier.size(28.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.Filled.Close,
                                        contentDescription = "Dismiss update banner",
                                        tint = MKartMuted,
                                        modifier = Modifier.size(16.dp)
                                    )
                                }
                            }
                        }
                    }

                    val contentModifier = Modifier.weight(1f)
                    when (state.selectedTab) {
                    MainTab.HOME -> {
                        HomeScreen(
                            allProducts = state.products,
                            filteredProducts = filteredProducts,
                            isLoading = state.isLoadingProducts,
                            loadError = state.loadError,
                            isOfflineCached = state.isOfflineCached,
                            criteria = state.criteria,
                            selectedPincode = state.selectedPincode,
                            wishlistIds = state.wishlistIds,
                            cartQuantities = cartQuantities,
                            onRefresh = { viewModel.refreshStoreProducts(notify = true) },
                            onOpenSearch = { viewModel.openSearchOverlay(true) },
                            onClearQuery = { viewModel.submitSearchQuery("") },
                            onUpdateCriteria = { viewModel.updateCriteria(it) },
                            onSelectCategory = { viewModel.selectCategoryAndBrowse(it) },
                            onSelectBudgetChip = { maxPrice, minDiscount ->
                                viewModel.applyBudgetFilter(maxPrice, minDiscount)
                            },
                            onResetFilters = { viewModel.resetFilters() },
                            onUpdatePincode = { viewModel.updatePincode(it) },
                            onOpenProduct = { viewModel.openProductDetail(it) },
                            onToggleWishlist = { viewModel.toggleWishlist(it) },
                            onAddToCart = { viewModel.addToCart(it) },
                            onDecrementCart = { product ->
                                val currentQty = cartQuantities[product.id] ?: 0
                                viewModel.updateCartItemQuantity(product.id, currentQty - 1)
                            },
                            appConfig = state.appConfig,
                            modifier = contentModifier
                        )
                    }

                    MainTab.CATEGORIES -> {
                        CategoriesScreen(
                            allProducts = state.products,
                            selectedCategory = state.criteria.category,
                            wishlistIds = state.wishlistIds,
                            cartQuantities = cartQuantities,
                            onSelectCategory = { viewModel.selectCategoryAndBrowse(it) },
                            onOpenProduct = { viewModel.openProductDetail(it) },
                            onToggleWishlist = { viewModel.toggleWishlist(it) },
                            onAddToCart = { viewModel.addToCart(it) },
                            onDecrementCart = { product ->
                                val currentQty = cartQuantities[product.id] ?: 0
                                viewModel.updateCartItemQuantity(product.id, currentQty - 1)
                            },
                            modifier = contentModifier
                        )
                    }

                    MainTab.TRENDING -> {
                        TrendingScreen(
                            products = state.products,
                            cartQuantities = cartQuantities,
                            onOpenProduct = { viewModel.openProductDetail(it) },
                            onAddToCart = { viewModel.addToCart(it) },
                            onWatchVideo = { url -> viewModel.actions.openUrl(url) },
                            modifier = contentModifier
                        )
                    }

                    MainTab.CART -> {
                        CartScreen(
                            cartItems = state.cartItems,
                            allProducts = state.products,
                            appliedCouponCode = state.appliedCouponCode,
                            onUpdateQuantity = { id, qty -> viewModel.updateCartItemQuantity(id, qty) },
                            onMoveToWishlist = { viewModel.moveCartItemToWishlist(it) },
                            onApplyCoupon = { viewModel.applyCoupon(it) },
                            onRemoveCoupon = { viewModel.removeCoupon() },
                            onProceedToCheckout = { viewModel.startCartCheckout() },
                            onOpenProduct = { viewModel.openProductDetail(it) },
                            onAddUpsellToCart = { viewModel.addToCart(it) },
                            onBrowseStore = { viewModel.selectTab(MainTab.HOME) },
                            availableCoupons = state.appConfig.coupons,
                            modifier = contentModifier
                        )
                    }

                    MainTab.ACCOUNT -> {
                        AccountScreen(
                            orders = state.localOrders,
                            cloudOrders = state.cloudOrders,
                            isLoadingCloudOrders = state.isLoadingCloudOrders,
                            cloudOrdersError = state.cloudOrdersError,
                            wishlistProducts = wishlistProducts,
                            recentlyViewedProducts = recentlyViewedProducts,
                            savedAddresses = state.savedAddresses,
                            cartQuantities = cartQuantities,
                            onLookupOrdersByPhone = { viewModel.lookupOrdersByPhone(it) },
                            onOpenProduct = { viewModel.openProductDetail(it) },
                            onToggleWishlist = { viewModel.toggleWishlist(it) },
                            onAddToCart = { viewModel.addToCart(it) },
                            onDecrementCart = { product ->
                                val currentQty = cartQuantities[product.id] ?: 0
                                viewModel.updateCartItemQuantity(product.id, currentQty - 1)
                            },
                            onSaveAddress = { viewModel.saveAddress(it) },
                            onDeleteAddress = { viewModel.deleteAddress(it) },
                            onSendOrderWhatsApp = { order ->
                                val rawWa = state.appConfig.whatsappNumber.ifBlank { StoreConfig.WHATSAPP_NUMBER }
                                val wa = rawWa.filter { it.isDigit() }.ifBlank { StoreConfig.WHATSAPP_NUMBER }
                                val msg = StoreEngine.formatWhatsAppOrderMessage(order)
                                viewModel.actions.openUrl("https://wa.me/$wa?text=${StoreEngine.urlEncode(msg)}")
                            },
                            onCallStore = {
                                val phone = state.appConfig.storePhone.ifBlank { StoreConfig.STORE_PHONE_E164 }
                                viewModel.actions.openUrl("tel:$phone")
                            },
                            onWhatsAppSupport = {
                                val rawWa = state.appConfig.whatsappNumber.ifBlank { StoreConfig.WHATSAPP_NUMBER }
                                val wa = rawWa.filter { it.isDigit() }.ifBlank { StoreConfig.WHATSAPP_NUMBER }
                                val msg = "Hi MKart Store! I need help with an accessory/order."
                                viewModel.actions.openUrl("https://wa.me/$wa?text=${StoreEngine.urlEncode(msg)}")
                            },
                            onOpenMaps = { viewModel.actions.openMapsToStore() },
                            onOpenUrl = { url -> viewModel.actions.openUrl(url) },
                            onClearUserData = { viewModel.clearAllUserData() },
                            isCheckingUpdate = state.isCheckingUpdate,
                            onCheckForUpdate = { viewModel.checkForAppUpdate() },
                            onDownloadUpdate = { viewModel.downloadAndInstallUpdate() },
                            systemNotificationsEnabled = state.systemNotificationsEnabled,
                            hasNotificationPermission = hasNotificationPermission,
                            onToggleSystemNotifications = { enabled ->
                                if (enabled && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                                    !MKartNotificationHelper.hasSystemPermission(context)
                                ) {
                                    permissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                                } else {
                                    viewModel.toggleSystemNotifications(enabled)
                                }
                            },
                            onOpenNotificationSettings = {
                                val intent = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
                                    putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
                                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                                }
                                runCatching { context.startActivity(intent) }.onFailure {
                                    val appSettings = Intent(
                                        Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                        Uri.fromParts("package", context.packageName, null)
                                    ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                                    runCatching { context.startActivity(appSettings) }
                                }
                            },
                            onSendTestNotification = {
                                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                                    !MKartNotificationHelper.hasSystemPermission(context)
                                ) {
                                    permissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                                } else {
                                    viewModel.sendTestSystemNotification()
                                }
                            },
                            appConfig = state.appConfig,
                            modifier = contentModifier
                        )
                    }
                }
                }
            }
        }
    }

        MKartDynamicPillHost(
            pill = state.activePill,
            onDismiss = { uid -> viewModel.dismissDynamicPill(uid) },
            onAction = { target -> viewModel.handleDynamicPillAction(target) },
            modifier = Modifier.align(Alignment.TopCenter)
        )

        AnimatedVisibility(
            visible = showLaunchSplash,
            exit = fadeOut(animationSpec = tween(durationMillis = 420))
        ) {
            MKartLaunchScreen()
        }
    }
}

@Composable
private fun MKartDynamicPillHost(
    pill: DynamicPillState?,
    onDismiss: (Long) -> Unit,
    onAction: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    val haptic = LocalHapticFeedback.current
    val progress = remember { Animatable(1f) }

    LaunchedEffect(pill?.uid) {
        if (pill != null) {
            haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
            progress.snapTo(1f)
            progress.animateTo(
                targetValue = 0f,
                animationSpec = tween(
                    durationMillis = pill.durationMs.toInt(),
                    easing = LinearEasing
                )
            )
            onDismiss(pill.uid)
        }
    }

    AnimatedVisibility(
        visible = pill != null,
        modifier = modifier
            .statusBarsPadding()
            .padding(top = 60.dp, start = 12.dp, end = 12.dp),
        enter = slideInVertically(
            initialOffsetY = { -it - 40 },
            animationSpec = spring(dampingRatio = 0.72f, stiffness = Spring.StiffnessMediumLow)
        ) + fadeIn(tween(180)) + scaleIn(
            initialScale = 0.92f,
            animationSpec = tween(220)
        ),
        exit = slideOutVertically(
            targetOffsetY = { -it - 30 },
            animationSpec = tween(200)
        ) + fadeOut(tween(160))
    ) {
        val current = pill ?: return@AnimatedVisibility
        val accentColor = when (current.tone) {
            PillTone.DEAL -> MKartRed
            PillTone.SUCCESS -> MKartGreen
            PillTone.PROMO -> Color(0xFFF59E0B)
            PillTone.WISH -> MyntraPink
            PillTone.INFO -> FlipkartBlue
            PillTone.ERROR -> Color(0xFFEF4444)
        }
        val pillIcon = when (current.tone) {
            PillTone.DEAL -> Icons.Filled.Bolt
            PillTone.SUCCESS -> Icons.Filled.CheckCircle
            PillTone.PROMO -> Icons.Filled.LocalOffer
            PillTone.WISH -> Icons.Filled.Favorite
            PillTone.INFO -> Icons.Filled.Notifications
            PillTone.ERROR -> Icons.Filled.Warning
        }

        Surface(
            modifier = Modifier
                .widthIn(max = 420.dp)
                .fillMaxWidth()
                .pointerInput(current.uid) {
                    detectVerticalDragGestures { _, dragAmount ->
                        if (dragAmount < -12f) onDismiss(current.uid)
                    }
                }
                .then(
                    if (current.targetType.isNotBlank()) {
                        Modifier.clickable { onAction(current.targetType) }
                    } else {
                        Modifier
                    }
                ),
            shape = RoundedCornerShape(22.dp),
            color = Color(0xF50F172A),
            shadowElevation = 14.dp,
            border = BorderStroke(1.dp, accentColor.copy(alpha = 0.45f))
        ) {
            Column {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 10.dp, vertical = 9.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Box(modifier = Modifier.size(40.dp)) {
                        Box(
                            modifier = Modifier
                                .fillMaxSize()
                                .clip(RoundedCornerShape(12.dp))
                                .background(Color.White.copy(alpha = 0.1f)),
                            contentAlignment = Alignment.Center
                        ) {
                            if (current.imageUrl.isNotBlank()) {
                                AsyncImage(
                                    model = StoreEngine.resolveImageUrl(current.imageUrl),
                                    contentDescription = current.title,
                                    modifier = Modifier
                                        .fillMaxSize()
                                        .background(Color.White),
                                    contentScale = ContentScale.Crop
                                )
                            } else {
                                Icon(
                                    imageVector = pillIcon,
                                    contentDescription = null,
                                    tint = accentColor,
                                    modifier = Modifier.size(20.dp)
                                )
                            }
                        }
                        Box(
                            modifier = Modifier
                                .align(Alignment.TopEnd)
                                .size(9.dp)
                                .clip(CircleShape)
                                .background(accentColor)
                        )
                    }

                    Spacer(modifier = Modifier.width(10.dp))

                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = current.tag.uppercase(),
                            fontSize = 9.sp,
                            fontWeight = FontWeight.ExtraBold,
                            letterSpacing = 0.7.sp,
                            color = accentColor,
                            maxLines = 1
                        )
                        Text(
                            text = current.title,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color.White,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis,
                            lineHeight = 15.sp
                        )
                        if (current.subtitle.isNotBlank()) {
                            Text(
                                text = current.subtitle,
                                fontSize = 10.sp,
                                color = Color(0xFFCBD5E1),
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }

                    if (current.ctaText.isNotBlank() && current.targetType.isNotBlank()) {
                        Spacer(modifier = Modifier.width(6.dp))
                        Surface(
                            modifier = Modifier.clickable { onAction(current.targetType) },
                            shape = RoundedCornerShape(99.dp),
                            color = accentColor
                        ) {
                            Text(
                                text = current.ctaText,
                                color = Color.White,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.ExtraBold,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                            )
                        }
                    }

                    Spacer(modifier = Modifier.width(4.dp))

                    IconButton(
                        onClick = { onDismiss(current.uid) },
                        modifier = Modifier.size(26.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Close,
                            contentDescription = "Dismiss notification",
                            tint = Color(0xFFCBD5E1),
                            modifier = Modifier.size(15.dp)
                        )
                    }
                }

                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 14.dp)
                        .height(2.5.dp)
                        .clip(RoundedCornerShape(99.dp))
                        .background(Color.White.copy(alpha = 0.08f))
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth(progress.value.coerceIn(0f, 1f))
                            .height(2.5.dp)
                            .clip(RoundedCornerShape(99.dp))
                            .background(accentColor)
                    )
                }
            }
        }
    }
}

@Composable
private fun MKartLaunchScreen() {
    val logoScale = remember { Animatable(0.84f) }
    val contentAlpha = remember { Animatable(0f) }

    LaunchedEffect(Unit) {
        contentAlpha.animateTo(1f, animationSpec = tween(durationMillis = 480))
    }
    LaunchedEffect(Unit) {
        logoScale.animateTo(
            targetValue = 1f,
            animationSpec = tween(durationMillis = 560, easing = FastOutSlowInEasing)
        )
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(
                    colors = listOf(
                        Color(0xFF0A0A0C),
                        Color(0xFF111111),
                        Color(0xFF1A1014)
                    )
                )
            )
            .statusBarsPadding()
            .navigationBarsPadding()
            .padding(horizontal = 24.dp, vertical = 28.dp)
    ) {
        // Center: Original MKart Logo
        Column(
            modifier = Modifier
                .align(Alignment.Center)
                .scale(logoScale.value)
                .alpha(contentAlpha.value),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Surface(
                shape = RoundedCornerShape(26.dp),
                color = Color(0xFF111111),
                shadowElevation = 14.dp,
                border = BorderStroke(1.dp, Color.White.copy(alpha = 0.08f))
            ) {
                Image(
                    painter = painterResource(id = R.drawable.mkart_logo),
                    contentDescription = "MKart Official Logo",
                    modifier = Modifier
                        .size(118.dp)
                        .clip(RoundedCornerShape(26.dp)),
                    contentScale = ContentScale.Fit
                )
            }
            Spacer(modifier = Modifier.height(16.dp))
            Text(
                text = buildAnnotatedString {
                    withStyle(SpanStyle(color = Color.White, fontWeight = FontWeight.ExtraBold)) {
                        append("Mkart")
                    }
                    withStyle(SpanStyle(color = MKartRed, fontWeight = FontWeight.ExtraBold)) {
                        append(".")
                    }
                },
                fontSize = 30.sp,
                letterSpacing = 0.5.sp
            )
        }

        // Bottom: Welcome to MKart Mobile Accessories & Gadgets
        Column(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .padding(bottom = 18.dp)
                .alpha(contentAlpha.value),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text(
                text = "Welcome to",
                fontSize = 14.sp,
                fontWeight = FontWeight.Medium,
                color = Color.White.copy(alpha = 0.75f),
                letterSpacing = 0.6.sp
            )
            Spacer(modifier = Modifier.height(4.dp))
            Text(
                text = StoreConfig.STORE_NAME,
                fontSize = 18.sp,
                fontWeight = FontWeight.ExtraBold,
                color = Color.White,
                textAlign = TextAlign.Center
            )
            Spacer(modifier = Modifier.height(8.dp))
            Text(
                text = "Gajuwaka • Visakhapatnam",
                fontSize = 11.sp,
                fontWeight = FontWeight.SemiBold,
                color = MKartRed.copy(alpha = 0.95f)
            )
            Spacer(modifier = Modifier.height(14.dp))
            LinearProgressIndicator(
                modifier = Modifier
                    .width(96.dp)
                    .height(3.dp)
                    .clip(RoundedCornerShape(2.dp)),
                color = MKartRed,
                trackColor = Color.White.copy(alpha = 0.14f)
            )
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
private fun SearchOverlayScreen(
    initialQuery: String,
    allProducts: List<StoreProduct>,
    recentSearches: List<String>,
    onBack: () -> Unit,
    onSubmitSearch: (String) -> Unit,
    onClearHistory: () -> Unit,
    onOpenProduct: (StoreProduct) -> Unit
) {
    var query by remember { mutableStateOf(initialQuery) }
    val liveMatches = remember(query, allProducts) {
        val q = query.trim().lowercase()
        if (q.isBlank()) {
            emptyList()
        } else {
            allProducts.filter {
                it.title.lowercase().contains(q) ||
                    it.brand.lowercase().contains(q) ||
                    it.category.lowercase().contains(q)
            }.take(8)
        }
    }

    Scaffold(
        containerColor = MKartBg,
        topBar = {
            TopAppBar(
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Color.White),
                navigationIcon = {
                    IconButton(onClick = onBack) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back", tint = MKartDark)
                    }
                },
                title = {
                    OutlinedTextField(
                        value = query,
                        onValueChange = { query = it },
                        placeholder = { Text("Search accessories, brands...", fontSize = 13.sp) },
                        singleLine = true,
                        trailingIcon = {
                            if (query.isNotBlank()) {
                                IconButton(onClick = { query = "" }) {
                                    Icon(Icons.Filled.Close, contentDescription = "Clear", tint = MKartMuted)
                                }
                            }
                        },
                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                        keyboardActions = KeyboardActions(onSearch = { onSubmitSearch(query) }),
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(end = 8.dp)
                    )
                }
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
            if (query.isNotBlank()) {
                item {
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .clickable { onSubmitSearch(query) },
                        shape = RoundedCornerShape(10.dp),
                        color = MKartRedBg
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(Icons.Filled.Search, contentDescription = null, tint = MKartRed)
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(
                                text = "Search all results for \"$query\"",
                                fontWeight = FontWeight.Bold,
                                color = MKartRed,
                                fontSize = 13.sp
                            )
                        }
                    }
                }

                items(liveMatches, key = { "match_${it.id}" }) { product ->
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .clickable { onOpenProduct(product) },
                        shape = RoundedCornerShape(12.dp),
                        color = Color.White,
                        border = BorderStroke(1.dp, MKartBorder)
                    ) {
                        Row(
                            modifier = Modifier.padding(10.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            AsyncImage(
                                model = StoreEngine.resolveImageUrl(product.image),
                                contentDescription = product.title,
                                modifier = Modifier
                                    .size(48.dp)
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(MKartBg)
                                    .padding(4.dp),
                                contentScale = ContentScale.Fit
                            )
                            Spacer(modifier = Modifier.width(10.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = product.title,
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = MKartDark,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = "${product.category} • ${StoreEngine.formatPrice(product.sellingPrice)}",
                                    fontSize = 11.sp,
                                    color = MKartMuted
                                )
                            }
                        }
                    }
                }
            } else {
                if (recentSearches.isNotEmpty()) {
                    item {
                        Surface(
                            shape = RoundedCornerShape(14.dp),
                            color = Color.White,
                            border = BorderStroke(1.dp, MKartBorder),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(modifier = Modifier.padding(14.dp)) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = "RECENT SEARCHES",
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.ExtraBold,
                                        color = MKartMuted
                                    )
                                    TextButton(onClick = onClearHistory) {
                                        Text("Clear", fontSize = 11.sp, color = MKartRed)
                                    }
                                }
                                HorizontalDivider(color = MKartBorder)
                                Spacer(modifier = Modifier.height(8.dp))
                                FlowRow(
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    verticalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    recentSearches.forEach { term ->
                                        FilterChip(
                                            selected = false,
                                            onClick = { onSubmitSearch(term) },
                                            label = { Text(term, fontSize = 12.sp) }
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                item {
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = Color.White,
                        border = BorderStroke(1.dp, MKartBorder),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(modifier = Modifier.padding(14.dp)) {
                            Text(
                                text = "TRENDING SEARCHES ON MKART",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.ExtraBold,
                                color = MKartMuted
                            )
                            Spacer(modifier = Modifier.height(8.dp))
                            FlowRow(
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                StoreConfig.POPULAR_SEARCHES.forEach { term ->
                                    FilterChip(
                                        selected = false,
                                        onClick = { onSubmitSearch(term) },
                                        label = { Text(term, fontSize = 12.sp) }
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
