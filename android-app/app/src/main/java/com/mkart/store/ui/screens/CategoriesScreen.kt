package com.mkart.store.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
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
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.mkart.store.shared.FilterCriteria
import com.mkart.store.shared.StoreConfig
import com.mkart.store.shared.StoreEngine
import com.mkart.store.shared.StoreProduct
import com.mkart.store.ui.components.StoreProductGridCard
import com.mkart.store.ui.theme.MKartBg
import com.mkart.store.ui.theme.MKartBorder
import com.mkart.store.ui.theme.MKartDark
import com.mkart.store.ui.theme.MKartMuted
import com.mkart.store.ui.theme.MKartRed

@Composable
fun CategoriesScreen(
    allProducts: List<StoreProduct>,
    selectedCategory: String,
    wishlistIds: Set<String>,
    cartQuantities: Map<String, Int>,
    onSelectCategory: (String) -> Unit,
    onOpenProduct: (StoreProduct) -> Unit,
    onToggleWishlist: (StoreProduct) -> Unit,
    onAddToCart: (StoreProduct) -> Unit,
    onDecrementCart: (StoreProduct) -> Unit,
    modifier: Modifier = Modifier
) {
    var budgetFilterIndex by remember(selectedCategory) { mutableStateOf(0) }
    val activeBudget = StoreConfig.BUDGET_CHIPS.getOrElse(budgetFilterIndex) { StoreConfig.BUDGET_CHIPS.first() }
    val activeMeta = StoreConfig.CATEGORY_META.firstOrNull {
        it.name.equals(selectedCategory, ignoreCase = true)
    } ?: StoreConfig.CATEGORY_META.first()

    val categoryProducts = remember(allProducts, selectedCategory, activeBudget) {
        StoreEngine.filterAndSortProducts(
            allProducts,
            FilterCriteria(
                category = selectedCategory,
                maxPrice = activeBudget.maxPrice,
                minDiscountPercent = activeBudget.minDiscountPercent
            )
        )
    }
    val productRows = remember(categoryProducts) { categoryProducts.chunked(2) }

    // Flipkart / Myntra Split-Pane Category Browser
    Row(
        modifier = modifier
            .fillMaxSize()
            .background(MKartBg)
    ) {
        // Left Vertical Category Rail
        LazyColumn(
            modifier = Modifier
                .width(96.dp)
                .fillMaxHeight()
                .background(Color.White)
                .border(0.5.dp, MKartBorder),
            contentPadding = PaddingValues(vertical = 8.dp)
        ) {
            items(StoreConfig.CATEGORY_META) { meta ->
                val isSelected = meta.name.equals(selectedCategory, ignoreCase = true)
                val count = if (meta.name == "All") {
                    allProducts.size
                } else {
                    allProducts.count { it.category.equals(meta.name, ignoreCase = true) }
                }
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(if (isSelected) Color(0xFFFFF1F2) else Color.White)
                        .clickable { onSelectCategory(meta.name) }
                        .padding(vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    // Active left bar indicator
                    Box(
                        modifier = Modifier
                            .width(4.dp)
                            .height(48.dp)
                            .clip(RoundedCornerShape(topEnd = 4.dp, bottomEnd = 4.dp))
                            .background(if (isSelected) MKartRed else Color.Transparent)
                    )
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .padding(horizontal = 6.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Box(
                            modifier = Modifier
                                .size(48.dp)
                                .clip(CircleShape)
                                .background(MKartBg)
                                .border(
                                    width = if (isSelected) 1.5.dp else 0.5.dp,
                                    color = if (isSelected) MKartRed else MKartBorder,
                                    shape = CircleShape
                                )
                                .padding(6.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            AsyncImage(
                                model = StoreEngine.resolveImageUrl(meta.imagePath),
                                contentDescription = meta.name,
                                modifier = Modifier.fillMaxSize(),
                                contentScale = ContentScale.Fit
                            )
                        }
                        Spacer(modifier = Modifier.height(4.dp))
                        Text(
                            text = meta.shortLabel,
                            fontSize = 11.sp,
                            fontWeight = if (isSelected) FontWeight.ExtraBold else FontWeight.Medium,
                            color = if (isSelected) MKartRed else MKartDark,
                            textAlign = TextAlign.Center,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            text = "$count",
                            fontSize = 9.sp,
                            color = MKartMuted
                        )
                    }
                }
            }
        }

        // Right Category Content Panel
        LazyColumn(
            modifier = Modifier
                .weight(1f)
                .fillMaxHeight(),
            contentPadding = PaddingValues(10.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            // Category Banner
            item {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(14.dp))
                        .background(
                            Brush.horizontalGradient(
                                listOf(MKartDark, Color(0xFF1E293B))
                            )
                        )
                        .padding(14.dp)
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(modifier = Modifier.weight(1f)) {
                            Surface(
                                shape = RoundedCornerShape(5.dp),
                                color = MKartRed
                            ) {
                                Text(
                                    text = activeMeta.badgeText,
                                    color = Color.White,
                                    fontSize = 9.sp,
                                    fontWeight = FontWeight.ExtraBold,
                                    modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                                )
                            }
                            Spacer(modifier = Modifier.height(6.dp))
                            Text(
                                text = activeMeta.name,
                                color = Color.White,
                                fontSize = 16.sp,
                                fontWeight = FontWeight.ExtraBold
                            )
                            Text(
                                text = activeMeta.tagline,
                                color = Color.White.copy(alpha = 0.8f),
                                fontSize = 11.sp
                            )
                        }
                        AsyncImage(
                            model = StoreEngine.resolveImageUrl(activeMeta.imagePath),
                            contentDescription = activeMeta.name,
                            modifier = Modifier
                                .size(62.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(Color.White.copy(alpha = 0.1f))
                                .padding(6.dp),
                            contentScale = ContentScale.Fit
                        )
                    }
                }
            }

            // Price & Discount Quick Chips
            item {
                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    items(StoreConfig.BUDGET_CHIPS.size) { index ->
                        val chip = StoreConfig.BUDGET_CHIPS[index]
                        val selected = index == budgetFilterIndex
                        FilterChip(
                            selected = selected,
                            onClick = { budgetFilterIndex = index },
                            label = { Text(chip.label, fontSize = 11.sp) },
                            colors = FilterChipDefaults.filterChipColors(
                                containerColor = Color.White,
                                selectedContainerColor = MKartRed,
                                selectedLabelColor = Color.White
                            ),
                            border = FilterChipDefaults.filterChipBorder(
                                enabled = true,
                                selected = selected,
                                borderColor = MKartBorder
                            )
                        )
                    }
                }
            }

            // Item count header
            item {
                Text(
                    text = "${categoryProducts.size} Products in ${activeMeta.shortLabel}",
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Bold,
                    color = MKartMuted
                )
            }

            if (categoryProducts.isEmpty()) {
                item {
                    Surface(
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(12.dp),
                        color = Color.White,
                        border = BorderStroke(1.dp, MKartBorder)
                    ) {
                        Column(
                            modifier = Modifier.padding(20.dp),
                            horizontalAlignment = Alignment.CenterHorizontally
                        ) {
                            Text(
                                text = "No items in this price bracket",
                                fontSize = 14.sp,
                                fontWeight = FontWeight.Bold,
                                color = MKartDark
                            )
                            Spacer(modifier = Modifier.height(4.dp))
                            Text(
                                text = "Tap 'All Deals' above to see everything in ${activeMeta.name}.",
                                fontSize = 12.sp,
                                color = MKartMuted,
                                textAlign = TextAlign.Center
                            )
                        }
                    }
                }
            } else {
                items(productRows, key = { row -> row.joinToString("_") { it.id } }) { rowProducts ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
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
    }
}
