/**
 * MKart Web Ordering System (App-Parity Cart, 3-Step Checkout & Live Admin Order Sync)
 * Syncs with Supabase public.orders & public.app_config alongside Android & iOS apps
 * and admin-local.html.
 */
(function () {
    const SUPABASE_CONFIG = {
        url: 'https://qryizrgkzamytqyebmuy.supabase.co',
        anonKey: 'sb_publishable_TYj0vqJF7UYuWS08CwONsQ_C17O8oxD',
        ordersTable: 'orders',
        configTable: 'app_config',
        payuInitUrl: 'https://qryizrgkzamytqyebmuy.supabase.co/functions/v1/payu-init'
    };

    const STORAGE_KEYS = {
        cart: 'mkart_web_cart_v1',
        wishlist: 'mkart_web_wishlist_v1',
        addresses: 'mkart_web_addresses_v1',
        orders: 'mkart_web_orders_v1',
        coupon: 'mkart_web_coupon_v1',
        seenPill: 'mkart_web_seen_pill_id_v1',
        orderStatusMap: 'mkart_web_order_status_map_v1',
        knownCoupons: 'mkart_web_known_coupons_v1',
        trackPhone: 'mkart_web_track_phone_v1',
        payuDraft: 'mkart_web_payu_draft_v1'
    };

    const DEFAULT_STORE_CONFIG = {
        store_open: true,
        store_phone: '+919966258855',
        whatsapp_number: '919966258855',
        store_address: 'Shop No: 5, Indira Nagar, Old Gajuwaka, Opp Sree Kanya Theater Road, Visakhapatnam - 530026',
        merchant_upi_id: 'Vyapar.175694221031@hdfcbank',
        merchant_code: '8999',
        delivery_fee: 99,
        delivery_fee_ap: 99,
        delivery_fee_national: 199,
        free_delivery_pincodes: [],
        live_pill: {
            enabled: false,
            id: '',
            tag: 'FLASH DROP',
            title: '',
            subtitle: '',
            tone: 'deal',
            ctaText: 'Shop Now',
            targetType: 'tab:trending',
            imageUrl: ''
        },
        coupons: [
            { code: 'MKART50', title: 'Flat ₹50 OFF', description: 'Valid on orders ₹599 & above', minOrderAmount: 599, flatDiscount: 50, percentDiscount: 0, maxDiscount: 50, active: true },
            { code: 'UPI30', title: 'Instant ₹30 OFF', description: 'Special launch offer on ₹349+', minOrderAmount: 349, flatDiscount: 30, percentDiscount: 0, maxDiscount: 30, active: true },
            { code: 'MEGA10', title: 'Extra 10% OFF', description: 'Save up to ₹150 on orders ₹999+', minOrderAmount: 999, flatDiscount: 0, percentDiscount: 10, maxDiscount: 150, active: true }
        ]
    };

    class MKartOrderSystem {
        constructor() {
            this.cart = this.loadJson(STORAGE_KEYS.cart, []);
            this.wishlist = this.loadJson(STORAGE_KEYS.wishlist, []);
            this.addresses = this.loadJson(STORAGE_KEYS.addresses, []);
            this.localOrders = this.loadJson(STORAGE_KEYS.orders, []);
            this.cloudOrders = [];
            this.appliedCoupon = localStorage.getItem(STORAGE_KEYS.coupon) || '';
            this.trackPhoneQuery = String(localStorage.getItem(STORAGE_KEYS.trackPhone) || '').replace(/\D/g, '').slice(-10);
            this.storeConfig = { ...DEFAULT_STORE_CONFIG };

            this.checkoutItems = [];
            this.checkoutWasFromCart = false;
            this.checkoutStep = 1;
            this.deliveryType = 'HOME_DELIVERY';
            this.paymentMethod = 'PAYU';
            this.upiPaymentCompleted = false;
            this.upiStartedAtMs = 0;
            this.upiTimerInterval = null;
            this.upiAdminPollInterval = null;
            this._preSubmittedOrderId = '';
            this.pendingOrderId = '';
            this.confirmedOrder = null;
            this.isSubmitting = false;
            this._pinLookupCache = new Map();

            this.injectDomShell();
            this.injectHeaderTools();
            this.bindGlobalEvents();
            window.addEventListener('mkart:store-updated', () => {
                if (this.checkoutStep === 3 && this.confirmedOrder) {
                    const updated = this.cloudOrders.find(o => o.order_id === this.confirmedOrder.order_id)
                        || this.localOrders.find(o => o.order_id === this.confirmedOrder.order_id);
                    if (updated && (
                        updated.order_status !== this.confirmedOrder.order_status ||
                        updated.payment_status !== this.confirmedOrder.payment_status
                    )) {
                        this.confirmedOrder = { ...this.confirmedOrder, ...updated, _cloudSynced: true };
                        this.renderCheckout();
                    }
                }
            });
            this.updateBagBadges();
            this.updateWishlistBadges();
            this.fetchRemoteConfig();
            this.startBackgroundLiveSync();
            this.handleInitialNotifyTarget();
            this.handlePayuReturn();
        }

        handleInitialNotifyTarget() {
            try {
                const params = new URLSearchParams(window.location.search || '');
                const target = params.get('notifyTarget');
                if (target) {
                    params.delete('notifyTarget');
                    const nextUrl = window.location.pathname + (params.toString() ? `?${params.toString()}` : '') + (window.location.hash || '');
                    window.history.replaceState({}, '', nextUrl);
                    setTimeout(() => this.executePillTarget(target), 650);
                }
            } catch (_) {}
            if ('serviceWorker' in navigator) {
                navigator.serviceWorker.addEventListener('message', (event) => {
                    if (event.data && event.data.type === 'mkart:notify-target' && event.data.target) {
                        this.executePillTarget(event.data.target);
                    }
                });
            }
        }

        async showSystemBrowserNotification(title, body, target = 'orders', tag = 'mkart-alert') {
            if (!('Notification' in window) || Notification.permission !== 'granted') return;
            try {
                if ('serviceWorker' in navigator) {
                    const reg = await navigator.serviceWorker.getRegistration();
                    if (reg && typeof reg.showNotification === 'function') {
                        await reg.showNotification(title, {
                            body,
                            icon: 'images/mkart-favicon-512.png',
                            badge: 'images/mkart-favicon-512.png',
                            tag,
                            data: { target }
                        });
                        return;
                    }
                }
                const n = new Notification(title, {
                    body,
                    icon: 'images/mkart-favicon-512.png',
                    tag
                });
                n.onclick = () => {
                    window.focus();
                    this.executePillTarget(target);
                    n.close();
                };
            } catch (_) {}
        }

        async requestBrowserNotifications() {
            if (!('Notification' in window)) {
                this.showToast('System notifications are supported in Chrome, Edge, or our Android App.');
                return;
            }
            if (Notification.permission === 'granted') {
                await this.showSystemBrowserNotification(
                    'MKart System Alerts Active!',
                    'You will receive live background notifications for Order Confirmed, Ready for Pickup & New Offer Sales.',
                    'orders',
                    'mkart-test-alert'
                );
                this.showToast('System notification sent! Check your notifications.');
                return;
            }
            if (Notification.permission === 'denied') {
                this.showToast('Notifications blocked in browser settings. Enable site notifications or install the MKart Android App.');
                return;
            }
            const perm = await Notification.requestPermission();
            if (perm === 'granted') {
                this.showToast('System notifications enabled for Orders & Offer Sales!');
                await this.showSystemBrowserNotification(
                    'MKart Alerts Enabled',
                    'We will alert you when your orders are Confirmed, Ready for Pickup, or New Sales drop!',
                    'orders',
                    'mkart-enabled'
                );
            } else {
                this.showToast('Permission not granted — you will still see live in-page pills.');
            }
            this.renderOrdersTracker(false);
        }

        escapeHtml(str) {
            return String(str || '')
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;');
        }

        loadJson(key, fallback) {
            try {
                const raw = localStorage.getItem(key);
                if (!raw) return fallback;
                const parsed = JSON.parse(raw);
                return Array.isArray(fallback) ? (Array.isArray(parsed) ? parsed : fallback) : parsed;
            } catch (_) {
                return fallback;
            }
        }

        saveJson(key, val) {
            try {
                localStorage.setItem(key, JSON.stringify(val));
            } catch (_) {}
        }

        resolveProductImage(p) {
            if (!p) return 'images/category-cases-v2.png';
            if (p.specs && Array.isArray(p.specs.images) && p.specs.images[0]) return p.specs.images[0];
            if (Array.isArray(p.images) && p.images[0]) return p.images[0];
            return p.image || 'images/category-cases-v2.png';
        }

        normalizeCartItem(product, qty = 1) {
            return {
                productId: product.id || product.productId,
                title: product.title || 'MKart Product',
                image: this.resolveProductImage(product),
                sellingPrice: Number(product.selling_price ?? product.sellingPrice ?? product.unitPrice ?? 0),
                mrp: Number(product.mrp ?? product.selling_price ?? product.sellingPrice ?? 0),
                quantity: Math.max(1, Number(qty || 1))
            };
        }

        formatPrice(amount) {
            return `₹${Math.round(Number(amount || 0)).toLocaleString('en-IN')}`;
        }

        generateOrderId() {
            const now = Date.now();
            const suffix = String(Math.floor(now / 1000) % 100000).padStart(5, '0');
            const rand = String((now % 89) + 10);
            return `MK-${suffix}${rand}`;
        }

        async fetchRemoteConfig() {
            try {
                const res = await fetch(`${SUPABASE_CONFIG.url}/rest/v1/${SUPABASE_CONFIG.configTable}?id=eq.mobile_store_config&select=*`, {
                    headers: {
                        'apikey': SUPABASE_CONFIG.anonKey,
                        'Authorization': `Bearer ${SUPABASE_CONFIG.anonKey}`
                    }
                });
                if (!res.ok) return;
                const rows = await res.json();
                if (Array.isArray(rows) && rows[0] && rows[0].config_json) {
                    const cfg = rows[0].config_json;
                    const merged = { ...DEFAULT_STORE_CONFIG };
                    Object.keys(cfg).forEach(k => {
                        const val = cfg[k];
                        if (val !== undefined && val !== null && val !== '') {
                            merged[k] = val;
                        }
                    });
                    merged.coupons = Array.isArray(cfg.coupons) && cfg.coupons.length ? cfg.coupons : DEFAULT_STORE_CONFIG.coupons;
                    merged.hero_banners = Array.isArray(cfg.hero_banners) && cfg.hero_banners.length ? cfg.hero_banners : [];
                    merged.live_pill = (cfg.live_pill && typeof cfg.live_pill === 'object')
                        ? { ...DEFAULT_STORE_CONFIG.live_pill, ...cfg.live_pill }
                        : { ...DEFAULT_STORE_CONFIG.live_pill };
                    this.storeConfig = merged;
                    this.renderStoreOpenBanner();
                    this.maybeTriggerRemotePill(merged.live_pill);
                    this.maybeNotifyNewCoupons(merged.coupons);
                    window.dispatchEvent(new CustomEvent('mkart:store-updated'));
                }
            } catch (e) {
                console.warn('App config fetch fallback to defaults:', e);
            }
        }

        startBackgroundLiveSync() {
            this._lastBgSyncMs = Date.now();
            const runSync = async () => {
                const bgAllowed = ('Notification' in window && Notification.permission === 'granted');
                if (document.visibilityState !== 'visible' && !bgAllowed) return;
                const now = Date.now();
                if (now - (this._lastBgSyncMs || 0) < 15000) return;
                this._lastBgSyncMs = now;
                await this.fetchRemoteConfig();
                await this.retryUnsyncedLocalOrders();
                const phone = this.trackPhoneQuery || (this.addresses[0]?.phone) || (this.localOrders[0]?.phone) || '';
                if (/^\d{10}$/.test(String(phone).replace(/\D/g, '').slice(-10))) {
                    const isMobileShell = Boolean(window.matchMedia && window.matchMedia('(max-width: 768px)').matches);
                    if (isMobileShell && this.checkoutStep !== 3) {
                        await this.fetchCloudOrderSummariesByPhone(phone, false);
                    } else {
                        await this.fetchCloudOrdersByPhone(phone, false);
                    }
                } else if (this.localOrders.length) {
                    await this.syncLocalOrdersWithCloud();
                }
            };
            document.addEventListener('visibilitychange', () => {
                if (document.visibilityState === 'visible') runSync();
            });
            window.addEventListener('focus', runSync);
            setInterval(runSync, 45000);
        }

        maybeTriggerRemotePill(pill) {
            if (!pill || !pill.enabled || !pill.id || !pill.title) return;
            const seenId = localStorage.getItem(STORAGE_KEYS.seenPill) || '';
            if (seenId === String(pill.id)) return;
            localStorage.setItem(STORAGE_KEYS.seenPill, String(pill.id));
            if (document.visibilityState !== 'visible') {
                this.showSystemBrowserNotification(
                    pill.title,
                    pill.subtitle || 'MKart Old Gajuwaka • Tap to open',
                    pill.targetType || 'tab:trending',
                    `mkart-pill-${pill.id}`
                );
            }
            setTimeout(() => {
                this.showDynamicPill({
                    tag: pill.tag || 'LIVE UPDATE',
                    title: pill.title,
                    subtitle: pill.subtitle || 'MKart Old Gajuwaka • Tap to open',
                    image: pill.imageUrl || '',
                    icon: 'fa-solid fa-bolt',
                    tone: pill.tone || 'deal',
                    ctaText: pill.ctaText || 'View',
                    duration: 5800,
                    onCta: () => this.executePillTarget(pill.targetType || 'tab:trending', pill)
                });
            }, 650);
        }

        maybeNotifyNewCoupons(coupons) {
            const active = (Array.isArray(coupons) ? coupons : []).filter(c => c && c.active !== false && c.code);
            const activeCodes = active.map(c => String(c.code).trim().toUpperCase());
            const existingRaw = localStorage.getItem(STORAGE_KEYS.knownCoupons);
            if (!existingRaw) {
                this.saveJson(STORAGE_KEYS.knownCoupons, activeCodes);
                return;
            }
            const known = new Set(this.loadJson(STORAGE_KEYS.knownCoupons, []));
            const newlyAdded = active.filter(c => !known.has(String(c.code).trim().toUpperCase()));
            this.saveJson(STORAGE_KEYS.knownCoupons, activeCodes);
            if (newlyAdded.length && document.visibilityState !== 'visible') {
                const cp = newlyAdded[0];
                const code = String(cp.code).trim().toUpperCase();
                this.showSystemBrowserNotification(
                    `New Offer: Use ${code} (${cp.title || 'Special Discount'})`,
                    cp.description || 'Tap to apply coupon automatically in your Bag!',
                    `coupon:${code}`,
                    `mkart-coupon-${code}`
                );
            }
        }

        executePillTarget(targetType, pill = {}) {
            const raw = String(targetType || '').trim();
            if (!raw) return;

            if (document.body.classList.contains('mka-active')) {
                window.dispatchEvent(new CustomEvent('mkart:pill-action', { detail: { targetType: raw, pill } }));
                return;
            }

            if (raw === 'orders') {
                this.openOrdersTracker();
                return;
            }
            if (raw === 'wishlist') {
                this.openWishlist();
                return;
            }
            if (raw === 'tab:bag') {
                this.openCart();
                return;
            }
            if (raw === 'tab:trending') {
                document.getElementById('trending')?.scrollIntoView({ behavior: 'smooth' });
                return;
            }
            if (raw.startsWith('coupon:')) {
                const code = raw.slice(7).trim().toUpperCase();
                if (code) {
                    this.appliedCoupon = code;
                    localStorage.setItem(STORAGE_KEYS.coupon, code);
                    this.openCart();
                    this.showDynamicPill({
                        tag: 'COUPON READY',
                        title: `${code} selected for your Bag`,
                        subtitle: 'Add items to apply instant savings',
                        tone: 'promo',
                        icon: 'fa-solid fa-ticket',
                        duration: 3200
                    });
                }
                return;
            }
            if (raw.startsWith('category:')) {
                const cat = raw.slice(9).trim();
                const btn = document.querySelector(`.category-pill[data-category="${cat}"]`)
                    || Array.from(document.querySelectorAll('.category-pill')).find(b => (b.dataset.category || '').toLowerCase() === cat.toLowerCase());
                if (btn) btn.click();
                document.getElementById('products')?.scrollIntoView({ behavior: 'smooth' });
                return;
            }
            if (raw.startsWith('product:')) {
                const pid = raw.slice(8).trim();
                if (pid) {
                    if (window.mkartCatalog?.openProduct) {
                        window.mkartCatalog.openProduct(pid);
                    } else {
                        window.location.href = `product.html?id=${encodeURIComponent(pid)}`;
                    }
                }
                return;
            }
            document.getElementById('products')?.scrollIntoView({ behavior: 'smooth' });
        }

        hideDynamicPill() {
            const el = document.getElementById('mkOrderToast');
            if (!el) return;
            clearTimeout(this.toastTimer);
            el.classList.remove('is-visible');
            if (this._pillPopoverOpen) {
                this._pillPopoverOpen = false;
                try { el.hidePopover(); } catch (_) {}
            }
        }

        showDynamicPill(opts = {}) {
            const el = document.getElementById('mkOrderToast');
            if (!el) return;

            const tone = ['deal', 'success', 'promo', 'wish', 'info', 'error'].includes(opts.tone) ? opts.tone : 'success';
            const duration = Math.max(2200, Math.min(9000, Number(opts.duration || (opts.ctaText ? 4600 : 3200))));
            const iconByTone = {
                deal: 'fa-solid fa-bolt',
                success: 'fa-solid fa-circle-check',
                promo: 'fa-solid fa-tag',
                wish: 'fa-solid fa-heart',
                info: 'fa-solid fa-bell',
                error: 'fa-solid fa-triangle-exclamation'
            };
            const iconClass = opts.icon || iconByTone[tone];
            const title = String(opts.title || '');
            const subtitle = String(opts.subtitle || '');
            const ctaText = String(opts.ctaText || '');

            el.className = `mk-order-toast is-${tone}`;
            el.innerHTML = `
                <span class="mk-snack-icon" aria-hidden="true"><i class="${this.escapeHtml(iconClass)}"></i></span>
                <div class="mk-pill-content">
                    <div class="mk-pill-title">${this.escapeHtml(title)}</div>
                    ${subtitle ? `<div class="mk-pill-sub">${this.escapeHtml(subtitle)}</div>` : ''}
                </div>
                <div class="mk-pill-actions">
                    ${ctaText && typeof opts.onCta === 'function' ? `<button type="button" class="mk-pill-cta" id="mkPillCtaBtn">${this.escapeHtml(ctaText)}</button>` : ''}
                    <button type="button" class="mk-pill-close" id="mkPillCloseBtn" aria-label="Dismiss notification">
                        <i class="fa-solid fa-xmark"></i>
                    </button>
                </div>
            `;

            const ctaBtn = document.getElementById('mkPillCtaBtn');
            ctaBtn?.addEventListener('click', (e) => {
                e.stopPropagation();
                this.hideDynamicPill();
                opts.onCta();
            });
            document.getElementById('mkPillCloseBtn')?.addEventListener('click', (e) => {
                e.stopPropagation();
                this.hideDynamicPill();
            });

            if (typeof opts.onCta === 'function') {
                el.style.cursor = 'pointer';
                el.onclick = () => {
                    this.hideDynamicPill();
                    opts.onCta();
                };
            } else {
                el.style.cursor = 'default';
                el.onclick = null;
            }

            if (!this._pillGesturesBound) {
                this._pillGesturesBound = true;
                let startY = 0;
                let startX = 0;
                el.addEventListener('mouseenter', () => clearTimeout(this.toastTimer));
                el.addEventListener('mouseleave', () => {
                    if (el.classList.contains('is-visible')) {
                        this.toastTimer = setTimeout(() => this.hideDynamicPill(), 2200);
                    }
                });
                el.addEventListener('touchstart', (e) => {
                    startY = e.touches?.[0]?.clientY || 0;
                    startX = e.touches?.[0]?.clientX || 0;
                }, { passive: true });
                el.addEventListener('touchend', (e) => {
                    const dy = (e.changedTouches?.[0]?.clientY || 0) - startY;
                    const dx = (e.changedTouches?.[0]?.clientX || 0) - startX;
                    if (Math.abs(dy) > 18 || Math.abs(dx) > 48) {
                        this.hideDynamicPill();
                    }
                }, { passive: true });
            }

            const openDialog = document.querySelector('dialog[open]');
            if (openDialog && typeof el.showPopover === 'function') {
                try {
                    el.setAttribute('popover', 'manual');
                    el.showPopover();
                    this._pillPopoverOpen = true;
                } catch (_) {
                    this._pillPopoverOpen = false;
                }
            } else {
                if (this._pillPopoverOpen) {
                    try { el.hidePopover(); } catch (_) {}
                    this._pillPopoverOpen = false;
                }
                el.removeAttribute('popover');
            }

            requestAnimationFrame(() => el.classList.add('is-visible'));
            clearTimeout(this.toastTimer);
            this.toastTimer = setTimeout(() => this.hideDynamicPill(), duration);
        }

        renderStoreOpenBanner() {
            const existing = document.getElementById('mkStoreClosedBanner');
            if (this.storeConfig && this.storeConfig.store_open === false) {
                if (!existing) {
                    const bar = document.createElement('div');
                    bar.id = 'mkStoreClosedBanner';
                    bar.style.cssText = 'background:#fef2f2;color:#991b1b;border-bottom:1px solid #fecaca;padding:8px 14px;text-align:center;font-size:0.82rem;font-weight:700;';
                    bar.innerHTML = '<i class="fa-solid fa-clock"></i> Store is currently closed for instant pickup — orders placed now will be processed when we reopen.';
                    document.body.prepend(bar);
                }
            } else if (existing) {
                existing.remove();
            }
        }

        showToast(message, options = {}) {
            if (message && typeof message === 'object') {
                this.showDynamicPill(message);
                return;
            }
            const text = String(message || '');
            const lower = text.toLowerCase();
            let inferredTone = options.tone || 'success';
            if (!options.tone) {
                if (lower.includes('out of stock') || lower.includes('invalid') || lower.includes('failed') || lower.includes('could not') || lower.includes('enter a valid')) {
                    inferredTone = 'error';
                } else if (lower.includes('wishlist')) {
                    inferredTone = 'wish';
                } else if (lower.includes('coupon') || lower.includes('off') || lower.includes('save')) {
                    inferredTone = 'promo';
                }
            }
            this.showDynamicPill({
                ...options,
                tone: inferredTone,
                title: options.title || text
            });
        }

        // ====================================================================
        // DOM INJECTION (Header Tools, Cart Drawer, Checkout & Track Dialogs)
        // ====================================================================
        injectHeaderTools() {
            const headerActions = document.querySelector('.header .header-actions');
            const navContainer = document.querySelector('.header .nav-container');
            const mobileToggle = document.querySelector('.header .mobile-toggle');

            if (headerActions && !document.getElementById('mkHeaderOrderTools')) {
                const wrap = document.createElement('div');
                wrap.id = 'mkHeaderOrderTools';
                wrap.className = 'mk-nav-order-tools';
                wrap.innerHTML = `
                    <button type="button" class="mk-header-tool-btn is-heart" data-mk-open-wishlist title="Saved Wishlist">
                        <i class="fa-solid fa-heart"></i>
                        <span class="mk-heart-badge" data-mk-wish-count>0</span>
                    </button>
                    <button type="button" class="mk-header-tool-btn" data-mk-open-orders title="Track your orders">
                        <i class="fa-solid fa-box"></i>
                        <span class="mk-tool-label">Orders</span>
                    </button>
                    <button type="button" class="mk-header-tool-btn is-bag" data-mk-open-cart title="Open shopping bag">
                        <i class="fa-solid fa-bag-shopping"></i>
                        <span class="mk-tool-label">Bag</span>
                        <span class="mk-bag-badge" data-mk-bag-count>0</span>
                    </button>
                `;
                headerActions.prepend(wrap);
            }

            if (navContainer && mobileToggle && !document.getElementById('mkMobileOrderTools')) {
                const mobWrap = document.createElement('div');
                mobWrap.id = 'mkMobileOrderTools';
                mobWrap.className = 'mk-mobile-header-tools';
                mobWrap.innerHTML = `
                    <button type="button" class="mk-header-tool-btn is-heart" data-mk-open-wishlist aria-label="Wishlist">
                        <i class="fa-solid fa-heart"></i>
                        <span class="mk-heart-badge" data-mk-wish-count>0</span>
                    </button>
                    <button type="button" class="mk-header-tool-btn" data-mk-open-orders aria-label="Track orders">
                        <i class="fa-solid fa-box"></i>
                    </button>
                    <button type="button" class="mk-header-tool-btn is-bag" data-mk-open-cart aria-label="Open bag">
                        <i class="fa-solid fa-bag-shopping"></i>
                        <span class="mk-bag-badge" data-mk-bag-count>0</span>
                    </button>
                `;
                navContainer.insertBefore(mobWrap, mobileToggle);
            }
        }

        injectDomShell() {
            if (document.getElementById('mkCartDrawer')) return;

            const wrapper = document.createElement('div');
            wrapper.innerHTML = `
                <div id="mkOrderToast" class="mk-order-toast" role="status" aria-live="polite"></div>

                <!-- Shopping Bag Slide-Over Drawer -->
                <div id="mkCartBackdrop" class="mk-drawer-backdrop"></div>
                <aside id="mkCartDrawer" class="mk-cart-drawer" role="dialog" aria-modal="true" aria-labelledby="mkCartDrawerTitle" aria-hidden="true">
                    <div class="mk-drawer-header">
                        <div class="mk-drawer-title" id="mkCartDrawerTitle">
                            <i class="fa-solid fa-bag-shopping"></i>
                            <span>Shopping Bag (<span data-mk-bag-count>0</span>)</span>
                        </div>
                        <button type="button" class="mk-icon-close" id="mkCloseCartBtn" aria-label="Close shopping bag">
                            <i class="fa-solid fa-xmark"></i>
                        </button>
                    </div>
                    <div id="mkCartBody" class="mk-drawer-body"></div>
                    <div id="mkCartFooter" class="mk-drawer-footer" style="display: none;"></div>
                </aside>

                <!-- 3-Step App-Style Checkout Dialog -->
                <dialog id="mkCheckoutDialog" class="mk-order-dialog" closedby="any" aria-labelledby="mkCheckoutTitle">
                    <div class="mk-dialog-shell">
                        <div class="mk-dialog-header">
                            <div class="mk-dialog-header-left">
                                <button type="button" class="mk-icon-close" id="mkCheckoutBackBtn" aria-label="Back" style="display: none;">
                                    <i class="fa-solid fa-arrow-left"></i>
                                </button>
                                <h3 id="mkCheckoutTitle">Delivery &amp; Pickup</h3>
                            </div>
                            <button type="button" class="mk-icon-close" id="mkCloseCheckoutBtn" aria-label="Close checkout">
                                <i class="fa-solid fa-xmark"></i>
                            </button>
                        </div>
                        <div id="mkCheckoutBody" class="mk-dialog-body"></div>
                    </div>
                </dialog>

                <!-- Dedicated Full-Screen Swiggy/Blinkit UPI Verification Page -->
                <dialog id="mkUpiVerifyScreen" class="mk-upi-fullscreen-dialog" closedby="none" aria-label="UPI Payment Verification"></dialog>

                <!-- Live Order Tracking Dialog -->
                <dialog id="mkOrdersDialog" class="mk-order-dialog" closedby="any" aria-labelledby="mkOrdersTitle">
                    <div class="mk-dialog-shell">
                        <div class="mk-dialog-header">
                            <div class="mk-dialog-header-left">
                                <i class="fa-solid fa-truck-fast" style="color: #d30000;"></i>
                                <h3 id="mkOrdersTitle">My Orders &amp; Live Tracking</h3>
                            </div>
                            <button type="button" class="mk-icon-close" id="mkCloseOrdersBtn" aria-label="Close orders tracker">
                                <i class="fa-solid fa-xmark"></i>
                            </button>
                        </div>
                        <div id="mkOrdersBody" class="mk-dialog-body"></div>
                    </div>
                </dialog>

                <!-- Saved Wishlist Dialog -->
                <dialog id="mkWishlistDialog" class="mk-order-dialog" closedby="any" aria-labelledby="mkWishlistTitle">
                    <div class="mk-dialog-shell">
                        <div class="mk-dialog-header">
                            <div class="mk-dialog-header-left">
                                <i class="fa-solid fa-heart" style="color: #e11d48;"></i>
                                <h3 id="mkWishlistTitle">Saved Wishlist (<span data-mk-wish-count>0</span>)</h3>
                            </div>
                            <button type="button" class="mk-icon-close" id="mkCloseWishlistBtn" aria-label="Close wishlist">
                                <i class="fa-solid fa-xmark"></i>
                            </button>
                        </div>
                        <div id="mkWishlistBody" class="mk-dialog-body"></div>
                    </div>
                </dialog>
            `;
            document.body.appendChild(wrapper);
        }

        bindGlobalEvents() {
            document.addEventListener('click', (e) => {
                if (e.target.closest('[data-mk-open-cart]')) {
                    this.openCart();
                } else if (e.target.closest('[data-mk-open-orders]')) {
                    this.openOrdersTracker();
                } else if (e.target.closest('[data-mk-open-wishlist]')) {
                    this.openWishlist();
                }
            });

            const backdrop = document.getElementById('mkCartBackdrop');
            const closeCartBtn = document.getElementById('mkCloseCartBtn');
            if (backdrop) backdrop.addEventListener('click', () => this.closeCart());
            if (closeCartBtn) closeCartBtn.addEventListener('click', () => this.closeCart());

            const checkoutDlg = document.getElementById('mkCheckoutDialog');
            const closeCheckoutBtn = document.getElementById('mkCloseCheckoutBtn');
            const backCheckoutBtn = document.getElementById('mkCheckoutBackBtn');

            if (closeCheckoutBtn && checkoutDlg) {
                closeCheckoutBtn.addEventListener('click', () => {
                    checkoutDlg.close();
                });
            }
            if (backCheckoutBtn) {
                backCheckoutBtn.addEventListener('click', () => {
                    if (this.checkoutStep === 2) {
                        if (window.matchMedia?.('(max-width: 768px)')?.matches && window.history?.state?.mkaModal === 'checkout' && window.history.state.step === 2) {
                            window.history.back();
                            return;
                        }
                        this.stopUpiTicker();
                        this.upiPaymentCompleted = false;
                        this.upiStartedAtMs = 0;
                        this.checkoutStep = 1;
                        this.renderCheckout();
                    }
                });
            }
            if (checkoutDlg) {
                checkoutDlg.addEventListener('click', (e) => {
                    if (e.target === checkoutDlg) checkoutDlg.close();
                });
                checkoutDlg.addEventListener('close', () => {
                    this.stopUpiTicker();
                    this.closeUpiVerifyFullscreen();
                    const fromPop = Boolean(checkoutDlg._mkaFromPop);
                    checkoutDlg._mkaFromPop = false;
                    if (!fromPop && window.matchMedia?.('(max-width: 768px)')?.matches && window.history?.state?.mkaModal === 'checkout') {
                        const stepsBack = window.history.state.step === 2 ? -2 : -1;
                        window.history.go(stepsBack);
                    }
                });
            }

            const ordersDlg = document.getElementById('mkOrdersDialog');
            const closeOrdersBtn = document.getElementById('mkCloseOrdersBtn');
            if (closeOrdersBtn && ordersDlg) {
                closeOrdersBtn.addEventListener('click', () => ordersDlg.close());
            }
            if (ordersDlg) {
                ordersDlg.addEventListener('click', (e) => {
                    if (e.target === ordersDlg) ordersDlg.close();
                });
            }

            const wishDlg = document.getElementById('mkWishlistDialog');
            const closeWishBtn = document.getElementById('mkCloseWishlistBtn');
            if (closeWishBtn && wishDlg) {
                closeWishBtn.addEventListener('click', () => wishDlg.close());
            }
            if (wishDlg) {
                wishDlg.addEventListener('click', (e) => {
                    if (e.target === wishDlg) wishDlg.close();
                });
            }
        }

        // ====================================================================
        // WISHLIST (HEART LIKE SYSTEM)
        // ====================================================================
        isWishlisted(productId) {
            return this.wishlist.some(item => item.productId === productId);
        }

        updateWishlistBadges() {
            const count = this.wishlist.length;
            document.querySelectorAll('[data-mk-wish-count]').forEach(el => {
                el.textContent = count;
            });
            document.querySelectorAll('[data-wishlist-btn]').forEach(btn => {
                const liked = this.isWishlisted(btn.dataset.wishlistBtn);
                btn.classList.toggle('is-liked', liked);
                btn.setAttribute('aria-pressed', String(liked));
                const icon = btn.querySelector('i');
                if (icon) {
                    icon.className = liked ? 'fa-solid fa-heart' : 'fa-regular fa-heart';
                }
            });
            window.dispatchEvent(new CustomEvent('mkart:store-updated'));
        }

        toggleWishlist(product) {
            if (!product) return false;
            const pid = product.id || product.productId;
            const exists = this.isWishlisted(pid);
            if (exists) {
                this.wishlist = this.wishlist.filter(item => item.productId !== pid);
                this.showDynamicPill({
                    tag: 'WISHLIST',
                    title: 'Removed from Wishlist',
                    subtitle: product.title || '',
                    image: this.resolveProductImage(product),
                    tone: 'info',
                    duration: 2800
                });
            } else {
                const normWish = this.normalizeCartItem(product, 1);
                this.wishlist.unshift(normWish);
                this.showDynamicPill({
                    tag: 'SAVED TO WISHLIST',
                    title: normWish.title,
                    subtitle: `${this.formatPrice(normWish.sellingPrice)} • Saved to favorites`,
                    image: normWish.image,
                    tone: 'wish',
                    ctaText: 'Wishlist',
                    onCta: () => this.executePillTarget('wishlist')
                });
            }
            this.saveJson(STORAGE_KEYS.wishlist, this.wishlist);
            this.updateWishlistBadges();
            if (document.getElementById('mkWishlistDialog')?.open) {
                this.renderWishlist();
            }
            return !exists;
        }

        openWishlist() {
            this.renderWishlist();
            const dlg = document.getElementById('mkWishlistDialog');
            if (dlg) {
                if (typeof dlg.showModal === 'function') dlg.showModal();
                else dlg.setAttribute('open', 'open');
            }
        }

        renderWishlist() {
            const body = document.getElementById('mkWishlistBody');
            if (!body) return;

            if (!this.wishlist.length) {
                body.innerHTML = `
                    <div class="mk-cart-empty">
                        <div class="mk-cart-empty-icon"><i class="fa-regular fa-heart"></i></div>
                        <h4>No Liked Items Yet</h4>
                        <p>Tap the heart icon on any gadget or accessory to save it here for quick ordering.</p>
                    </div>
                `;
                return;
            }

            body.innerHTML = this.wishlist.map(item => `
                <div class="mk-cart-item">
                    <img src="${this.escapeHtml(item.image)}" alt="${this.escapeHtml(item.title)}">
                    <div class="mk-cart-item-info">
                        <div class="mk-cart-item-title">${this.escapeHtml(item.title)}</div>
                        <div class="mk-cart-item-price">
                            <strong>${this.formatPrice(item.sellingPrice)}</strong>
                            ${item.mrp > item.sellingPrice ? `<small>${this.formatPrice(item.mrp)}</small>` : ''}
                        </div>
                        <div class="mk-wish-actions">
                            <button type="button" class="mk-btn-outline" data-wish-bag="${this.escapeHtml(item.productId)}" style="padding: 6px 10px; font-size: 0.76rem;">
                                <i class="fa-solid fa-bag-shopping"></i> Add to Bag
                            </button>
                            <button type="button" class="mk-btn-primary mk-btn-green" data-wish-buy="${this.escapeHtml(item.productId)}" style="padding: 6px 10px; font-size: 0.76rem;">
                                <i class="fa-solid fa-bolt"></i> Order Now
                            </button>
                            <button type="button" class="mk-remove-btn" data-wish-del="${this.escapeHtml(item.productId)}" title="Remove from Wishlist">
                                <i class="fa-solid fa-trash"></i>
                            </button>
                        </div>
                    </div>
                </div>
            `).join('');

            body.querySelectorAll('[data-wish-bag]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const item = this.wishlist.find(w => w.productId === btn.dataset.wishBag);
                    if (item) this.addToCart(item, 1, false);
                });
            });
            body.querySelectorAll('[data-wish-buy]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const item = this.wishlist.find(w => w.productId === btn.dataset.wishBuy);
                    if (item) {
                        document.getElementById('mkWishlistDialog')?.close();
                        this.buyNow(item, 1);
                    }
                });
            });
            body.querySelectorAll('[data-wish-del]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const item = this.wishlist.find(w => w.productId === btn.dataset.wishDel);
                    if (item) this.toggleWishlist(item);
                });
            });
        }

        // ====================================================================
        // CART & PRICING ENGINE (Matches StoreEngine.kt)
        // ====================================================================
        updateBagBadges() {
            const count = this.cart.reduce((sum, item) => sum + Number(item.quantity || 1), 0);
            document.querySelectorAll('[data-mk-bag-count]').forEach(el => {
                el.textContent = count;
            });
            window.dispatchEvent(new CustomEvent('mkart:store-updated'));
        }

        isProductOutOfStock(product) {
            if (!product) return true;
            const pid = product.id || product.productId;
            const live = Array.isArray(window.mkartCatalog?.products)
                ? window.mkartCatalog.products.find(p => p.id === pid)
                : null;
            const target = live || product;
            return target.stock_status === 'out_of_stock';
        }

        addToCart(product, qty = 1, openDrawer = false) {
            if (!product) return;
            if (this.isProductOutOfStock(product)) {
                this.showToast(`"${product.title || 'Item'}" is currently out of stock.`);
                return;
            }
            const norm = this.normalizeCartItem(product, qty);
            const existing = this.cart.find(item => item.productId === norm.productId);
            if (existing) {
                existing.quantity += norm.quantity;
            } else {
                this.cart.push(norm);
            }
            this.saveJson(STORAGE_KEYS.cart, this.cart);
            this.updateBagBadges();
            const totalItemsNow = this.cart.reduce((s, i) => s + Number(i.quantity || 1), 0);
            this.showDynamicPill({
                tag: 'ADDED TO BAG',
                title: norm.title,
                subtitle: `${this.formatPrice(norm.sellingPrice)} • ${totalItemsNow} item${totalItemsNow > 1 ? 's' : ''} in bag`,
                image: norm.image,
                tone: 'success',
                ctaText: 'View Bag',
                onCta: () => this.executePillTarget('tab:bag')
            });
            if (openDrawer) {
                this.openCart();
            } else if (document.getElementById('mkCartDrawer')?.classList.contains('is-open')) {
                this.renderCart();
            }
        }

        buyNow(product, qty = 1) {
            if (!product) return;
            if (this.isProductOutOfStock(product)) {
                this.showToast(`"${product.title || 'Item'}" is currently out of stock.`);
                return;
            }
            const quickSheet = document.getElementById('mobileQuickSheet');
            if (quickSheet && quickSheet.open) quickSheet.close();

            this.checkoutItems = [this.normalizeCartItem(product, qty)];
            this.checkoutWasFromCart = false;
            this.startCheckoutFlow();
        }

        proceedCartToCheckout() {
            if (!this.cart.length) return;
            this.closeCart();
            this.checkoutItems = this.cart.map(i => ({ ...i }));
            this.checkoutWasFromCart = true;
            this.startCheckoutFlow();
        }

        updateCartQty(productId, delta) {
            const idx = this.cart.findIndex(i => i.productId === productId);
            if (idx === -1) return;
            this.cart[idx].quantity += delta;
            if (this.cart[idx].quantity <= 0) {
                this.cart.splice(idx, 1);
            }
            this.saveJson(STORAGE_KEYS.cart, this.cart);
            this.updateBagBadges();
            this.renderCart();
        }

        removeFromCart(productId) {
            this.cart = this.cart.filter(i => i.productId !== productId);
            this.saveJson(STORAGE_KEYS.cart, this.cart);
            this.updateBagBadges();
            this.renderCart();
        }

        formatCouponRuleHint(offer) {
            if (!offer) return '';
            const parts = [];
            const pids = Array.isArray(offer.productIds) ? offer.productIds.filter(Boolean) : [];
            if (pids.length === 1) parts.push('Specific Product');
            else if (pids.length > 1) parts.push(`${pids.length} Selected Products`);
            const dels = Array.isArray(offer.allowedDeliveryTypes) ? offer.allowedDeliveryTypes.filter(Boolean) : [];
            if (dels.length === 1) {
                parts.push(dels[0] === 'STORE_PICKUP' ? 'Collect at Store Only' : 'Home Delivery Only');
            }
            const pays = Array.isArray(offer.allowedPaymentMethods) ? offer.allowedPaymentMethods.filter(Boolean) : [];
            if (pays.length === 1) {
                const isOnlineOnly = pays[0] === 'UPI_DIRECT' || pays[0] === 'PAYU';
                parts.push(isOnlineOnly ? 'Paid Online (PayU) Only' : 'Pay at Store Only');
            }
            return parts.join(' • ');
        }

        evaluateCoupon(codeInput, itemsOrSubtotal, options = {}) {
            const code = String(codeInput || '').trim().toUpperCase();
            if (!code) return { isValid: false, code: '', discountAmount: 0, message: '' };

            const coupons = (this.storeConfig.coupons || []).filter(c => c && c.active !== false);
            const offer = coupons.find(c => String(c.code || '').toUpperCase() === code);
            if (!offer) {
                return { isValid: false, code, discountAmount: 0, message: `Invalid coupon code "${code}".` };
            }

            const items = Array.isArray(itemsOrSubtotal) ? itemsOrSubtotal : null;
            const pids = Array.isArray(offer.productIds) ? offer.productIds.filter(Boolean).map(String) : [];
            const hasProductScope = pids.length > 0;
            let eligibleSubtotal = 0;

            if (items) {
                const matching = hasProductScope
                    ? items.filter(i => pids.includes(String(i.productId)))
                    : items;
                if (hasProductScope && items.length > 0 && matching.length === 0) {
                    return {
                        isValid: false,
                        code: offer.code,
                        discountAmount: 0,
                        message: `${offer.code} is valid only on specific eligible product(s).`
                    };
                }
                eligibleSubtotal = matching.reduce((acc, i) => acc + Number(i.sellingPrice || 0) * Number(i.quantity || 1), 0);
            } else {
                eligibleSubtotal = Number(itemsOrSubtotal || 0);
            }

            if (eligibleSubtotal < Number(offer.minOrderAmount || 0)) {
                const need = Math.ceil(Number(offer.minOrderAmount) - eligibleSubtotal);
                return {
                    isValid: false,
                    code: offer.code,
                    discountAmount: 0,
                    message: `Add ₹${need} more${hasProductScope ? ' of eligible product(s)' : ''} to unlock ${offer.code}.`
                };
            }

            const deliveryType = options.deliveryType || null;
            const allowedDels = Array.isArray(offer.allowedDeliveryTypes) ? offer.allowedDeliveryTypes.filter(Boolean) : [];
            if (deliveryType && allowedDels.length > 0 && !allowedDels.includes(deliveryType)) {
                const delLabel = allowedDels.map(d => d === 'STORE_PICKUP' ? 'Collect at Store (15 Mins)' : 'Online Home Delivery').join(' or ');
                return {
                    isValid: false,
                    code: offer.code,
                    discountAmount: 0,
                    message: `${offer.code} is valid only for ${delLabel}.`
                };
            }

            const paymentMethod = options.paymentMethod || null;
            const allowedPays = Array.isArray(offer.allowedPaymentMethods) ? offer.allowedPaymentMethods.filter(Boolean) : [];
            const paymentMatches = !paymentMethod
                || allowedPays.length === 0
                || allowedPays.includes(paymentMethod)
                || (paymentMethod === 'PAYU' && allowedPays.includes('UPI_DIRECT'));
            if (!paymentMatches) {
                const payLabel = allowedPays.map(p => (p === 'UPI_DIRECT' || p === 'PAYU') ? 'Paid Online (PayU)' : 'Pay at Store Counter').join(' or ');
                return {
                    isValid: false,
                    code: offer.code,
                    discountAmount: 0,
                    message: `${offer.code} is valid only for ${payLabel}.`
                };
            }

            const raw = Number(offer.percentDiscount || 0) > 0
                ? (eligibleSubtotal * Number(offer.percentDiscount)) / 100
                : Number(offer.flatDiscount || 0);
            const discount = Math.min(raw, Number(offer.maxDiscount || raw), eligibleSubtotal);
            const pendingNotes = [];
            if (!deliveryType && allowedDels.length > 0) {
                pendingNotes.push(allowedDels[0] === 'STORE_PICKUP' ? 'Collect at Store' : 'Home Delivery');
            }
            if (!paymentMethod && allowedPays.length > 0) {
                pendingNotes.push((allowedPays[0] === 'UPI_DIRECT' || allowedPays[0] === 'PAYU') ? 'Paid Online (PayU)' : 'Pay at Store');
            }
            const suffix = pendingNotes.length ? ` (${pendingNotes.join(' • ')} only)` : '';
            return {
                isValid: true,
                code: offer.code,
                discountAmount: discount,
                message: `${offer.code} applied! You save ${this.formatPrice(discount)}${suffix}.`
            };
        }

        getDeliveryConfig() {
            const rawFee = Number(this.storeConfig?.delivery_fee);
            const fee = Number.isFinite(rawFee) && rawFee >= 0 ? Math.max(99, Math.round(rawFee)) : 99;
            const rawFeeAp = Number(this.storeConfig?.delivery_fee_ap);
            const feeAp = Number.isFinite(rawFeeAp) && rawFeeAp >= 0 ? Math.max(99, Math.round(rawFeeAp)) : 99;
            const rawFeeNat = Number(this.storeConfig?.delivery_fee_national);
            const feeNational = Number.isFinite(rawFeeNat) && rawFeeNat >= 0 ? Math.max(99, Math.round(rawFeeNat)) : 199;
            return { fee, feeAp, feeNational };
        }

        isApPincode(pin) {
            const n = Number(pin);
            return Number.isInteger(n) && n >= 515000 && n <= 535999;
        }

        evaluateAddressFreeZone(addressMeta = {}) {
            const text = `${addressMeta.addressLine || ''} ${addressMeta.landmark || ''} ${addressMeta.area || ''} ${addressMeta.city || ''}`
                .toLowerCase()
                .replace(/[^a-z0-9\s]/g, ' ')
                .replace(/\s+/g, ' ')
                .trim();
            const cityText = String(addressMeta.city || '').toLowerCase().trim();

            const outOfApRx = /\b(hyderabad|secunderabad|telangana|warangal|karimnagar|nizamabad|khammam|mahabubnagar|nalgonda|rangareddy|bangalore|bengaluru|karnataka|mysore|mangalore|chennai|tamil nadu|coimbatore|madurai|mumbai|pune|maharashtra|nagpur|delhi|new delhi|noida|gurgaon|gurugram|kolkata|west bengal|odisha|orissa|bhubaneswar|cuttack|berhampur|kerala|kochi|gujarat|ahmedabad|jaipur|rajasthan|lucknow|patna|bhopal|indore|chandigarh|goa|puducherry|pondicherry)\b/i;
            const outsideVizagApRx = /\b(anakapalle|anakapalli|narsipatnam|tuni|yelamanchili|chintapalli|araku|paderu|sabbavaram|atchutapuram|kothavalasa|vizianagaram|bobbili|parvathipuram|salur|srikakulam|palasa|amadalavalasa|rajam|kakinada|rajahmundry|rajamahendravaram|amalapuram|peddapuram|vijayawada|guntur|tenali|mangalagiri|machilipatnam|gudivada|nuzvid|eluru|bhimavaram|tadepalligudem|tanuku|palakollu|ongole|chirala|nellore|kavali|gudur|tirupati|chittoor|madanapalle|srikalahasti|kadapa|proddatur|rajampet|kurnool|nandyal|adoni|anantapur|hindupur|dharmavaram|kadiri|tadpatri)\b/i;
            const vizagFarRx = /\b(madhurawada|rushikonda|yendada|kommadi|bheemili|bhimili|pendurthi|mvp|seethammadhara|maddilapalem|siripuram|rk beach|beach road|lawsons bay|jagadamba|dwaraka|asilmetta|akkayyapalem|simhachalam|gopalapatnam|nad|marripalem|kapparada|tagarapuvalasa|parawada)\b/i;
            const localAreaRx = /\b(gajuwaka|old gajuwaka|new gajuwaka|indira nagar|malkapuram|kurmannapalem|duvvada|pedagantyada|ukkunagaram|steel plant|scindia|sriharipuram|mindi|bhpv|sheela nagar|vadlapudi|gangavaram|auto nagar|coromandel|dockyard|gandhigram|chaitanya nagar|chinagantyada|kanithi)\b/i;
            const localCityOk = !cityText || /\b(visakhapatnam|vizag|gajuwaka|duvvada|ukkunagaram|malkapuram|kurmannapalem|pedagantyada)\b/i.test(cityText);

            if (!text) return { status: 'incomplete', isLocal: false, reason: '' };
            if (outOfApRx.test(text)) {
                return { status: 'out_ap', isLocal: false, reason: 'Outside Andhra Pradesh' };
            }
            if (outsideVizagApRx.test(text)) {
                return { status: 'ap_outside_vizag', isLocal: false, reason: 'Andhra Pradesh delivery' };
            }
            if (vizagFarRx.test(text) || !localCityOk) {
                return { status: 'vizag_far', isLocal: false, reason: 'Standard delivery' };
            }
            if (localAreaRx.test(text)) {
                return { status: 'local', isLocal: true, reason: '' };
            }
            return { status: 'unverified', isLocal: false, reason: 'Standard delivery' };
        }

        getDeliveryFeeInfo(pincode, deliveryType = 'HOME_DELIVERY', addressMeta = null) {
            const { fee, feeAp, feeNational } = this.getDeliveryConfig();
            if (deliveryType === 'STORE_PICKUP') {
                return { fee: 0, configuredFee: fee, feeAp, feeNational, isFree: true, isLocalFree: false, validPin: true, pincode: '530026', reason: 'Store Pickup (Always Free)' };
            }
            const clean = String(pincode || '').replace(/\D/g, '').slice(0, 6);
            const hasPin = /^\d{6}$/.test(clean);
            const addrCheck = addressMeta ? this.evaluateAddressFreeZone(addressMeta) : null;
            const poInfo = hasPin ? this._pinLookupCache?.get(clean) : null;
            const poStateOutAp = Boolean(poInfo?.state && poInfo.state.toLowerCase() !== 'andhra pradesh');
            const isApPin = hasPin && this.isApPincode(clean);

            // Tier 4: Outside Andhra Pradesh -> ₹199
            if ((addrCheck && addrCheck.status === 'out_ap') || (hasPin && !isApPin) || poStateOutAp) {
                return {
                    fee: feeNational,
                    configuredFee: fee,
                    feeAp,
                    feeNational,
                    isFree: false,
                    isLocalFree: false,
                    validPin: hasPin,
                    pincode: clean,
                    reason: `Outside Andhra Pradesh delivery (${hasPin ? clean : 'National Courier'})`
                };
            }

            // Tier 3: Outside Visakhapatnam, within Andhra Pradesh -> ₹99
            if ((addrCheck && addrCheck.status === 'ap_outside_vizag') || (hasPin && isApPin && !clean.startsWith('530'))) {
                return {
                    fee: feeAp,
                    configuredFee: fee,
                    feeAp,
                    feeNational,
                    isFree: false,
                    isLocalFree: false,
                    validPin: hasPin,
                    pincode: clean,
                    reason: `Andhra Pradesh delivery outside Visakhapatnam (${hasPin ? clean : 'AP Courier'})`
                };
            }

            if (!hasPin) {
                return { fee, configuredFee: fee, feeAp, feeNational, isFree: false, isLocalFree: false, validPin: false, pincode: clean, reason: (addrCheck && addrCheck.reason) || 'Standard delivery' };
            }

            // Tier 1/2: Visakhapatnam (including local PIN codes) -> minimum ₹99 delivery fee
            return {
                fee,
                configuredFee: fee,
                feeAp,
                feeNational,
                isFree: false,
                isLocalFree: false,
                validPin: true,
                pincode: clean,
                reason: (addrCheck && addrCheck.reason) || `Visakhapatnam delivery (${clean})`
            };
        }

        calculateSummary(items, couponCode, options = {}) {
            const totalItems = items.reduce((acc, i) => acc + Number(i.quantity || 1), 0);
            const totalMrp = items.reduce((acc, i) => {
                const effMrp = Math.max(Number(i.mrp || 0), Number(i.sellingPrice || 0));
                return acc + effMrp * Number(i.quantity || 1);
            }, 0);
            const totalSelling = items.reduce((acc, i) => acc + Number(i.sellingPrice || 0) * Number(i.quantity || 1), 0);
            const totalDiscount = Math.max(0, totalMrp - totalSelling);
            const couponEval = couponCode && totalSelling > 0
                ? this.evaluateCoupon(couponCode, items, options)
                : { isValid: false, code: '', discountAmount: 0, message: '' };
            const couponDiscount = couponEval.isValid ? couponEval.discountAmount : 0;
            const deliveryInfo = options.deliveryType
                ? this.getDeliveryFeeInfo(options.pincode, options.deliveryType, options.addressMeta || null)
                : { fee: 0, configuredFee: this.getDeliveryConfig().fee, isFree: true, isLocalFree: false, validPin: false };
            const deliveryFee = totalSelling > 0 ? deliveryInfo.fee : 0;
            const finalPayable = Math.max(0, totalSelling - couponDiscount) + deliveryFee;
            return {
                totalItems,
                totalMrp,
                totalSelling,
                totalDiscount,
                couponCode: couponEval.isValid ? couponEval.code : '',
                couponDiscount,
                couponMessage: couponEval.message,
                couponValid: couponEval.isValid,
                deliveryFee,
                configuredDeliveryFee: deliveryInfo.configuredFee,
                isDeliveryFree: deliveryFee === 0,
                deliveryPinValid: deliveryInfo.validPin,
                finalPayable
            };
        }

        // ====================================================================
        // CART DRAWER RENDER
        // ====================================================================
        openCart() {
            this.renderCart();
            document.getElementById('mkCartBackdrop')?.classList.add('is-open');
            const drawer = document.getElementById('mkCartDrawer');
            if (drawer) {
                drawer.classList.add('is-open');
                drawer.setAttribute('aria-hidden', 'false');
            }
        }

        closeCart() {
            document.getElementById('mkCartBackdrop')?.classList.remove('is-open');
            const drawer = document.getElementById('mkCartDrawer');
            if (drawer) {
                drawer.classList.remove('is-open');
                drawer.setAttribute('aria-hidden', 'true');
            }
        }

        getRecCatalog() {
            const live = Array.isArray(window.mkartCatalog?.products) ? window.mkartCatalog.products : [];
            if (live.length) return live;
            if (Array.isArray(this._recCatalog) && this._recCatalog.length) return this._recCatalog;
            if (!this._recCatalogLoading) {
                this._recCatalogLoading = true;
                fetch('data/products.json')
                    .then(r => (r.ok ? r.json() : []))
                    .then(d => {
                        this._recCatalog = Array.isArray(d) ? d : (Array.isArray(d?.products) ? d.products : []);
                        this._recCatalogLoading = false;
                        if (this.cart.length && document.getElementById('mkCartDrawer')?.classList.contains('is-open')) {
                            this.renderCart();
                        }
                    })
                    .catch(() => { this._recCatalogLoading = false; });
            }
            return [];
        }

        renderCart() {
            const body = document.getElementById('mkCartBody');
            const footer = document.getElementById('mkCartFooter');
            if (!body || !footer) return;

            if (!this.cart.length) {
                footer.style.display = 'none';
                body.innerHTML = `
                    <div class="mk-cart-empty">
                        <div class="mk-cart-empty-icon"><i class="fa-solid fa-bag-shopping"></i></div>
                        <h4>Your Shopping Bag is Empty</h4>
                        <p>Add trending gadgets, MagSafe cases, or 65W chargers to place an instant order.</p>
                        <button type="button" class="mk-btn-primary" id="mkBrowseProductsBtn">
                            Browse Deals
                        </button>
                    </div>
                `;
                document.getElementById('mkBrowseProductsBtn')?.addEventListener('click', () => {
                    this.closeCart();
                    document.getElementById('products')?.scrollIntoView({ behavior: 'smooth' });
                });
                return;
            }

            const savedPin = (this.addresses[0]?.pincode || localStorage.getItem('mkart_mob_pincode') || '').replace(/\D/g, '').slice(0, 6);
            const summary = this.calculateSummary(this.cart, this.appliedCoupon, { deliveryType: this.deliveryType || 'HOME_DELIVERY', pincode: savedPin, addressMeta: this.addresses[0] || null });
            const activeCoupons = (this.storeConfig.coupons || []).filter(c => c && c.active !== false);
            const deliveryRowHtml = `<div class="mk-summary-row"><span>Delivery Charges</span><span>+${this.formatPrice(summary.deliveryFee)}</span></div>`;
            const catalog = this.getRecCatalog();
            const bagIds = new Set(this.cart.map(i => i.productId));
            const cartCats = new Set(this.cart.map(i => (catalog.find(p => p.id === i.productId) || {}).category).filter(Boolean));
            const recs = catalog
                .filter(p => p && p.id && !bagIds.has(p.id) && p.stock_status !== 'out_of_stock')
                .sort((a, b) => {
                    const ca = cartCats.has(a.category) ? 0 : 1;
                    const cb = cartCats.has(b.category) ? 0 : 1;
                    if (ca !== cb) return ca - cb;
                    return Number(b.discount_percent || 0) - Number(a.discount_percent || 0);
                })
                .slice(0, 6);

            body.innerHTML = `
                ${this.cart.map(item => `
                    <div class="mk-cart-item">
                        <img src="${this.escapeHtml(item.image)}" alt="${this.escapeHtml(item.title)}">
                        <div class="mk-cart-item-info">
                            <div class="mk-cart-item-title">${this.escapeHtml(item.title)}</div>
                            <div class="mk-cart-item-price">
                                <strong>${this.formatPrice(item.sellingPrice * item.quantity)}</strong>
                                ${item.mrp > item.sellingPrice ? `<small>${this.formatPrice(item.mrp * item.quantity)}</small>` : ''}
                            </div>
                            <div class="mk-qty-row">
                                <div class="mk-qty-stepper">
                                    <button type="button" data-qty-dec="${this.escapeHtml(item.productId)}" aria-label="Decrease quantity">-</button>
                                    <span>${item.quantity}</span>
                                    <button type="button" data-qty-inc="${this.escapeHtml(item.productId)}" aria-label="Increase quantity">+</button>
                                </div>
                                <button type="button" class="mk-remove-btn" data-qty-del="${this.escapeHtml(item.productId)}" title="Remove">
                                    <i class="fa-solid fa-trash"></i>
                                </button>
                            </div>
                        </div>
                    </div>
                `).join('')}

                <div class="mk-panel-card">
                    <details class="mk-offers-acc" ${summary.couponCode ? 'open' : ''}>
                        <summary class="mk-offers-head">
                            <span class="mk-offers-ico"><i class="fa-solid fa-ticket"></i></span>
                            <span class="mk-offers-titles">
                                <strong>${summary.couponCode ? `Coupon applied: ${this.escapeHtml(summary.couponCode)}` : 'Offers &amp; Coupons'}</strong>
                                <small>${summary.couponCode
                                    ? (summary.couponMessage ? this.escapeHtml(summary.couponMessage) : 'Tap to view or change')
                                    : (activeCoupons.length ? `${activeCoupons.length} offer${activeCoupons.length > 1 ? 's' : ''} available — tap to view` : 'No offers right now')}</small>
                            </span>
                            <i class="fa-solid fa-chevron-down mk-offers-chevron"></i>
                        </summary>
                        <div class="mk-offers-body">
                            ${activeCoupons.length ? `
                                <div class="mk-coupon-chips">
                                    ${activeCoupons.map(c => {
                                        const ruleHint = this.formatCouponRuleHint(c);
                                        return `
                                        <button type="button" class="mk-coupon-chip ${summary.couponCode === c.code ? 'is-active' : ''}" data-coupon-chip="${this.escapeHtml(c.code)}" title="${this.escapeHtml(ruleHint || c.description || '')}">
                                            <span>${this.escapeHtml(c.code)} &bull; ${this.escapeHtml(c.title)}</span>
                                            ${ruleHint ? `<small style="display:block;font-size:0.64rem;font-weight:700;opacity:0.85;">${this.escapeHtml(ruleHint)}</small>` : ''}
                                        </button>
                                        `;
                                    }).join('')}
                                </div>
                            ` : ''}
                            <div class="mk-coupon-input-row">
                                <input type="text" id="mkCouponInput" value="${this.escapeHtml(this.appliedCoupon)}" placeholder="${activeCoupons[0] ? `Enter coupon code (e.g. ${this.escapeHtml(activeCoupons[0].code)})` : 'Enter coupon code'}">
                                <button type="button" class="mk-coupon-apply-btn" id="mkApplyCouponBtn">Apply</button>
                            </div>
                            ${summary.couponMessage ? `
                                <div class="mk-coupon-msg ${summary.couponValid ? 'is-ok' : 'is-err'}">${this.escapeHtml(summary.couponMessage)}</div>
                            ` : ''}
                        </div>
                    </details>
                </div>

                <div class="mk-panel-card">
                    <div class="mk-panel-heading"><i class="fa-solid fa-receipt"></i> Price Details (${summary.totalItems} item${summary.totalItems === 1 ? '' : 's'})</div>
                    <div class="mk-summary-rows">
                        <div class="mk-summary-row"><span>Total MRP</span><span>${this.formatPrice(summary.totalMrp)}</span></div>
                        <div class="mk-summary-row is-green"><span>Product Discount</span><span>-${this.formatPrice(summary.totalDiscount)}</span></div>
                        ${summary.couponDiscount > 0 ? `<div class="mk-summary-row is-green"><span>Coupon (${this.escapeHtml(summary.couponCode)})</span><span>-${this.formatPrice(summary.couponDiscount)}</span></div>` : ''}
                        ${deliveryRowHtml}
                        <div class="mk-summary-row is-total"><span>Total Payable</span><span>${this.formatPrice(summary.finalPayable)}</span></div>
                    </div>
                </div>
            `;

            footer.style.display = 'flex';
            footer.innerHTML = `
                <div class="mk-footer-row">
                    <div class="mk-footer-total">
                        <small>Total Payable</small>
                        <strong>${this.formatPrice(summary.finalPayable)}</strong>
                    </div>
                    <button type="button" class="mk-btn-primary" id="mkProceedCheckoutBtn" style="flex: 1;">
                        Proceed to Checkout <i class="fa-solid fa-arrow-right"></i>
                    </button>
                </div>
                ${recs.length ? `
                <div class="mk-cart-recs">
                    <div class="mk-cart-recs-head">
                        <span><i class="fa-solid fa-wand-magic-sparkles" style="color:#E60000;"></i> You may also like</span>
                        <small>Tap + to add</small>
                    </div>
                    <div class="mk-cart-recs-rail">
                        ${recs.map(r => {
                            const rPrice = Number(r.selling_price ?? r.sellingPrice ?? 0);
                            const rMrp = Number(r.mrp ?? 0);
                            return `
                            <div class="mk-cart-rec-card">
                                <div class="mk-cart-rec-img" data-cart-rec-open="${this.escapeHtml(r.id)}">
                                    <img src="${this.escapeHtml(this.resolveProductImage(r))}" alt="${this.escapeHtml(r.title || 'Product')}" loading="lazy">
                                </div>
                                <div class="mk-cart-rec-title" data-cart-rec-open="${this.escapeHtml(r.id)}">${this.escapeHtml(r.title || 'Product')}</div>
                                <div class="mk-cart-rec-price-row">
                                    <strong>${this.formatPrice(rPrice)}</strong>
                                    ${rMrp > rPrice ? `<small>${this.formatPrice(rMrp)}</small>` : ''}
                                </div>
                                <button type="button" class="mk-cart-rec-add" data-cart-rec-add="${this.escapeHtml(r.id)}">+ Add</button>
                            </div>
                            `;
                        }).join('')}
                    </div>
                </div>
                ` : ''}
            `;

            footer.querySelectorAll('[data-cart-rec-add]').forEach(b => b.addEventListener('click', () => {
                const prod = this.getRecCatalog().find(p => p.id === b.dataset.cartRecAdd);
                if (prod) this.addToCart(prod, 1, false);
            }));
            footer.querySelectorAll('[data-cart-rec-open]').forEach(el => el.addEventListener('click', () => {
                const pid = el.dataset.cartRecOpen;
                this.closeCart();
                if (window.mkartCatalog?.openModal) window.mkartCatalog.openModal(pid);
                else window.location.href = `product.html?id=${encodeURIComponent(pid)}`;
            }));
            body.querySelectorAll('[data-qty-inc]').forEach(b => b.addEventListener('click', () => this.updateCartQty(b.dataset.qtyInc, 1)));
            body.querySelectorAll('[data-qty-dec]').forEach(b => b.addEventListener('click', () => this.updateCartQty(b.dataset.qtyDec, -1)));
            body.querySelectorAll('[data-qty-del]').forEach(b => b.addEventListener('click', () => this.removeFromCart(b.dataset.qtyDel)));
            body.querySelectorAll('[data-coupon-chip]').forEach(b => {
                b.addEventListener('click', () => {
                    const code = b.dataset.couponChip;
                    this.appliedCoupon = (this.appliedCoupon === code) ? '' : code;
                    localStorage.setItem(STORAGE_KEYS.coupon, this.appliedCoupon);
                    this.renderCart();
                });
            });
            document.getElementById('mkApplyCouponBtn')?.addEventListener('click', () => {
                this.appliedCoupon = (document.getElementById('mkCouponInput')?.value || '').trim().toUpperCase();
                localStorage.setItem(STORAGE_KEYS.coupon, this.appliedCoupon);
                const ev = this.evaluateCoupon(this.appliedCoupon, this.cart);
                if (this.appliedCoupon) {
                    this.showDynamicPill({
                        tag: ev.isValid ? 'COUPON APPLIED' : 'COUPON NOTICE',
                        title: ev.message || 'Updated coupon',
                        tone: ev.isValid ? 'promo' : 'error',
                        icon: 'fa-solid fa-ticket'
                    });
                }
                this.renderCart();
            });
            document.getElementById('mkProceedCheckoutBtn')?.addEventListener('click', () => this.proceedCartToCheckout());
        }

        // ====================================================================
        // 3-STEP CHECKOUT FLOW (Address -> Payment -> Confirmed + Supabase Sync)
        // ====================================================================
        startCheckoutFlow() {
            const firstAddr = this.addresses[0] || {};
            this.checkoutStep = 1;
            this.deliveryType = 'HOME_DELIVERY';
            this.paymentMethod = 'PAYU';
            this.upiPaymentCompleted = false;
            this.upiStartedAtMs = 0;
            this.stopUpiTicker();
            this.pendingOrderId = this.generateOrderId();
            this.confirmedOrder = null;
            this.checkoutCouponCode = this.checkoutWasFromCart ? this.appliedCoupon : '';
            this.formData = {
                fullName: firstAddr.fullName || '',
                phone: firstAddr.phone || '',
                email: firstAddr.email || '',
                addressLine: firstAddr.addressLine || '',
                landmark: firstAddr.landmark || '',
                area: firstAddr.area || '',
                city: firstAddr.city || '',
                pincode: firstAddr.pincode || '',
                saveAddress: true,
                utrRef: ''
            };
            this.checkoutError = '';

            this.renderCheckout();
            const dlg = document.getElementById('mkCheckoutDialog');
            if (dlg) {
                dlg._mkaFromPop = false;
                if (window.matchMedia?.('(max-width: 768px)')?.matches && window.history?.pushState && window.history.state?.mkaModal !== 'checkout') {
                    try {
                        window.history.pushState({ mkaTab: window.mkartMobileApp?.activeTab || 'bag', mkaModal: 'checkout', step: 1 }, '');
                    } catch (_) {}
                }
                if (typeof dlg.showModal === 'function') dlg.showModal();
                else dlg.setAttribute('open', 'open');
            }
        }

        async lookupIndiaPostArea(pin) {
            if (!/^\d{6}$/.test(pin) || this._pinLookupCache.has(pin)) return;
            this._pinLookupCache.set(pin, null);
            try {
                const res = await fetch(`https://api.postalpincode.in/pincode/${pin}`);
                if (!res.ok) return;
                const data = await res.json();
                const entry = Array.isArray(data) ? data[0] : null;
                if (entry?.Status === 'Success' && Array.isArray(entry.PostOffice) && entry.PostOffice[0]) {
                    const po = entry.PostOffice[0];
                    this._pinLookupCache.set(pin, { district: po.District || '', state: po.State || '', name: po.Name || '' });
                    if (this.checkoutStep === 1 && this.formData.pincode === pin) {
                        this.updateStep1DeliveryNotice();
                    }
                }
            } catch (_) {}
        }

        updateStep1DeliveryNotice() {
            const note = document.getElementById('mkPincodeNotice');
            const nextBtn = document.getElementById('mkContinuePaymentBtn');
            const pin = (this.formData.pincode || '').replace(/\D/g, '').slice(0, 6);
            const activeCheckoutCoupon = (this.checkoutCouponCode !== undefined)
                ? this.checkoutCouponCode
                : (this.checkoutWasFromCart ? this.appliedCoupon : '');
            if (note) {
                const res = this.checkPincodeText(pin, this.formData);
                note.textContent = res.text;
                note.className = `mk-pincode-note ${res.valid ? '' : 'is-warn'}`;
            }
            if (nextBtn || document.getElementById('mkMcoPayBtn')) {
                const liveSummary = this.calculateSummary(this.checkoutItems, activeCheckoutCoupon, {
                    deliveryType: this.deliveryType,
                    paymentMethod: null,
                    pincode: pin,
                    addressMeta: this.formData
                });
                if (nextBtn) {
                    nextBtn.innerHTML = `Continue to Payment (${this.formatPrice(liveSummary.finalPayable)}) <i class="fa-solid fa-arrow-right"></i>`;
                }
                const mcoPayBtn = document.getElementById('mkMcoPayBtn');
                if (mcoPayBtn) mcoPayBtn.textContent = this.mobilePayButtonText(liveSummary);
                const mcoTotal = document.getElementById('mkMcoTotalPayable');
                if (mcoTotal) mcoTotal.textContent = this.formatPrice(liveSummary.finalPayable);
            }
        }

        checkPincodeText(pincode, addressMeta = null) {
            const clean = String(pincode || '').replace(/\D/g, '').slice(0, 6);
            const info = this.getDeliveryFeeInfo(clean, this.deliveryType || 'HOME_DELIVERY', addressMeta || this.formData);
            if (!/^\d{6}$/.test(clean)) {
                if (info.fee > 0) {
                    return { valid: false, fee: info.fee, text: `Delivery fee: ${this.formatPrice(info.fee)} (enter 6-digit PIN to confirm).` };
                }
                return { valid: false, fee: 0, text: `Enter your 6-digit PIN code to check delivery charges.` };
            }
            const poInfo = this._pinLookupCache?.get(clean);
            const poHint = poInfo?.district ? ` (${poInfo.name}, ${poInfo.district})` : '';
            return { valid: true, fee: info.fee, text: `🚚 Delivery to ${clean}${poHint} — ${this.formatPrice(info.fee)} delivery fee.` };
        }

        stopUpiTicker() {
            if (this.upiTimerInterval) {
                clearInterval(this.upiTimerInterval);
                this.upiTimerInterval = null;
            }
        }

        stopUpiAdminPoll() {
            if (this.upiAdminPollInterval) {
                clearInterval(this.upiAdminPollInterval);
                this.upiAdminPollInterval = null;
            }
        }

        closeUpiVerifyFullscreen() {
            this.stopUpiTicker();
            this.stopUpiAdminPoll();
            const fsDlg = document.getElementById('mkUpiVerifyScreen');
            if (fsDlg && fsDlg.open) {
                try { fsDlg.close(); } catch (_) { fsDlg.removeAttribute('open'); }
            }
        }

        buildCurrentOrderPayload() {
            const formattedAddr = this.deliveryType === 'STORE_PICKUP'
                ? `Pickup at ${this.storeConfig.store_address}`
                : `${this.formData.addressLine.trim()}${this.formData.landmark.trim() ? ` (${this.formData.landmark.trim()})` : ''}, ${this.formData.area.trim()}, ${this.formData.city.trim()} - ${this.formData.pincode.trim()}`;

            let paymentStatus = 'Pending';
            if (this.paymentMethod === 'PAY_AT_STORE') paymentStatus = 'Pay at Store (Reserved)';
            else if (this.paymentMethod === 'PAYU') paymentStatus = 'Payment Pending (PayU)';
            else if (this.paymentMethod === 'UPI_DIRECT') {
                paymentStatus = this.deliveryType === 'STORE_PICKUP'
                    ? 'UPI Paid (Show Screenshot at Store)'
                    : 'UPI Paid (Verification Within 2 Hrs)';
            }

            const activeCheckoutCoupon = (this.checkoutCouponCode !== undefined)
                ? this.checkoutCouponCode
                : (this.checkoutWasFromCart ? this.appliedCoupon : '');
            const summary = this.calculateSummary(this.checkoutItems, activeCheckoutCoupon, {
                deliveryType: this.deliveryType,
                paymentMethod: this.paymentMethod,
                pincode: this.formData.pincode,
                addressMeta: this.formData
            });

            return {
                order_id: this.pendingOrderId,
                customer_name: this.formData.fullName.trim(),
                phone: this.formData.phone.trim(),
                delivery_type: this.deliveryType,
                payment_method: this.paymentMethod,
                payment_status: paymentStatus,
                utr_ref: '',
                order_status: 'Order Placed',
                total_amount: Math.round(summary.finalPayable),
                address_text: formattedAddr,
                items_json: this.checkoutItems.map(i => ({
                    productId: i.productId,
                    title: i.title,
                    image: i.image,
                    unitPrice: i.sellingPrice,
                    quantity: i.quantity
                }))
            };
        }

        isOrderAdminConfirmed(order) {
            if (!order) return false;
            const s = String(order.order_status || '').trim().toLowerCase();
            const p = String(order.payment_status || '').trim().toLowerCase();
            return ['confirmed', 'ready for pickup', 'out for delivery', 'delivered'].includes(s)
                || p === 'paid / verified'
                || p.startsWith('paid (payu)')
                || p.includes('paid via payu');
        }

        async preSubmitPendingUpiOrder(summary) {
            if (!this.pendingOrderId || this.paymentMethod !== 'UPI_DIRECT') return;
            if (this._preSubmittedOrderId === this.pendingOrderId) return;
            const payload = this.buildCurrentOrderPayload();
            if (!payload.phone || !payload.items_json.length) return;
            this._preSubmittedOrderId = this.pendingOrderId;
            const ok = await this.pushOrderToCloud(payload, summary?.couponCode || '');
            if (!ok) {
                this._preSubmittedOrderId = '';
            }
        }

        completeVerifiedOrderFromCloud(cloudOrder, summary) {
            const payload = this.buildCurrentOrderPayload();
            const storedOrder = {
                ...payload,
                ...cloudOrder,
                created_at: cloudOrder?.created_at || new Date().toISOString(),
                _cloudSynced: true,
                _couponCode: summary?.couponCode || ''
            };
            this.upiPaymentCompleted = false;
            this.upiStartedAtMs = 0;
            this.closeUpiVerifyFullscreen();

            const cleanPhone = String(storedOrder.phone || '').replace(/\D/g, '').slice(-10);
            if (/^\d{10}$/.test(cleanPhone)) {
                this.trackPhoneQuery = cleanPhone;
                try { localStorage.setItem(STORAGE_KEYS.trackPhone, cleanPhone); } catch (_) {}
            }

            this.localOrders = [storedOrder, ...this.localOrders.filter(o => o.order_id !== storedOrder.order_id)].slice(0, 20);
            this.saveJson(STORAGE_KEYS.orders, this.localOrders);
            const statusMap = this.loadJson(STORAGE_KEYS.orderStatusMap, {}) || {};
            statusMap[storedOrder.order_id] = `${storedOrder.order_status}||${storedOrder.payment_status}`;
            this.saveJson(STORAGE_KEYS.orderStatusMap, statusMap);

            if (this.checkoutWasFromCart) {
                this.cart = [];
                this.appliedCoupon = '';
                this.saveJson(STORAGE_KEYS.cart, this.cart);
                localStorage.removeItem(STORAGE_KEYS.coupon);
                this.updateBagBadges();
            }

            this.confirmedOrder = storedOrder;
            this.isSubmitting = false;
            this.checkoutStep = 3;
            this.renderCheckout();
            window.dispatchEvent(new CustomEvent('mkart:store-updated'));
            this.showDynamicPill({
                tag: 'PAYMENT SUCCESSFUL',
                title: `Payment Verified — Order #${storedOrder.order_id}`,
                subtitle: 'We are preparing your order!',
                tone: 'success',
                icon: 'fa-solid fa-circle-check',
                duration: 6000
            });
        }

        startUpiAdminPoll(summary) {
            this.stopUpiAdminPoll();
            const cleanPhone = String(this.formData.phone || '').replace(/\D/g, '').slice(-10);
            if (!/^\d{10}$/.test(cleanPhone)) return;

            const checkOnce = async () => {
                const fsDlg = document.getElementById('mkUpiVerifyScreen');
                if (this.checkoutStep !== 2 || !this.upiPaymentCompleted || !fsDlg?.open) {
                    this.stopUpiAdminPoll();
                    return;
                }
                try {
                    const res = await fetch(`${SUPABASE_CONFIG.url}/rest/v1/rpc/get_orders_by_phone`, {
                        method: 'POST',
                        headers: {
                            'apikey': SUPABASE_CONFIG.anonKey,
                            'Authorization': `Bearer ${SUPABASE_CONFIG.anonKey}`,
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({ p_phone: cleanPhone })
                    });
                    if (!res.ok) return;
                    const rows = await res.json();
                    if (!Array.isArray(rows)) return;
                    const match = rows.find(r => r && r.order_id === this.pendingOrderId);
                    if (!match) return;

                    if (this.isOrderAdminConfirmed(match)) {
                        this.completeVerifiedOrderFromCloud(match, summary);
                        return;
                    }
                    const alertMeta = this.getOrderAlertMeta(match);
                    if (alertMeta) {
                        this.upiPaymentCompleted = false;
                        this.upiStartedAtMs = 0;
                        this.closeUpiVerifyFullscreen();
                        this.checkoutError = `${alertMeta.heading} — ${alertMeta.subtitle}`;
                        this.pendingOrderId = this.generateOrderId();
                        this._preSubmittedOrderId = '';
                        this.renderCheckout();
                        this.showDynamicPill({
                            tag: 'PAYMENT ALERT',
                            title: alertMeta.heading,
                            subtitle: 'Try paying again or switch to Pay at Store.',
                            tone: 'error',
                            icon: 'fa-solid fa-circle-exclamation',
                            duration: 6000
                        });
                    }
                } catch (_) {}
            };

            setTimeout(checkOnce, 2500);
            this.upiAdminPollInterval = setInterval(checkOnce, 4000);
        }

        openUpiVerifyFullscreen(summary, contextData) {
            const fsDlg = document.getElementById('mkUpiVerifyScreen');
            if (!fsDlg) return;
            this._lastVerifyContext = { summary, ...contextData };
            this.renderUpiVerifyFullscreen();
            if (!fsDlg.open) {
                if (typeof fsDlg.showModal === 'function') fsDlg.showModal();
                else fsDlg.setAttribute('open', 'open');
            }
            this.startUpiTicker(summary);
            this.preSubmitPendingUpiOrder(summary);
            this.startUpiAdminPoll(summary);
        }

        renderUpiVerifyFullscreen() {
            const fsDlg = document.getElementById('mkUpiVerifyScreen');
            const ctx = this._lastVerifyContext;
            if (!fsDlg || !ctx) return;
            const { summary, upiUri, qrSvgHtml, upiId, waNum, waHelpText } = ctx;
            const timerState = this.getUpiTimerState();
            const circumference = 289.0265;
            const dashOffset = circumference * (1 - (timerState.totalRemain / 300));

            fsDlg.innerHTML = `
                <div class="mk-upi-fs-shell">
                    <div class="mk-upi-fs-topbar">
                        <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                            <button type="button" class="mk-upi-fs-back" id="mkUpiFsBackBtn" aria-label="Back to payment options">
                                <i class="fa-solid fa-arrow-left"></i>
                            </button>
                            <div style="text-align:left;min-width:0;">
                                <div style="font-size:0.92rem;font-weight:800;color:#ffffff;">MKart Secure UPI</div>
                                <div style="font-size:0.7rem;color:#94a3b8;">Order #${this.escapeHtml(this.pendingOrderId)}</div>
                            </div>
                        </div>
                        <span class="mk-upi-fs-amount-pill">${this.formatPrice(summary.finalPayable)}</span>
                    </div>

                    <div class="mk-upi-fs-body">
                        <div class="mk-upi-fs-inner">
                            <span class="mk-upi-live-pill ${timerState.isExpired ? 'is-expired' : (timerState.isUnlocked ? 'is-ready' : '')}">
                                <i class="fa-solid ${timerState.isExpired ? 'fa-triangle-exclamation' : (timerState.isUnlocked ? 'fa-circle-check' : 'fa-shield-halved')}"></i>
                                ${timerState.isExpired ? 'Session Expired' : (timerState.isUnlocked ? 'Ready to Confirm' : 'Verifying Payment')}
                            </span>

                            <div class="mk-upi-ring-wrap">
                                <svg viewBox="0 0 112 112" aria-hidden="true">
                                    <circle class="mk-upi-ring-bg" cx="56" cy="56" r="46"></circle>
                                    <circle id="mkUpiRingFg" class="mk-upi-ring-fg ${timerState.isExpired ? 'is-expired' : (timerState.isUnlocked ? 'is-ready' : '')}" cx="56" cy="56" r="46" stroke-dasharray="${circumference.toFixed(2)}" stroke-dashoffset="${dashOffset.toFixed(2)}"></circle>
                                </svg>
                                <div class="mk-upi-clock-center">
                                    <strong id="mkUpiClockVal">${timerState.clockText}</strong>
                                    <span>${timerState.isExpired ? 'Expired' : 'Remaining'}</span>
                                </div>
                            </div>

                            ${timerState.isExpired ? `
                                <h2 class="mk-upi-verify-title">Payment window timed out</h2>
                                <p class="mk-upi-verify-sub">Your 5-minute UPI payment session ended. Tap Retry Pay Now to start a new payment.</p>
                            ` : (timerState.waitRemain > 0 ? `
                                <h2 class="mk-upi-verify-title">Verifying your payment... Please wait</h2>
                                <p class="mk-upi-verify-sub">Complete ${this.formatPrice(summary.finalPayable)} in your UPI app and return here. Do not close or press back.</p>
                            ` : `
                                <h2 class="mk-upi-verify-title" style="color: #86efac;">Completed payment in your UPI app?</h2>
                                <p class="mk-upi-verify-sub">Tap Payment Done below. We will verify your payment within 2 hours and process your order.</p>
                            `)}

                            <div class="mk-upi-fs-steps">
                                <div class="mk-upi-fs-step-row is-done">
                                    <i class="fa-solid fa-circle-check"></i>
                                    <span>1. UPI Payment Session Started (${this.formatPrice(summary.finalPayable)})</span>
                                </div>
                                <div class="mk-upi-fs-step-row ${timerState.waitRemain === 0 ? 'is-done' : 'is-active'}">
                                    <i class="fa-solid ${timerState.waitRemain === 0 ? 'fa-circle-check' : 'fa-hourglass-half'}"></i>
                                    <span id="mkUpiFsStepWait">${timerState.waitRemain === 0 ? '2. Verification Wait Complete' : `2. Verifying payment (${timerState.waitRemain}s remaining)`}</span>
                                </div>
                                <div class="mk-upi-fs-step-row ${timerState.waitRemain === 0 ? 'is-active' : ''}">
                                    <i class="fa-solid fa-bag-shopping"></i>
                                    <span>3. Tap Payment Done &rarr; Processed within 2 hrs</span>
                                </div>
                            </div>

                            ${qrSvgHtml ? `
                                <div class="mk-upi-desktop-qr-card">
                                    <div class="mk-upi-qr-box" style="width:104px;height:104px;" aria-label="Desktop UPI QR Code">
                                        ${qrSvgHtml}
                                    </div>
                                    <div style="flex:1;min-width:140px;">
                                        <div style="font-size:0.78rem;font-weight:800;">Scan on Phone (Desktop)</div>
                                        <div style="font-size:0.71rem;color:#475569;margin-top:2px;">Scan with GPay, PhonePe or Paytm to pay <strong>${this.formatPrice(summary.finalPayable)}</strong></div>
                                        <div class="mk-upi-id-row" style="margin-top:6px;">
                                            <span class="mk-upi-id-chip">${this.escapeHtml(upiId)}</span>
                                            <button type="button" class="mk-upi-copy-btn" id="mkCopyUpiIdBtn">Copy ID</button>
                                        </div>
                                    </div>
                                </div>
                            ` : ''}
                        </div>
                    </div>

                    <div class="mk-upi-fs-footer">
                        <div class="mk-upi-fs-footer-inner">
                            ${timerState.isExpired ? `
                                <a href="${this.escapeHtml(upiUri)}" class="mk-upi-pay-now-main" data-upi-launch="1" style="margin-top:0;">
                                    <i class="fa-solid fa-rotate-right"></i> Retry Pay Now &bull; ${this.formatPrice(summary.finalPayable)}
                                </a>
                            ` : (timerState.waitRemain > 0 ? `
                                <button type="button" class="mk-upi-wait-btn" id="mkUpiWaitLockBtn" disabled>
                                    <i class="fa-solid fa-hourglass-half"></i> Verifying payment... Wait ${timerState.waitRemain}s
                                </button>
                            ` : `
                                <button type="button" class="mk-upi-done-btn" id="mkConfirmOrderBtn" ${this.isSubmitting ? 'disabled' : ''}>
                                    ${this.isSubmitting
                                        ? '<i class="fa-solid fa-spinner fa-spin"></i> Submitting...'
                                        : `<i class="fa-solid fa-check-double"></i> Payment Done &bull; ${this.formatPrice(summary.finalPayable)}`}
                                </button>
                            `)}

                            <div class="mk-upi-recovery-links">
                                <a href="${this.escapeHtml(upiUri)}" class="mk-upi-recovery-link" data-upi-launch="1">Retry UPI App</a>
                                <button type="button" class="mk-upi-recovery-link" id="mkSwitchFallbackPayBtn">Pay at Store</button>
                                <a href="https://wa.me/${waNum}?text=${encodeURIComponent(waHelpText)}" target="_blank" rel="noopener" class="mk-upi-recovery-link">Need Help?</a>
                            </div>
                        </div>
                    </div>
                </div>
            `;

            document.getElementById('mkUpiFsBackBtn')?.addEventListener('click', () => {
                this.upiPaymentCompleted = false;
                this.upiStartedAtMs = 0;
                this.closeUpiVerifyFullscreen();
                this.renderCheckout();
            });

            fsDlg.querySelectorAll('[data-upi-launch]').forEach(link => {
                link.addEventListener('click', (e) => {
                    const isDesktopViewport = window.innerWidth >= 769 && !/Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');
                    if (isDesktopViewport) e.preventDefault();
                    this.upiStartedAtMs = Date.now();
                    this.renderUpiVerifyFullscreen();
                    this.startUpiTicker(summary);
                });
            });

            document.getElementById('mkCopyUpiIdBtn')?.addEventListener('click', async () => {
                try {
                    await navigator.clipboard.writeText(upiId);
                    this.showToast(`Copied UPI ID: ${upiId}`);
                } catch (_) {
                    this.showToast(`UPI ID: ${upiId}`);
                }
            });

            document.getElementById('mkSwitchFallbackPayBtn')?.addEventListener('click', () => {
                if (this._preSubmittedOrderId === this.pendingOrderId) {
                    this.pendingOrderId = this.generateOrderId();
                    this._preSubmittedOrderId = '';
                }
                this.deliveryType = 'STORE_PICKUP';
                this.paymentMethod = 'PAY_AT_STORE';
                this.upiPaymentCompleted = false;
                this.upiStartedAtMs = 0;
                this.closeUpiVerifyFullscreen();
                this.showToast('Switched to Pay at Gajuwaka Store (Pickup)');
                this.renderCheckout();
            });

            document.getElementById('mkConfirmOrderBtn')?.addEventListener('click', () => this.submitOrder(summary));
        }

        getUpiTimerState() {
            const elapsed = this.upiStartedAtMs > 0
                ? Math.max(0, Math.floor((Date.now() - this.upiStartedAtMs) / 1000))
                : 0;
            const totalRemain = Math.max(0, 300 - elapsed);
            const waitRemain = Math.max(0, 50 - elapsed);
            const mins = String(Math.floor(totalRemain / 60)).padStart(2, '0');
            const secs = String(totalRemain % 60).padStart(2, '0');
            return {
                elapsed,
                totalRemain,
                waitRemain,
                clockText: `${mins}:${secs}`,
                isUnlocked: waitRemain === 0 && totalRemain > 0,
                isExpired: totalRemain === 0
            };
        }

        startUpiTicker(summary) {
            this.stopUpiTicker();
            if (!this.upiPaymentCompleted || !this.upiStartedAtMs) return;
            const circumference = 289.0265;
            let lastUnlocked = this.getUpiTimerState().isUnlocked;
            let lastExpired = this.getUpiTimerState().isExpired;

            const updateDomTick = () => {
                const fsDlg = document.getElementById('mkUpiVerifyScreen');
                if (this.checkoutStep !== 2 || !this.upiPaymentCompleted || !fsDlg?.open) {
                    this.stopUpiTicker();
                    return;
                }
                const st = this.getUpiTimerState();
                if (st.isUnlocked !== lastUnlocked || st.isExpired !== lastExpired) {
                    this.renderUpiVerifyFullscreen();
                    lastUnlocked = st.isUnlocked;
                    lastExpired = st.isExpired;
                    return;
                }
                const clockEl = document.getElementById('mkUpiClockVal');
                if (clockEl) clockEl.textContent = st.clockText;
                const fgEl = document.getElementById('mkUpiRingFg');
                if (fgEl) {
                    const fraction = st.totalRemain / 300;
                    fgEl.style.strokeDashoffset = String(circumference * (1 - fraction));
                }
                const waitStep = document.getElementById('mkUpiFsStepWait');
                if (waitStep && st.waitRemain > 0) {
                    waitStep.textContent = `2. Verifying payment (${st.waitRemain}s remaining)`;
                }
                const waitBtn = document.getElementById('mkUpiWaitLockBtn');
                if (waitBtn && st.waitRemain > 0) {
                    waitBtn.innerHTML = `<i class="fa-solid fa-hourglass-half"></i> Verifying payment... Wait ${st.waitRemain}s`;
                }
                if (st.isExpired) {
                    this.stopUpiTicker();
                }
            };

            this.upiTimerInterval = setInterval(updateDomTick, 1000);
        }

        isMobileCheckout() {
            try { return window.matchMedia('(max-width: 768px)').matches; }
            catch (_) { return window.innerWidth <= 768; }
        }

        mobilePayButtonText(summary) {
            if (this.isSubmitting) return this.paymentMethod === 'PAYU' ? 'Opening PayU…' : 'Placing Order…';
            const amount = this.formatPrice(summary?.finalPayable || 0);
            return this.paymentMethod === 'PAY_AT_STORE' ? `Reserve Order (${amount})` : `Pay ${amount}`;
        }

        validateCheckoutAddress() {
            const fd = this.formData || {};
            if (!String(fd.fullName || '').trim()) return 'Please enter your Full Name.';
            if (!/^\d{10}$/.test(String(fd.phone || '').trim())) return 'Please enter a valid 10-digit mobile number.';
            if (this.deliveryType !== 'STORE_PICKUP') {
                if (!String(fd.addressLine || '').trim() || !String(fd.area || '').trim() || !String(fd.city || '').trim()) {
                    return 'Please fill House/Street, Area, and City.';
                }
                if (!/^\d{6}$/.test(String(fd.pincode || '').trim())) return 'Please enter a valid 6-digit Pincode.';
            }
            return '';
        }

        saveMobileCheckoutAddress() {
            if (this.deliveryType === 'STORE_PICKUP' || !this.formData.saveAddress) return;
            const addr = {
                label: this._mcoAddrLabel || 'Home',
                fullName: String(this.formData.fullName || '').trim(),
                phone: String(this.formData.phone || '').trim(),
                email: String(this.formData.email || '').trim(),
                addressLine: String(this.formData.addressLine || '').trim(),
                landmark: String(this.formData.landmark || '').trim(),
                area: String(this.formData.area || '').trim(),
                city: String(this.formData.city || '').trim(),
                pincode: String(this.formData.pincode || '').trim()
            };
            this.addresses = [addr, ...this.addresses.filter(a => a.addressLine !== addr.addressLine)].slice(0, 4);
            this.saveJson(STORAGE_KEYS.addresses, this.addresses);
        }

        syncMobileCheckoutToCart() {
            if (!this.checkoutWasFromCart) return;
            this.cart = this.checkoutItems.map(i => ({ ...i }));
            this.saveJson(STORAGE_KEYS.cart, this.cart);
            if (typeof this.updateBagBadges === 'function') this.updateBagBadges();
        }

        renderMobileCheckout(body, summary, activeCheckoutCoupon, prevScroll) {
            if (this.paymentMethod === 'CASH_ON_DELIVERY' || (this.paymentMethod === 'PAY_AT_STORE' && this.deliveryType === 'HOME_DELIVERY')) {
                this.paymentMethod = this.deliveryType === 'STORE_PICKUP' ? 'PAY_AT_STORE' : 'PAYU';
            } else if (this.paymentMethod === 'UPI_DIRECT') {
                this.paymentMethod = 'PAYU';
            }

            const esc = s => this.escapeHtml(String(s ?? ''));
            const isPickup = this.deliveryType === 'STORE_PICKUP';
            const fd = this.formData || {};
            const activeCoupons = (this.storeConfig.coupons || []).filter(c => c && c.active !== false);
            const addrLabel = this._mcoAddrLabel
                || (this.addresses.find(a => a.addressLine && a.addressLine === fd.addressLine) || {}).label
                || 'Home';
            const hasAddress = isPickup
                ? (String(fd.fullName || '').trim() && String(fd.phone || '').trim())
                : (String(fd.fullName || '').trim() && String(fd.phone || '').trim() && String(fd.addressLine || '').trim() && String(fd.area || '').trim() && String(fd.city || '').trim() && /^\d{6}$/.test(String(fd.pincode || '').trim()));
            const addrTitle = isPickup
                ? 'Store Pickup (15 Mins)'
                : (hasAddress ? `Deliver to ${esc(fd.fullName)} · ${esc(addrLabel)}` : 'Select delivery address');
            const addrSub = isPickup
                ? esc(this.storeConfig.store_address)
                : (hasAddress
                    ? esc([fd.addressLine, fd.area, fd.city, fd.pincode].filter(Boolean).join(', '))
                    : 'Tap to add your delivery address');

            const catalog = this.getRecCatalog();
            const checkoutIds = new Set(this.checkoutItems.map(i => i.productId));
            const cartCats = new Set(this.checkoutItems.map(i => (catalog.find(p => p.id === i.productId) || {}).category).filter(Boolean));
            const recs = catalog
                .filter(p => p && p.id && !checkoutIds.has(p.id) && p.stock_status !== 'out_of_stock')
                .sort((a, b) => {
                    const ca = cartCats.has(a.category) ? 0 : 1;
                    const cb = cartCats.has(b.category) ? 0 : 1;
                    if (ca !== cb) return ca - cb;
                    return Number(b.discount_percent || 0) - Number(a.discount_percent || 0);
                })
                .slice(0, 6);

            const paymentOptions = [
                { id: 'PAYU', title: 'Pay Online via PayU', sub: 'UPI, Cards, NetBanking & Wallets', disabled: false },
                { id: 'PAY_AT_STORE', title: 'Pay at Gajuwaka Store', sub: isPickup ? 'Reserve now & pay during pickup' : 'Switch to Store Pickup to pay at counter', disabled: !isPickup, badge: isPickup ? '' : 'Pickup Only' }
            ];
            const payMethodLabel = this.paymentMethod === 'PAY_AT_STORE' ? 'Pay at Store' : 'PayU Online';
            const payMethodSub = this.paymentMethod === 'PAY_AT_STORE' ? 'Pay during store pickup' : 'UPI, Cards, NetBanking';
            const couponOpen = Boolean(summary.couponCode || this._mcoCouponOpen);
            const pinCheck = this.checkPincodeText(fd.pincode, fd);
            const sheet = this._mcoSheet || null;
            const addrMode = this._mcoAddrMode === 'form' ? 'form' : 'list';

            body.innerHTML = `
                <div class="mk-mco">
                    <div class="mk-mco-scroll" id="mkMcoScroll">
                        <button type="button" class="mk-mco-addr" id="mkMcoAddrBtn">
                            <span class="mk-mco-addr-ico"><i class="fa-solid fa-location-dot"></i></span>
                            <span class="mk-mco-addr-txt">
                                <strong>${addrTitle}</strong>
                                <small>${addrSub}</small>
                            </span>
                            <i class="fa-solid fa-chevron-down mk-mco-addr-chev"></i>
                        </button>

                        <section class="mk-mco-card">
                            <div class="mk-mco-card-head">
                                <span>Cart Items (${this.checkoutItems.length})</span>
                                <small>${this.checkoutItems.reduce((n, i) => n + i.quantity, 0)} pcs</small>
                            </div>
                            ${this.checkoutItems.map((item, idx) => `
                                <div class="mk-mco-item">
                                    <img src="${esc(item.image)}" alt="${esc(item.title)}">
                                    <div class="mk-mco-item-info">
                                        <div class="mk-mco-item-title">${esc(item.title)}</div>
                                        <div class="mk-mco-item-price">
                                            <strong>${this.formatPrice(item.sellingPrice)}</strong>
                                            ${item.mrp > item.sellingPrice ? `<s>${this.formatPrice(item.mrp)}</s>` : ''}
                                        </div>
                                    </div>
                                    <div class="mk-mco-qty">
                                        <button type="button" data-mco-dec="${idx}" aria-label="Decrease quantity">−</button>
                                        <span>${item.quantity}</span>
                                        <button type="button" data-mco-inc="${idx}" aria-label="Increase quantity">+</button>
                                    </div>
                                </div>
                            `).join('')}
                        </section>

                        ${recs.length ? `
                        <section class="mk-mco-recs">
                            <div class="mk-mco-recs-head">You may also like</div>
                            <div class="mk-mco-recs-rail">
                                ${recs.map(p => `
                                    <div class="mk-mco-rec">
                                        <img src="${esc(this.resolveProductImage(p))}" alt="${esc(p.title)}">
                                        <div class="mk-mco-rec-title">${esc(p.title)}</div>
                                        <div class="mk-mco-rec-price">
                                            <strong>${this.formatPrice(p.selling_price)}</strong>
                                            ${Number(p.mrp || 0) > Number(p.selling_price || 0) ? `<s>${this.formatPrice(p.mrp)}</s>` : ''}
                                        </div>
                                        <button type="button" class="mk-mco-rec-add" data-mco-add="${esc(p.id)}">Add</button>
                                    </div>
                                `).join('')}
                            </div>
                        </section>
                        ` : ''}

                        <section class="mk-mco-card mk-mco-coupons">
                            <div class="mk-mco-savings-label">SAVINGS CORNER</div>
                            <details class="mk-offers-acc mk-mco-coupon-acc" id="mkMcoCouponAcc" ${couponOpen ? 'open' : ''}>
                                <summary class="mk-offers-head">
                                    <span class="mk-offers-ico"><i class="fa-solid fa-ticket"></i></span>
                                    <span class="mk-offers-titles">
                                        <strong>${summary.couponCode ? `Coupon applied: ${esc(summary.couponCode)}` : 'Apply Coupon'}</strong>
                                        <small>${summary.couponCode
                                            ? (summary.couponMessage ? esc(summary.couponMessage) : 'Tap to view or change')
                                            : (activeCoupons.length ? `${activeCoupons.length} offer${activeCoupons.length > 1 ? 's' : ''} available — tap to view` : 'No offers right now')}</small>
                                    </span>
                                    <i class="fa-solid fa-chevron-down mk-offers-chevron"></i>
                                </summary>
                                <div class="mk-offers-body">
                                    ${activeCoupons.length ? `
                                        <div class="mk-coupon-chips" style="margin-bottom: 6px;">
                                            ${activeCoupons.map(c => {
                                                const ruleHint = this.formatCouponRuleHint(c);
                                                return `
                                                <button type="button" class="mk-coupon-chip ${summary.couponCode === c.code ? 'is-active' : ''}" data-checkout-coupon-chip="${esc(c.code)}">
                                                    <span>${esc(c.code)} &bull; ${esc(c.title)}</span>
                                                    ${ruleHint ? `<small style="display:block;font-size:0.62rem;font-weight:700;opacity:0.85;">${esc(ruleHint)}</small>` : ''}
                                                </button>
                                                `;
                                            }).join('')}
                                        </div>
                                    ` : ''}
                                    <div class="mk-coupon-input-row">
                                        <input type="text" id="mkCheckoutCouponInput" value="${esc(activeCheckoutCoupon)}" placeholder="Apply coupon code">
                                        <button type="button" class="mk-coupon-apply-btn" id="mkApplyCheckoutCouponBtn">Apply</button>
                                    </div>
                                    ${activeCheckoutCoupon && summary.couponMessage ? `
                                        <div class="mk-coupon-msg ${summary.couponValid ? 'is-ok' : 'is-err'}">${esc(summary.couponMessage)}</div>
                                    ` : ''}
                                </div>
                            </details>
                        </section>

                        <section class="mk-mco-card mk-mco-bill">
                            <div class="mk-mco-card-head"><span>Bill Details</span></div>
                            <div class="mk-summary-rows">
                                <div class="mk-summary-row"><span>Total MRP</span><span>${this.formatPrice(summary.totalMrp)}</span></div>
                                <div class="mk-summary-row is-green"><span>Product Discount</span><span>-${this.formatPrice(summary.totalDiscount)}</span></div>
                                ${summary.couponDiscount > 0 ? `<div class="mk-summary-row is-green"><span>Coupon (${esc(summary.couponCode)})</span><span>-${this.formatPrice(summary.couponDiscount)}</span></div>` : ''}
                                ${isPickup ? `
                                    <div class="mk-summary-row is-green"><span>Delivery Charges (Store Pickup)</span><span>FREE</span></div>
                                ` : `
                                    <div class="mk-summary-row"><span>Delivery Charges</span><span>+${this.formatPrice(summary.deliveryFee)}</span></div>
                                `}
                                <div class="mk-summary-row is-total">
                                    <span>Total Payable</span>
                                    <span id="mkMcoTotalPayable">${this.formatPrice(summary.finalPayable)}</span>
                                </div>
                            </div>
                        </section>

                        ${this.checkoutError ? `<div class="mk-form-error mk-mco-error">${esc(this.checkoutError)}</div>` : ''}
                    </div>

                    <div class="mk-mco-footer">
                        <button type="button" class="mk-mco-paymethod" id="mkMcoPayMethodBtn">
                            <span class="mk-mco-paymethod-top">PAY USING <i class="fa-solid fa-caret-up"></i></span>
                            <strong>${payMethodLabel}</strong>
                            <small>${payMethodSub}</small>
                        </button>
                        <button type="button" class="mk-mco-paybtn" id="mkMcoPayBtn" ${this.isSubmitting ? 'disabled' : ''}>
                            ${this.isSubmitting ? '<i class="fa-solid fa-spinner fa-spin"></i> ' : ''}${this.mobilePayButtonText(summary)}
                        </button>
                    </div>

                    ${sheet ? `<div class="mk-mco-sheet-backdrop" data-mco-close-sheet></div>` : ''}

                    ${sheet === 'addr' ? `
                    <div class="mk-mco-sheet is-open" role="dialog" aria-modal="true" aria-label="Select delivery address">
                        <div class="mk-mco-sheet-grab"></div>
                        <div class="mk-mco-sheet-head">
                            <strong>${addrMode === 'form' ? 'Add New Address' : 'Select Delivery Address'}</strong>
                            <button type="button" class="mk-mco-sheet-close" data-mco-close-sheet aria-label="Close"><i class="fa-solid fa-xmark"></i></button>
                        </div>
                        <div class="mk-mco-sheet-body">
                            <div class="mk-mco-dtype-tabs">
                                <button type="button" data-mco-dtype="HOME_DELIVERY" class="${!isPickup ? 'is-active' : ''}"><i class="fa-solid fa-house"></i> Home Delivery</button>
                                <button type="button" data-mco-dtype="STORE_PICKUP" class="${isPickup ? 'is-active' : ''}"><i class="fa-solid fa-store"></i> Store Pickup (15 Mins)</button>
                            </div>
                            ${addrMode === 'form' ? `
                                <div class="mk-mco-addr-form">
                                    <div class="mk-field">
                                        <label for="mkFullName">Full Name *</label>
                                        <input id="mkFullName" type="text" value="${esc(fd.fullName)}" placeholder="Enter your full name">
                                    </div>
                                    <div class="mk-field">
                                        <label for="mkPhone">10-Digit Mobile / WhatsApp Number *</label>
                                        <input id="mkPhone" type="tel" maxlength="10" value="${esc(fd.phone)}" placeholder="e.g. 9876543210">
                                    </div>
                                    <div class="mk-field">
                                        <label for="mkEmail">Email (Optional, for PayU receipt)</label>
                                        <input id="mkEmail" type="email" value="${esc(fd.email || '')}" placeholder="name@example.com">
                                    </div>
                                    ${isPickup ? `
                                        <div class="mk-store-pickup-box">
                                            <i class="fa-solid fa-store"></i>
                                            <div><strong>Pickup Location:</strong> ${esc(this.storeConfig.store_address)}</div>
                                        </div>
                                    ` : `
                                        <div class="mk-field">
                                            <label for="mkAddrLine">House No. / Flat / Street *</label>
                                            <input id="mkAddrLine" type="text" value="${esc(fd.addressLine)}" placeholder="Door No, Building, Street">
                                        </div>
                                        <div class="mk-field">
                                            <label for="mkLandmark">Landmark (Optional)</label>
                                            <input id="mkLandmark" type="text" value="${esc(fd.landmark)}" placeholder="Near school, temple, etc.">
                                        </div>
                                        <div class="mk-form-row-2">
                                            <div class="mk-field">
                                                <label for="mkArea">Area / Colony *</label>
                                                <input id="mkArea" type="text" value="${esc(fd.area)}" placeholder="Enter area or locality">
                                            </div>
                                            <div class="mk-field">
                                                <label for="mkCity">City *</label>
                                                <input id="mkCity" type="text" value="${esc(fd.city)}" placeholder="Enter city or town">
                                            </div>
                                        </div>
                                        <div class="mk-field">
                                            <label for="mkPincode">6-Digit Pincode *</label>
                                            <input id="mkPincode" type="tel" maxlength="6" value="${esc(fd.pincode)}" placeholder="Enter 6-digit PIN">
                                        </div>
                                        <div id="mkPincodeNotice" class="mk-pincode-note ${pinCheck.valid ? '' : 'is-warn'}">${esc(pinCheck.text)}</div>
                                        <label class="mk-check-row">
                                            <input type="checkbox" id="mkSaveAddrChk" ${fd.saveAddress ? 'checked' : ''}>
                                            <span>Save this address for future orders</span>
                                        </label>
                                    `}
                                    ${this.checkoutError ? `<div class="mk-form-error">${esc(this.checkoutError)}</div>` : ''}
                                    <button type="button" class="mk-mco-sheet-primary" id="mkMcoSaveAddrBtn">
                                        ${isPickup ? 'Save &amp; Continue' : 'Save &amp; Deliver Here'}
                                    </button>
                                    ${this.addresses.length && !isPickup ? `<button type="button" class="mk-mco-link-btn" id="mkMcoBackToListBtn">Back to saved addresses</button>` : ''}
                                </div>
                            ` : `
                                ${isPickup ? `
                                    <div class="mk-mco-pickup-box">
                                        <i class="fa-solid fa-store"></i>
                                        <div>
                                            <strong>Old Gajuwaka Store</strong>
                                            <span>${esc(this.storeConfig.store_address)}</span>
                                        </div>
                                    </div>
                                ` : `
                                    <div class="mk-mco-saved-list">
                                        ${this.addresses.length ? this.addresses.map((a, idx) => `
                                            <button type="button" class="mk-mco-saved-addr" data-mco-pick-addr="${idx}">
                                                <span class="mk-mco-radio"></span>
                                                <span class="mk-mco-saved-txt">
                                                    <strong>${esc(a.label || 'Home')}</strong>
                                                    <span>${esc([a.fullName, a.addressLine, a.area, a.city, a.pincode].filter(Boolean).join(', '))}</span>
                                                </span>
                                            </button>
                                        `).join('') : `<div class="mk-mco-empty-addr">No saved addresses yet. Add one to continue.</div>`}
                                    </div>
                                `}
                                <button type="button" class="mk-mco-add-addr-btn" id="mkMcoAddAddrBtn"><i class="fa-solid fa-plus"></i> Add New Address</button>
                            `}
                        </div>
                    </div>
                    ` : ''}

                    ${sheet === 'pay' ? `
                    <div class="mk-mco-sheet is-open" role="dialog" aria-modal="true" aria-label="Select payment method">
                        <div class="mk-mco-sheet-grab"></div>
                        <div class="mk-mco-sheet-head">
                            <strong>Pay Using</strong>
                            <button type="button" class="mk-mco-sheet-close" data-mco-close-sheet aria-label="Close"><i class="fa-solid fa-xmark"></i></button>
                        </div>
                        <div class="mk-mco-sheet-body">
                            <div class="mk-mco-pay-list">
                                ${paymentOptions.map(opt => `
                                    <button type="button" class="mk-mco-pay-opt ${this.paymentMethod === opt.id ? 'is-selected' : ''} ${opt.disabled ? 'is-disabled' : ''}" data-mco-pay-method="${opt.id}" ${opt.disabled ? 'disabled' : ''}>
                                        <span class="mk-mco-radio"></span>
                                        <span class="mk-mco-saved-txt">
                                            <strong>${opt.title} ${opt.badge ? `<em>${opt.badge}</em>` : ''}</strong>
                                            <span>${opt.sub}</span>
                                        </span>
                                    </button>
                                `).join('')}
                            </div>
                        </div>
                    </div>
                    ` : ''}
                </div>
            `;

            const rerender = () => this.renderCheckout();
            const scrollEl = document.getElementById('mkMcoScroll');
            if (scrollEl) scrollEl.scrollTop = prevScroll || 0;

            document.getElementById('mkMcoAddrBtn')?.addEventListener('click', () => {
                this.syncFormDraft();
                this._mcoSheet = 'addr';
                this._mcoAddrMode = 'list';
                this.checkoutError = '';
                rerender();
            });

            body.querySelectorAll('[data-mco-close-sheet]').forEach(el => {
                el.addEventListener('click', () => {
                    this.syncFormDraft();
                    this._mcoSheet = null;
                    this.checkoutError = '';
                    rerender();
                });
            });

            body.querySelectorAll('[data-mco-dtype]').forEach(btn => {
                btn.addEventListener('click', () => {
                    this.syncFormDraft();
                    this.deliveryType = btn.getAttribute('data-mco-dtype');
                    this.paymentMethod = this.deliveryType === 'STORE_PICKUP' ? 'PAY_AT_STORE' : 'PAYU';
                    this.checkoutError = '';
                    rerender();
                });
            });

            body.querySelectorAll('[data-mco-pick-addr]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const addr = this.addresses[Number(btn.getAttribute('data-mco-pick-addr'))];
                    if (!addr) return;
                    this.formData = { ...this.formData, ...addr, saveAddress: true };
                    this._mcoAddrLabel = addr.label || 'Home';
                    this._mcoSheet = null;
                    this.checkoutError = '';
                    rerender();
                });
            });

            document.getElementById('mkMcoAddAddrBtn')?.addEventListener('click', () => {
                this._mcoAddrMode = 'form';
                this.checkoutError = '';
                rerender();
            });

            document.getElementById('mkMcoBackToListBtn')?.addEventListener('click', () => {
                this.syncFormDraft();
                this._mcoAddrMode = 'list';
                this.checkoutError = '';
                rerender();
            });

            const onAddrFieldEdit = () => {
                this.syncFormDraft();
                const pin = (this.formData.pincode || '').replace(/\D/g, '').slice(0, 6);
                if (/^\d{6}$/.test(pin)) this.lookupIndiaPostArea(pin);
                this.updateStep1DeliveryNotice();
            };
            document.getElementById('mkPincode')?.addEventListener('input', (e) => {
                e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6);
                onAddrFieldEdit();
            });
            ['mkArea', 'mkCity', 'mkAddrLine', 'mkLandmark'].forEach(id => {
                document.getElementById(id)?.addEventListener('input', onAddrFieldEdit);
            });
            document.getElementById('mkPhone')?.addEventListener('input', (e) => {
                e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10);
                onAddrFieldEdit();
            });
            ['mkFullName', 'mkEmail'].forEach(id => {
                document.getElementById(id)?.addEventListener('input', onAddrFieldEdit);
            });
            document.getElementById('mkSaveAddrChk')?.addEventListener('change', () => {
                this.syncFormDraft();
            });

            document.getElementById('mkMcoSaveAddrBtn')?.addEventListener('click', () => {
                this.syncFormDraft();
                const err = this.validateCheckoutAddress();
                if (err) {
                    this.checkoutError = err;
                    rerender();
                    return;
                }
                this.saveMobileCheckoutAddress();
                this.checkoutError = '';
                this._mcoSheet = null;
                this._mcoAddrMode = 'list';
                rerender();
            });

            body.querySelectorAll('[data-mco-dec]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const idx = Number(btn.getAttribute('data-mco-dec'));
                    const item = this.checkoutItems[idx];
                    if (!item || item.quantity <= 1) return;
                    item.quantity -= 1;
                    this.syncMobileCheckoutToCart();
                    rerender();
                });
            });

            body.querySelectorAll('[data-mco-inc]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const idx = Number(btn.getAttribute('data-mco-inc'));
                    const item = this.checkoutItems[idx];
                    if (!item) return;
                    item.quantity += 1;
                    this.syncMobileCheckoutToCart();
                    rerender();
                });
            });

            body.querySelectorAll('[data-mco-add]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const pid = btn.getAttribute('data-mco-add');
                    const product = catalog.find(p => p.id === pid);
                    if (!product) return;
                    const existing = this.checkoutItems.find(i => i.productId === pid);
                    if (existing) existing.quantity += 1;
                    else this.checkoutItems.push(this.normalizeCartItem(product, 1));
                    this.syncMobileCheckoutToCart();
                    rerender();
                });
            });

            const acc = document.getElementById('mkMcoCouponAcc');
            acc?.addEventListener('toggle', () => { this._mcoCouponOpen = acc.open; });

            body.querySelectorAll('[data-checkout-coupon-chip]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const code = btn.getAttribute('data-checkout-coupon-chip') || '';
                    this.checkoutCouponCode = (this.checkoutCouponCode === code) ? '' : code;
                    if (this.checkoutWasFromCart) {
                        this.appliedCoupon = this.checkoutCouponCode;
                        try { localStorage.setItem(STORAGE_KEYS.coupon, this.appliedCoupon); } catch (_) {}
                    }
                    this._mcoCouponOpen = true;
                    this.checkoutError = '';
                    rerender();
                });
            });

            document.getElementById('mkApplyCheckoutCouponBtn')?.addEventListener('click', () => {
                this.checkoutCouponCode = (document.getElementById('mkCheckoutCouponInput')?.value || '').trim().toUpperCase();
                if (this.checkoutWasFromCart) {
                    this.appliedCoupon = this.checkoutCouponCode;
                    try { localStorage.setItem(STORAGE_KEYS.coupon, this.appliedCoupon); } catch (_) {}
                }
                this._mcoCouponOpen = true;
                this.checkoutError = '';
                rerender();
            });

            document.getElementById('mkMcoPayMethodBtn')?.addEventListener('click', () => {
                this.syncFormDraft();
                this._mcoSheet = 'pay';
                this.checkoutError = '';
                rerender();
            });

            body.querySelectorAll('[data-mco-pay-method]').forEach(btn => {
                btn.addEventListener('click', () => {
                    if (btn.disabled) return;
                    this.paymentMethod = btn.getAttribute('data-mco-pay-method');
                    this._mcoSheet = null;
                    this.checkoutError = '';
                    rerender();
                });
            });

            document.getElementById('mkMcoPayBtn')?.addEventListener('click', () => {
                if (this.isSubmitting) return;
                this.syncFormDraft();
                const err = this.validateCheckoutAddress();
                if (err) {
                    this.checkoutError = err;
                    this._mcoSheet = 'addr';
                    this._mcoAddrMode = 'form';
                    rerender();
                    return;
                }
                this.saveMobileCheckoutAddress();
                this.checkoutError = '';
                if (this.paymentMethod === 'PAYU') {
                    this.startPayuCheckout(summary);
                } else {
                    this.submitOrder(summary);
                }
            });
        }

        renderCheckout() {
            const titleEl = document.getElementById('mkCheckoutTitle');
            const backBtn = document.getElementById('mkCheckoutBackBtn');
            const body = document.getElementById('mkCheckoutBody');
            if (!body) return;

            const isMobile = this.isMobileCheckout();
            const prevScroll = body.scrollTop;
            const dlgEl = document.getElementById('mkCheckoutDialog');
            if (dlgEl) dlgEl.classList.toggle('mk-mobile-checkout', isMobile && this.checkoutStep !== 3);

            if (titleEl) {
                titleEl.textContent = this.checkoutStep === 1
                    ? (isMobile ? 'Checkout' : 'Delivery & Pickup')
                    : (this.checkoutStep === 2 ? (isMobile ? 'Checkout' : 'Payment Options') : 'Order Confirmed');
            }
            if (backBtn) {
                backBtn.style.display = (this.checkoutStep === 2 && !isMobile) ? 'inline-flex' : 'none';
            }

            const activeCheckoutCoupon = (this.checkoutCouponCode !== undefined)
                ? this.checkoutCouponCode
                : (this.checkoutWasFromCart ? this.appliedCoupon : '');
            const summary = this.calculateSummary(this.checkoutItems, activeCheckoutCoupon, {
                deliveryType: this.deliveryType,
                paymentMethod: this.checkoutStep === 1 ? null : this.paymentMethod,
                pincode: this.formData.pincode,
                addressMeta: this.formData
            });

            if (isMobile && this.checkoutStep !== 3) {
                this.renderMobileCheckout(body, summary, activeCheckoutCoupon, prevScroll);
                return;
            }
            const stepperHtml = `
                <div class="mk-stepper">
                    <div class="mk-step-item ${this.checkoutStep > 1 ? 'is-done' : 'is-active'}">
                        <span class="mk-step-num">${this.checkoutStep > 1 ? '✓' : '1'}</span>
                        <span>Address</span>
                    </div>
                    <div class="mk-step-item ${this.checkoutStep === 2 ? 'is-active' : (this.checkoutStep > 2 ? 'is-done' : '')}">
                        <span class="mk-step-num">${this.checkoutStep > 2 ? '✓' : '2'}</span>
                        <span>Payment</span>
                    </div>
                    <div class="mk-step-item ${this.checkoutStep === 3 ? 'is-done is-active' : ''}">
                        <span class="mk-step-num">${this.checkoutStep === 3 ? '✓' : '3'}</span>
                        <span>Confirmed</span>
                    </div>
                </div>
            `;

            if (this.checkoutStep === 1) {
                const pinCheck = this.checkPincodeText(this.formData.pincode, this.formData);

                body.innerHTML = `
                    ${stepperHtml}

                    <div class="mk-panel-card">
                        <div class="mk-panel-heading"><i class="fa-solid fa-truck"></i> Select Fulfillment Method</div>
                        <label class="mk-option-card ${this.deliveryType === 'HOME_DELIVERY' ? 'is-selected' : ''}">
                            <input type="radio" name="mkDeliveryType" value="HOME_DELIVERY" ${this.deliveryType === 'HOME_DELIVERY' ? 'checked' : ''}>
                            <div>
                                <span class="mk-option-title">Home Delivery</span>
                                <span class="mk-option-sub">Delivered to your doorstep</span>
                            </div>
                        </label>
                        <label class="mk-option-card ${this.deliveryType === 'STORE_PICKUP' ? 'is-selected' : ''}">
                            <input type="radio" name="mkDeliveryType" value="STORE_PICKUP" ${this.deliveryType === 'STORE_PICKUP' ? 'checked' : ''}>
                            <div>
                                <span class="mk-option-title">Store Pickup (15 Mins)</span>
                                <span class="mk-option-sub">Old Gajuwaka Store &bull; Always FREE</span>
                            </div>
                        </label>
                    </div>

                    ${this.addresses.length && this.deliveryType === 'HOME_DELIVERY' ? `
                        <div>
                            <div style="font-size: 0.78rem; font-weight: 800; color: #0f172a; margin-bottom: 6px;">Saved Addresses</div>
                            <div class="mk-saved-addr-row">
                                ${this.addresses.map((a, idx) => `
                                    <button type="button" class="mk-saved-addr-chip" data-pick-addr="${idx}">
                                        <strong>${this.escapeHtml(a.fullName)} &bull; ${this.escapeHtml(a.label || 'Home')}</strong>
                                        <span>${this.escapeHtml(a.addressLine)}, ${this.escapeHtml(a.area)}, ${this.escapeHtml(a.pincode)}</span>
                                    </button>
                                `).join('')}
                            </div>
                        </div>
                    ` : ''}

                    <div class="mk-panel-card">
                        <div class="mk-panel-heading">
                            <i class="fa-solid fa-location-dot"></i>
                            ${this.deliveryType === 'STORE_PICKUP' ? 'Pickup Contact Details' : 'Full Delivery Address'}
                        </div>
                        <div class="mk-form-grid">
                            <div class="mk-field">
                                <label for="mkFullName">Full Name *</label>
                                <input id="mkFullName" type="text" value="${this.escapeHtml(this.formData.fullName)}" placeholder="Enter your full name">
                            </div>
                            <div class="mk-field">
                                <label for="mkPhone">10-Digit Mobile / WhatsApp Number *</label>
                                <input id="mkPhone" type="tel" maxlength="10" value="${this.escapeHtml(this.formData.phone)}" placeholder="e.g. 9876543210">
                            </div>
                            <div class="mk-field">
                                <label for="mkEmail">Email Address (Optional, for PayU receipt)</label>
                                <input id="mkEmail" type="email" value="${this.escapeHtml(this.formData.email || '')}" placeholder="name@example.com">
                            </div>

                            ${this.deliveryType === 'STORE_PICKUP' ? `
                                <div class="mk-store-pickup-box">
                                    <i class="fa-solid fa-store"></i>
                                    <div><strong>Pickup Location:</strong> ${this.escapeHtml(this.storeConfig.store_address)}</div>
                                </div>
                            ` : `
                                <div class="mk-field">
                                    <label for="mkAddrLine">House No. / Flat / Street *</label>
                                    <input id="mkAddrLine" type="text" value="${this.escapeHtml(this.formData.addressLine)}" placeholder="Door No, Building, Street">
                                </div>
                                <div class="mk-field">
                                    <label for="mkLandmark">Landmark (Optional)</label>
                                    <input id="mkLandmark" type="text" value="${this.escapeHtml(this.formData.landmark)}" placeholder="Near school, temple, etc.">
                                </div>
                                <div class="mk-form-row-2">
                                    <div class="mk-field">
                                        <label for="mkArea">Area / Colony *</label>
                                        <input id="mkArea" type="text" value="${this.escapeHtml(this.formData.area)}" placeholder="Enter area, colony or locality">
                                    </div>
                                    <div class="mk-field">
                                        <label for="mkCity">City *</label>
                                        <input id="mkCity" type="text" value="${this.escapeHtml(this.formData.city)}" placeholder="Enter city or town">
                                    </div>
                                </div>
                                <div class="mk-field">
                                    <label for="mkPincode">6-Digit Pincode *</label>
                                    <input id="mkPincode" type="tel" maxlength="6" value="${this.escapeHtml(this.formData.pincode)}" placeholder="Enter 6-digit PIN">
                                </div>
                                <div id="mkPincodeNotice" class="mk-pincode-note ${pinCheck.valid ? '' : 'is-warn'}">${this.escapeHtml(pinCheck.text)}</div>
                                <label class="mk-check-row">
                                    <input type="checkbox" id="mkSaveAddrChk" ${this.formData.saveAddress ? 'checked' : ''}>
                                    <span>Save this address for future orders</span>
                                </label>
                            `}

                            ${this.checkoutError ? `<div class="mk-form-error">${this.escapeHtml(this.checkoutError)}</div>` : ''}

                            <button type="button" class="mk-btn-primary" id="mkContinuePaymentBtn" style="width: 100%;">
                                Continue to Payment (${this.formatPrice(summary.finalPayable)}) <i class="fa-solid fa-arrow-right"></i>
                            </button>
                        </div>
                    </div>
                `;

                body.querySelectorAll('input[name="mkDeliveryType"]').forEach(radio => {
                    radio.addEventListener('change', (e) => {
                        this.syncFormDraft();
                        this.deliveryType = e.target.value;
                        this.paymentMethod = this.deliveryType === 'STORE_PICKUP' ? 'PAY_AT_STORE' : 'PAYU';
                        this.checkoutError = '';
                        this.renderCheckout();
                    });
                });

                body.querySelectorAll('[data-pick-addr]').forEach(btn => {
                    btn.addEventListener('click', () => {
                        const addr = this.addresses[Number(btn.dataset.pickAddr)];
                        if (!addr) return;
                        this.formData = { ...this.formData, ...addr, saveAddress: true };
                        this.renderCheckout();
                    });
                });

                const onAddrFieldEdit = () => {
                    this.syncFormDraft();
                    const pin = (this.formData.pincode || '').replace(/\D/g, '').slice(0, 6);
                    if (/^\d{6}$/.test(pin)) this.lookupIndiaPostArea(pin);
                    this.updateStep1DeliveryNotice();
                };

                document.getElementById('mkPincode')?.addEventListener('input', (e) => {
                    e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6);
                    onAddrFieldEdit();
                });
                ['mkArea', 'mkCity', 'mkAddrLine', 'mkLandmark'].forEach(id => {
                    document.getElementById(id)?.addEventListener('input', onAddrFieldEdit);
                });

                document.getElementById('mkPhone')?.addEventListener('input', (e) => {
                    e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10);
                });

                document.getElementById('mkContinuePaymentBtn')?.addEventListener('click', () => {
                    this.syncFormDraft();
                    if (!this.formData.fullName.trim()) {
                        this.checkoutError = 'Please enter your Full Name.';
                        return this.renderCheckout();
                    }
                    if (!/^\d{10}$/.test(this.formData.phone.trim())) {
                        this.checkoutError = 'Please enter a valid 10-digit mobile number.';
                        return this.renderCheckout();
                    }
                    if (this.deliveryType === 'HOME_DELIVERY') {
                        if (!this.formData.addressLine.trim() || !this.formData.area.trim() || !this.formData.city.trim()) {
                            this.checkoutError = 'Please fill House/Street, Area, and City.';
                            return this.renderCheckout();
                        }
                        if (!/^\d{6}$/.test(this.formData.pincode.trim())) {
                            this.checkoutError = 'Please enter a valid 6-digit Pincode.';
                            return this.renderCheckout();
                        }
                        if (this.formData.saveAddress) {
                            const newAddr = {
                                id: `addr-${Date.now()}`,
                                label: 'Home',
                                fullName: this.formData.fullName.trim(),
                                phone: this.formData.phone.trim(),
                                email: (this.formData.email || '').trim(),
                                addressLine: this.formData.addressLine.trim(),
                                landmark: this.formData.landmark.trim(),
                                area: this.formData.area.trim(),
                                city: this.formData.city.trim(),
                                pincode: this.formData.pincode.trim()
                            };
                            this.addresses = [newAddr, ...this.addresses.filter(a => a.addressLine !== newAddr.addressLine)].slice(0, 4);
                            this.saveJson(STORAGE_KEYS.addresses, this.addresses);
                        }
                    }
                    this.checkoutError = '';
                    this.checkoutStep = 2;
                    if (window.matchMedia?.('(max-width: 768px)')?.matches && window.history?.pushState && window.history.state?.step !== 2) {
                        try {
                            window.history.pushState({ mkaTab: window.mkartMobileApp?.activeTab || 'bag', mkaModal: 'checkout', step: 2 }, '');
                        } catch (_) {}
                    }
                    this.renderCheckout();
                });
                return;
            }

            if (this.checkoutStep === 2) {
                if (this.paymentMethod === 'CASH_ON_DELIVERY' || (this.paymentMethod === 'PAY_AT_STORE' && this.deliveryType === 'HOME_DELIVERY')) {
                    this.paymentMethod = this.deliveryType === 'STORE_PICKUP' ? 'PAY_AT_STORE' : 'PAYU';
                } else if (this.paymentMethod === 'UPI_DIRECT') {
                    this.paymentMethod = 'PAYU';
                }

                const isHomeDelivery = this.deliveryType === 'HOME_DELIVERY';
                const paymentOptions = [
                    { id: 'PAYU', title: 'Pay Online via PayU (UPI / Cards / NetBanking)', sub: 'Instant verification via GPay, PhonePe, Paytm, Cards & NetBanking', disabled: false },
                    { id: 'PAY_AT_STORE', title: 'Pay at Gajuwaka Store', sub: isHomeDelivery ? 'Switch fulfillment to Store Pickup to pay at counter' : 'Reserve now & pay during pickup', disabled: isHomeDelivery, badge: isHomeDelivery ? 'Pickup Only' : '' },
                    { id: 'CASH_ON_DELIVERY', title: 'Cash on Delivery', sub: 'Cash on Delivery is unavailable right now — pay online via PayU or Store Pickup', disabled: true, badge: 'Unavailable' }
                ];

                const activeCoupons = (this.storeConfig.coupons || []).filter(c => c && c.active !== false);

                body.innerHTML = `
                    ${stepperHtml}

                    <div class="mk-panel-card">
                        <div class="mk-panel-heading"><i class="fa-solid fa-receipt"></i> Order Summary &bull; ID ${this.escapeHtml(this.pendingOrderId)}</div>
                        <div class="mk-summary-rows">
                            ${this.checkoutItems.map(i => `
                                <div class="mk-summary-row">
                                    <span>${this.escapeHtml(i.title)} &times; ${i.quantity}</span>
                                    <strong>${this.formatPrice(i.sellingPrice * i.quantity)}</strong>
                                </div>
                            `).join('')}
                            ${summary.couponDiscount > 0 ? `
                                <div class="mk-summary-row is-green">
                                    <span>Coupon (${this.escapeHtml(summary.couponCode)})</span>
                                    <span>-${this.formatPrice(summary.couponDiscount)}</span>
                                </div>
                            ` : ''}
                            ${this.deliveryType === 'STORE_PICKUP' ? `
                                <div class="mk-summary-row is-green">
                                    <span>Delivery Charges (Store Pickup)</span>
                                    <span>FREE</span>
                                </div>
                            ` : `
                                <div class="mk-summary-row">
                                    <span>Delivery Charges</span>
                                    <span>+${this.formatPrice(summary.deliveryFee)}</span>
                                </div>
                            `}
                            <div class="mk-summary-row is-total">
                                <span>Total Payable</span>
                                <span style="color: #d30000;">${this.formatPrice(summary.finalPayable)}</span>
                            </div>
                        </div>

                        <div style="margin-top: 10px; padding-top: 10px; border-top: 1px dashed #e2e8f0;">
                            <details class="mk-offers-acc" ${summary.couponCode ? 'open' : ''}>
                                <summary class="mk-offers-head">
                                    <span class="mk-offers-ico"><i class="fa-solid fa-ticket"></i></span>
                                    <span class="mk-offers-titles">
                                        <strong>${summary.couponCode ? `Coupon applied: ${this.escapeHtml(summary.couponCode)}` : 'Offers &amp; Coupons'}</strong>
                                        <small>${summary.couponCode
                                            ? (summary.couponMessage ? this.escapeHtml(summary.couponMessage) : 'Tap to view or change')
                                            : (activeCoupons.length ? `${activeCoupons.length} offer${activeCoupons.length > 1 ? 's' : ''} available — tap to view` : 'No offers right now')}</small>
                                    </span>
                                    <i class="fa-solid fa-chevron-down mk-offers-chevron"></i>
                                </summary>
                                <div class="mk-offers-body">
                                    ${activeCoupons.length ? `
                                        <div class="mk-coupon-chips" style="margin-bottom: 6px;">
                                            ${activeCoupons.map(c => {
                                                const ruleHint = this.formatCouponRuleHint(c);
                                                return `
                                                <button type="button" class="mk-coupon-chip ${summary.couponCode === c.code ? 'is-active' : ''}" data-checkout-coupon-chip="${this.escapeHtml(c.code)}">
                                                    <span>${this.escapeHtml(c.code)} &bull; ${this.escapeHtml(c.title)}</span>
                                                    ${ruleHint ? `<small style="display:block;font-size:0.62rem;font-weight:700;opacity:0.85;">${this.escapeHtml(ruleHint)}</small>` : ''}
                                                </button>
                                                `;
                                            }).join('')}
                                        </div>
                                    ` : ''}
                                    <div class="mk-coupon-input-row">
                                        <input type="text" id="mkCheckoutCouponInput" value="${this.escapeHtml(activeCheckoutCoupon)}" placeholder="Apply coupon code">
                                        <button type="button" class="mk-coupon-apply-btn" id="mkApplyCheckoutCouponBtn">Apply</button>
                                    </div>
                                    ${activeCheckoutCoupon && summary.couponMessage ? `
                                        <div class="mk-coupon-msg ${summary.couponValid ? 'is-ok' : 'is-err'}">${this.escapeHtml(summary.couponMessage)}</div>
                                    ` : ''}
                                </div>
                            </details>
                        </div>
                    </div>

                    <div class="mk-panel-card">
                        <div class="mk-panel-heading"><i class="fa-solid fa-wallet"></i> Select Payment Method</div>
                        ${paymentOptions.map(opt => `
                            <label class="mk-option-card ${this.paymentMethod === opt.id ? 'is-selected' : ''} ${opt.disabled ? 'is-disabled' : ''}">
                                <input type="radio" name="mkPaymentMethod" value="${opt.id}" ${this.paymentMethod === opt.id ? 'checked' : ''} ${opt.disabled ? 'disabled' : ''}>
                                <div>
                                    <span class="mk-option-title">
                                        ${opt.title}
                                        ${opt.badge ? `<span class="mk-unavailable-pill">${opt.badge}</span>` : ''}
                                    </span>
                                    <span class="mk-option-sub">${opt.sub}</span>
                                </div>
                            </label>
                        `).join('')}

                        ${this.paymentMethod === 'PAYU' ? `
                            <button type="button" class="mk-upi-pay-now-main" id="mkPayNowPayuBtn" ${this.isSubmitting ? 'disabled' : ''}>
                                ${this.isSubmitting
                                    ? '<i class="fa-solid fa-spinner fa-spin"></i> Opening PayU Checkout...'
                                    : `<i class="fa-solid fa-lock"></i> Pay Now via PayU &bull; ${this.formatPrice(summary.finalPayable)}`}
                            </button>
                            <div class="mk-upi-action-caption">
                                <i class="fa-solid fa-shield-check" style="color: #16a34a;"></i> Redirects to 256-bit SSL PayU Checkout (UPI, Cards, NetBanking &amp; Wallets)
                            </div>
                        ` : `
                            <button type="button" class="mk-btn-primary mk-btn-green" id="mkConfirmOrderBtn" style="width: 100%; margin-top: 12px;" ${this.isSubmitting ? 'disabled' : ''}>
                                ${this.isSubmitting
                                    ? '<i class="fa-solid fa-spinner fa-spin"></i> Placing Order...'
                                    : `<i class="fa-solid fa-circle-check"></i> Reserve Order — Pay at Store (${this.formatPrice(summary.finalPayable)})`}
                            </button>
                        `}

                        ${this.checkoutError ? `<div class="mk-form-error" style="margin-top: 10px;">${this.escapeHtml(this.checkoutError)}</div>` : ''}
                    </div>
                `;

                body.querySelectorAll('input[name="mkPaymentMethod"]').forEach(radio => {
                    radio.addEventListener('change', (e) => {
                        if (e.target.disabled || e.target.value === 'CASH_ON_DELIVERY') return;
                        this.paymentMethod = e.target.value;
                        this.checkoutError = '';
                        this.closeUpiVerifyFullscreen();
                        this.renderCheckout();
                    });
                });

                this.closeUpiVerifyFullscreen();

                body.querySelectorAll('[data-checkout-coupon-chip]').forEach(btn => {
                    btn.addEventListener('click', () => {
                        const code = btn.getAttribute('data-checkout-coupon-chip') || '';
                        this.checkoutCouponCode = (this.checkoutCouponCode === code) ? '' : code;
                        if (this.checkoutWasFromCart) {
                            this.appliedCoupon = this.checkoutCouponCode;
                            localStorage.setItem(STORAGE_KEYS.coupon, this.appliedCoupon);
                        }
                        this.checkoutError = '';
                        this.renderCheckout();
                    });
                });

                document.getElementById('mkApplyCheckoutCouponBtn')?.addEventListener('click', () => {
                    this.checkoutCouponCode = (document.getElementById('mkCheckoutCouponInput')?.value || '').trim().toUpperCase();
                    if (this.checkoutWasFromCart) {
                        this.appliedCoupon = this.checkoutCouponCode;
                        localStorage.setItem(STORAGE_KEYS.coupon, this.appliedCoupon);
                    }
                    this.checkoutError = '';
                    this.renderCheckout();
                });

                document.getElementById('mkPayNowPayuBtn')?.addEventListener('click', () => this.startPayuCheckout(summary));
                document.getElementById('mkConfirmOrderBtn')?.addEventListener('click', () => this.submitOrder(summary));
                return;
            }

            // Step 3: Confirmed
            const placed = this.confirmedOrder;
            if (!placed) return;
            const waMsg = this.buildWhatsAppOrderMessage(placed);
            const waNum = String(this.storeConfig.whatsapp_number || '919966258855').replace(/\D/g, '');
            const isPickup = placed.delivery_type === 'STORE_PICKUP';
            const isOnline = placed.payment_method === 'PAYU' || placed.payment_method === 'UPI_DIRECT';
            const isPayu = placed.payment_method === 'PAYU';
            const isVerified = this.isOrderAdminConfirmed(placed);
            const headlineTitle = isVerified ? 'Payment Successful!' : 'Thank You for Your Purchase!';
            const bannerTitle = isVerified
                ? 'We are preparing your order!'
                : (isPickup
                    ? (isOnline ? 'Store Pickup Instructions' : 'Store Pickup Reserved')
                    : (isPayu ? 'Order Received — Verifying Payment' : 'Backend Confirmation Within 2 Hours'));
            const bannerMessage = isVerified
                ? (isPickup
                    ? 'Your payment is verified & your order is confirmed! We are packing your items at our Old Gajuwaka store counter.'
                    : 'Your payment is verified & your order is confirmed! We are preparing your order for dispatch.')
                : (isPickup
                    ? (isOnline
                        ? 'Your payment is being confirmed. Show your Order ID at our Old Gajuwaka store counter to collect your order.'
                        : 'Visit our Old Gajuwaka store counter, complete payment, and collect your order.')
                    : (isPayu
                        ? 'Your PayU payment is being finalized. Check live updates in Track My Order.'
                        : 'We are verifying your payment. It takes up to 2 hours max — once verified, we will process and dispatch your order.'));

            body.innerHTML = `
                ${stepperHtml}
                <div class="mk-confirmed-card">
                    <div class="mk-confirmed-circle"><i class="fa-solid fa-check"></i></div>
                    <h4 style="font-size: 1.2rem; color: ${isVerified ? '#15803d' : '#0f172a'}; margin: 0;">${headlineTitle}</h4>
                    <div class="mk-confirmed-id">Your Order ID is ${this.escapeHtml(placed.order_id)}</div>
                    ${placed.utr_ref ? `<div style="font-size: 0.78rem; font-weight: 800; color: #15803d; margin-top: 2px;">PayU Ref: ${this.escapeHtml(placed.utr_ref)}</div>` : ''}
                    <div>
                        <span class="mk-cloud-sync-pill">
                            <i class="fa-solid ${isVerified ? 'fa-circle-check' : 'fa-cloud-arrow-up'}"></i>
                            ${isVerified ? 'Payment Verified &amp; Order Confirmed' : (placed._cloudSynced ? 'Synced with MKart Store Admin' : 'Saved locally & ready on WhatsApp')}
                        </span>
                    </div>

                    <div class="mk-confirmed-info-banner ${isVerified || isPickup ? 'is-pickup' : 'is-delivery'}">
                        <strong><i class="fa-solid ${isVerified ? 'fa-box-open' : (isPickup ? 'fa-store' : 'fa-clock')}"></i> ${bannerTitle}</strong>
                        <div style="margin-top: 3px;">${bannerMessage}</div>
                    </div>

                    <div class="mk-confirmed-summary">
                        <strong>${isPickup ? 'Store Pickup (15 Mins)' : 'Home Delivery'} &bull; ${this.escapeHtml(placed.payment_status)}</strong>
                        <span style="color: #64748b;">${this.escapeHtml(placed.address_text)}</span>
                        <strong style="color: #16a34a; font-size: 0.92rem; margin-top: 4px;">Payable: ${this.formatPrice(placed.total_amount)}</strong>
                    </div>

                    <div class="mk-confirmed-actions">
                        <a href="https://wa.me/${waNum}?text=${encodeURIComponent(waMsg)}" target="_blank" rel="noopener" class="mk-btn-primary mk-btn-green">
                            <i class="fa-brands fa-whatsapp"></i> ${isOnline && !isPayu ? 'Share Payment Screenshot on WhatsApp' : 'Send Order Copy on WhatsApp'}
                        </a>
                        <button type="button" class="mk-btn-outline" id="mkGoTrackOrdersBtn">
                            <i class="fa-solid fa-truck-fast"></i> Track My Order
                        </button>
                    </div>
                </div>
            `;

            document.getElementById('mkGoTrackOrdersBtn')?.addEventListener('click', () => {
                document.getElementById('mkCheckoutDialog')?.close();
                this.openOrdersTracker(placed.phone);
            });
        }

        syncFormDraft() {
            const get = id => document.getElementById(id)?.value;
            if (get('mkFullName') !== undefined) this.formData.fullName = get('mkFullName');
            if (get('mkPhone') !== undefined) this.formData.phone = get('mkPhone');
            if (get('mkEmail') !== undefined) this.formData.email = get('mkEmail');
            if (get('mkAddrLine') !== undefined) this.formData.addressLine = get('mkAddrLine');
            if (get('mkLandmark') !== undefined) this.formData.landmark = get('mkLandmark');
            if (get('mkArea') !== undefined) this.formData.area = get('mkArea');
            if (get('mkCity') !== undefined) this.formData.city = get('mkCity');
            if (get('mkPincode') !== undefined) this.formData.pincode = get('mkPincode');
            const chk = document.getElementById('mkSaveAddrChk');
            if (chk) this.formData.saveAddress = chk.checked;
        }

        async pushOrderToCloud(payload, couponCode = '', pincode = '') {
            this.lastCloudOrderError = '';
            try {
                const orderEnvelope = {
                    ...payload,
                    coupon_code: couponCode || '',
                    pincode: pincode || ''
                };
                // Prefer secure RPC; fallback to direct orders table if RPC is not yet created
                let res = await fetch(`${SUPABASE_CONFIG.url}/rest/v1/rpc/place_mkart_order`, {
                    method: 'POST',
                    headers: {
                        'apikey': SUPABASE_CONFIG.anonKey,
                        'Authorization': `Bearer ${SUPABASE_CONFIG.anonKey}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ p_order: orderEnvelope })
                });
                if (res.status === 404) {
                    res = await fetch(`${SUPABASE_CONFIG.url}/rest/v1/${SUPABASE_CONFIG.ordersTable}`, {
                        method: 'POST',
                        headers: {
                            'apikey': SUPABASE_CONFIG.anonKey,
                            'Authorization': `Bearer ${SUPABASE_CONFIG.anonKey}`,
                            'Content-Type': 'application/json',
                            'Prefer': 'return=minimal'
                        },
                        body: JSON.stringify(payload)
                    });
                }
                if (res.ok || res.status === 409) {
                    return true;
                }
                const errJson = await res.json().catch(() => ({}));
                this.lastCloudOrderError = errJson?.message || errJson?.hint || `Order service error (HTTP ${res.status})`;
                console.warn('Supabase order insert returned HTTP', res.status, this.lastCloudOrderError);
                return false;
            } catch (err) {
                this.lastCloudOrderError = err?.message || 'Network error while saving order.';
                console.warn('Cloud order sync error:', err);
                return false;
            }
        }

        async startPayuCheckout(summary) {
            if (this.isSubmitting) return;
            this.isSubmitting = true;
            this.checkoutError = '';
            this.renderCheckout();

            try {
                const payload = this.buildCurrentOrderPayload();
                payload.payment_method = 'PAYU';
                payload.payment_status = 'Payment Pending (PayU)';

                const orderPin = this.deliveryType === 'STORE_PICKUP' ? '530026' : (this.formData.pincode || '').trim();
                const cloudSynced = await this.pushOrderToCloud(payload, summary?.couponCode || '', orderPin);
                if (!cloudSynced) {
                    throw new Error(this.lastCloudOrderError || 'Could not create order in cloud. Please try again.');
                }

                const cleanPhone = String(payload.phone || '').replace(/\D/g, '').slice(-10);
                if (/^\d{10}$/.test(cleanPhone)) {
                    this.trackPhoneQuery = cleanPhone;
                    try { localStorage.setItem(STORAGE_KEYS.trackPhone, cleanPhone); } catch (_) {}
                }

                const draftOrder = {
                    ...payload,
                    created_at: new Date().toISOString(),
                    _cloudSynced: true,
                    _couponCode: summary?.couponCode || ''
                };
                this.localOrders = [draftOrder, ...this.localOrders.filter(o => o.order_id !== draftOrder.order_id)].slice(0, 20);
                this.saveJson(STORAGE_KEYS.orders, this.localOrders);

                this.saveJson(STORAGE_KEYS.payuDraft, {
                    orderId: payload.order_id,
                    wasFromCart: Boolean(this.checkoutWasFromCart),
                    items: this.checkoutItems,
                    deliveryType: this.deliveryType,
                    formData: { ...this.formData },
                    couponCode: summary?.couponCode || ''
                });

                const initRes = await fetch(SUPABASE_CONFIG.payuInitUrl, {
                    method: 'POST',
                    headers: {
                        'apikey': SUPABASE_CONFIG.anonKey,
                        'Authorization': `Bearer ${SUPABASE_CONFIG.anonKey}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        order_id: payload.order_id,
                        email: (this.formData.email || '').trim(),
                        return_url: `${window.location.origin}${window.location.pathname}`
                    })
                });
                const initData = await initRes.json().catch(() => ({}));
                if (!initRes.ok || !initData?.actionUrl || !initData?.params) {
                    throw new Error(initData?.error || `PayU initialization failed (HTTP ${initRes.status})`);
                }

                const form = document.createElement('form');
                form.method = 'POST';
                form.action = initData.actionUrl;
                form.style.display = 'none';
                Object.entries(initData.params).forEach(([k, v]) => {
                    const input = document.createElement('input');
                    input.type = 'hidden';
                    input.name = k;
                    input.value = v == null ? '' : String(v);
                    form.appendChild(input);
                });
                document.body.appendChild(form);
                form.submit();
            } catch (err) {
                this.isSubmitting = false;
                this.checkoutError = err?.message || 'Unable to launch PayU checkout. Please try again.';
                this.renderCheckout();
            }
        }

        async handlePayuReturn() {
            try {
                const params = new URLSearchParams(window.location.search || '');
                const payuStatus = (params.get('payu_status') || '').toLowerCase();
                if (!payuStatus) return;

                const orderId = params.get('order_id') || '';
                const msg = params.get('msg') || '';
                params.delete('payu_status');
                params.delete('order_id');
                params.delete('msg');
                const cleanUrl = window.location.pathname + (params.toString() ? `?${params.toString()}` : '') + (window.location.hash || '');
                window.history.replaceState({}, '', cleanUrl);

                const draft = this.loadJson(STORAGE_KEYS.payuDraft, null);

                if (payuStatus === 'success') {
                    try { localStorage.removeItem(STORAGE_KEYS.payuDraft); } catch (_) {}

                    let matchedOrder = this.localOrders.find(o => o && o.order_id === orderId) || null;
                    const phoneToFetch = String(draft?.formData?.phone || matchedOrder?.phone || this.trackPhoneQuery || '').replace(/\D/g, '').slice(-10);
                    if (/^\d{10}$/.test(phoneToFetch)) {
                        await this.fetchCloudOrdersByPhone(phoneToFetch, false);
                        matchedOrder = this.cloudOrders.find(o => o && o.order_id === orderId)
                            || this.localOrders.find(o => o && o.order_id === orderId)
                            || matchedOrder;
                    }

                    if (!matchedOrder && draft) {
                        matchedOrder = {
                            order_id: orderId || draft.orderId,
                            customer_name: draft.formData?.fullName || 'Customer',
                            phone: phoneToFetch,
                            delivery_type: draft.deliveryType || 'HOME_DELIVERY',
                            payment_method: 'PAYU',
                            payment_status: 'Paid (PayU)',
                            utr_ref: '',
                            order_status: 'Order Placed',
                            total_amount: (draft.items || []).reduce((acc, it) => acc + Number(it.sellingPrice || 0) * Number(it.quantity || 1), 0),
                            address_text: draft.deliveryType === 'STORE_PICKUP' ? `Pickup at ${this.storeConfig.store_address}` : (draft.formData?.addressLine || ''),
                            items_json: (draft.items || []).map(i => ({
                                productId: i.productId,
                                title: i.title,
                                image: i.image,
                                unitPrice: i.sellingPrice,
                                quantity: i.quantity
                            })),
                            created_at: new Date().toISOString(),
                            _cloudSynced: true
                        };
                    }

                    if (matchedOrder) {
                        if (!String(matchedOrder.payment_status || '').toLowerCase().startsWith('paid')) {
                            matchedOrder.payment_status = 'Paid (PayU)';
                        }
                        matchedOrder._cloudSynced = true;
                        this.localOrders = [matchedOrder, ...this.localOrders.filter(o => o.order_id !== matchedOrder.order_id)].slice(0, 20);
                        this.saveJson(STORAGE_KEYS.orders, this.localOrders);

                        if (draft?.wasFromCart) {
                            this.cart = [];
                            this.appliedCoupon = '';
                            this.saveJson(STORAGE_KEYS.cart, this.cart);
                            try { localStorage.removeItem(STORAGE_KEYS.coupon); } catch (_) {}
                            this.updateBagBadges();
                        }

                        this.confirmedOrder = matchedOrder;
                        this.checkoutItems = draft?.items || [];
                        this.checkoutStep = 3;
                        this.checkoutError = '';
                        this.renderCheckout();
                        const dlg = document.getElementById('mkCheckoutDialog');
                        if (dlg && !dlg.open) {
                            if (typeof dlg.showModal === 'function') dlg.showModal();
                            else dlg.setAttribute('open', 'open');
                        }
                        this.showDynamicPill({
                            tag: 'PAYMENT SUCCESSFUL',
                            title: `Order #${matchedOrder.order_id} Paid via PayU`,
                            subtitle: matchedOrder.utr_ref ? `Ref: ${matchedOrder.utr_ref}` : 'We are preparing your order!',
                            tone: 'success',
                            icon: 'fa-solid fa-circle-check',
                            duration: 7000
                        });
                    }
                    return;
                }

                // Failed / Cancelled PayU attempt -> restore checkout at Step 2 for instant retry
                if (draft && Array.isArray(draft.items) && draft.items.length) {
                    this.checkoutItems = draft.items;
                    this.checkoutWasFromCart = Boolean(draft.wasFromCart);
                    this.deliveryType = draft.deliveryType || 'HOME_DELIVERY';
                    this.paymentMethod = 'PAYU';
                    this.formData = { ...this.formData, ...(draft.formData || {}) };
                    this.checkoutCouponCode = draft.couponCode || '';
                    this.pendingOrderId = this.generateOrderId();
                    this.confirmedOrder = null;
                    this.checkoutStep = 2;
                    this.checkoutError = msg || 'Payment was cancelled or declined. You can retry with PayU below.';
                    this.renderCheckout();
                    const dlg = document.getElementById('mkCheckoutDialog');
                    if (dlg && !dlg.open) {
                        if (typeof dlg.showModal === 'function') dlg.showModal();
                        else dlg.setAttribute('open', 'open');
                    }
                }
                this.showDynamicPill({
                    tag: 'PAYMENT NOT COMPLETED',
                    title: orderId ? `Payment Failed for #${orderId}` : 'Payment Cancelled',
                    subtitle: msg || 'You can retry PayU checkout anytime.',
                    tone: 'error',
                    icon: 'fa-solid fa-circle-exclamation',
                    duration: 7000
                });
            } catch (_) {}
        }

        async retryUnsyncedLocalOrders() {
            const pending = this.localOrders.filter(o => o && o._cloudSynced === false && o.order_id);
            if (!pending.length) return false;
            let changed = false;
            for (const o of pending) {
                const cleanPayload = {
                    order_id: o.order_id,
                    customer_name: o.customer_name,
                    phone: o.phone,
                    delivery_type: o.delivery_type,
                    payment_method: o.payment_method,
                    payment_status: o.payment_status,
                    utr_ref: o.utr_ref || '',
                    order_status: o.order_status || 'Order Placed',
                    total_amount: Math.round(Number(o.total_amount || 0)),
                    address_text: o.address_text,
                    items_json: Array.isArray(o.items_json) ? o.items_json : []
                };
                const ok = await this.pushOrderToCloud(cleanPayload, o._couponCode || '');
                if (ok) {
                    o._cloudSynced = true;
                    changed = true;
                }
            }
            if (changed) {
                this.saveJson(STORAGE_KEYS.orders, this.localOrders);
                window.dispatchEvent(new CustomEvent('mkart:store-updated'));
            }
            return changed;
        }

        async submitOrder(summary) {
            if (this.isSubmitting) return;
            this.closeUpiVerifyFullscreen();
            this.isSubmitting = true;
            this.checkoutError = '';
            this.renderCheckout();

            const formattedAddr = this.deliveryType === 'STORE_PICKUP'
                ? `Pickup at ${this.storeConfig.store_address}`
                : `${this.formData.addressLine.trim()}${this.formData.landmark.trim() ? ` (${this.formData.landmark.trim()})` : ''}, ${this.formData.area.trim()}, ${this.formData.city.trim()} - ${this.formData.pincode.trim()}`;

            let paymentStatus = 'Pending';
            if (this.paymentMethod === 'PAY_AT_STORE') paymentStatus = 'Pay at Store (Reserved)';
            else if (this.paymentMethod === 'PAYU') paymentStatus = 'Payment Pending (PayU)';
            else if (this.paymentMethod === 'UPI_DIRECT') {
                paymentStatus = this.deliveryType === 'STORE_PICKUP'
                    ? 'UPI Paid (Show Screenshot at Store)'
                    : 'UPI Paid (Verification Within 2 Hrs)';
            }

            const payload = {
                order_id: this.pendingOrderId,
                customer_name: this.formData.fullName.trim(),
                phone: this.formData.phone.trim(),
                delivery_type: this.deliveryType,
                payment_method: this.paymentMethod,
                payment_status: paymentStatus,
                utr_ref: '',
                order_status: 'Order Placed',
                total_amount: Math.round(summary.finalPayable),
                address_text: formattedAddr,
                items_json: this.checkoutItems.map(i => ({
                    productId: i.productId,
                    title: i.title,
                    image: i.image,
                    unitPrice: i.sellingPrice,
                    quantity: i.quantity
                }))
            };

            const orderPin = this.deliveryType === 'STORE_PICKUP' ? '530026' : (this.formData.pincode || '').trim();
            const cloudSynced = await this.pushOrderToCloud(payload, summary.couponCode || '', orderPin);

            const cleanPhone = payload.phone.replace(/\D/g, '').slice(-10);
            if (/^\d{10}$/.test(cleanPhone)) {
                this.trackPhoneQuery = cleanPhone;
                try { localStorage.setItem(STORAGE_KEYS.trackPhone, cleanPhone); } catch (_) {}
            }

            const storedOrder = {
                ...payload,
                created_at: new Date().toISOString(),
                _cloudSynced: cloudSynced,
                _couponCode: summary.couponCode || ''
            };
            this.localOrders = [storedOrder, ...this.localOrders.filter(o => o.order_id !== storedOrder.order_id)].slice(0, 20);
            this.saveJson(STORAGE_KEYS.orders, this.localOrders);
            const statusMap = this.loadJson(STORAGE_KEYS.orderStatusMap, {}) || {};
            statusMap[storedOrder.order_id] = `${storedOrder.order_status}||${storedOrder.payment_status}`;
            this.saveJson(STORAGE_KEYS.orderStatusMap, statusMap);

            if (this.checkoutWasFromCart) {
                this.cart = [];
                this.appliedCoupon = '';
                this.saveJson(STORAGE_KEYS.cart, this.cart);
                localStorage.removeItem(STORAGE_KEYS.coupon);
                this.updateBagBadges();
            }

            this.confirmedOrder = storedOrder;
            this.isSubmitting = false;
            this.checkoutStep = 3;
            this.renderCheckout();
            window.dispatchEvent(new CustomEvent('mkart:store-updated'));
            this.showDynamicPill({
                tag: 'ORDER CONFIRMED',
                title: `Order #${storedOrder.order_id} Placed`,
                subtitle: `${this.formatPrice(storedOrder.total_amount)} • ${storedOrder.payment_status}`,
                tone: 'success',
                icon: 'fa-solid fa-bag-shopping',
                duration: 5000
            });
        }

        buildWhatsAppOrderMessage(order) {
            const itemsText = (order.items_json || []).map(it =>
                `• ${it.title} x${it.quantity} = ₹${Math.round(Number(it.unitPrice || it.unit_price || 0) * Number(it.quantity || 1))}`
            ).join('\n');
            const noteLine = order.payment_method === 'PAYU'
                ? (order.utr_ref ? `\nPayU Ref: ${order.utr_ref}` : '')
                : (order.payment_method === 'UPI_DIRECT'
                    ? (order.delivery_type === 'STORE_PICKUP'
                        ? '\nNote: I will show my UPI payment screenshot at the store counter.'
                        : '\nNote: Attaching my UPI payment screenshot for 2-hr backend confirmation.')
                    : '');
            const delLabel = order.delivery_type === 'STORE_PICKUP' ? 'Store Pickup (15 Mins)' : 'Home Delivery';
            return `*NEW MKART WEBSITE ORDER*\nOrder ID: ${order.order_id}\nPayment: ${order.payment_method} (${order.payment_status})${noteLine}\n--------------------------------\n${itemsText}\n*Total Payable: ₹${Math.round(order.total_amount)}*\n--------------------------------\nDelivery: ${delLabel}\nCustomer: ${order.customer_name}\nPhone: ${order.phone}\nAddress: ${order.address_text}`;
        }

        // ====================================================================
        // LIVE ORDER TRACKER (Synced with Admin status updates in Supabase)
        // ====================================================================
        async openOrdersTracker(prefillPhone = '') {
            const dlg = document.getElementById('mkOrdersDialog');
            if (dlg) {
                if (typeof dlg.showModal === 'function') dlg.showModal();
                else dlg.setAttribute('open', 'open');
            }
            const phoneToCheck = String(prefillPhone || this.trackPhoneQuery || (this.addresses[0]?.phone) || (this.localOrders[0]?.phone) || '').replace(/\D/g, '').slice(-10);
            this.trackPhoneQuery = phoneToCheck;
            this.renderOrdersTracker(true);

            await this.retryUnsyncedLocalOrders();
            await this.syncLocalOrdersWithCloud();
            if (/^\d{10}$/.test(phoneToCheck)) {
                await this.fetchCloudOrdersByPhone(phoneToCheck, false);
            }
            this.renderOrdersTracker(false);
        }

        async syncLocalOrdersWithCloud() {
            await this.retryUnsyncedLocalOrders();
            const phones = new Set();
            [this.trackPhoneQuery, ...(this.addresses || []).map(a => a?.phone), ...(this.localOrders || []).map(o => o?.phone)].forEach(raw => {
                const clean = String(raw || '').replace(/\D/g, '').slice(-10);
                if (/^\d{10}$/.test(clean)) phones.add(clean);
            });
            if (!phones.size) return;

            const mergedById = new Map();
            for (const clean of phones) {
                try {
                    const res = await fetch(`${SUPABASE_CONFIG.url}/rest/v1/rpc/get_orders_by_phone`, {
                        method: 'POST',
                        headers: {
                            'apikey': SUPABASE_CONFIG.anonKey,
                            'Authorization': `Bearer ${SUPABASE_CONFIG.anonKey}`,
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({ p_phone: clean })
                    });
                    if (res.ok) {
                        const rows = await res.json();
                        if (Array.isArray(rows)) {
                            rows.forEach(o => { if (o && o.order_id) mergedById.set(o.order_id, o); });
                        }
                    }
                } catch (_) {}
            }

            if (mergedById.size) {
                const latest = Array.from(mergedById.values());
                this.cloudOrders = latest;
                this.localOrders = this.localOrders.map(local =>
                    mergedById.has(local.order_id) ? { ...local, ...mergedById.get(local.order_id), _cloudSynced: true } : local
                );
                this.saveJson(STORAGE_KEYS.orders, this.localOrders);
                this.detectOrderStatusChanges(latest);
                window.dispatchEvent(new CustomEvent('mkart:store-updated'));
            }
        }

        detectOrderStatusChanges(ordersList) {
            if (!Array.isArray(ordersList) || !ordersList.length) return;
            const statusMap = this.loadJson(STORAGE_KEYS.orderStatusMap, {}) || {};
            let updated = false;
            let changedOrder = null;

            ordersList.forEach(o => {
                const oid = o.order_id;
                if (!oid) return;
                const sig = `${o.order_status || ''}||${o.payment_status || ''}`;
                if (statusMap[oid] && statusMap[oid] !== sig) {
                    changedOrder = o;
                }
                if (statusMap[oid] !== sig) {
                    statusMap[oid] = sig;
                    updated = true;
                }
            });

            if (updated) {
                this.saveJson(STORAGE_KEYS.orderStatusMap, statusMap);
            }
            if (changedOrder) {
                const st = changedOrder.order_status || 'Updated';
                const alertMeta = this.getOrderAlertMeta(changedOrder);
                const notifTitle = alertMeta
                    ? alertMeta.title
                    : (st === 'Ready for Pickup'
                        ? `Ready for Pickup! — Order #${changedOrder.order_id}`
                        : (st === 'Confirmed' ? `Order #${changedOrder.order_id} Confirmed!` : `Order #${changedOrder.order_id}: ${st}`));
                const notifBody = alertMeta
                    ? alertMeta.subtitle
                    : (st === 'Ready for Pickup'
                        ? 'Your items are packed & ready at MKart Old Gajuwaka counter. Come pick them up anytime!'
                        : (changedOrder.payment_status || 'Updated by MKart Admin'));
                if (document.visibilityState !== 'visible') {
                    this.showSystemBrowserNotification(
                        notifTitle,
                        notifBody,
                        'orders',
                        `mkart-order-${changedOrder.order_id}`
                    );
                }
                this.showDynamicPill({
                    tag: alertMeta ? 'ORDER ALERT' : 'ORDER UPDATE',
                    title: notifTitle,
                    subtitle: notifBody,
                    tone: alertMeta ? 'error' : 'info',
                    icon: alertMeta ? 'fa-solid fa-circle-exclamation' : 'fa-solid fa-box',
                    ctaText: 'Track',
                    duration: 6000,
                    onCta: () => this.executePillTarget('orders')
                });
            }
        }

        async fetchCloudOrderSummariesByPhone(phone, showFeedback = false) {
            const clean = String(phone || '').replace(/\D/g, '').slice(-10);
            if (!/^\d{10}$/.test(clean)) return [];
            this.trackPhoneQuery = clean;
            try { localStorage.setItem(STORAGE_KEYS.trackPhone, clean); } catch (_) {}
            await this.retryUnsyncedLocalOrders();
            try {
                const selectCols = 'order_id,created_at,total_amount,order_status,delivery_type';
                let res = await fetch(`${SUPABASE_CONFIG.url}/rest/v1/rpc/get_orders_by_phone?select=${encodeURIComponent(selectCols)}`, {
                    method: 'POST',
                    headers: {
                        'apikey': SUPABASE_CONFIG.anonKey,
                        'Authorization': `Bearer ${SUPABASE_CONFIG.anonKey}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ p_phone: clean })
                });
                if (res.status === 404) {
                    res = await fetch(`${SUPABASE_CONFIG.url}/rest/v1/${SUPABASE_CONFIG.ordersTable}?phone=eq.${encodeURIComponent(clean)}&select=${encodeURIComponent(selectCols)}&order=created_at.desc`, {
                        headers: {
                            'apikey': SUPABASE_CONFIG.anonKey,
                            'Authorization': `Bearer ${SUPABASE_CONFIG.anonKey}`
                        }
                    });
                }
                if (res.ok) {
                    const found = await res.json();
                    const prevById = new Map((this.cloudOrders || []).map(o => [o.order_id, o]));
                    const list = Array.isArray(found) ? found : [];
                    this.cloudOrders = list.map(row => {
                        const prev = prevById.get(row.order_id);
                        return prev && prev._fullLoaded ? { ...prev, ...row, _fullLoaded: true } : row;
                    });
                    window.dispatchEvent(new CustomEvent('mkart:store-updated'));
                    if (showFeedback) {
                        this.showToast(this.cloudOrders.length
                            ? `Found ${this.cloudOrders.length} order(s)`
                            : 'No cloud orders found.');
                    }
                    return this.cloudOrders;
                }
            } catch (_) {}
            return [];
        }

        async fetchCloudOrderDetail(orderId, phone) {
            const cleanOrderId = String(orderId || '').trim();
            const cleanPhone = String(phone || this.trackPhoneQuery || '').replace(/\D/g, '').slice(-10);
            if (!cleanOrderId || !/^\d{10}$/.test(cleanPhone)) return null;
            try {
                let res = await fetch(`${SUPABASE_CONFIG.url}/rest/v1/rpc/get_orders_by_phone?order_id=eq.${encodeURIComponent(cleanOrderId)}`, {
                    method: 'POST',
                    headers: {
                        'apikey': SUPABASE_CONFIG.anonKey,
                        'Authorization': `Bearer ${SUPABASE_CONFIG.anonKey}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ p_phone: cleanPhone })
                });
                if (res.status === 404) {
                    res = await fetch(`${SUPABASE_CONFIG.url}/rest/v1/${SUPABASE_CONFIG.ordersTable}?order_id=eq.${encodeURIComponent(cleanOrderId)}&phone=eq.${encodeURIComponent(cleanPhone)}`, {
                        headers: {
                            'apikey': SUPABASE_CONFIG.anonKey,
                            'Authorization': `Bearer ${SUPABASE_CONFIG.anonKey}`
                        }
                    });
                }
                if (res.ok) {
                    const rows = await res.json();
                    const detail = Array.isArray(rows) ? rows[0] : rows;
                    if (detail && detail.order_id) {
                        detail._fullLoaded = true;
                        const idx = (this.cloudOrders || []).findIndex(o => o.order_id === detail.order_id);
                        if (idx >= 0) this.cloudOrders[idx] = detail;
                        else (this.cloudOrders ||= []).push(detail);
                        return detail;
                    }
                }
            } catch (_) {}
            return null;
        }

        async fetchCloudOrdersByPhone(phone, showFeedback = true) {
            const clean = String(phone || '').replace(/\D/g, '').slice(-10);
            if (!/^\d{10}$/.test(clean)) {
                if (showFeedback) this.showToast('Enter a valid 10-digit mobile number.');
                return;
            }
            this.trackPhoneQuery = clean;
            try { localStorage.setItem(STORAGE_KEYS.trackPhone, clean); } catch (_) {}
            await this.retryUnsyncedLocalOrders();
            try {
                let res = await fetch(`${SUPABASE_CONFIG.url}/rest/v1/rpc/get_orders_by_phone`, {
                    method: 'POST',
                    headers: {
                        'apikey': SUPABASE_CONFIG.anonKey,
                        'Authorization': `Bearer ${SUPABASE_CONFIG.anonKey}`,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ p_phone: clean })
                });
                if (res.status === 404) {
                    res = await fetch(`${SUPABASE_CONFIG.url}/rest/v1/${SUPABASE_CONFIG.ordersTable}?phone=eq.${encodeURIComponent(clean)}&order=created_at.desc`, {
                        headers: {
                            'apikey': SUPABASE_CONFIG.anonKey,
                            'Authorization': `Bearer ${SUPABASE_CONFIG.anonKey}`
                        }
                    });
                }
                if (res.ok) {
                    const found = await res.json();
                    this.cloudOrders = Array.isArray(found) ? found : [];
                    if (this.cloudOrders.length) {
                        const byId = new Map(this.cloudOrders.map(o => [o.order_id, o]));
                        this.localOrders = this.localOrders.map(local =>
                            byId.has(local.order_id) ? { ...local, ...byId.get(local.order_id), _cloudSynced: true } : local
                        );
                        this.saveJson(STORAGE_KEYS.orders, this.localOrders);
                        this.detectOrderStatusChanges(this.cloudOrders);
                    }
                    window.dispatchEvent(new CustomEvent('mkart:store-updated'));
                    if (showFeedback) {
                        this.showToast(this.cloudOrders.length
                            ? `Found ${this.cloudOrders.length} order(s) for ${clean}`
                            : `No cloud orders found for ${clean}`);
                    }
                }
            } catch (_) {}
        }

        getStepProgressIndex(status, deliveryType) {
            const s = String(status || '').trim().toLowerCase();
            if (s.includes('cancel') || s.includes('declined')) return -1;
            if (s.includes('delivered')) return 3;
            if (s === 'out for delivery' || s === 'ready for pickup') return 2;
            if (s === 'confirmed') return 1;
            return 0;
        }

        getOrderAlertMeta(o) {
            const s = String(o?.order_status || '').toLowerCase();
            const p = String(o?.payment_status || '').toLowerCase();
            const isCancelled = s.includes('cancel') || s.includes('declined');
            const isNotReceived = s.includes('not received') || p.includes('not received');
            const isDeclined = s.includes('declined') || p.includes('declined') || p.includes('failed');

            if (!isCancelled && !isNotReceived && !isDeclined) return null;

            if (isNotReceived) {
                return {
                    isCancelled: true,
                    isPayIssue: true,
                    title: `Order #${o.order_id} Cancelled — Payment Not Received`,
                    heading: 'Order Cancelled: Payment Not Received',
                    subtitle: 'Payment was not received or verified for this order. If money was debited, share your UPI screenshot on WhatsApp Support.'
                };
            }
            if (isDeclined) {
                return {
                    isCancelled: true,
                    isPayIssue: true,
                    title: `Order #${o.order_id} Cancelled — Payment Declined`,
                    heading: 'Order Cancelled: Payment Declined',
                    subtitle: 'Your payment was declined or failed verification. You can place a new order or contact WhatsApp Support if debited.'
                };
            }
            return {
                isCancelled: true,
                isPayIssue: false,
                title: `Order #${o.order_id} Cancelled`,
                heading: 'Order Cancelled',
                subtitle: `${o.payment_status || 'Cancelled by MKart Store Admin'}. Contact WhatsApp Support if you need help.`
            };
        }

        renderOrdersTracker(isLoading = false) {
            const body = document.getElementById('mkOrdersBody');
            if (!body) return;

            const mergedMap = new Map();
            this.cloudOrders.forEach(o => mergedMap.set(o.order_id, o));
            this.localOrders.forEach(o => { if (!mergedMap.has(o.order_id)) mergedMap.set(o.order_id, o); });
            const orders = Array.from(mergedMap.values()).sort((a, b) =>
                new Date(b.created_at || 0) - new Date(a.created_at || 0)
            );

            const notifPerm = ('Notification' in window) ? Notification.permission : 'unsupported';
            body.innerHTML = `
                <div class="mk-panel-card">
                    <div style="display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 10px;">
                        <div class="mk-panel-heading" style="margin-bottom: 0;"><i class="fa-solid fa-magnifying-glass"></i> Track Any App or Web Order by Phone</div>
                        ${notifPerm !== 'unsupported' ? `
                            <button type="button" class="mk-btn-outline" id="mkEnableWebAlertsBtn" style="padding: 5px 10px; font-size: 0.72rem; ${notifPerm === 'granted' ? 'border-color: #16a34a; color: #15803d; background: #f0fdf4;' : ''}">
                                <i class="fa-solid fa-bell"></i> ${notifPerm === 'granted' ? 'System Alerts Active (Test)' : 'Enable System Alerts'}
                            </button>
                        ` : ''}
                    </div>
                    <div class="mk-track-lookup-row">
                        <input type="tel" id="mkTrackPhoneInput" maxlength="10" value="${this.escapeHtml(this.trackPhoneQuery || '')}" placeholder="Enter 10-digit mobile number">
                        <button type="button" class="mk-btn-primary" id="mkTrackLookupBtn" style="padding: 9px 14px; font-size: 0.82rem;">
                            Track
                        </button>
                        <button type="button" class="mk-btn-outline" id="mkTrackRefreshBtn" title="Refresh status from Store Admin" style="padding: 9px 12px;">
                            <i class="fa-solid fa-rotate"></i>
                        </button>
                    </div>
                </div>

                ${isLoading ? `<div style="text-align: center; padding: 18px; color: #64748b; font-size: 0.85rem;"><i class="fa-solid fa-spinner fa-spin"></i> Syncing live order status...</div>` : ''}

                ${!orders.length && !isLoading ? `
                    <div class="mk-cart-empty">
                        <div class="mk-cart-empty-icon"><i class="fa-solid fa-box-open"></i></div>
                        <h4>No Orders Found Yet</h4>
                        <p>Enter the phone number used during checkout (in App or Website) to check live delivery updates.</p>
                    </div>
                ` : orders.map(o => {
                    const stepIdx = this.getStepProgressIndex(o.order_status, o.delivery_type);
                    const alertMeta = this.getOrderAlertMeta(o);
                    const isCancelled = stepIdx === -1 || Boolean(alertMeta?.isCancelled);
                    const isDelivered = !isCancelled && stepIdx === 3;
                    const step3Label = o.delivery_type === 'STORE_PICKUP' ? 'Ready Pickup' : 'On the Way';
                    const steps = ['Placed', 'Confirmed', step3Label, 'Delivered'];
                    const items = Array.isArray(o.items_json) ? o.items_json : [];
                    const dateStr = o.created_at ? new Date(o.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : 'Recent';
                    const waNum = String(this.storeConfig.whatsapp_number || '919966258855').replace(/\D/g, '');
                    const helpMsg = alertMeta
                        ? `Hi MKart, checking ${o.order_status} / payment (${o.payment_status}) for Order #${o.order_id} (${o.customer_name}, ₹${Math.round(o.total_amount || 0)}).`
                        : `Hi MKart, checking update for Order #${o.order_id} (${o.customer_name}, ₹${Math.round(o.total_amount || 0)}).`;

                    return `
                        <div class="mk-track-card ${isCancelled ? 'is-cancelled-card' : (isDelivered ? 'is-delivered-card' : '')}">
                            <div class="mk-track-head">
                                <div>
                                    <strong style="font-size: 0.94rem; color: #0f172a;">#${this.escapeHtml(o.order_id)}</strong>
                                    <div style="font-size: 0.72rem; color: #64748b;">${this.escapeHtml(dateStr)}</div>
                                </div>
                                <span class="mk-status-pill ${isDelivered ? 'is-delivered' : (isCancelled ? 'is-cancelled' : '')}">
                                    ${isDelivered ? '<i class="fa-solid fa-circle-check"></i> ' : ''}${this.escapeHtml(o.order_status || 'Order Placed')}
                                </span>
                            </div>

                            ${alertMeta ? `
                                <div class="mk-payment-alert-box">
                                    <i class="fa-solid fa-circle-exclamation"></i>
                                    <div>
                                        <div style="font-weight: 800; color: #991b1b;">${this.escapeHtml(alertMeta.heading)}</div>
                                        <div style="margin-top: 2px;">${this.escapeHtml(alertMeta.subtitle)}</div>
                                    </div>
                                </div>
                            ` : `
                                <div class="mk-track-progress">
                                    ${steps.map((lbl, idx) => {
                                        const cls = (isDelivered || idx < stepIdx) ? 'is-done' : (idx === stepIdx ? 'is-current' : '');
                                        return `
                                            <div class="mk-track-step ${cls}">
                                                <span class="mk-track-dot">${idx <= stepIdx ? '✓' : idx + 1}</span>
                                                <span>${lbl}</span>
                                            </div>
                                        `;
                                    }).join('')}
                                </div>
                            `}

                            <div class="mk-track-items">
                                ${items.map(it => `
                                    <div class="mk-track-item-line">
                                        <span>${this.escapeHtml(it.title)} &times; ${Number(it.quantity || 1)}</span>
                                        <strong>${this.formatPrice(Number(it.unitPrice ?? it.unit_price ?? 0) * Number(it.quantity || 1))}</strong>
                                    </div>
                                `).join('')}
                            </div>

                            <div class="mk-track-foot">
                                <div>
                                    <strong style="color: #0f172a;">${this.formatPrice(o.total_amount)}</strong>
                                    <span class="${alertMeta?.isPayIssue ? 'mk-pay-badge-bad' : ''}" style="color: #64748b;"> &bull; ${this.escapeHtml(o.payment_status)}</span>
                                    ${o.utr_ref ? `<div><span class="mk-utr-badge"><i class="fa-solid fa-receipt"></i> UTR: ${this.escapeHtml(o.utr_ref)}</span></div>` : ''}
                                </div>
                                <a href="https://wa.me/${waNum}?text=${encodeURIComponent(helpMsg)}" target="_blank" rel="noopener" class="mk-btn-outline" style="padding: 5px 10px; font-size: 0.74rem;">
                                    <i class="fa-brands fa-whatsapp" style="color: #16a34a;"></i> Support
                                </a>
                            </div>
                        </div>
                    `;
                }).join('')}
            `;

            document.getElementById('mkEnableWebAlertsBtn')?.addEventListener('click', () => {
                this.requestBrowserNotifications();
            });
            document.getElementById('mkTrackPhoneInput')?.addEventListener('input', (e) => {
                e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10);
            });
            document.getElementById('mkTrackPhoneInput')?.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    document.getElementById('mkTrackLookupBtn')?.click();
                }
            });
            document.getElementById('mkTrackLookupBtn')?.addEventListener('click', async () => {
                const phone = document.getElementById('mkTrackPhoneInput')?.value || '';
                this.trackPhoneQuery = phone;
                this.renderOrdersTracker(true);
                await this.fetchCloudOrdersByPhone(phone, true);
                this.renderOrdersTracker(false);
            });
            document.getElementById('mkTrackRefreshBtn')?.addEventListener('click', async () => {
                this.renderOrdersTracker(true);
                await this.syncLocalOrdersWithCloud();
                if (/^\d{10}$/.test(this.trackPhoneQuery || '')) {
                    await this.fetchCloudOrdersByPhone(this.trackPhoneQuery, false);
                }
                this.renderOrdersTracker(false);
                this.showToast('Synced latest status from Store Admin');
            });
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        window.MKartOrder = new MKartOrderSystem();
    });
})();
