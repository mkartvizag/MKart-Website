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

            orders += StoreOrder(
                orderId = str(obj, "order_id"),
                createdAtDisplay = str(obj, "created_at").take(16).replace("T", " "),
                items = parsedItems,
                totalAmount = dbl(obj, "total_amount"),
                deliveryType = deliveryType,
                paymentMethod = paymentMethod,
                paymentStatus = str(obj, "payment_status", "Pending"),
                utrRef = str(obj, "utr_ref"),
                orderStatus = str(obj, "order_status", "Placed"),
                customerName = str(obj, "customer_name"),
                customerPhone = str(obj, "phone"),
                formattedAddress = str(obj, "address_text")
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
}
