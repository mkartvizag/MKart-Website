package com.mkart.store.shared

import kotlin.math.abs
import kotlin.math.roundToInt
import kotlin.math.roundToLong

object StoreEngine {

    fun isUpdateAvailable(currentVersionCode: Int, latestVersionCode: Int): Boolean {
        return latestVersionCode > currentVersionCode
    }

    fun computeDiscountPercent(sellingPrice: Double, mrp: Double): Int {
        if (mrp <= 0.0 || sellingPrice >= mrp) return 0
        return (((mrp - sellingPrice) / mrp) * 100.0).roundToInt().coerceIn(0, 99)
    }

    fun resolveImageUrl(rawUrl: String): String {
        val trimmed = rawUrl.trim()
        if (trimmed.isEmpty()) {
            return "${StoreConfig.SITE_URL}/images/category-cases-v2.png"
        }
        if (trimmed.startsWith("http://", ignoreCase = true) ||
            trimmed.startsWith("https://", ignoreCase = true)
        ) {
            return trimmed
        }
        val cleanPath = trimmed.removePrefix("/")
        return "${StoreConfig.SITE_URL}/$cleanPath"
    }

    fun filterAndSortProducts(
        products: List<StoreProduct>,
        criteria: FilterCriteria
    ): List<StoreProduct> {
        val q = criteria.query.trim().lowercase()
        val filtered = products.filter { p ->
            val matchesCategory = criteria.category.equals("All", ignoreCase = true) ||
                p.category.equals(criteria.category, ignoreCase = true)
            val matchesMaxPrice = criteria.maxPrice == null || p.sellingPrice <= criteria.maxPrice
            val matchesDiscount = criteria.minDiscountPercent == null ||
                p.discountPercent >= criteria.minDiscountPercent
            val matchesStock = !criteria.inStockOnly || p.isAvailable
            val matchesQuery = q.isEmpty() ||
                p.title.lowercase().contains(q) ||
                p.brand.lowercase().contains(q) ||
                p.category.lowercase().contains(q) ||
                p.description.lowercase().contains(q) ||
                p.highlights.any { it.lowercase().contains(q) }

            matchesCategory && matchesMaxPrice && matchesDiscount && matchesStock && matchesQuery
        }

        return when (criteria.sortOption) {
            SortOption.FEATURED -> filtered.sortedWith(
                compareByDescending<StoreProduct> { it.isAvailable }
                    .thenByDescending { it.isTrending }
                    .thenByDescending { it.ratingCount }
            )
            SortOption.PRICE_LOW_HIGH -> filtered.sortedWith(
                compareByDescending<StoreProduct> { it.isAvailable }.thenBy { it.sellingPrice }
            )
            SortOption.PRICE_HIGH_LOW -> filtered.sortedWith(
                compareByDescending<StoreProduct> { it.isAvailable }.thenByDescending { it.sellingPrice }
            )
            SortOption.BIGGEST_DISCOUNT -> filtered.sortedWith(
                compareByDescending<StoreProduct> { it.isAvailable }.thenByDescending { it.discountPercent }
            )
            SortOption.TOP_RATED -> filtered.sortedWith(
                compareByDescending<StoreProduct> { it.isAvailable }
                    .thenByDescending { it.rating }
                    .thenByDescending { it.ratingCount }
            )
        }
    }

    fun buildTrendingSlides(products: List<StoreProduct>): List<TrendingSlide> {
        val flagged = products
            .filter { it.isTrending }
            .sortedBy { if (it.trendingRank > 0) it.trendingRank else Int.MAX_VALUE }
        val pool = if (flagged.isNotEmpty()) flagged else products.sortedByDescending { it.ratingCount }

        return pool.take(10).mapIndexed { index, product ->
            val rank = if (product.trendingRank > 0) product.trendingRank else index + 1
            val headline = product.trendingBadge.ifBlank {
                if (product.badge.isNotBlank()) product.badge else "Today's Trending Gadget"
            }
            val url = product.videoUrl.ifBlank {
                "${StoreConfig.SITE_URL}/product.html?id=${product.id}"
            }
            TrendingSlide(
                rank = rank,
                badgeHeadline = headline,
                product = product,
                videoUrl = url
            )
        }
    }

