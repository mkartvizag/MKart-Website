package com.mkart.store.shared

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class StoreEngineTest {

    private fun sampleProduct(
        id: String = "p1",
        title: String = "65W GaN Fast Charger",
        category: String = "Fast Chargers",
        brand: String = "MKart",
        sellingPrice: Double = 699.0,
        mrp: Double = 1499.0,
        rating: Double = 4.6,
        ratingCount: Int = 120,
        stockStatus: String = "in_stock",
        isTrending: Boolean = false,
        trendingRank: Int = 0
    ): StoreProduct {
        return StoreProduct(
            id = id,
            title = title,
            category = category,
            brand = brand,
            sellingPrice = sellingPrice,
            mrp = mrp,
            discountPercent = StoreEngine.computeDiscountPercent(sellingPrice, mrp),
            rating = rating,
            ratingCount = ratingCount,
            badge = "HOT",
            stockStatus = stockStatus,
            image = "images/category-charging-v2.png",
            images = listOf("images/category-charging-v2.png"),
            description = "Fast charging adapter",
            highlights = listOf("65W PD", "Type-C Dual Port"),
            specs = StoreConfig.MANDATORY_POLICY_SPECS,
            offerTag = "Save More",
            isTrending = isTrending,
            trendingRank = trendingRank,
            trendingBadge = "",
            videoUrl = "",
            slug = id
        )
    }

    @Test
    fun computeDiscountPercent_handlesNormalAndEdgeCases() {
        assertEquals(50, StoreEngine.computeDiscountPercent(500.0, 1000.0))
        assertEquals(0, StoreEngine.computeDiscountPercent(1000.0, 1000.0))
        assertEquals(0, StoreEngine.computeDiscountPercent(1200.0, 1000.0))
        assertEquals(0, StoreEngine.computeDiscountPercent(200.0, 0.0))
    }

    @Test
    fun resolveImageUrl_handlesRelativeEmptyAndAbsolute() {
        assertEquals(
            "${StoreConfig.SITE_URL}/images/category-cases-v2.png",
            StoreEngine.resolveImageUrl("")
        )
        assertEquals(
            "${StoreConfig.SITE_URL}/images/product1.png",
            StoreEngine.resolveImageUrl("/images/product1.png")
        )
        assertEquals(
            "https://cdn.example.com/item.webp",
            StoreEngine.resolveImageUrl("https://cdn.example.com/item.webp")
        )
    }

    @Test
    fun evaluateCoupon_validatesMinOrderAndCaps() {
        val invalid = StoreEngine.evaluateCoupon("MKART50", 400.0)
        assertFalse(invalid.isValid)
        assertEquals("MKART50", invalid.code)

        val validFlat = StoreEngine.evaluateCoupon("mkart50", 650.0)
        assertTrue(validFlat.isValid)
        assertEquals(50.0, validFlat.discountAmount, 0.01)

        val validPercentCapped = StoreEngine.evaluateCoupon("MEGA10", 5000.0)
        assertTrue(validPercentCapped.isValid)
        assertEquals(150.0, validPercentCapped.discountAmount, 0.01)
    }

    @Test
    fun calculateCartSummary_appliesCouponAndTotals() {
        val items = listOf(
            CartItem("p1", "Charger", "Fast Chargers", "img1", 500.0, 1000.0, 2)
        )
        val summary = StoreEngine.calculateCartSummary(items, "MEGA10")
        assertEquals(2, summary.totalItems)
        assertEquals(2000.0, summary.totalMrp, 0.01)
        assertEquals(1000.0, summary.totalSelling, 0.01)
        assertEquals(1000.0, summary.totalDiscount, 0.01)
        assertEquals("MEGA10", summary.couponCode)
        assertEquals(100.0, summary.couponDiscount, 0.01)
        assertEquals(900.0, summary.finalPayable, 0.01)
        assertEquals(1100.0, summary.totalSavings, 0.01)
    }

    @Test
    fun filterAndSortProducts_filtersByCategoryPriceStockAndSorts() {
        val products = listOf(
            sampleProduct(id = "1", title = "Budget Case", category = "Cases & Covers", sellingPrice = 199.0, mrp = 499.0),
            sampleProduct(id = "2", title = "65W GaN", category = "Fast Chargers", sellingPrice = 799.0, mrp = 1999.0),
            sampleProduct(id = "3", title = "Sold Out Cable", category = "Fast Chargers", sellingPrice = 149.0, mrp = 299.0, stockStatus = "out_of_stock")
        )
        val result = StoreEngine.filterAndSortProducts(
            products,
            FilterCriteria(
                category = "Fast Chargers",
                maxPrice = 800.0,
                inStockOnly = true,
                sortOption = SortOption.PRICE_LOW_HIGH
            )
        )
        assertEquals(1, result.size)
        assertEquals("2", result.first().id)
    }

    @Test
    fun checkPincode_identifiesVizagExpressVsStandardVsInvalid() {
        val invalid = StoreEngine.checkPincode("5300", true)
        assertFalse(invalid.isValid)

        val vizag = StoreEngine.checkPincode("530026", true)
        assertTrue(vizag.isValid)
        assertTrue(vizag.isVizagExpress)

        val standard = StoreEngine.checkPincode("500001", true)
        assertTrue(standard.isValid)
        assertFalse(standard.isVizagExpress)

        val oos = StoreEngine.checkPincode("530026", false)
        assertFalse(oos.isValid)
    }

    @Test
    fun buildUpiPayUri_encodesParametersCleanly() {
        val uri = StoreEngine.buildUpiPayUri(
            upiId = "mkart@upi",
            merchantCode = "5732",
            orderId = "MK-12345",
            amount = 749.5
        )
        assertTrue(uri.startsWith("upi://pay?"))
        assertTrue(uri.contains("pa=mkart%40upi"))
        assertTrue(uri.contains("mc=5732"))
        assertTrue(uri.contains("am=749.50"))
        assertTrue(uri.contains("cu=INR"))
    }

    @Test
    fun formatPrice_formatsIndianCurrency() {
        assertEquals("₹299", StoreEngine.formatPrice(299.0))
        assertEquals("₹1,499", StoreEngine.formatPrice(1499.0))
        assertEquals("₹1,25,000", StoreEngine.formatPrice(125000.0))
    }
}
