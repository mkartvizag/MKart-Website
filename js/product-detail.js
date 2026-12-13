/**
 * MKart Dedicated Product Details Engine
 * Flipkart-Style Viewing Experience with Supabase Live Sync
 */

const SUPABASE_CONFIG = {
    url: 'https://qryizrgkzamytqyebmuy.supabase.co',
    anonKey: 'sb_publishable_TYj0vqJF7UYuWS08CwONsQ_C17O8oxD',
    table: 'products'
};

class ProductDetailPage {
    constructor() {
        this.productRef = this.getProductIdFromURL();
        this.productId = this.productRef.id || this.productRef.slug || 'mk-cs-01';
        this.product = null;
        this.allProducts = [];
        this.activeImageIndex = 0;
        this.images = [];

        this.init();
    }

    getProductIdFromURL() {
        const params = new URLSearchParams(window.location.search);
        return {
            id: params.get('id') || '',
            slug: params.get('name') || params.get('slug') || ''
        };
    }

    async init() {
        this.showLoading();
        await this.loadProductData();
        if (this.product) {
            this.renderProduct();
            this.renderRelatedProducts();
            this.bindEvents();
        } else {
            this.showNotFound();
        }
    }

    showLoading() {
        const container = document.getElementById('productDetailRoot');
        if (container) {
            container.innerHTML = `
                <div style="text-align: center; padding: 100px 20px; color: #64748b;">
                    <i class="fa-solid fa-spinner fa-spin" style="font-size: 2.5rem; color: #e60000; margin-bottom: 16px;"></i>
                    <h2 style="font-size: 1.25rem; font-weight: 700; color: #0f172a;">Loading product details...</h2>
                    <p>Fetching real-time stock and prices from Gajuwaka store</p>
                </div>
            `;
        }
    }

    showNotFound() {
        const container = document.getElementById('productDetailRoot');
        if (container) {
            container.innerHTML = `
                <div style="text-align: center; padding: 100px 20px; max-width: 500px; margin: 0 auto;">
                    <i class="fa-solid fa-box-open" style="font-size: 3.5rem; color: #cbd5e1; margin-bottom: 16px;"></i>
                    <h2 style="font-size: 1.5rem; font-weight: 800; color: #0f172a; margin-bottom: 8px;">Product Not Found</h2>
                    <p style="color: #64748b; margin-bottom: 24px;">The accessory you are looking for might have been moved or is currently out of stock.</p>
                    <a href="index.html#products" class="btn btn-primary">
                        <i class="fa-solid fa-arrow-left"></i> Back to Store Catalog
                    </a>
                </div>
            `;
        }
    }

    async loadProductData() {
        // 1. Try Supabase
        if (SUPABASE_CONFIG.url && SUPABASE_CONFIG.anonKey) {
            try {
                // Fetch current product
                const res = await fetch(`${SUPABASE_CONFIG.url}/rest/v1/${SUPABASE_CONFIG.table}?select=*&order=created_at.desc`, {
                    headers: {
                        'apikey': SUPABASE_CONFIG.anonKey,
                        'Authorization': `Bearer ${SUPABASE_CONFIG.anonKey}`
                    }
                });

                if (res.ok) {
                    const data = await res.json();
                    if (Array.isArray(data) && data.length > 0) {
                        this.allProducts = data;
                        this.product = this.findMatchingProduct(data) || data[0];
                        this.productId = this.product ? this.product.id : this.productId;
                        return;
                    }
                }
            } catch (err) {
                console.warn('Supabase fetch failed, falling back to local json', err);
            }
        }

        // 2. Fallback to data/products.json
        try {
            const res = await fetch('data/products.json');
            if (res.ok) {
                this.allProducts = await res.json();
                this.product = this.findMatchingProduct(this.allProducts) || this.allProducts[0];
                this.productId = this.product ? this.product.id : this.productId;
            }
        } catch (e) {
            console.error('Failed to load local json', e);
        }
    }