    fun couponRestrictionSummary(offer: CouponOffer): String {
        val parts = mutableListOf<String>()
        if (offer.productIds.isNotEmpty()) {
            parts += if (offer.productIds.size == 1) "Selected Product" else "${offer.productIds.size} Selected Products"
        }
        if (offer.allowedDeliveryTypes.isNotEmpty()) {
            val delLabels = offer.allowedDeliveryTypes.mapNotNull { raw ->
                when (raw.uppercase()) {
                    "HOME_DELIVERY" -> "Online Home Delivery"
                    "STORE_PICKUP" -> "Collect at Store"
                    else -> null
                }
            }
            if (delLabels.isNotEmpty()) parts += delLabels.joinToString(" / ")
        }
        if (offer.allowedPaymentMethods.isNotEmpty()) {
            val payLabels = offer.allowedPaymentMethods.mapNotNull { raw ->
                when (raw.uppercase()) {
                    "UPI_DIRECT" -> "Paid Online (UPI)"
                    "PAY_AT_STORE" -> "Pay at Store"
                    else -> null
                }
            }
            if (payLabels.isNotEmpty()) parts += payLabels.joinToString(" / ")
        }
        return parts.joinToString(" • ")
    }

    fun evaluateCoupon(
        codeInput: String,
        subtotalSelling: Double,
        availableCoupons: List<CouponOffer> = StoreConfig.COUPONS
    ): CouponEvaluation {
        return evaluateCoupon(
            codeInput = codeInput,
            items = emptyList(),
            availableCoupons = availableCoupons,
            deliveryType = null,
            paymentMethod = null,
            subtotalSellingOverride = subtotalSelling
        )
    }

    fun evaluateCoupon(
        codeInput: String,
        items: List<CartItem>,
        availableCoupons: List<CouponOffer> = StoreConfig.COUPONS,
        deliveryType: DeliveryType? = null,
        paymentMethod: PaymentMethod? = null,
        subtotalSellingOverride: Double? = null
    ): CouponEvaluation {
        val code = codeInput.trim().uppercase()
        if (code.isBlank()) {
            return CouponEvaluation(false, "", 0.0, "Enter a coupon code.")
        }
        val offer = availableCoupons.firstOrNull { it.active && it.code.equals(code, ignoreCase = true) }
            ?: return CouponEvaluation(false, code, 0.0, "Invalid coupon code \"$code\".")

        val hasProductScope = offer.productIds.isNotEmpty()
        val matchingItems = if (hasProductScope && items.isNotEmpty()) {
            val allowedSet = offer.productIds.toSet()
            items.filter { allowedSet.contains(it.productId) }
        } else {
            items
        }

        if (hasProductScope && items.isNotEmpty() && matchingItems.isEmpty()) {
            return CouponEvaluation(
                isValid = false,
                code = offer.code,
                discountAmount = 0.0,
                message = "${offer.code} is valid only on specific eligible product(s)."
            )
        }

        val eligibleSubtotal = if (matchingItems.isNotEmpty()) {
            matchingItems.fold(0.0) { acc, item -> acc + item.sellingPrice * item.quantity }
        } else {
            subtotalSellingOverride ?: 0.0
        }

        if (eligibleSubtotal < offer.minOrderAmount) {
            val need = (offer.minOrderAmount - eligibleSubtotal).roundToInt()
            val scopeText = if (hasProductScope) " of eligible product(s)" else ""
            return CouponEvaluation(
                isValid = false,
                code = offer.code,
                discountAmount = 0.0,
                message = "Add ₹$need more$scopeText to unlock ${offer.code}."
            )
        }

        if (deliveryType != null && offer.allowedDeliveryTypes.isNotEmpty()) {
            val ok = offer.allowedDeliveryTypes.any { it.equals(deliveryType.name, ignoreCase = true) }
            if (!ok) {
                val allowedText = offer.allowedDeliveryTypes.joinToString(" or ") {
                    if (it.equals("STORE_PICKUP", ignoreCase = true)) "Collect at Store (15 Mins)" else "Online Home Delivery"
                }
                return CouponEvaluation(
                    isValid = false,
                    code = offer.code,
                    discountAmount = 0.0,
                    message = "${offer.code} is valid only for $allowedText."
                )
            }
        }

        if (paymentMethod != null && offer.allowedPaymentMethods.isNotEmpty()) {
            val ok = offer.allowedPaymentMethods.any { it.equals(paymentMethod.name, ignoreCase = true) }
            if (!ok) {
                val allowedText = offer.allowedPaymentMethods.joinToString(" or ") {
                    if (it.equals("UPI_DIRECT", ignoreCase = true)) "Paid Online (UPI)" else "Pay at Store Counter"
                }
                return CouponEvaluation(
                    isValid = false,
                    code = offer.code,
                    discountAmount = 0.0,
                    message = "${offer.code} is valid only for $allowedText."
                )
            }
        }

        val rawDiscount = if (offer.percentDiscount > 0) {
            (eligibleSubtotal * offer.percentDiscount) / 100.0
        } else {
            offer.flatDiscount
        }
        val cappedDiscount = if (offer.maxDiscount > 0.0) {
            rawDiscount.coerceAtMost(offer.maxDiscount)
        } else {
            rawDiscount
        }
        val discount = cappedDiscount.coerceAtMost(eligibleSubtotal)
        val pendingRules = mutableListOf<String>()
        if (deliveryType == null && offer.allowedDeliveryTypes.isNotEmpty()) {
            pendingRules += offer.allowedDeliveryTypes.joinToString("/") {
                if (it.equals("STORE_PICKUP", ignoreCase = true)) "Collect at Store" else "Home Delivery"
            }
        }
        if (paymentMethod == null && offer.allowedPaymentMethods.isNotEmpty()) {
            pendingRules += offer.allowedPaymentMethods.joinToString("/") {
                if (it.equals("UPI_DIRECT", ignoreCase = true)) "Pay Online (UPI)" else "Pay at Store"
            }
        }
        val suffix = if (pendingRules.isNotEmpty()) " (${pendingRules.joinToString(" • ")} only)" else ""
        return CouponEvaluation(
            isValid = true,
            code = offer.code,
            discountAmount = discount,
            message = "${offer.code} applied! You save ₹${discount.roundToInt()}$suffix."
        )
    }

