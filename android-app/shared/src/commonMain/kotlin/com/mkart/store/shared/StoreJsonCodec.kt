package com.mkart.store.shared

import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put

object StoreJsonCodec {
    val json = Json {
        ignoreUnknownKeys = true
        isLenient = true
        encodeDefaults = true
    }

    private val internalKeys = setOf(
        "images",
        "offer_tag",
        "seo",
        "is_trending",
        "trending_rank",
        "trending_badge",
        "video_url"
    )

    fun parseProductsArray(body: String): List<StoreProduct> {
        if (body.isBlank()) return emptyList()
        val array = json.parseToJsonElement(body).jsonArray
        return array.mapNotNull { el ->
            (el as? JsonObject)?.let { parseStoreProduct(it) }
        }
    }

    fun buildOrderPayloadJson(order: StoreOrder): String {
        val itemsElement = json.parseToJsonElement(json.encodeToString(order.items))
        val payload = buildJsonObject {
            put("order_id", order.orderId)
            put("customer_name", order.customerName)
            put("phone", order.customerPhone)
            put("delivery_type", order.deliveryType.name)
            put("payment_method", order.paymentMethod.name)
            put("payment_status", order.paymentStatus)
            put("utr_ref", order.utrRef)
            put("order_status", order.orderStatus)
            put("total_amount", order.totalAmount)
            put("address_text", order.formattedAddress)
            put("items_json", itemsElement)
        }
        return json.encodeToString(payload)
    }

    fun buildOrderRpcPayloadJson(order: StoreOrder): String {
        val itemsElement = json.parseToJsonElement(json.encodeToString(order.items))
        val payload = buildJsonObject {
            put("order_id", order.orderId)
            put("customer_name", order.customerName)
            put("phone", order.customerPhone)
            put("delivery_type", order.deliveryType.name)
            put("payment_method", order.paymentMethod.name)
            put("payment_status", order.paymentStatus)
            put("utr_ref", order.utrRef)
            put("order_status", order.orderStatus)
            put("coupon_code", order.couponCode)
            put("total_amount", order.totalAmount)
            put("address_text", order.formattedAddress)
            put("items_json", itemsElement)
        }
        return json.encodeToString(payload)
    }

    fun parseOrdersArray(body: String): List<StoreOrder> {
        if (body.isBlank()) return emptyList()
        val array = json.parseToJsonElement(body).jsonArray
        val orders = mutableListOf<StoreOrder>()
        for (el in array) {
            val obj = el as? JsonObject ?: continue
            val parsedItems = runCatching {
                val itemsEl = obj["items_json"]
                if (itemsEl != null) {
                    json.decodeFromJsonElement<List<OrderItemSnapshot>>(
                        kotlinx.serialization.builtins.ListSerializer(OrderItemSnapshot.serializer()),
                        itemsEl
                    )
                } else {
                    emptyList()
                }
            }.getOrDefault(emptyList())

            val deliveryType = runCatching {
                DeliveryType.valueOf(str(obj, "delivery_type", DeliveryType.HOME_DELIVERY.name))
            }.getOrDefault(DeliveryType.HOME_DELIVERY)

            val paymentMethod = runCatching {
                PaymentMethod.valueOf(str(obj, "payment_method", PaymentMethod.CASH_ON_DELIVERY.name))
            }.getOrDefault(PaymentMethod.CASH_ON_DELIVERY)

            val rawCreatedAt = str(obj, "created_at")
            orders += StoreOrder(
                orderId = str(obj, "order_id"),
                createdAtDisplay = rawCreatedAt.take(16).replace("T", " "),
                items = parsedItems,
                totalAmount = dbl(obj, "total_amount"),
                deliveryType = deliveryType,
                paymentMethod = paymentMethod,
                paymentStatus = str(obj, "payment_status", "Pending"),
                utrRef = str(obj, "utr_ref"),
                orderStatus = str(obj, "order_status", "Placed"),
                customerName = str(obj, "customer_name"),
                customerPhone = str(obj, "phone"),
                formattedAddress = str(obj, "address_text"),
                createdAtEpochMs = parseIsoTimestampMillis(rawCreatedAt)
            )
        }
        return orders
    }

