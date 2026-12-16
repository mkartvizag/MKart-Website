package com.mkart.store.shared

import kotlinx.serialization.Serializable

object StoreConfig {
    const val SUPABASE_URL = "https://qryizrgkzamytqyebmuy.supabase.co"
    const val SUPABASE_ANON_KEY = "sb_publishable_TYj0vqJF7UYuWS08CwONsQ_C17O8oxD"
    const val SITE_URL = "https://www.mkartvizag.in"

    const val STORE_NAME = "MKart Mobile Accessories & Gadgets"
    const val STORE_SHORT_NAME = "MKart Store"
    const val STORE_PHONE_E164 = "+919966258855"
    const val WHATSAPP_NUMBER = "919966258855"
    const val STORE_EMAIL = "sales@mkartvizag.in"
    const val STORE_ADDRESS =
        "Shop No: 5, Indira Nagar, Old Gajuwaka, Opp Sree Kanya Theater Road, Visakhapatnam - 530026"
    const val STORE_TIMINGS = "9:00 AM - 10:00 PM (Open All 7 Days)"
    const val DEFAULT_PINCODE = "530026"
    const val APP_VERSION_CODE = 6
    const val APP_VERSION_NAME = "2.0.4"

    const val PRIVACY_POLICY_URL = "$SITE_URL/privacy-policy.html"
    const val TERMS_URL = "$SITE_URL/terms.html"
    const val REFUND_POLICY_URL = "$SITE_URL/terms.html#refund-policy"
    const val DATA_DELETION_URL = "$SITE_URL/privacy-policy.html#data-deletion"
    const val ANDROID_UPDATE_URL = "$SITE_URL/downloads/MKartStore.apk"
    const val IOS_UPDATE_URL = "$SITE_URL/#download-app"

    val ABOUT_APP_TEXT = """
        $STORE_NAME (App v$APP_VERSION_NAME)

        Wholesale & retail destination in Old Gajuwaka, Visakhapatnam for genuine mobile cases, tempered glass guards, fast chargers, audio gear, and smart gadgets.

        Store Address:
        $STORE_ADDRESS

        Store Hours: $STORE_TIMINGS
        Phone / WhatsApp: $STORE_PHONE_E164
        Email: $STORE_EMAIL
        Website: $SITE_URL
    """.trimIndent()

    val PRIVACY_POLICY_TEXT = """
        Effective Date: December 7, 2026

        1. Data Collected
        • Order & Delivery Details: Full name, 10-digit mobile number, delivery address, landmark, area, city, PIN code, and selected payment mode when you place an order.
        • Local Device Storage: Your bag, wishlist, saved addresses, recently viewed products, search history, and recent orders are stored locally on your device for instant access without passwords.
        • Order Lookup: Entering your mobile number in Account → Orders queries our order database to show past orders.

        2. What We Do NOT Collect
        • We do not collect contacts, photos, microphone audio, or background GPS location.
        • We do not run third-party ads or sell/rent your personal data.

        3. Third-Party Services
        • Supabase (HTTPS): Hosts our live product catalog and stores submitted orders.
        • WhatsApp & UPI Apps: Launched only when you tap to confirm an order or pay via UPI. We never see or store your UPI PIN.

        4. Data Deletion
        • Clear device data anytime in Account → Clear App Data & Delete Info.
        • To delete cloud order records, email $STORE_EMAIL or message WhatsApp $STORE_PHONE_E164 with your mobile number and Order ID (processed within 7 business days).
    """.trimIndent()

    val TERMS_AND_CONDITIONS_TEXT = """
        Effective Date: December 7, 2026

        1. Store & Pricing
        • All prices are in Indian Rupees (₹ INR) and subject to store stock availability at our Gajuwaka branch.
        • Promotional coupons (MKART50, UPI30, MEGA10) apply only when minimum order conditions are satisfied.

        2. Delivery & 15-Min Store Pickup
        • Store Pickup orders can be collected during open hours ($STORE_TIMINGS).
        • PIN code delivery timelines are estimates and depend on local dispatch availability.

        3. Payments & Confirmation
        • HDFC SmartHub Vyapar UPI payments and Pay at Store Pickup are supported (Cash on Delivery is currently unavailable). Orders may be verified via WhatsApp or phone call prior to dispatch.

        4. Governing Law
        • Governed by the laws of India (Visakhapatnam, Andhra Pradesh jurisdiction). Contact $STORE_PHONE_E164 or $STORE_EMAIL for support.
    """.trimIndent()