    fun calculateCartSummary(
        items: List<CartItem>,
        couponCode: String = "",
        availableCoupons: List<CouponOffer> = StoreConfig.COUPONS,
        deliveryType: DeliveryType? = null,
        paymentMethod: PaymentMethod? = null
    ): CartSummary {
        val totalItems = items.fold(0) { acc, item -> acc + item.quantity }
        val totalMrp = items.fold(0.0) { acc, item ->
            val effectiveMrp = if (item.mrp > item.sellingPrice) item.mrp else item.sellingPrice
            acc + effectiveMrp * item.quantity
        }
        val totalSelling = items.fold(0.0) { acc, item -> acc + item.sellingPrice * item.quantity }
        val totalDiscount = (totalMrp - totalSelling).coerceAtLeast(0.0)
        val couponEval = if (couponCode.isNotBlank() && totalSelling > 0.0) {
            evaluateCoupon(couponCode, items, availableCoupons, deliveryType, paymentMethod)
        } else {
            CouponEvaluation(false, "", 0.0, "")
        }
        val couponDiscount = if (couponEval.isValid) couponEval.discountAmount else 0.0
        val deliveryFee = 0.0
        val finalPayable = (totalSelling - couponDiscount + deliveryFee).coerceAtLeast(0.0)

        return CartSummary(
            totalItems = totalItems,
            totalMrp = totalMrp,
            totalSelling = totalSelling,
            totalDiscount = totalDiscount,
            couponCode = if (couponEval.isValid) couponEval.code else "",
            couponDiscount = couponDiscount,
            deliveryFee = deliveryFee,
            finalPayable = finalPayable,
            couponMessage = couponEval.message
        )
    }

    fun checkPincode(pincode: String, isAvailable: Boolean): PincodeEstimate {
        if (!isAvailable) {
            return PincodeEstimate(
                isValid = false,
                isVizagExpress = false,
                headline = "Currently Out of Stock",
                details = "Ordering and reservations are temporarily unavailable for this item."
            )
        }
        val clean = pincode.trim()
        if (!Regex("^\\d{6}$").matches(clean)) {
            return PincodeEstimate(
                isValid = false,
                isVizagExpress = false,
                headline = "Invalid Pincode",
                details = "Please enter a valid 6-digit Indian PIN code."
            )
        }
        return if (clean.startsWith("530")) {
            PincodeEstimate(
                isValid = true,
                isVizagExpress = true,
                headline = "Direct Store Pickup in 15 Mins ($clean)",
                details = "Same-Day Express Delivery available across Visakhapatnam within 24 Hours. Cash & UPI accepted."
            )
        } else {
            PincodeEstimate(
                isValid = true,
                isVizagExpress = false,
                headline = "Standard Courier Delivery to $clean",
                details = "Dispatched from Gajuwaka within 24 hrs • Est. delivery in 2-3 business days."
            )
        }
    }

