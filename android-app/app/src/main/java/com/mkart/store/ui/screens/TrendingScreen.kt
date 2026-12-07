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
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.LocalFireDepartment
import androidx.compose.material.icons.filled.PlayCircle
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.outlined.LocalMall
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.mkart.store.shared.StoreEngine
import com.mkart.store.shared.StoreProduct
import com.mkart.store.shared.TrendingSlide
import com.mkart.store.ui.theme.AmazonAmber
import com.mkart.store.ui.theme.MKartBg
import com.mkart.store.ui.theme.MKartBorder
import com.mkart.store.ui.theme.MKartDark
import com.mkart.store.ui.theme.MKartGreen
import com.mkart.store.ui.theme.MKartMuted
import com.mkart.store.ui.theme.MKartRed
import com.mkart.store.ui.theme.MyntraPink

@Composable
fun TrendingScreen(
    products: List<StoreProduct>,
    cartQuantities: Map<String, Int>,
    onOpenProduct: (StoreProduct) -> Unit,
    onAddToCart: (StoreProduct) -> Unit,
    onWatchVideo: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    val slides = remember(products) { StoreEngine.buildTrendingSlides(products) }

    LazyColumn(
        modifier = modifier
            .fillMaxSize()
            .background(MKartBg),
        contentPadding = PaddingValues(12.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        // Myntra Studio Header Card
        item {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(16.dp))
                    .background(
                        Brush.horizontalGradient(
                            listOf(MKartDark, Color(0xFF881337), MyntraPink)
                        )
                    )
                    .padding(16.dp)
            ) {
                Column {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(
                            imageVector = Icons.Filled.LocalFireDepartment,
                            contentDescription = null,
                            tint = AmazonAmber,
                            modifier = Modifier.size(20.dp)
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(
                            text = "MKART STUDIO • VIRAL & TRENDING",
                            color = Color.White,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.ExtraBold
                        )
                    }
                    Spacer(modifier = Modifier.height(6.dp))
                    Text(
                        text = "Seen on Instagram Reels",
                        color = Color.White,
                        fontSize = 20.sp,
                        fontWeight = FontWeight.ExtraBold
                    )
                    Text(
                        text = "Watch product demos & grab Vizag's top-selling tech gadgets before they sell out.",
                        color = Color.White.copy(alpha = 0.88f),
                        fontSize = 12.sp
                    )
                }
            }
        }

        if (slides.isEmpty()) {
            item {
                Surface(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(14.dp),
                    color = Color.White,
                    border = BorderStroke(1.dp, MKartBorder)
                ) {
                    Text(
                        text = "Trending gadgets will appear once the catalog loads.",
                        modifier = Modifier.padding(20.dp),
                        color = MKartMuted,
                        fontSize = 13.sp
                    )
                }
            }
        } else {
            items(slides, key = { "trend_${it.product.id}" }) { slide ->
                TrendingShowcaseCard(
                    slide = slide,
                    inCartQty = cartQuantities[slide.product.id] ?: 0,
                    onOpenDetail = { onOpenProduct(slide.product) },
                    onAddToCart = { onAddToCart(slide.product) },
                    onWatchVideo = { onWatchVideo(slide.videoUrl) }
                )
            }
        }
    }
}

@Composable
private fun TrendingShowcaseCard(
    slide: TrendingSlide,
    inCartQty: Int,
    onOpenDetail: () -> Unit,
    onAddToCart: () -> Unit,
    onWatchVideo: () -> Unit
) {
    val product = slide.product
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .clickable(onClick = onOpenDetail),
        shape = RoundedCornerShape(16.dp),
        color = Color.White,
        border = BorderStroke(1.dp, MKartBorder),
        shadowElevation = 2.dp
    ) {
        Column {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(210.dp)
                    .background(Color(0xFFF8FAFC))
            ) {
                AsyncImage(
                    model = StoreEngine.resolveImageUrl(product.image),
                    contentDescription = product.title,
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(16.dp),
                    contentScale = ContentScale.Fit
                )

                // Rank pill
                Surface(
                    modifier = Modifier
                        .align(Alignment.TopStart)
                        .padding(12.dp),
                    shape = RoundedCornerShape(8.dp),
                    color = MKartDark
                ) {
                    Text(
                        text = "#${slide.rank} TRENDING • ${slide.badgeHeadline}",
                        color = Color.White,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.ExtraBold,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }

                // Watch Reel Pill
                Surface(
                    modifier = Modifier
                        .align(Alignment.BottomEnd)
                        .padding(12.dp)
                        .clip(RoundedCornerShape(20.dp))
                        .clickable(onClick = onWatchVideo),
                    shape = RoundedCornerShape(20.dp),
                    color = MKartRed,
                    shadowElevation = 3.dp
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(
                            imageVector = Icons.Filled.PlayCircle,
                            contentDescription = "Watch Reel",
                            tint = Color.White,
                            modifier = Modifier.size(16.dp)
                        )
                        Spacer(modifier = Modifier.width(5.dp))
                        Text(
                            text = "Watch Reel",
                            color = Color.White,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }

            Column(modifier = Modifier.padding(14.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "${product.brand} • ${product.category}",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        color = MKartMuted
                    )
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(
                            imageVector = Icons.Filled.Star,
                            contentDescription = null,
                            tint = AmazonAmber,
                            modifier = Modifier.size(14.dp)
                        )
                        Spacer(modifier = Modifier.width(3.dp))
                        Text(
                            text = "${product.rating} (${product.ratingCount})",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            color = MKartDark
                        )
                    }
                }

                Spacer(modifier = Modifier.height(4.dp))
                Text(
                    text = product.title,
                    fontSize = 16.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = MKartDark,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )

                if (product.highlights.isNotEmpty()) {
                    Spacer(modifier = Modifier.height(4.dp))
                    Text(
                        text = "• ${product.highlights.first()}",
                        fontSize = 12.sp,
                        color = MKartMuted,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }

                Spacer(modifier = Modifier.height(10.dp))
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text(
                        text = StoreEngine.formatPrice(product.sellingPrice),
                        fontSize = 19.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = MKartDark
                    )
                    if (product.mrp > product.sellingPrice) {
                        Text(
                            text = StoreEngine.formatPrice(product.mrp),
                            fontSize = 13.sp,
                            color = MKartMuted,
                            textDecoration = TextDecoration.LineThrough
                        )
                    }
                    if (product.discountPercent > 0) {
                        Text(
                            text = "${product.discountPercent}% OFF",
                            fontSize = 13.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = MKartGreen
                        )
                    }
                }

                Spacer(modifier = Modifier.height(12.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedButton(
                        onClick = onOpenDetail,
                        modifier = Modifier
                            .weight(1f)
                            .height(42.dp),
                        shape = RoundedCornerShape(10.dp)
                    ) {
                        Text("View Details", fontWeight = FontWeight.Bold, color = MKartDark)
                    }
                    Button(
                        onClick = onAddToCart,
                        enabled = product.isAvailable,
                        modifier = Modifier
                            .weight(1f)
                            .height(42.dp),
                        shape = RoundedCornerShape(10.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = if (inCartQty > 0) MKartGreen else MKartRed
                        )
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.LocalMall,
                            contentDescription = null,
                            modifier = Modifier.size(16.dp)
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(
                            text = when {
                                !product.isAvailable -> "Sold Out"
                                inCartQty > 0 -> "In Bag ($inCartQty)"
                                else -> "Add to Bag"
                            },
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }
        }
    }
}