    val SHIPPING_RETURN_REFUND_TEXT = """
        Shipping & Store Pickup
        • 15-Min Express Store Pickup: Collect directly at Shop No: 5, Indira Nagar, Old Gajuwaka, Opp Sree Kanya Theater Road, Visakhapatnam - 530026.
        • Local Visakhapatnam & Standard Delivery: Estimated timelines appear after entering your 6-digit PIN code on the product page.

        Warranty, Exchange, Return & Refund Policy
        • Warranty: No Warranty (unless separately provided by the original brand service center).
        • Exchange Policy: No Exchange after sale.
        • Return Policy: No Return after delivery or pickup.
        • Refund Policy: No Refund once payment is completed and the item is handed over/delivered.

        Tip: When choosing Store Pickup, you may inspect and test your accessory at our counter before completing payment.
    """.trimIndent()

    // Configure your live merchant VPA here to enable one-tap GPay/PhonePe/Paytm/BHIM launch.
    const val DEFAULT_MERCHANT_UPI_ID = "Vyapar.175694221031@hdfcbank"
    const val DEFAULT_MERCHANT_CODE = "8999"

    val CATEGORIES = listOf(
        "All",
        "Cases & Covers",
        "Fast Chargers",
        "Screen Protectors",
        "Audio & Speakers",
        "Smart Gadgets",
        "Holders & Stands"
    )

    val CATEGORY_META = listOf(
        CategoryMeta(
            name = "All",
            shortLabel = "All",
            tagline = "Full Store Catalog",
            imagePath = "images/gadgets.png",
            badgeText = "ALL"
        ),
        CategoryMeta(
            name = "Cases & Covers",
            shortLabel = "Cases",
            tagline = "MagSafe, Matte & Armor",
            imagePath = "images/category-cases-v2.png",
            badgeText = "UP TO 65% OFF"
        ),
        CategoryMeta(
            name = "Fast Chargers",
            shortLabel = "Chargers",
            tagline = "65W GaN & 100W PD Cables",
            imagePath = "images/category-charging-v2.png",
            badgeText = "HOT"
        ),
        CategoryMeta(
            name = "Screen Protectors",
            shortLabel = "Guards",
            tagline = "9H Privacy & Matte Glass",
            imagePath = "images/screen_guards.png",
            badgeText = "FREE FIT"
        ),
        CategoryMeta(
            name = "Audio & Speakers",
            shortLabel = "Audio",
            tagline = "Neckbands, TWS & Bass",
            imagePath = "images/category-audio-v2.png",
            badgeText = "40H PLAY"
        ),
        CategoryMeta(
            name = "Smart Gadgets",
            shortLabel = "Gadgets",
            tagline = "Ultra Watches & Printers",
            imagePath = "images/category-smart-v2.png",
            badgeText = "TRENDING"
        ),
        CategoryMeta(
            name = "Holders & Stands",
            shortLabel = "Mounts",
            tagline = "Magnetic Car & Desk",
            imagePath = "images/category-holders-v2.png",
            badgeText = "VALUE"
        )
    )

    val BUDGET_CHIPS = listOf(
        BudgetChip(label = "All Deals", maxPrice = null, minDiscountPercent = null),
        BudgetChip(label = "Under ₹299", maxPrice = 299.0, minDiscountPercent = null),
        BudgetChip(label = "Under ₹499", maxPrice = 499.0, minDiscountPercent = null),
        BudgetChip(label = "Under ₹999", maxPrice = 999.0, minDiscountPercent = null),
        BudgetChip(label = "40%+ OFF", maxPrice = null, minDiscountPercent = 40)
    )