    fun buildUpiPayUri(
        upiId: String,
        merchantCode: String,
        orderId: String,
        amount: Double
    ): String {
        val pa = urlEncode(upiId.trim())
        val pn = urlEncode("MKart")
        val tr = urlEncode(orderId)
        val tn = urlEncode("MKart Order $orderId")
        val am = formatTwoDecimals(amount)
        val mcPart = if (merchantCode.isNotBlank()) "&mc=${urlEncode(merchantCode.trim())}" else ""
        return "upi://pay?pa=$pa&pn=$pn$mcPart&tr=$tr&tn=$tn&am=$am&cu=INR"
    }

    fun formatWhatsAppOrderMessage(order: StoreOrder): String {
        val itemsText = order.items.joinToString("\n") { item ->
            "• ${item.title} x${item.quantity} = ₹${(item.unitPrice * item.quantity).roundToInt()}"
        }
        val screenshotNote = when {
            order.paymentMethod == PaymentMethod.UPI_DIRECT && order.deliveryType == DeliveryType.STORE_PICKUP ->
                "\nNote: I will show my UPI payment screenshot at the store counter."
            order.paymentMethod == PaymentMethod.UPI_DIRECT ->
                "\nNote: Attaching my UPI payment screenshot for 2-hr backend confirmation."
            else -> ""
        }
        return """
            |*NEW MKART APP ORDER*
            |Order ID: ${order.orderId}
            |Payment: ${order.paymentMethod.title} (${order.paymentStatus})$screenshotNote
            |--------------------------------
            |$itemsText
            |*Total Payable: ₹${order.totalAmount.roundToInt()}*
            |--------------------------------
            |Delivery: ${order.deliveryType.title}
            |Customer: ${order.customerName}
            |Phone: ${order.customerPhone}
            |Address: ${order.formattedAddress}
        """.trimMargin()
    }

    fun generateOrderId(nowMillis: Long = currentTimeMillis()): String {
        val suffix = ((nowMillis / 1000L) % 100000L).toString().padStart(5, '0')
        val rand = ((nowMillis % 89L) + 10L).toString()
        return "MK-$suffix$rand"
    }

    fun formatPrice(amount: Double): String {
        val rounded = amount.roundToLong()
        val sign = if (rounded < 0L) "-" else ""
        val digits = abs(rounded).toString()
        if (digits.length <= 3) {
            return "${sign}₹$digits"
        }
        val lastThree = digits.takeLast(3)
        val rest = digits.dropLast(3)
        val groupedRest = StringBuilder()
        var count = 0
        for (i in rest.length - 1 downTo 0) {
            groupedRest.append(rest[i])
            count++
            if (count % 2 == 0 && i != 0) {
                groupedRest.append(',')
            }
        }
        return "${sign}₹${groupedRest.reverse()},$lastThree"
    }

    private fun formatTwoDecimals(value: Double): String {
        val paiseTotal = (value * 100.0).roundToLong()
        val sign = if (paiseTotal < 0L) "-" else ""
        val absPaise = abs(paiseTotal)
        val whole = absPaise / 100L
        val frac = (absPaise % 100L).toString().padStart(2, '0')
        return "$sign$whole.$frac"
    }

    fun urlEncode(value: String): String {
        val bytes = value.encodeToByteArray()
        val out = StringBuilder(bytes.size)
        for (b in bytes) {
            val c = b.toInt() and 0xFF
            when {
                c in 'a'.code..'z'.code ||
                    c in 'A'.code..'Z'.code ||
                    c in '0'.code..'9'.code ||
                    c == '-'.code || c == '_'.code || c == '.'.code || c == '~'.code -> {
                    out.append(c.toChar())
                }
                c == ' '.code -> out.append("%20")
                else -> {
                    out.append('%')
                    out.append(c.toString(16).uppercase().padStart(2, '0'))
                }
            }
        }
        return out.toString()
    }
}