    private fun parseStoreProduct(obj: JsonObject): StoreProduct {
        val id = str(obj, "id")
        val title = str(obj, "title")
        val category = str(obj, "category", "Accessories")
        val brand = str(obj, "brand", "MKart")
        val sellingPrice = dbl(obj, "selling_price")
        val mrp = dbl(obj, "mrp", sellingPrice)
        val computedDiscount = StoreEngine.computeDiscountPercent(sellingPrice, mrp)
        val discountPercent = int(obj, "discount_percent", computedDiscount)
        val rating = dbl(obj, "rating", 4.5)
        val ratingCount = int(obj, "rating_count", 1)
        val badge = str(obj, "badge")
        val stockStatus = str(obj, "stock_status", "in_stock")
        val mainImage = str(obj, "image", "images/category-cases-v2.png")
        val description = str(obj, "description")

        val specsObj = (obj["specs"] as? JsonObject) ?: JsonObject(emptyMap())

        val images = mutableListOf<String>()
        (specsObj["images"] as? JsonArray)?.forEach { el ->
            (el as? JsonPrimitive)?.content?.takeIf { it.isNotBlank() }?.let { images += it }
        }
        if (images.isEmpty()) {
            (obj["images"] as? JsonArray)?.forEach { el ->
                (el as? JsonPrimitive)?.content?.takeIf { it.isNotBlank() }?.let { images += it }
            }
        }
        if (images.isEmpty() && mainImage.isNotBlank()) {
            images += mainImage
        }

        val highlights = mutableListOf<String>()
        (obj["highlights"] as? JsonArray)?.forEach { el ->
            (el as? JsonPrimitive)?.content?.takeIf { it.isNotBlank() }?.let { highlights += it }
        }

        val specsMap = linkedMapOf<String, String>()
        for ((k, v) in specsObj) {
            if (!internalKeys.contains(k) && v is JsonPrimitive) {
                specsMap[k] = v.content
            }
        }
        if (brand.isNotBlank() && !specsMap.containsKey("Brand")) {
            specsMap["Brand"] = brand
        }
        if (category.isNotBlank() && !specsMap.containsKey("Category")) {
            specsMap["Category"] = category
        }
        for ((policyKey, policyVal) in StoreConfig.MANDATORY_POLICY_SPECS) {
            specsMap[policyKey] = policyVal
        }

        val offerTag = str(specsObj, "offer_tag").ifBlank { str(obj, "offer_tag") }
        val isTrending = bool(specsObj, "is_trending", bool(obj, "is_trending", false))
        val trendingRank = int(specsObj, "trending_rank", int(obj, "trending_rank", 0))
        val trendingBadge = str(specsObj, "trending_badge").ifBlank { str(obj, "trending_badge") }
        val videoUrl = str(specsObj, "video_url").ifBlank { str(obj, "video_url") }
        val slug = str(obj, "slug", id)

        return StoreProduct(
            id = id,
            title = title,
            category = category,
            brand = brand,
            sellingPrice = sellingPrice,
            mrp = mrp,
            discountPercent = discountPercent,
            rating = rating,
            ratingCount = ratingCount,
            badge = badge,
            stockStatus = stockStatus,
            image = images.firstOrNull() ?: mainImage,
            images = images,
            description = description,
            highlights = highlights,
            specs = specsMap,
            offerTag = offerTag,
            isTrending = isTrending,
            trendingRank = trendingRank,
            trendingBadge = trendingBadge,
            videoUrl = videoUrl,
            slug = slug
        )
    }