    val COUPONS = listOf(
        CouponOffer(
            code = "MKART50",
            title = "Flat ₹50 OFF",
            description = "Valid on orders ₹599 & above",
            minOrderAmount = 599.0,
            flatDiscount = 50.0,
            percentDiscount = 0,
            maxDiscount = 50.0
        ),
        CouponOffer(
            code = "UPI30",
            title = "Instant ₹30 OFF",
            description = "Special Gajuwaka launch offer on ₹349+",
            minOrderAmount = 349.0,
            flatDiscount = 30.0,
            percentDiscount = 0,
            maxDiscount = 30.0
        ),
        CouponOffer(
            code = "MEGA10",
            title = "Extra 10% OFF",
            description = "Save up to ₹150 on orders ₹999+",
            minOrderAmount = 999.0,
            flatDiscount = 0.0,
            percentDiscount = 10,
            maxDiscount = 150.0
        )
    )

    val HERO_BANNERS = listOf(
        HeroBanner(
            id = "banner-flash",
            tag = "FLASH DEAL • VIZAG",
            title = "MagSafe & Armor Cases",
            subtitle = "Drop-tested protection starting at ₹299",
            ctaText = "Shop Cases",
            targetCategory = "Cases & Covers",
            imagePath = "images/category-cases-v2.png",
            gradientStartHex = 0xFF0F172A,
            gradientEndHex = 0xFF1E293B
        ),
        HeroBanner(
            id = "banner-power",
            tag = "65W GAN POWER",
            title = "Super Fast Charging Fest",
            subtitle = "GaN Chargers & 100W Braided Cables • Up to 67% OFF",
            ctaText = "Explore Chargers",
            targetCategory = "Fast Chargers",
            imagePath = "images/category-charging-v2.png",
            gradientStartHex = 0xFF7F1D1D,
            gradientEndHex = 0xFFE60000
        ),
        HeroBanner(
            id = "banner-pickup",
            tag = "15-MIN STORE PICKUP",
            title = "Old Gajuwaka Express",
            subtitle = "Order on app, pick up in 15 mins • Free Tempered Glass Fit",
            ctaText = "Browse Gadgets",
            targetCategory = "Smart Gadgets",
            imagePath = "images/category-smart-v2.png",
            gradientStartHex = 0xFF1E3A8A,
            gradientEndHex = 0xFF2874F0
        )
    )

    val POPULAR_SEARCHES = listOf(
        "MagSafe Case",
        "65W GaN",
        "Privacy Glass",
        "Smart Watch",
        "Neckband",
        "Type-C Cable",
        "Car Mount",
        "Mini Printer"
    )

    val MANDATORY_POLICY_SPECS = linkedMapOf(
        "Warranty" to "No Warranty",
        "Exchange Policy" to "No Exchange",
        "Return Policy" to "No Return",
        "Refund Policy" to "No Refund"
    )
}

data class BudgetChip(
    val label: String,
    val maxPrice: Double?,
    val minDiscountPercent: Int?
)

data class CategoryMeta(
    val name: String,
    val shortLabel: String,
    val tagline: String,
    val imagePath: String,
    val badgeText: String
)

@Serializable
data class CouponOffer(
    val code: String,
    val title: String,
    val description: String,
    val minOrderAmount: Double,
    val flatDiscount: Double,
    val percentDiscount: Int,
    val maxDiscount: Double,
    val active: Boolean = true,
    val productIds: List<String> = emptyList(),
    val allowedDeliveryTypes: List<String> = emptyList(),
    val allowedPaymentMethods: List<String> = emptyList()
)

@Serializable
data class HeroBanner(
    val id: String,
    val tag: String,
    val title: String,
    val subtitle: String,
    val ctaText: String,
    val targetCategory: String,
    val imagePath: String,
    val gradientStartHex: Long,
    val gradientEndHex: Long,
    val imageOnly: Boolean = false
)