    findMatchingProduct(list) {
        const refId = (this.productRef?.id || '').trim();
        const refSlug = (this.productRef?.slug || '').trim().toLowerCase();
        if (refId) {
            const byId = list.find(p => p.id === refId);
            if (byId) return byId;
        }
        if (refSlug) {
            const bySlug = list.find(p =>
                String(p.slug || '').toLowerCase() === refSlug ||
                String(p.specs?.seo?.slug || '').toLowerCase() === refSlug
            );
            if (bySlug) return bySlug;
        }
        return list.find(p => p.id === 'mk-cs-01') || list[0] || null;
    }

    renderProduct() {
        const p = this.product;
        if (!p) return;

        // Images array extraction with clean fallback
        let rawImgs = [];
        if (p.specs && Array.isArray(p.specs.images) && p.specs.images.length > 0) {
            rawImgs = p.specs.images;
        } else if (Array.isArray(p.images) && p.images.length > 0) {
            rawImgs = p.images;
        } else if (p.image) {
            rawImgs = [p.image];
        }
        this.images = rawImgs.filter(img => typeof img === 'string' && img.trim().length > 0);
        if (this.images.length === 0) {
            this.images = ['images/category-cases-v2.png'];
        }

        // Apply Google SEO & OpenGraph Structured Data
        this.updateSEO(p);

        const offerTag = (p.specs && p.specs.offer_tag) || p.offer_tag || '';
        const discount = p.discount_percent || (p.mrp && p.selling_price ? Math.round(((p.mrp - p.selling_price) / p.mrp) * 100) : 0);
        const savingsAmount = (p.mrp && p.selling_price && p.mrp > p.selling_price) ? (p.mrp - p.selling_price) : 0;

        const waText = encodeURIComponent(`Hi MKart Gajuwaka, I would like to order:
Product: ${p.title} (ID: ${p.id})
Category: ${p.category}
Price: ₹${p.selling_price} (MRP: ₹${p.mrp}, ${discount}% OFF)
Please confirm stock availability for store pickup / delivery in Visakhapatnam.`);

        const isStock = p.stock_status !== 'out_of_stock';

        // Filter specs to display (skip internal metadata keys and objects)
        const internalSpecKeys = new Set(['images', 'offer_tag', 'seo', 'is_trending', 'trending_rank', 'trending_badge', 'video_url']);
        const cleanSpecs = {};
        if (p.specs && typeof p.specs === 'object') {
            for (const [key, val] of Object.entries(p.specs)) {
                if (!internalSpecKeys.has(key) && val !== null && val !== undefined && typeof val !== 'object') {
                    cleanSpecs[key] = val;
                }
            }
        }
        if (p.brand && !cleanSpecs['Brand']) cleanSpecs['Brand'] = p.brand;
        if (p.category && !cleanSpecs['Category']) cleanSpecs['Category'] = p.category;
        cleanSpecs['Warranty'] = 'No Warranty';
        cleanSpecs['Exchange Policy'] = 'No Exchange';
        cleanSpecs['Return Policy'] = 'No Return';
        cleanSpecs['Refund Policy'] = 'No Refund';

        const root = document.getElementById('productDetailRoot');
        if (!root) return;

        root.innerHTML = `
            <!-- Breadcrumbs -->
            <section class="fk-breadcrumb-section" aria-label="Breadcrumbs">
                <div class="container fk-breadcrumb-container">
                    <a href="index.html"><i class="fa-solid fa-house"></i> Home</a>
                    <span class="fk-breadcrumb-sep">/</span>
                    <a href="index.html#products">Deals &amp; Accessories</a>
                    <span class="fk-breadcrumb-sep">/</span>
                    <span style="color: #64748b;">${p.category || 'Accessories'}</span>
                    <span class="fk-breadcrumb-sep">/</span>
                    <span class="fk-breadcrumb-current" title="${p.title}">${p.title}</span>

                    <a href="index.html#products" class="fk-back-link">
                        <i class="fa-solid fa-arrow-left"></i> Back to All Deals
                    </a>
                </div>
            </section>

            <!-- Product Main Section -->
            <section class="fk-detail-section">
                <div class="container fk-detail-grid">

                    <!-- Left: Gallery & Instant Actions -->
                    <div class="fk-detail-gallery-col">
                        <div class="fk-gallery-wrapper">
                            <!-- Thumbnails (Vertical on desktop) -->
                            <div class="fk-gallery-thumbs" id="galleryThumbs" role="tablist" aria-label="Product thumbnails">
                                ${this.images.map((img, idx) => `
                                    <button type="button" 
                                            class="fk-thumb-btn ${idx === 0 ? 'active' : ''}" 
                                            data-index="${idx}"
                                            aria-label="View photo ${idx + 1}"
                                            role="tab"
                                            aria-selected="${idx === 0 ? 'true' : 'false'}">
                                        <img src="${img}" alt="${p.title} photo ${idx + 1}" loading="lazy" onerror="this.onerror=null; this.src='images/category-cases-v2.png';">
                                    </button>
                                `).join('')}
                            </div>

                            <!-- Main Viewport -->
                            <div class="fk-main-image-viewport" id="mainImageViewport">
                                <div class="fk-gallery-badge-overlay">
                                    ${p.badge ? `<span class="fk-badge-large"><i class="fa-solid fa-bolt"></i> ${p.badge}</span>` : ''}
                                    ${discount > 0 ? `<span class="fk-discount-badge-large">${discount}% OFF</span>` : ''}
                                </div>
                                <img id="mainHeroImage" 
                                     src="${this.images[0]}" 
                                     alt="${p.title}" 
                                     fetchpriority="high"
                                     width="440" 
                                     height="440"
                                     onerror="this.onerror=null; this.src='images/category-cases-v2.png';">
                            </div>
                        </div>
                    </div>

                    <!-- Right: Product Information & Specifications -->
                    <div class="fk-detail-info-col">

                        <div class="fk-detail-header-meta">
                            <span class="fk-category-pill">${p.category || 'Accessories'}</span>
                            <span class="fk-stock-pill ${isStock ? 'fk-stock-in' : 'fk-stock-out'}">
                                <i class="fa-solid ${isStock ? 'fa-circle-check' : 'fa-circle-xmark'}"></i>
                                ${isStock ? 'In Stock • Ready for Pickup' : 'Out of Stock'}
                            </span>
                            ${p.brand ? `<span style="font-size: 0.85rem; color: #64748b; font-weight: 600;">Brand: <strong style="color: #0f172a;">${p.brand}</strong></span>` : ''}
                        </div>

                        <h1 class="fk-detail-title">${p.title}</h1>

                        <!-- Ratings Row -->
                        <div class="fk-detail-rating-row">
                            <span class="fk-green-rating-chip">
                                <span>${p.rating || '4.8'}</span>
                                <i class="fa-solid fa-star"></i>
                            </span>
                            <span class="fk-rating-count-text">
                                ${p.rating_count || 120} Ratings &amp; Verified Reviews
                            </span>
                            <span class="fk-assured-tag">
                                <i class="fa-solid fa-certificate"></i> MKart Assured Store Quality
                            </span>
                        </div>

                        <!-- Price Section (Flipkart Signature) -->
                        <div class="fk-detail-price-box">
                            <span class="fk-special-price-label"><i class="fa-solid fa-tag"></i> Special Store Offer Price</span>
                            <div class="fk-price-numbers-row">
                                <span class="fk-detail-selling-price">₹${Number(p.selling_price).toLocaleString('en-IN')}</span>
                                ${p.mrp ? `<span class="fk-detail-mrp">₹${Number(p.mrp).toLocaleString('en-IN')}</span>` : ''}
                                ${discount > 0 ? `<span class="fk-detail-discount-percent">${discount}% off</span>` : ''}
                            </div>
                            ${savingsAmount > 0 ? `
                                <div style="font-size: 0.88rem; color: #16a34a; font-weight: 700;">
                                    <i class="fa-solid fa-piggy-bank"></i> You Save ₹${savingsAmount.toLocaleString('en-IN')} directly on this purchase!
                                </div>
                            ` : ''}
                            <span class="fk-tax-note">Inclusive of all local taxes • Free store installation included</span>
                        </div>

                        <!-- Instant Action Buttons (Positioned directly after Price) -->
                        <div class="fk-detail-actions">
                            ${isStock ? `
                                <button type="button"
                                        id="detailOrderNowBtn"
                                        class="fk-btn-buy-wa"
                                        aria-label="Order Now">
                                    <i class="fa-solid fa-bolt"></i> ORDER NOW
                                </button>
                                <button type="button"
                                        id="detailAddBagBtn"
                                        class="fk-btn-add-bag"
                                        aria-label="Add to Bag">
                                    <i class="fa-solid fa-bag-shopping"></i> ADD TO BAG
                                </button>
                                <button type="button"
                                        id="detailWishlistBtn"
                                        class="fk-btn-call-store"
                                        data-wishlist-btn="${p.id}"
                                        aria-label="Save to Wishlist">
                                    <i class="${window.MKartOrder && window.MKartOrder.isWishlisted(p.id) ? 'fa-solid' : 'fa-regular'} fa-heart"></i> WISHLIST
                                </button>
                            ` : `
                                <button type="button" 
                                        class="fk-btn-buy-wa is-disabled" 
                                        disabled 
                                        aria-disabled="true"
                                        aria-label="Out of Stock">
                                    <i class="fa-solid fa-ban"></i> OUT OF STOCK
                                </button>
                                <button type="button" 
                                        class="fk-btn-call-store is-disabled" 
                                        disabled 
                                        aria-disabled="true"
                                        aria-label="Reservation Unavailable - Out of Stock">
                                    <i class="fa-solid fa-phone-slash"></i> RESERVE UNAVAILABLE
                                </button>
                            `}
                        </div>

                        <!-- Available Offers (Flipkart Style) -->
                        <div class="fk-offers-card">
                            <div class="fk-offers-title">
                                <i class="fa-solid fa-gift text-red"></i> Available Store Offers
                            </div>
                            <ul class="fk-offers-list">
                                ${offerTag ? `
                                    <li class="fk-offer-item">
                                        <i class="fa-solid fa-circle-check"></i>
                                        <div><span class="fk-offer-highlight">Featured Deal:</span> ${offerTag}</div>
                                    </li>
                                ` : ''}
                                <li class="fk-offer-item">
                                    <i class="fa-solid fa-circle-check"></i>
                                    <div><span class="fk-offer-highlight">Walk-In Special:</span> Get instant ₹30 off when you pay via UPI / Cash in-store at Gajuwaka.</div>
                                </li>
                                <li class="fk-offer-item">
                                    <i class="fa-solid fa-circle-check"></i>
                                    <div><span class="fk-offer-highlight">Combo Deal:</span> Buy any Case + Tempered Glass together and get flat ₹50 combo discount.</div>
                                </li>
                                <li class="fk-offer-item">
                                    <i class="fa-solid fa-circle-check"></i>
                                    <div><span class="fk-offer-highlight">Free Fitting:</span> Free bubble-free machine application by technician at our shop.</div>
                                </li>
                            </ul>
                        </div>

                        <!-- Delivery / Pincode Availability Checker -->
                        <div class="fk-delivery-card">
                            <div class="fk-delivery-header">
                                <i class="fa-solid fa-location-dot text-red"></i> Check Delivery &amp; Store Pickup
                            </div>
                            <div class="fk-pincode-form">
                                <input type="text" 
                                       id="pincodeInput" 
                                       class="fk-pincode-input" 
                                       placeholder="Enter 6-digit Pincode" 
                                       value="530026" 
                                       maxlength="6">
                                <button type="button" id="pincodeCheckBtn" class="fk-pincode-btn">Check</button>
                            </div>
                            <div class="fk-delivery-status" id="deliveryStatusBox">
                                ${isStock ? `
                                    <div><i class="fa-solid fa-circle-check"></i> <strong>Available for Pickup in 15 mins</strong> at Gajuwaka Main Road Shop</div>
                                    <div class="fk-delivery-sub">Express Doorstep Delivery available across Visakhapatnam within 24 Hours.</div>
                                ` : `
                                    <div style="color: #b91c1c;"><i class="fa-solid fa-circle-xmark" style="color: #dc2626;"></i> <strong>Currently Out of Stock</strong> at Gajuwaka Main Road Shop</div>
                                    <div class="fk-delivery-sub">Ordering and reservations are temporarily unavailable for this item.</div>
                                `}
                            </div>
                        </div>

                        <!-- Key Highlights -->
                        ${Array.isArray(p.highlights) && p.highlights.length > 0 ? `
                            <div class="fk-highlights-card">
                                <h3 class="fk-section-subhead"><i class="fa-solid fa-list-check"></i> Key Highlights</h3>
                                <ul class="fk-highlights-list">
                                    ${p.highlights.map(h => `
                                        <li>
                                            <i class="fa-solid fa-check"></i>
                                            <span>${h}</span>
                                        </li>
                                    `).join('')}
                                </ul>
                            </div>
                        ` : ''}

                        <!-- Specifications Table (Flipkart 2-Column Table) -->
                        <div class="fk-specs-card">
                            <h3 class="fk-section-subhead"><i class="fa-solid fa-sliders"></i> Product Specifications</h3>
                            <table class="fk-specs-table">
                                <tbody>
                                    ${Object.entries(cleanSpecs).map(([key, val]) => `
                                        <tr>
                                            <td class="fk-spec-key">${key}</td>
                                            <td class="fk-spec-val">${val}</td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>

                        <!-- Description -->
                        ${p.description ? `
                            <div class="fk-description-card">
                                <h3 class="fk-section-subhead" style="margin-top: 0;"><i class="fa-solid fa-circle-info"></i> Product Description</h3>
                                <p>${p.description}</p>
                            </div>
                        ` : ''}

                        <!-- Store Visit Box -->
                        <div class="fk-store-card">
                            <div class="fk-store-info-left">
                                <div class="fk-store-title"><i class="fa-solid fa-shop text-red"></i> Buy In-Store at Gajuwaka</div>
                                <div class="fk-store-sub">Shop No: 5, Indira Nagar, Old Gajuwaka, Visakhapatnam - 530026 (Opp Sree Kanya Theater Road)</div>
                                <div class="fk-store-sub">Timings: <strong>9:00 AM - 10:00 PM</strong> (Open All 7 Days)</div>
                            </div>
                            <a href="https://www.google.com/maps?cid=11779441657733689820" target="_blank" rel="noopener" class="fk-store-btn">
                                <i class="fa-solid fa-diamond-turn-right text-red"></i> Get Store Directions
                            </a>
                        </div>

                    </div>
                </div>
            </section>

            <!-- Similar / Related Products Section -->
            <section class="fk-related-section">
                <div class="container">
                    <h2 class="fk-related-title">Similar Accessories &amp; Popular Deals</h2>
                    <div class="fk-related-grid" id="relatedProductsGrid">
                        <!-- Populated dynamically -->
                    </div>
                </div>
            </section>

            <!-- Sticky Bottom Action Bar for Mobile View -->
            <div class="fk-mobile-bottom-bar" id="mobileBottomBar">
                <div class="fk-mobile-bottom-price">
                    <span class="fk-mobile-amount">₹${Number(p.selling_price).toLocaleString('en-IN')}</span>
                    ${discount > 0 ? `<span class="fk-mobile-discount">${discount}% OFF</span>` : ''}
                </div>
                <div class="fk-mobile-bottom-buttons">
                    ${isStock ? `
                        <button type="button" id="mobileDetailBagBtn" class="fk-mobile-btn-call" aria-label="Add to Bag">
                            <i class="fa-solid fa-bag-shopping"></i> Add Bag
                        </button>
                        <button type="button" id="mobileDetailOrderBtn" class="fk-mobile-btn-wa" aria-label="Order Now">
                            <i class="fa-solid fa-bolt"></i> Order Now
                        </button>
                    ` : `
                        <button type="button" class="fk-mobile-btn-call is-disabled" disabled aria-disabled="true">
                            <i class="fa-solid fa-phone-slash"></i> Unavailable
                        </button>
                        <button type="button" class="fk-mobile-btn-wa is-disabled" disabled aria-disabled="true">
                            <i class="fa-solid fa-ban"></i> Out of Stock
                        </button>
                    `}
                </div>
            </div>
        `;
    }

    renderRelatedProducts() {
        const grid = document.getElementById('relatedProductsGrid');
        if (!grid || !this.allProducts.length) return;

        // Find items in same category, or other popular accessories
        const currentCategory = this.product ? this.product.category : '';
        let related = this.allProducts.filter(p => p.id !== this.productId && p.category === currentCategory);
        if (related.length < 4) {
            const others = this.allProducts.filter(p => p.id !== this.productId && p.category !== currentCategory);
            related = [...related, ...others].slice(0, 4);
        } else {
            related = related.slice(0, 4);
        }

        grid.innerHTML = related.map(item => {
            const discount = item.discount_percent || (item.mrp && item.selling_price ? Math.round(((item.mrp - item.selling_price) / item.mrp) * 100) : 0);
            const imgs = (item.specs && Array.isArray(item.specs.images) && item.specs.images.length > 0)
                ? item.specs.images
                : (Array.isArray(item.images) && item.images.length > 0 ? item.images : (item.image ? [item.image] : ['images/category-cases-v2.png']));
            const cover = imgs[0];

            return `
                <article class="fk-product-card" style="margin-bottom: 0;">
                    <div class="fk-card-badge-container">
                        ${item.badge ? `<span class="fk-badge fk-badge-${item.badge.toLowerCase().replace(/[^a-z0-9]+/g, '-')}">${item.badge}</span>` : ''}
                        ${discount > 0 ? `<span class="fk-discount-pill">${discount}% OFF</span>` : ''}
                    </div>

                    <a href="product.html?id=${encodeURIComponent(item.id)}" class="fk-card-image-box" style="text-decoration:none; display:flex;">
                        <img src="${cover}" alt="${item.title}" loading="lazy">
                    </a>

                    <div class="fk-card-body">
                        <div class="fk-category-row">
                            <span class="fk-category-tag">${item.category || 'Accessory'}</span>
                            <div class="fk-rating-badge">
                                <span>${item.rating || '4.8'}</span>
                                <i class="fa-solid fa-star"></i>
                            </div>
                        </div>

                        <h3 class="fk-product-title">
                            <a href="product.html?id=${encodeURIComponent(item.id)}" style="color:inherit; text-decoration:none;">
                                ${item.title}
                            </a>
                        </h3>

                        <div class="fk-price-box">
                            <div class="fk-price-primary">
                                <span class="fk-currency">₹</span><span class="fk-amount">${Number(item.selling_price).toLocaleString('en-IN')}</span>
                            </div>
                            ${item.mrp ? `
                                <div class="fk-price-mrp">
                                    <span class="fk-mrp-val">₹${Number(item.mrp).toLocaleString('en-IN')}</span>
                                </div>
                            ` : ''}
                        </div>

                        <div class="fk-card-actions">
                            <a href="product.html?id=${encodeURIComponent(item.id)}" class="fk-btn-specs" style="text-decoration:none; text-align:center;">
                                View Deal
                            </a>
                            ${item.stock_status === 'out_of_stock' ? `
                                <button type="button" class="fk-btn-out-of-stock" disabled aria-disabled="true" title="Currently Out of Stock">
                                    <i class="fa-solid fa-ban"></i> Out of Stock
                                </button>
                            ` : `
                                <button type="button"
                                        class="fk-btn-whatsapp"
                                        data-related-order="${item.id}"
                                        style="text-align:center;">
                                    <i class="fa-solid fa-bag-shopping"></i> Order Now
                                </button>
                            `}
                        </div>
                    </div>
                </article>
            `;
        }).join('');
    }

    bindEvents() {
        // Thumbnail switcher on click or hover
        const thumbBtns = document.querySelectorAll('.fk-thumb-btn');
        const heroImg = document.getElementById('mainHeroImage');

        thumbBtns.forEach(btn => {
            const handleSwitch = (e) => {
                const idx = parseInt(btn.getAttribute('data-index'), 10);
                if (this.images[idx]) {
                    thumbBtns.forEach(b => {
                        b.classList.remove('active');
                        b.setAttribute('aria-selected', 'false');
                    });
                    btn.classList.add('active');
                    btn.setAttribute('aria-selected', 'true');
                    if (heroImg) {
                        heroImg.src = this.images[idx];
                    }
                }
            };

            btn.addEventListener('click', handleSwitch);
            btn.addEventListener('mouseenter', handleSwitch);
        });

        // App-style Order Now & Add to Bag buttons
        document.getElementById('detailOrderNowBtn')?.addEventListener('click', () => {
            if (this.product && window.MKartOrder) window.MKartOrder.buyNow(this.product);
        });
        document.getElementById('detailAddBagBtn')?.addEventListener('click', () => {
            if (this.product && window.MKartOrder) window.MKartOrder.addToCart(this.product, 1, false);
        });
        document.getElementById('detailWishlistBtn')?.addEventListener('click', () => {
            if (this.product && window.MKartOrder) window.MKartOrder.toggleWishlist(this.product);
        });
        document.getElementById('mobileDetailOrderBtn')?.addEventListener('click', () => {
            if (this.product && window.MKartOrder) window.MKartOrder.buyNow(this.product);
        });
        document.getElementById('mobileDetailBagBtn')?.addEventListener('click', () => {
            if (this.product && window.MKartOrder) window.MKartOrder.addToCart(this.product, 1, false);
        });
        document.querySelectorAll('[data-related-order]').forEach(btn => {
            btn.addEventListener('click', () => {
                const rel = this.allProducts.find(p => p.id === btn.dataset.relatedOrder);
                if (rel && window.MKartOrder) window.MKartOrder.buyNow(rel);
            });
        });

        // Pincode validation button
        const checkBtn = document.getElementById('pincodeCheckBtn');
        const pinInput = document.getElementById('pincodeInput');
        const statusBox = document.getElementById('deliveryStatusBox');

        if (checkBtn && pinInput && statusBox) {
            checkBtn.addEventListener('click', () => {
                if (this.product && this.product.stock_status === 'out_of_stock') {
                    statusBox.innerHTML = `
                        <div style="color: #b91c1c; font-weight: 700;">
                            <i class="fa-solid fa-circle-xmark"></i> Currently Out of Stock — Delivery and store pickup are unavailable.
                        </div>
                    `;
                    return;
                }
                const pin = pinInput.value.trim();
                if (!/^\d{6}$/.test(pin)) {
                    statusBox.innerHTML = `
                        <div style="color: #b91c1c; font-weight: 700;">
                            <i class="fa-solid fa-triangle-exclamation"></i> Please enter a valid 6-digit Indian PIN code.
                        </div>
                    `;
                    return;
                }

                if (pin.startsWith('530')) {
                    statusBox.innerHTML = `
                        <div><i class="fa-solid fa-circle-check"></i> <strong>Direct Store Pickup in 15 Mins</strong> at MKart Gajuwaka (${pin})</div>
                        <div class="fk-delivery-sub">Same-Day Express Delivery available in Visakhapatnam area. Cash on delivery &amp; UPI accepted.</div>
                    `;
                } else {
                    statusBox.innerHTML = `
                        <div style="color: #0f172a;"><i class="fa-solid fa-truck"></i> <strong>Standard Courier Delivery to ${pin}</strong>: Delivery in 2-3 business days.</div>
                        <div class="fk-delivery-sub">Message us on WhatsApp to get direct parcel dispatch details.</div>
                    `;
                }
            });
        }
    }

    updateSEO(p) {
        const seoObj = (p.specs && p.specs.seo) || {};
        const slug = p.slug || seoObj.slug || (p.title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
        const canonicalUrl = `https://www.mkartvizag.in/product.html?id=${encodeURIComponent(p.id)}&name=${encodeURIComponent(slug)}`;
        
        // Dynamic Page Title (Uses Custom Google SEO Title if defined)
        const pageTitle = p.meta_title || seoObj.meta_title || `${p.title} - Price ₹${p.selling_price} | MKart Gajuwaka Vizag`;
        document.title = pageTitle;
        const pageTitleEl = document.getElementById('pageTitle');
        if (pageTitleEl) pageTitleEl.textContent = pageTitle;

        // Meta Description (Uses Custom Google Meta Description if defined)
        const desc = p.meta_description || seoObj.meta_description || (p.description 
            ? `${p.title} at ₹${p.selling_price} (MRP ₹${p.mrp || p.selling_price}). ${p.description.slice(0, 130)}... In-store pickup & delivery in Vizag.`
            : `Buy ${p.title} at lowest price ₹${p.selling_price} in Gajuwaka, Visakhapatnam. Genuine quality, in-store testing & 1-click WhatsApp order at MKart.`);
        
        const metaDesc = document.getElementById('metaDescription');
        if (metaDesc) metaDesc.setAttribute('content', desc);

        // Keywords
        const keywords = p.meta_keywords || seoObj.meta_keywords || `${p.title}, buy ${p.title} vizag, ${p.category || 'mobile accessories'} gajuwaka, ${p.brand || 'phone accessories'} store vizag, mobile shop gajuwaka, mkart vizag`;
        const metaKw = document.getElementById('metaKeywords');
        if (metaKw) metaKw.setAttribute('content', keywords);

        // Canonical Link
        const canLink = document.getElementById('canonicalLink');
        if (canLink) canLink.setAttribute('href', canonicalUrl);

        // Primary Image (absolute URL for Google & WhatsApp previews)
        let mainImg = (this.images && this.images[0]) || 'images/category-cases-v2.png';
        if (!mainImg.startsWith('http')) {
            mainImg = `https://www.mkartvizag.in/${mainImg.replace(/^\/+/, '')}`;
        }

        // OpenGraph Meta Tags
        const ogTitle = document.getElementById('ogTitle');
        if (ogTitle) ogTitle.setAttribute('content', pageTitle);
        const ogDesc = document.getElementById('ogDescription');
        if (ogDesc) ogDesc.setAttribute('content', desc);
        const ogImg = document.getElementById('ogImage');
        if (ogImg) ogImg.setAttribute('content', mainImg);
        const ogUrl = document.getElementById('ogUrl');
        if (ogUrl) ogUrl.setAttribute('content', canonicalUrl);
        const ogPrice = document.getElementById('ogPriceAmount');
        if (ogPrice) ogPrice.setAttribute('content', String(p.selling_price));

        // Twitter Card Meta Tags
        const twTitle = document.getElementById('twitterTitle');
        if (twTitle) twTitle.setAttribute('content', pageTitle);
        const twDesc = document.getElementById('twitterDescription');
        if (twDesc) twDesc.setAttribute('content', desc);
        const twImg = document.getElementById('twitterImage');
        if (twImg) twImg.setAttribute('content', mainImg);

        // Schema.org JSON-LD Structured Data for Google Rich Snippets
        const schemaEl = document.getElementById('productSchemaJson');
        if (schemaEl) {
            const schemaData = {
                "@context": "https://schema.org/",
                "@type": "Product",
                "name": p.title,
                "image": this.images.map(img => img.startsWith('http') ? img : `https://www.mkartvizag.in/${img.replace(/^\/+/, '')}`),
                "description": p.description || p.title,
                "sku": p.id,
                "mpn": p.id,
                "brand": {
                    "@type": "Brand",
                    "name": p.brand || "MKart"
                },
                "category": p.category || "Mobile Accessories",
                "offers": {
                    "@type": "Offer",
                    "url": canonicalUrl,
                    "priceCurrency": "INR",
                    "price": p.selling_price,
                    "priceValidUntil": "2027-12-31",
                    "itemCondition": "https://schema.org/NewCondition",
                    "availability": p.stock_status !== "out_of_stock" ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
                    "seller": {
                        "@type": "LocalBusiness",
                        "name": "MKart Mobile Accessories & Gadgets",
                        "telephone": "+91-9966258855",
                        "url": "https://www.mkartvizag.in/",
                        "address": {
                            "@type": "PostalAddress",
                            "streetAddress": "Shop No: 5, Indira Nagar, Old Gajuwaka",
                            "addressLocality": "Visakhapatnam",
                            "addressRegion": "Andhra Pradesh",
                            "postalCode": "530026",
                            "addressCountry": "IN"
                        }
                    }
                },
                "aggregateRating": {
                    "@type": "AggregateRating",
                    "ratingValue": String(p.rating || "4.8"),
                    "reviewCount": String(p.rating_count || "142"),
                    "bestRating": "5",
                    "worstRating": "1"
                }
            };
            schemaEl.textContent = JSON.stringify(schemaData, null, 2);
        }
    }
}

// Instantiate on DOM ready
document.addEventListener('DOMContentLoaded', () => {
    new ProductDetailPage();
});