    fun parseAppConfig(body: String): RemoteAppConfig {
        if (body.isBlank()) return RemoteAppConfig()
        val rootEl = runCatching { json.parseToJsonElement(body) }.getOrNull() ?: return RemoteAppConfig()
        val rowObj = when (rootEl) {
            is JsonArray -> rootEl.firstOrNull() as? JsonObject
            is JsonObject -> rootEl
            else -> null
        } ?: return RemoteAppConfig()

        val cfg = (rowObj["config_json"] as? JsonObject) ?: rowObj

        val parsedCoupons = runCatching {
            val arr = cfg["coupons"] as? JsonArray ?: return@runCatching StoreConfig.COUPONS
            arr.mapNotNull { el ->
                val obj = el as? JsonObject ?: return@mapNotNull null
                val code = str(obj, "code")
                if (code.isBlank()) return@mapNotNull null
                CouponOffer(
                    code = code.uppercase(),
                    title = str(obj, "title", code),
                    description = str(obj, "description"),
                    minOrderAmount = dbl(obj, "minOrderAmount", 0.0),
                    flatDiscount = dbl(obj, "flatDiscount", 0.0),
                    percentDiscount = int(obj, "percentDiscount", 0),
                    maxDiscount = dbl(obj, "maxDiscount", 50.0),
                    active = bool(obj, "active", true),
                    productIds = strList(obj, "productIds"),
                    allowedDeliveryTypes = strList(obj, "allowedDeliveryTypes"),
                    allowedPaymentMethods = strList(obj, "allowedPaymentMethods")
                )
            }
        }.getOrDefault(StoreConfig.COUPONS)

        val parsedBanners = runCatching {
            val arr = cfg["hero_banners"] as? JsonArray ?: return@runCatching StoreConfig.HERO_BANNERS
            arr.mapIndexedNotNull { idx, el ->
                val obj = el as? JsonObject ?: return@mapIndexedNotNull null
                val title = str(obj, "title")
                val imagePath = str(obj, "imagePath", "")
                val subtitle = str(obj, "subtitle")
                val imageOnly = bool(obj, "imageOnly", title.isBlank() && imagePath.isNotBlank())
                if (title.isBlank() && imagePath.isBlank()) return@mapIndexedNotNull null
                val startHex = (obj["gradientStartHex"] as? JsonPrimitive)?.content?.toLongOrNull() ?: 0xFF0F172A
                val endHex = (obj["gradientEndHex"] as? JsonPrimitive)?.content?.toLongOrNull() ?: 0xFF1E293B
                HeroBanner(
                    id = str(obj, "id", "banner_$idx"),
                    tag = str(obj, "tag", "MKART OFFER"),
                    title = title,
                    subtitle = subtitle,
                    ctaText = str(obj, "ctaText", "Shop Now"),
                    targetCategory = str(obj, "targetCategory", "All"),
                    imagePath = imagePath.ifBlank { "images/category-cases-v2.png" },
                    gradientStartHex = startHex,
                    gradientEndHex = endHex,
                    imageOnly = imageOnly
                )
            }.ifEmpty { StoreConfig.HERO_BANNERS }
        }.getOrDefault(StoreConfig.HERO_BANNERS)

        val parsedLivePill = (cfg["live_pill"] as? JsonObject)?.let { obj ->
            LiveNotificationPill(
                enabled = bool(obj, "enabled", false),
                id = str(obj, "id"),
                tag = str(obj, "tag", "FLASH DROP"),
                title = str(obj, "title"),
                subtitle = str(obj, "subtitle"),
                tone = str(obj, "tone", "deal"),
                ctaText = str(obj, "ctaText", "Shop Now"),
                targetType = str(obj, "targetType", "tab:trending"),
                imageUrl = str(obj, "imageUrl")
            )
        }

        return RemoteAppConfig(
            storeOpen = bool(cfg, "store_open", true),
            announcementBanner = str(cfg, "announcement_banner"),
            storeTimings = str(cfg, "store_timings", StoreConfig.STORE_TIMINGS),
            storePhone = str(cfg, "store_phone", StoreConfig.STORE_PHONE_E164),
            whatsappNumber = str(cfg, "whatsapp_number", StoreConfig.WHATSAPP_NUMBER),
            storeEmail = str(cfg, "store_email", StoreConfig.STORE_EMAIL),
            storeAddress = str(cfg, "store_address", StoreConfig.STORE_ADDRESS),
            merchantUpiId = str(cfg, "merchant_upi_id", StoreConfig.DEFAULT_MERCHANT_UPI_ID)
                .ifBlank { StoreConfig.DEFAULT_MERCHANT_UPI_ID },
            merchantCode = str(cfg, "merchant_code", StoreConfig.DEFAULT_MERCHANT_CODE)
                .ifBlank { StoreConfig.DEFAULT_MERCHANT_CODE },
            latestVersionCode = int(cfg, "latest_version_code", StoreConfig.APP_VERSION_CODE),
            latestVersionName = str(cfg, "latest_version_name", StoreConfig.APP_VERSION_NAME),
            androidUpdateUrl = str(cfg, "android_update_url", StoreConfig.ANDROID_UPDATE_URL),
            iosUpdateUrl = str(cfg, "ios_update_url", StoreConfig.IOS_UPDATE_URL),
            updateNotes = str(cfg, "update_notes"),
            coupons = parsedCoupons,
            heroBanners = parsedBanners,
            livePill = parsedLivePill
        )
    }

