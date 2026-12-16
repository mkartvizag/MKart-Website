package com.mkart.store.shared

import kotlinx.serialization.Serializable

@Serializable
data class StoreProduct(
    val id: String,
    val title: String,
    val category: String,
    val brand: String,
    val sellingPrice: Double,
    val mrp: Double,
    val discountPercent: Int,
    val rating: Double,
    val ratingCount: Int,
    val badge: String,
    val stockStatus: String,
    val image: String,
    val images: List<String>,
    val description: String,
    val highlights: List<String>,
    val specs: Map<String, String>,
    val offerTag: String,
    val isTrending: Boolean,
    val trendingRank: Int,
    val trendingBadge: String,
    val videoUrl: String,
    val slug: String
) {
    val isAvailable: Boolean
        get() = !stockStatus.equals("out_of_stock", ignoreCase = true)

    val isLowStock: Boolean
        get() = stockStatus.equals("low_stock", ignoreCase = true)
}

data class TrendingSlide(
    val rank: Int,
    val badgeHeadline: String,
    val product: StoreProduct,
    val videoUrl: String
)

@Serializable
data class CartItem(
    val productId: String,
    val title: String,
    val category: String,
    val image: String,
    val sellingPrice: Double,
    val mrp: Double,
    val quantity: Int
)

data class CartSummary(
    val totalItems: Int,
    val totalMrp: Double,
    val totalSelling: Double,
    val totalDiscount: Double,
    val couponCode: String = "",
    val couponDiscount: Double = 0.0,
    val deliveryFee: Double = 0.0,
    val finalPayable: Double = totalSelling,
    val couponMessage: String = ""
) {
    val totalSavings: Double
        get() = (totalDiscount + couponDiscount).coerceAtLeast(0.0)
}

data class CouponEvaluation(
    val isValid: Boolean,
    val code: String,
    val discountAmount: Double,
    val message: String
)

@Serializable
data class SavedAddress(
    val id: String,
    val label: String,
    val fullName: String,
    val phone: String,
    val addressLine: String,
    val landmark: String,
    val area: String,
    val city: String,
    val pincode: String
)

@Serializable
data class OrderItemSnapshot(
    val productId: String,
    val title: String,
    val image: String,
    val unitPrice: Double,
    val quantity: Int
)

@Serializable
data class StoreOrder(
    val orderId: String,
    val createdAtDisplay: String,
    val items: List<OrderItemSnapshot>,
    val totalAmount: Double,
    val deliveryType: DeliveryType,
    val paymentMethod: PaymentMethod,
    val paymentStatus: String,
    val utrRef: String,
    val orderStatus: String,
    val customerName: String,
    val customerPhone: String,
    val formattedAddress: String,
    val couponCode: String = "",
    val createdAtEpochMs: Long = 0L
)

data class PincodeEstimate(
    val isValid: Boolean,
    val isVizagExpress: Boolean,
    val headline: String,
    val details: String
)

enum class SortOption(val label: String) {
    FEATURED("Featured"),
    PRICE_LOW_HIGH("Price: Low to High"),
    PRICE_HIGH_LOW("Price: High to Low"),
    BIGGEST_DISCOUNT("Biggest Discount (%)"),
    TOP_RATED("Customer Rating")
}

data class FilterCriteria(
    val query: String = "",
    val category: String = "All",
    val maxPrice: Double? = null,
    val minDiscountPercent: Int? = null,
    val inStockOnly: Boolean = false,
    val sortOption: SortOption = SortOption.FEATURED
) {
    val activeFilterCount: Int
        get() {
            var count = 0
            if (category != "All") count++
            if (maxPrice != null) count++
            if (minDiscountPercent != null) count++
            if (inStockOnly) count++
            if (sortOption != SortOption.FEATURED) count++
            return count
        }
}

@Serializable
enum class DeliveryType(val title: String, val subtitle: String) {
    HOME_DELIVERY("Home Delivery", "Vizag Same-Day / 2-3 Day Courier"),
    STORE_PICKUP("Store Pickup (15 Mins)", "Old Gajuwaka Main Road Shop")
}

@Serializable
enum class PaymentMethod(val title: String, val subtitle: String) {
    CASH_ON_DELIVERY("Pay on Delivery / Cash", "Pay cash or UPI when order arrives"),
    PAY_AT_STORE("Pay at Gajuwaka Store", "Reserve now & pay during pickup"),
    UPI_DIRECT("Pay via UPI App / QR", "PhonePe, GPay, Paytm or Any UPI")
}

@Serializable
data class LiveNotificationPill(
    val enabled: Boolean = false,
    val id: String = "",
    val tag: String = "FLASH DROP",
    val title: String = "",
    val subtitle: String = "",
    val tone: String = "deal",
    val ctaText: String = "Shop Now",
    val targetType: String = "tab:trending",
    val imageUrl: String = ""
)

@Serializable
data class RemoteAppConfig(
    val storeOpen: Boolean = true,
    val announcementBanner: String = "",
    val storeTimings: String = StoreConfig.STORE_TIMINGS,
    val storePhone: String = StoreConfig.STORE_PHONE_E164,
    val whatsappNumber: String = StoreConfig.WHATSAPP_NUMBER,
    val storeEmail: String = StoreConfig.STORE_EMAIL,
    val storeAddress: String = StoreConfig.STORE_ADDRESS,
    val merchantUpiId: String = StoreConfig.DEFAULT_MERCHANT_UPI_ID,
    val merchantCode: String = StoreConfig.DEFAULT_MERCHANT_CODE,
    val latestVersionCode: Int = StoreConfig.APP_VERSION_CODE,
    val latestVersionName: String = StoreConfig.APP_VERSION_NAME,
    val androidUpdateUrl: String = StoreConfig.ANDROID_UPDATE_URL,
    val iosUpdateUrl: String = StoreConfig.IOS_UPDATE_URL,
    val updateNotes: String = "",
    val coupons: List<CouponOffer> = StoreConfig.COUPONS,
    val heroBanners: List<HeroBanner> = StoreConfig.HERO_BANNERS,
    val livePill: LiveNotificationPill? = null
)