    private fun str(obj: JsonObject, key: String, fallback: String = ""): String {
        val el: JsonElement = obj[key] ?: return fallback
        val prim = el as? JsonPrimitive ?: return fallback
        return if (prim.isString || prim.content != "null") prim.content else fallback
    }

    private fun dbl(obj: JsonObject, key: String, fallback: Double = 0.0): Double {
        val prim = obj[key] as? JsonPrimitive ?: return fallback
        return prim.doubleOrNull ?: fallback
    }

    private fun int(obj: JsonObject, key: String, fallback: Int = 0): Int {
        val prim = obj[key] as? JsonPrimitive ?: return fallback
        return prim.intOrNull ?: fallback
    }

    private fun bool(obj: JsonObject, key: String, fallback: Boolean = false): Boolean {
        val prim = obj[key] as? JsonPrimitive ?: return fallback
        return prim.booleanOrNull ?: fallback
    }

    private fun strList(obj: JsonObject, key: String): List<String> {
        val arr = obj[key] as? JsonArray ?: return emptyList()
        return arr.mapNotNull { el ->
            (el as? JsonPrimitive)?.content?.trim()?.takeIf { it.isNotEmpty() && it != "null" }
        }
    }

    /**
     * Pure-Kotlin ISO-8601 timestamp parser (supports Z and +HH:MM / -HH:MM offsets)
     * so both Android and iOS can calculate the exact live customer 5-minute countdown.
     */
    private fun parseIsoTimestampMillis(raw: String): Long {
        val trimmed = raw.trim()
        val match = Regex(
            """^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?(Z|[+-]\d{2}:?\d{2})?$"""
        ).find(trimmed) ?: return 0L

        return runCatching {
            val year = match.groupValues[1].toLong()
            val month = match.groupValues[2].toLong()
            val day = match.groupValues[3].toLong()
            val hour = match.groupValues[4].toLong()
            val minute = match.groupValues[5].toLong()
            val second = match.groupValues[6].toLong()
            val frac = match.groupValues[7].take(3).padEnd(3, '0').toLongOrNull() ?: 0L
            val tz = match.groupValues[8]

            // Howard Hinnant civil-from-days algorithm (days since 1970-01-01)
            val yAdj = year - if (month <= 2) 1L else 0L
            val era = (if (yAdj >= 0) yAdj else yAdj - 399L) / 400L
            val yoe = yAdj - era * 400L
            val doy = (153L * (month + if (month > 2) -3L else 9L) + 2L) / 5L + day - 1L
            val doe = yoe * 365L + yoe / 4L - yoe / 100L + doy
            val daysSinceEpoch = era * 146097L + doe - 719468L

            var utcSeconds = daysSinceEpoch * 86400L + hour * 3600L + minute * 60L + second
            if (tz.startsWith("+") || tz.startsWith("-")) {
                val sign = if (tz.startsWith("-")) -1L else 1L
                val cleanTz = tz.substring(1).replace(":", "")
                val tzH = cleanTz.take(2).toLongOrNull() ?: 0L
                val tzM = cleanTz.drop(2).take(2).toLongOrNull() ?: 0L
                utcSeconds -= sign * (tzH * 3600L + tzM * 60L)
            }
            utcSeconds * 1000L + frac
        }.getOrDefault(0L)
    }
}
