/**
 * MKart Mobile Browser App Shell Engine (<= 768px ONLY)
 * Mirrors the native Android/iOS MKart Store UI (Splash, 5-Tab Navigation,
 * Hero Deal Carousel, Split Categories, Trending Studio, Bag, Account & Product Detail)
 * while keeping the desktop layout (>= 769px) 100% untouched.
 */
(function () {
    const CATEGORY_META = [
        { name: 'All', short: 'All', tagline: 'Full Store Catalog', img: 'images/gadgets.png', badge: 'ALL' },
        { name: 'Cases & Covers', short: 'Cases', tagline: 'MagSafe, Matte & Armor', img: 'images/category-cases-v2.png', badge: 'UP TO 65% OFF' },
        { name: 'Fast Chargers', short: 'Chargers', tagline: '65W GaN & 100W PD Cables', img: 'images/category-charging-v2.png', badge: 'HOT' },
        { name: 'Screen Protectors', short: 'Guards', tagline: '9H Privacy & Matte Glass', img: 'images/screen_guards.png', badge: 'FREE FIT' },
        { name: 'Audio & Speakers', short: 'Audio', tagline: 'Neckbands, TWS & Bass', img: 'images/category-audio-v2.png', badge: '40H PLAY' },
        { name: 'Smart Gadgets', short: 'Gadgets', tagline: 'Ultra Watches & Printers', img: 'images/category-smart-v2.png', badge: 'TRENDING' },
        { name: 'Holders & Stands', short: 'Mounts', tagline: 'Magnetic Car & Desk', img: 'images/category-holders-v2.png', badge: 'VALUE' }
    ];

    const DEFAULT_BANNERS = [
        {
            id: 'banner-flash',
            tag: 'FLASH DEAL • VIZAG',
            title: 'MagSafe & Armor Cases',
            subtitle: 'Drop-tested protection starting at ₹299',
            ctaText: 'Shop Cases',
            targetCategory: 'Cases & Covers',
            imagePath: 'images/category-cases-v2.png',
            gradient: 'linear-gradient(125deg, #0F172A 0%, #1E293B 100%)'
        },
        {
            id: 'banner-power',
            tag: '65W GAN POWER',
            title: 'Super Fast Charging Fest',
            subtitle: 'GaN Chargers & 100W Braided Cables • Up to 67% OFF',
            ctaText: 'Explore Chargers',
            targetCategory: 'Fast Chargers',
            imagePath: 'images/category-charging-v2.png',
            gradient: 'linear-gradient(125deg, #7F1D1D 0%, #E60000 100%)'
        },
        {
            id: 'banner-pickup',
            tag: '15-MIN STORE PICKUP',
            title: 'Old Gajuwaka Express',
            subtitle: 'Order in browser, pick up in 15 mins • Free Glass Fit',
            ctaText: 'Browse Gadgets',
            targetCategory: 'Smart Gadgets',
            imagePath: 'images/category-smart-v2.png',
            gradient: 'linear-gradient(125deg, #1E3A8A 0%, #2874F0 100%)'
        }
    ];

    const BUDGET_CHIPS = [
        { label: 'All Deals', maxPrice: null, minDiscount: null },
        { label: 'Under ₹299', maxPrice: 299, minDiscount: null },
        { label: 'Under ₹499', maxPrice: 499, minDiscount: null },
        { label: 'Under ₹999', maxPrice: 999, minDiscount: null },
        { label: '40%+ OFF', maxPrice: null, minDiscount: 40 }
    ];

    const SORT_OPTIONS = [
        { id: 'featured', label: 'Featured' },
        { id: 'price_asc', label: 'Price: Low to High' },
        { id: 'price_desc', label: 'Price: High to Low' },
        { id: 'discount_desc', label: 'Highest Discount' },
        { id: 'rating_desc', label: 'Top Rated' }
    ];

    const POPULAR_SEARCHES = ['MagSafe Case', '65W GaN', 'Privacy Glass', 'Smart Watch', 'Neckband', 'Type-C Cable', 'Car Mount', 'Mini Printer'];

    class MKartMobileApp {
        constructor() {
            this.isProductPage = Boolean(document.getElementById('productDetailRoot'));
            if (this.isProductPage) {
                if (window.matchMedia('(max-width: 768px)').matches) {
                    document.body.classList.add('mka-product-page');
                }
                return;
            }

            this.mql = window.matchMedia('(max-width: 768px)');
            this.mounted = false;
            const restored = this.loadPersistedNavState();
            this.activeTab = restored.activeTab; // home | categories | trending | bag | account
            this.accountSubTab = restored.accountSubTab; // orders | wishlist | addresses
            this.homeCategory = 'All';
            this.catTabSelected = 'All';
            this.catBudgetIdx = 0;
            this.searchQuery = '';
            this.maxPrice = null;
            this.minDiscount = null;
            this.inStockOnly = false;
            this.sortBy = 'featured';
            this.heroIndex = 0;
            this.heroTimer = null;
            this._heroSnapRestoreTimer = null;
            this._lastHeroBannersSig = '';
            this.selectedPincode = localStorage.getItem('mkart_mob_pincode') || '530026';
            this.recentSearches = this.loadRecentSearches();
            this.detailProduct = null;
            this.detailImgIndex = 0;
            this.detailPincode = this.selectedPincode;
            this.detailPincodeCheckResult = null;
            this.trackPhoneInput = '';

            this.handleViewportChange();
            window.addEventListener('mkart:store-updated', () => {
                if (!this.mql.matches || !this.mounted) return;
                const activeTag = document.activeElement ? document.activeElement.tagName : '';
                if (this.activeTab === 'home' && !this.searchQuery && activeTag !== 'INPUT' && activeTag !== 'TEXTAREA') {
                    const nextSig = JSON.stringify(this.getHeroBanners());
                    if (nextSig !== this._lastHeroBannersSig) {
                        this.renderViewport();
                    }
                }
            });
            if (typeof this.mql.addEventListener === 'function') {
                this.mql.addEventListener('change', () => this.handleViewportChange());
            } else if (typeof this.mql.addListener === 'function') {
                this.mql.addListener(() => this.handleViewportChange());
            }
        }

        loadPersistedNavState() {
            const validTabs = ['home', 'categories', 'trending', 'bag', 'account'];
            const validSub = ['orders', 'wishlist', 'addresses'];
            let activeTab = 'home';
            let accountSubTab = 'orders';
            try {
                const raw = sessionStorage.getItem('mkart_mob_nav_state_v1');
                if (raw) {
                    const parsed = JSON.parse(raw);
                    if (validTabs.includes(parsed?.activeTab)) activeTab = parsed.activeTab;
                    if (validSub.includes(parsed?.accountSubTab)) accountSubTab = parsed.accountSubTab;
                }
                const hash = (window.location.hash || '').replace(/^#/, '').toLowerCase();
                if (hash === 'loyalty') {
                    activeTab = 'account';
                } else if (validTabs.includes(hash)) {
                    activeTab = hash;
                } else if (validSub.includes(hash)) {
                    activeTab = 'account';
                    accountSubTab = hash;
                }
            } catch (_) {}
            return { activeTab, accountSubTab };
        }

        persistNavState(updateHash = true) {
            try {
                sessionStorage.setItem('mkart_mob_nav_state_v1', JSON.stringify({
                    activeTab: this.activeTab,
                    accountSubTab: this.accountSubTab
                }));
                if (this.mql?.matches && updateHash && !window.mkartMobileLoyalty?.fullOpen && !window.mkartMobileLoyalty?.checkinOpen) {
                    const targetHash = `#${this.activeTab}`;
                    if (window.location.hash !== targetHash || !window.history.state?.mkaTab) {
                        window.history.replaceState({
                            mkaTab: this.activeTab,
                            mkaSub: this.accountSubTab,
                            homeCategory: this.homeCategory,
                            searchQuery: this.searchQuery
                        }, '', `${window.location.pathname}${window.location.search}${targetHash}`);
                    }
                }
            } catch (_) {}
        }

        pushMobileHistory(extraState = {}, hashOverride = null) {
            if (!this.mql?.matches || typeof window.history?.pushState !== 'function') return;
            try {
                const state = {
                    mkaTab: this.activeTab,
                    mkaSub: this.accountSubTab,
                    homeCategory: this.homeCategory,
                    searchQuery: this.searchQuery,
                    ...extraState
                };
                const targetHash = hashOverride || `#${state.mkaTab}`;
                window.history.pushState(state, '', `${window.location.pathname}${window.location.search}${targetHash}`);
            } catch (_) {}
        }

        initMobileHistoryBase() {
            if (!this.mql?.matches || typeof window.history?.replaceState !== 'function') return;
            try {
                const loy = window.mkartMobileLoyalty;
                if (loy?.fullOpen) {
                    if (window.history.state?.mkaModal !== 'loyalty') {
                        window.history.replaceState({
                            mkaTab: 'account',
                            mkaSub: this.accountSubTab,
                            homeCategory: this.homeCategory,
                            searchQuery: this.searchQuery
                        }, '', `${window.location.pathname}${window.location.search}#account`);
                        window.history.pushState({
                            mkaTab: 'account',
                            mkaSub: this.accountSubTab,
                            mkaModal: 'loyalty'
                        }, '', `${window.location.pathname}${window.location.search}#loyalty`);
                    }
                    return;
                }
                if (loy?.checkinOpen) {
                    if (window.history.state?.mkaModal !== 'checkin') {
                        window.history.replaceState({
                            mkaTab: 'account',
                            mkaSub: this.accountSubTab
                        }, '', `${window.location.pathname}${window.location.search}#account`);
                        window.history.pushState({
                            mkaTab: 'account',
                            mkaModal: 'checkin'
                        }, '', `${window.location.pathname}${window.location.search}?loyalty=checkin`);
                    }
                    return;
                }
                if (!window.history.state?.mkaTab) {
                    window.history.replaceState({
                        mkaTab: this.activeTab,
                        mkaSub: this.accountSubTab,
                        homeCategory: this.homeCategory,
                        searchQuery: this.searchQuery
                    }, '', `${window.location.pathname}${window.location.search}#${this.activeTab}`);
                }
            } catch (_) {}
        }

        esc(str) {
            return String(str || '')
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;');
        }

        fmtPrice(val) {
            return `₹${Math.round(Number(val || 0)).toLocaleString('en-IN')}`;
        }

        getHeroBanners() {
            const remote = window.MKartOrder?.storeConfig?.hero_banners;
            if (Array.isArray(remote) && remote.length > 0) {
                return remote.filter(b => b && (String(b.imagePath || '').trim() || String(b.title || '').trim()));
            }
            return DEFAULT_BANNERS;
        }

        getImg(p) {
            if (!p) return 'images/category-cases-v2.png';
            if (p.specs && Array.isArray(p.specs.images) && p.specs.images[0]) return p.specs.images[0];
            if (Array.isArray(p.images) && p.images[0]) return p.images[0];
            return p.image || 'images/category-cases-v2.png';
        }

        getGallery(p) {
            const raw = [];
            if (p?.specs && Array.isArray(p.specs.images)) raw.push(...p.specs.images);
            if (Array.isArray(p?.images)) raw.push(...p.images);
            if (p?.image) raw.push(p.image);
            const uniq = Array.from(new Set(raw.filter(x => typeof x === 'string' && x.trim().length > 0)));
            return uniq.length ? uniq : ['images/category-cases-v2.png'];
        }

        getDiscount(p) {
            if (!p) return 0;
            if (p.discount_percent !== undefined && p.discount_percent !== null) return Math.max(0, Number(p.discount_percent) || 0);
            const mrp = Number(p.mrp || 0);
            const sp = Number(p.selling_price || 0);
            return mrp > sp && mrp > 0 ? Math.round(((mrp - sp) / mrp) * 100) : 0;
        }

        getProducts() {
            const list = window.mkartCatalog?.products;
            return Array.isArray(list) ? list : [];
        }

        getOrder() {
            return window.MKartOrder || null;
        }

        loadRecentSearches() {
            try {
                const raw = localStorage.getItem('mkart_mob_recent_searches');
                const parsed = raw ? JSON.parse(raw) : [];
                return Array.isArray(parsed) ? parsed.slice(0, 8) : [];
            } catch (_) {
                return [];
            }
        }

        saveRecentSearch(q) {
            const clean = String(q || '').trim();
            if (!clean) return;
            this.recentSearches = [clean, ...this.recentSearches.filter(x => x.toLowerCase() !== clean.toLowerCase())].slice(0, 8);
            try {
                localStorage.setItem('mkart_mob_recent_searches', JSON.stringify(this.recentSearches));
            } catch (_) {}
        }

        pincodeEstimate(pin) {
            const clean = String(pin || '').replace(/\D/g, '').slice(0, 6);
            const ord = this.getOrder();
            const info = ord?.getDeliveryFeeInfo
                ? ord.getDeliveryFeeInfo(clean, 'HOME_DELIVERY')
                : { fee: 99, isLocalFree: false };
            if (clean.length !== 6) {
                return { valid: false, isExpress: false, shortText: 'Enter 6-digit PIN', detail: 'Enter a valid 6-digit PIN code to check delivery charges.' };
            }
            if (clean.startsWith('530')) {
                return { valid: true, isExpress: true, shortText: `Delivery to ${clean} • ₹${info.fee}`, detail: `Delivering to ${clean} • ₹${info.fee} delivery charge applies.` };
            }
            const isAp = ord?.isApPincode ? ord.isApPincode(clean) : (Number(clean) >= 515000 && Number(clean) <= 535999);
            if (isAp) {
                return { valid: true, isExpress: false, shortText: `Delivery to ${clean} • ₹${info.fee}`, detail: `Delivering to ${clean} • ₹${info.fee} delivery charge applies (1–3 days).` };
            }
            return { valid: true, isExpress: false, shortText: `Delivery to ${clean} • ₹${info.fee}`, detail: `Delivering to ${clean} • ₹${info.fee} delivery charge applies (2–5 business days).` };
        }

        handleViewportChange() {
            if (this.mql.matches) {
                document.body.classList.add('mka-active');
                if (!this.mounted) {
                    this.mountShell();
                } else {
                    this.renderAll();
                }
            } else {
                document.body.classList.remove('mka-active');
                this.stopHeroTimer();
            }
        }

        mountShell() {
            if (this.mounted) return;
            this.mounted = true;

            const loyaltyActive = Boolean(window.mkartMobileLoyalty?.checkinOpen || window.mkartMobileLoyalty?.fullOpen);
            const showSplash = !loyaltyActive && !sessionStorage.getItem('mk_mob_splash_done');
            const html = `
                ${showSplash ? `
                    <div id="mkMobSplash" role="dialog" aria-label="Launching MKart Store">
                        <div class="mka-splash-center">
                            <div class="mka-splash-logo-card">
                                <img src="images/icon-192.png" alt="MKart Store">
                            </div>
                            <div class="mka-splash-brand">Mkart<span>.</span></div>
                        </div>
                        <div class="mka-splash-footer">
                            <small>Welcome to</small>
                            <strong>MKart Mobile Accessories &amp; Gadgets</strong>
                        </div>
                    </div>
                ` : ''}

                <div id="mkMobAppRoot" aria-label="MKart Mobile Store App">
                    <header class="mka-topbar">
                        <div class="mka-topbar-brand" id="mkaBrandHomeBtn" style="cursor:pointer;">
                            <img src="images/icon-192.png" alt="MKart" class="mka-topbar-icon">
                            <div class="mka-topbar-titles">
                                <div class="mka-topbar-logo">Mkart<span>.</span></div>
                                <div class="mka-topbar-sub">Mobile Accessories &amp; Gadgets</div>
                            </div>
                        </div>
                        <div class="mka-topbar-actions">
                            <button type="button" class="mka-icon-btn" id="mkaOpenSearchBtn" aria-label="Search accessories">
                                <i class="fa-solid fa-magnifying-glass"></i>
                            </button>
                            <button type="button" class="mka-icon-btn" id="mkaTopWishBtn" aria-label="Open wishlist">
                                <i class="fa-regular fa-heart" id="mkaTopWishIcon"></i>
                                <span class="mka-pill-badge" id="mkaTopWishBadge" style="display:none;">0</span>
                            </button>
                        </div>
                    </header>

                    <main id="mkaViewport" class="mka-viewport"></main>

                    <nav class="mka-bottom-nav" aria-label="Mobile store navigation">
                        <button type="button" class="mka-nav-btn is-active" data-mka-tab="home">
                            <div class="mka-nav-icon-wrap"><i class="fa-solid fa-house"></i></div>
                            <span class="mka-nav-lbl">Home</span>
                        </button>
                        <button type="button" class="mka-nav-btn" data-mka-tab="categories">
                            <div class="mka-nav-icon-wrap"><i class="fa-solid fa-layer-group"></i></div>
                            <span class="mka-nav-lbl">Categories</span>
                        </button>
                        <button type="button" class="mka-nav-btn" data-mka-tab="trending">
                            <div class="mka-nav-icon-wrap"><i class="fa-solid fa-fire"></i></div>
                            <span class="mka-nav-lbl">Trending</span>
                        </button>
                        <button type="button" class="mka-nav-btn" data-mka-tab="bag">
                            <div class="mka-nav-icon-wrap">
                                <i class="fa-solid fa-bag-shopping"></i>
                                <span class="mka-nav-bag-badge" id="mkaNavBagBadge" style="display:none;">0</span>
                            </div>
                            <span class="mka-nav-lbl">Bag</span>
                        </button>
                        <button type="button" class="mka-nav-btn" data-mka-tab="account">
                            <div class="mka-nav-icon-wrap"><i class="fa-solid fa-user"></i></div>
                            <span class="mka-nav-lbl">Account</span>
                        </button>
                    </nav>
                </div>

                <div id="mkMobSearchOverlay" aria-hidden="true"></div>
                <div id="mkMobDetailView" aria-hidden="true"></div>
                <div id="mkMobSheetBackdrop" class="mka-sheet-backdrop" aria-hidden="true"></div>
            `;

            document.body.insertAdjacentHTML('beforeend', html);

            if (showSplash) {
                const splash = document.getElementById('mkMobSplash');
                const hideSplash = () => {
                    sessionStorage.setItem('mk_mob_splash_done', '1');
                    if (splash) {
                        splash.classList.add('is-hidden');
                        setTimeout(() => splash.remove(), 380);
                    }
                };
                setTimeout(hideSplash, 1150);
                splash?.addEventListener('click', hideSplash);
            }

            this.initMobileHistoryBase();
            this.bindGlobalShellEvents();
            this.renderAll();
            if (window.mkartMobileLoyalty?.checkinOpen) {
                window.mkartMobileLoyalty.renderCheckinView();
            } else if (window.mkartMobileLoyalty?.fullOpen) {
                window.mkartMobileLoyalty.renderFullView();
            }
        }

        bindGlobalShellEvents() {
            document.getElementById('mkaBrandHomeBtn')?.addEventListener('click', () => this.switchTab('home'));
            document.getElementById('mkaOpenSearchBtn')?.addEventListener('click', () => this.openSearchOverlay());
            document.getElementById('mkaTopWishBtn')?.addEventListener('click', () => {
                this.accountSubTab = 'wishlist';
                this.switchTab('account');
            });

            document.querySelectorAll('[data-mka-tab]').forEach(btn => {
                btn.addEventListener('click', () => this.switchTab(btn.getAttribute('data-mka-tab')));
            });

            document.getElementById('mkMobSheetBackdrop')?.addEventListener('click', (e) => {
                if (e.target.id === 'mkMobSheetBackdrop') this.closeBottomSheet();
            });

            window.addEventListener('mkart:products-updated', () => this.renderAll());
            window.addEventListener('mkart:store-updated', () => this.renderAll());
            window.addEventListener('mkart:pill-action', (e) => this.handlePillTarget(e.detail?.targetType));

            window.addEventListener('popstate', (event) => {
                if (!this.mql?.matches) return;
                const st = (event && event.state) || {};
                const loy = window.mkartMobileLoyalty;

                const sheetOpen = document.getElementById('mkMobSheetBackdrop')?.classList.contains('is-open');
                if (sheetOpen && st.mkaModal !== 'sheet') {
                    this.closeBottomSheet(false);
                }

                const credOpen = document.getElementById('mkMobCredModal')?.classList.contains('is-open');
                if (credOpen && st.mkaModal !== 'cred') {
                    loy?.closeCredModal?.(false);
                }

                if (loy?.checkinOpen && st.mkaModal !== 'checkin') {
                    loy.closeCheckinView(false, false);
                }

                if (loy?.fullOpen && st.mkaModal !== 'loyalty' && st.mkaModal !== 'cred') {
                    loy.closeFullView(false, false);
                } else if (st.mkaModal === 'loyalty' && loy && !loy.fullOpen) {
                    loy.openFullView(false);
                }

                const detailOpen = document.getElementById('mkMobDetailView')?.classList.contains('is-open');
                if (detailOpen && st.mkaModal !== 'detail') {
                    this.closeProductDetail(false);
                }

                const searchOpen = document.getElementById('mkMobSearchOverlay')?.classList.contains('is-open');
                if (searchOpen && st.mkaModal !== 'search') {
                    this.closeSearchOverlay(false);
                }

                const checkoutDlg = document.getElementById('mkCheckoutDialog');
                const ord = this.getOrder();
                if (checkoutDlg?.open) {
                    if (st.mkaModal !== 'checkout') {
                        checkoutDlg._mkaFromPop = true;
                        checkoutDlg.close();
                    } else if (st.step === 1 && ord && ord.checkoutStep === 2) {
                        ord.stopUpiTicker();
                        ord.upiPaymentCompleted = false;
                        ord.upiStartedAtMs = 0;
                        ord.checkoutStep = 1;
                        ord.renderCheckout();
                    }
                }

                if (st.mkaTab) {
                    const nextHomeCat = st.homeCategory || 'All';
                    const nextSearch = st.searchQuery || '';
                    const nextSub = st.mkaSub || this.accountSubTab;
                    const changed = st.mkaTab !== this.activeTab || nextSub !== this.accountSubTab || nextHomeCat !== this.homeCategory || nextSearch !== this.searchQuery;
                    this.homeCategory = nextHomeCat;
                    this.searchQuery = nextSearch;
                    if (changed) {
                        this.switchTab(st.mkaTab, { pushHistory: false, subTab: nextSub });
                    }
                }
            });
        }

        handlePillTarget(targetType) {
            const raw = String(targetType || '').trim();
            if (!raw) return;
            this.closeProductDetail(false);
            this.closeSearchOverlay(false);

            if (raw === 'orders') {
                this.accountSubTab = 'orders';
                this.switchTab('account');
                return;
            }
            if (raw === 'wishlist') {
                this.accountSubTab = 'wishlist';
                this.switchTab('account');
                return;
            }
            if (raw.startsWith('tab:')) {
                const tab = raw.slice(4).trim();
                this.switchTab(['home', 'categories', 'trending', 'bag', 'account'].includes(tab) ? tab : 'home');
                return;
            }
            if (raw.startsWith('category:')) {
                this.homeCategory = raw.slice(9).trim() || 'All';
                this.switchTab('home');
                return;
            }
            if (raw.startsWith('coupon:')) {
                const code = raw.slice(7).trim().toUpperCase();
                const ord = this.getOrder();
                if (ord && code) {
                    ord.appliedCoupon = code;
                    try { localStorage.setItem('mkart_web_coupon_v1', code); } catch (_) {}
                }
                this.switchTab('bag');
                return;
            }
            if (raw.startsWith('product:')) {
                const pid = raw.slice(8).trim();
                if (pid) this.openProductDetailById(pid);
                return;
            }
            this.switchTab('home');
        }

        switchTab(tab, opts = {}) {
            if (!tab) return;
            const prevTab = this.activeTab;
            const prevSub = this.accountSubTab;
            this.activeTab = tab;
            if (opts.subTab) {
                this.accountSubTab = opts.subTab;
            }
            const changed = prevTab !== tab || (opts.subTab && prevSub !== opts.subTab);
            if (opts.pushHistory !== false && changed) {
                this.pushMobileHistory({}, `#${tab}`);
                this.persistNavState(false);
            } else {
                this.persistNavState(true);
            }
            if (tab === 'account') {
                const ord = this.getOrder();
                const loyaltyPhone = window.mkartMobileLoyalty?.phone || '';
                const phone = String(loyaltyPhone || this.trackPhoneInput || ord?.trackPhoneQuery || (ord?.addresses?.[0]?.phone) || (ord?.localOrders?.[0]?.phone) || '').replace(/\D/g, '').slice(-10);
                const fetchSummary = (p) => {
                    if (!/^\d{10}$/.test(p)) return Promise.resolve();
                    if (typeof ord?.fetchCloudOrderSummariesByPhone === 'function') return ord.fetchCloudOrderSummariesByPhone(p, false);
                    if (typeof ord?.fetchCloudOrdersByPhone === 'function') return ord.fetchCloudOrdersByPhone(p, false);
                    return Promise.resolve();
                };
                if (typeof ord?.syncLocalOrdersWithCloud === 'function') {
                    ord.syncLocalOrdersWithCloud().then(() => fetchSummary(phone)).then(() => this.renderViewport());
                } else if (/^\d{10}$/.test(phone)) {
                    fetchSummary(phone).then(() => this.renderViewport());
                }
            }
            this.updateNavIndicators();
            this.renderViewport();
            const vp = document.getElementById('mkaViewport');
            if (vp) vp.scrollTop = 0;
        }

        updateNavIndicators() {
            document.querySelectorAll('[data-mka-tab]').forEach(btn => {
                btn.classList.toggle('is-active', btn.getAttribute('data-mka-tab') === this.activeTab);
            });

            const ord = this.getOrder();
            const bagCount = (ord?.cart || []).reduce((s, i) => s + Number(i.quantity || 1), 0);
            const wishCount = (ord?.wishlist || []).length;

            const bagBadge = document.getElementById('mkaNavBagBadge');
            if (bagBadge) {
                bagBadge.textContent = bagCount;
                bagBadge.style.display = bagCount > 0 ? 'inline-flex' : 'none';
            }

            const wishBadge = document.getElementById('mkaTopWishBadge');
            const wishIcon = document.getElementById('mkaTopWishIcon');
            if (wishBadge) {
                wishBadge.textContent = wishCount;
                wishBadge.style.display = wishCount > 0 ? 'inline-flex' : 'none';
            }
            if (wishIcon) {
                wishIcon.className = wishCount > 0 ? 'fa-solid fa-heart' : 'fa-regular fa-heart';
                wishIcon.style.color = wishCount > 0 ? '#FF3F6C' : '#FFFFFF';
            }
        }

        renderAll() {
            if (!this.mql.matches || !this.mounted) return;
            this.updateNavIndicators();
            this.renderViewport();
            if (document.getElementById('mkMobDetailView')?.classList.contains('is-open') && this.detailProduct) {
                this.renderProductDetail();
            }
        }

        filterProducts({ category = 'All', query = '', maxPrice = null, minDiscount = null, inStockOnly = false, sortBy = 'featured' } = {}) {
            let list = [...this.getProducts()];
            if (category && category !== 'All') {
                list = list.filter(p => String(p.category || '').toLowerCase() === category.toLowerCase());
            }
            if (query) {
                const q = query.toLowerCase();
                list = list.filter(p => {
                    const hl = Array.isArray(p.highlights) ? p.highlights.join(' ') : '';
                    return (
                        String(p.title || '').toLowerCase().includes(q) ||
                        String(p.brand || '').toLowerCase().includes(q) ||
                        String(p.category || '').toLowerCase().includes(q) ||
                        String(p.description || '').toLowerCase().includes(q) ||
                        hl.toLowerCase().includes(q)
                    );
                });
            }
            if (maxPrice !== null) {
                list = list.filter(p => Number(p.selling_price || 0) <= maxPrice);
            }
            if (minDiscount !== null) {
                list = list.filter(p => this.getDiscount(p) >= minDiscount);
            }
            if (inStockOnly) {
                list = list.filter(p => p.stock_status !== 'out_of_stock');
            }

            if (sortBy === 'price_asc') list.sort((a, b) => Number(a.selling_price || 0) - Number(b.selling_price || 0));
            else if (sortBy === 'price_desc') list.sort((a, b) => Number(b.selling_price || 0) - Number(a.selling_price || 0));
            else if (sortBy === 'discount_desc') list.sort((a, b) => this.getDiscount(b) - this.getDiscount(a));
            else if (sortBy === 'rating_desc') list.sort((a, b) => Number(b.rating || 4.5) - Number(a.rating || 4.5));

            return list;
        }

        renderProductCard(p) {
            const ord = this.getOrder();
            const isOut = p.stock_status === 'out_of_stock';
            const liked = ord ? ord.isWishlisted(p.id) : false;
            const cartItem = ord ? ord.cart.find(c => c.productId === p.id) : null;
            const inQty = cartItem ? Number(cartItem.quantity || 1) : 0;
            const disc = this.getDiscount(p);
            const mrp = Number(p.mrp || 0);
            const price = Number(p.selling_price || 0);

            return `
                <article class="mka-prod-card" data-mka-card="${this.esc(p.id)}">
                    <div class="mka-prod-media" data-mka-open="${this.esc(p.id)}">
                        <img src="${this.esc(this.getImg(p))}" alt="${this.esc(p.title)}" loading="lazy">
                        ${isOut ? '<span class="mka-oos-tag">OUT OF STOCK</span>' : ''}
                        <button type="button" class="mka-heart-btn ${liked ? 'is-liked' : ''}" data-mka-wish="${this.esc(p.id)}" aria-label="Wishlist">
                            <i class="${liked ? 'fa-solid' : 'fa-regular'} fa-heart"></i>
                        </button>
                    </div>
                    <div class="mka-prod-body">
                        <div class="mka-prod-title" data-mka-open="${this.esc(p.id)}">${this.esc(p.title)}</div>
                        <div class="mka-rating-row">
                            <span class="mka-rating-pill">${Number(p.rating || 4.7).toFixed(1)} <i class="fa-solid fa-star" style="font-size:0.55rem;"></i></span>
                            <span>(${Number(p.rating_count || 50)})</span>
                        </div>
                        <div class="mka-prod-price-row">
                            <span class="mka-price-main">${this.fmtPrice(price)}</span>
                            ${mrp > price ? `<span class="mka-price-mrp">${this.fmtPrice(mrp)}</span>` : ''}
                            ${disc > 0 ? `<span class="mka-price-off">${disc}% OFF</span>` : ''}
                        </div>
                        <div class="mka-card-cta">
                            ${isOut ? `
                                <button type="button" class="mka-btn-bag is-out" disabled>
                                    <i class="fa-solid fa-ban"></i> Sold Out
                                </button>
                            ` : (inQty > 0 ? `
                                <div class="mka-card-stepper">
                                    <button type="button" data-mka-dec="${this.esc(p.id)}" aria-label="Decrease">−</button>
                                    <span>In Bag (${inQty})</span>
                                    <button type="button" data-mka-inc="${this.esc(p.id)}" aria-label="Increase">+</button>
                                </div>
                            ` : `
                                <button type="button" class="mka-btn-bag" data-mka-add="${this.esc(p.id)}">
                                    <i class="fa-solid fa-bag-shopping"></i> Add to Bag
                                </button>
                            `)}
                        </div>
                    </div>
                </article>
            `;
        }

        renderViewport() {
            const vp = document.getElementById('mkaViewport');
            if (!vp) return;
            const prevScroll = vp.scrollTop || 0;
            this.stopHeroTimer();
            vp.classList.toggle('mka-bag-viewport', this.activeTab === 'bag');
            document.body.classList.toggle('mka-on-bag', this.activeTab === 'bag');

            if (this.activeTab === 'home') this.renderHomeTab(vp);
            else if (this.activeTab === 'categories') this.renderCategoriesTab(vp);
            else if (this.activeTab === 'trending') this.renderTrendingTab(vp);
            else if (this.activeTab === 'bag') this.renderBagTab(vp);
            else this.renderAccountTab(vp);

            if (prevScroll > 0) {
                vp.scrollTop = prevScroll;
            }
        }

        // ------------------------------------------------------------------
        // TAB 1: HOME
        // ------------------------------------------------------------------
        renderHomeTab(vp) {
            const ord = this.getOrder();
            const cfg = ord?.storeConfig || {};
            const all = this.getProducts();
            const showHeroSections = !this.searchQuery && this.homeCategory === 'All' && this.maxPrice === null && this.minDiscount === null && !this.inStockOnly;
            const filtered = this.filterProducts({
                category: this.homeCategory,
                query: this.searchQuery,
                maxPrice: this.maxPrice,
                minDiscount: this.minDiscount,
                inStockOnly: this.inStockOnly,
                sortBy: this.sortBy
            });
            const flashDeals = all
                .filter(p => p.stock_status !== 'out_of_stock' && this.getDiscount(p) >= 40)
                .slice(0, 8);
            const sortLabel = SORT_OPTIONS.find(s => s.id === this.sortBy)?.label || 'Featured';
            const hasFilters = Boolean(this.searchQuery || this.homeCategory !== 'All' || this.maxPrice !== null || this.minDiscount !== null || this.inStockOnly || this.sortBy !== 'featured');

            const heroBanners = this.getHeroBanners();
            this._lastHeroBannersSig = JSON.stringify(heroBanners);
            if (this.heroIndex >= heroBanners.length) this.heroIndex = 0;

            vp.innerHTML = `
                <div class="mka-stack">
                    ${this.searchQuery ? `
                        <div class="mka-card-row" style="border-color: rgba(230,0,0,0.35);">
                            <i class="fa-solid fa-magnifying-glass" style="color:#E60000;"></i>
                            <span style="flex:1; font-size:0.78rem; font-weight:700;">Results for "${this.esc(this.searchQuery)}"</span>
                            <button type="button" id="mkaClearSearchBtn" style="border:none; background:transparent; color:#E60000; font-weight:800; font-size:0.75rem;">Clear</button>
                        </div>
                    ` : ''}

                    ${showHeroSections ? `
                        <!-- Hero Deal Carousel -->
                        <div class="mka-hero-wrap">
                            <div class="mka-hero-track" id="mkaHeroTrack">
                                ${heroBanners.map(b => {
                                    const hasTitle = String(b.title || '').trim().length > 0;
                                    const hasSub = String(b.subtitle || '').trim().length > 0;
                                    const isImageOnly = Boolean(b.imageOnly) || (!hasTitle && !hasSub);
                                    const bgStyle = b.gradient
                                        ? b.gradient
                                        : (b.gradientStartHex && b.gradientEndHex
                                            ? `linear-gradient(125deg, #${Number(b.gradientStartHex).toString(16).slice(-6).padStart(6, '0')} 0%, #${Number(b.gradientEndHex).toString(16).slice(-6).padStart(6, '0')} 100%)`
                                            : 'linear-gradient(125deg, #0F172A 0%, #1E293B 100%)');
                                    if (isImageOnly) {
                                        return `
                                            <div class="mka-hero-card mka-hero-card--image-only" data-mka-hero-cat="${this.esc(b.targetCategory || 'All')}">
                                                <img src="${this.esc(b.imagePath || 'images/category-cases-v2.png')}" alt="Offer Banner" class="mka-hero-banner-full">
                                            </div>
                                        `;
                                    }
                                    return `
                                        <div class="mka-hero-card" style="background: ${bgStyle};" data-mka-hero-cat="${this.esc(b.targetCategory || 'All')}">
                                            <div style="flex:1; min-width:0;">
                                                ${b.tag ? `<span class="mka-hero-tag">${this.esc(b.tag)}</span>` : ''}
                                                <div class="mka-hero-title">${this.esc(b.title)}</div>
                                                <div class="mka-hero-sub">${this.esc(b.subtitle)}</div>
                                                <span class="mka-hero-cta">${this.esc(b.ctaText || 'Shop Now')} <i class="fa-solid fa-arrow-right" style="font-size:0.65rem;"></i></span>
                                            </div>
                                            <img src="${this.esc(b.imagePath || 'images/category-cases-v2.png')}" alt="${this.esc(b.title)}" class="mka-hero-img">
                                        </div>
                                    `;
                                }).join('')}
                            </div>
                            ${heroBanners.length > 1 ? `
                                <div class="mka-hero-dots" id="mkaHeroDots">
                                    ${heroBanners.map((_, i) => `<span class="mka-hero-dot ${i === 0 ? 'is-active' : ''}"></span>`).join('')}
                                </div>
                            ` : ''}
                        </div>
                    ` : ''}

                    ${showHeroSections && flashDeals.length ? `
                        <!-- Flash Deals Rail -->
                        <div>
                            <div class="mka-section-head" style="margin-bottom:7px;">
                                <div class="mka-section-title"><i class="fa-solid fa-bolt" style="color:#E60000;"></i> Top Steal Deals</div>
                                <button type="button" id="mkaFlash40Btn" style="border:none; background:transparent; color:#E60000; font-size:0.75rem; font-weight:800;">40%+ OFF</button>
                            </div>
                            <div class="mka-h-rail">
                                ${flashDeals.map(p => `
                                    <div class="mka-rail-card" data-mka-open="${this.esc(p.id)}">
                                        <div class="mka-rail-img-box">
                                            <img src="${this.esc(this.getImg(p))}" alt="${this.esc(p.title)}" loading="lazy">
                                        </div>
                                        <div class="mka-prod-title">${this.esc(p.title)}</div>
                                        <div class="mka-prod-price-row">
                                            <span class="mka-price-main">${this.fmtPrice(p.selling_price)}</span>
                                            <span class="mka-price-off">${this.getDiscount(p)}% OFF</span>
                                        </div>
                                    </div>
                                `).join('')}
                            </div>
                        </div>
                    ` : ''}

                    <!-- Budget Quick Pills -->
                    <div class="mka-chips-row">
                        ${BUDGET_CHIPS.map((b, i) => {
                            const active = this.maxPrice === b.maxPrice && this.minDiscount === b.minDiscount;
                            return `<button type="button" class="mka-chip ${active ? 'is-active' : ''}" data-mka-home-budget="${i}">${this.esc(b.label)}</button>`;
                        }).join('')}
                    </div>

                    <!-- Explore Header + Sort Trigger -->
                    <div class="mka-section-head">
                        <div>
                            <div class="mka-section-title">${this.esc(this.homeCategory === 'All' ? 'Explore Accessories' : this.homeCategory)}</div>
                            <div style="font-size:0.7rem; color:#64748B;">${filtered.length} items &bull; ${this.esc(sortLabel)}</div>
                        </div>
                        <div style="display:flex; gap:6px; align-items:center;">
                            ${hasFilters ? `<button type="button" id="mkaResetHomeBtn" style="border:1px solid #FECACA; background:#FFF1F2; color:#E60000; border-radius:8px; padding:5px 9px; font-size:0.72rem; font-weight:800;">Reset</button>` : ''}
                            <button type="button" id="mkaOpenSortFilterBtn" style="border:1px solid #E2E8F0; background:#FFFFFF; color:#0F172A; border-radius:8px; padding:6px 10px; font-size:0.74rem; font-weight:800; display:inline-flex; align-items:center; gap:5px;">
                                <i class="fa-solid fa-sliders"></i> Sort &amp; Filter
                            </button>
                        </div>
                    </div>

                    <!-- 2-Column Product Grid -->
                    ${!all.length ? `
                        <div class="mka-panel" style="text-align:center; padding:26px; color:#64748B;">
                            <i class="fa-solid fa-spinner fa-spin" style="font-size:1.5rem; color:#E60000;"></i>
                            <div style="margin-top:8px; font-weight:700;">Loading MKart Store catalog...</div>
                        </div>
                    ` : (!filtered.length ? `
                        <div class="mka-panel" style="text-align:center; padding:22px;">
                            <strong style="font-size:0.95rem; color:#0F172A;">No matching accessories found</strong>
                            <p style="font-size:0.78rem; color:#64748B; margin:6px 0 12px;">Clear search or budget filters to view all products.</p>
                            <button type="button" id="mkaEmptyResetBtn" class="mka-detail-btn-primary" style="padding:9px 18px;">Show All Products</button>
                        </div>
                    ` : `
                        <div class="mka-grid-2col">
                            ${filtered.map(p => this.renderProductCard(p)).join('')}
                        </div>
                    `)}
                </div>
            `;

            this.bindCommonCardEvents(vp);
            this.bindHomeEvents(vp);
        }

        bindHomeEvents(vp) {
            document.getElementById('mkaClearSearchBtn')?.addEventListener('click', () => {
                this.searchQuery = '';
                this.renderViewport();
            });
            document.getElementById('mkaFlash40Btn')?.addEventListener('click', () => {
                this.maxPrice = null;
                this.minDiscount = 40;
                this.renderViewport();
            });
            document.getElementById('mkaResetHomeBtn')?.addEventListener('click', () => this.resetHomeFilters());
            document.getElementById('mkaEmptyResetBtn')?.addEventListener('click', () => this.resetHomeFilters());
            document.getElementById('mkaOpenSortFilterBtn')?.addEventListener('click', () => this.openFilterSheet());

            vp.querySelectorAll('[data-mka-hero-cat]').forEach(card => {
                card.addEventListener('click', () => {
                    const nextCat = card.getAttribute('data-mka-hero-cat') || 'All';
                    if (nextCat !== this.homeCategory) {
                        this.homeCategory = nextCat;
                        this.pushMobileHistory({}, '#home');
                    }
                    this.renderViewport();
                });
            });

            vp.querySelectorAll('[data-mka-home-cat]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const nextCat = btn.getAttribute('data-mka-home-cat') || 'All';
                    if (nextCat !== this.homeCategory) {
                        this.homeCategory = nextCat;
                        this.pushMobileHistory({}, '#home');
                    }
                    this.renderViewport();
                });
            });

            vp.querySelectorAll('[data-mka-home-budget]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const chip = BUDGET_CHIPS[Number(btn.getAttribute('data-mka-home-budget'))];
                    if (!chip) return;
                    this.maxPrice = chip.maxPrice;
                    this.minDiscount = chip.minDiscount;
                    this.renderViewport();
                });
            });

            const track = document.getElementById('mkaHeroTrack');
            const dots = Array.from(document.querySelectorAll('#mkaHeroDots .mka-hero-dot'));
            const cards = track ? Array.from(track.querySelectorAll('.mka-hero-card')) : [];
            if (track && cards.length > 1) {
                let isAutoScrolling = false;
                let touchPaused = false;

                const syncDots = (idx) => {
                    dots.forEach((d, i) => d.classList.toggle('is-active', i === idx));
                };

                const scrollToSlide = (idx, smooth = true) => {
                    if (!cards.length) return;
                    const clamped = ((idx % cards.length) + cards.length) % cards.length;
                    this.heroIndex = clamped;
                    syncDots(clamped);
                    const targetLeft = cards[clamped] ? cards[clamped].offsetLeft : clamped * (track.clientWidth + 10);
                    if (!smooth) {
                        track.scrollLeft = targetLeft;
                        return;
                    }
                    isAutoScrolling = true;
                    clearTimeout(this._heroSnapRestoreTimer);
                    track.style.scrollSnapType = 'none';
                    try {
                        track.scrollTo({ left: targetLeft, behavior: 'smooth' });
                    } catch (_) {
                        track.scrollLeft = targetLeft;
                    }
                    this._heroSnapRestoreTimer = setTimeout(() => {
                        track.style.scrollSnapType = 'x mandatory';
                        isAutoScrolling = false;
                    }, 650);
                };

                if (this.heroIndex > 0 && cards[this.heroIndex]) {
                    requestAnimationFrame(() => scrollToSlide(this.heroIndex, false));
                } else {
                    syncDots(0);
                }

                track.addEventListener('touchstart', () => { touchPaused = true; }, { passive: true });
                track.addEventListener('touchend', () => {
                    setTimeout(() => { touchPaused = false; }, 1200);
                }, { passive: true });

                track.addEventListener('scroll', () => {
                    if (isAutoScrolling || !cards.length) return;
                    const sl = track.scrollLeft;
                    let bestIdx = 0;
                    let bestDist = Infinity;
                    cards.forEach((c, i) => {
                        const dist = Math.abs(c.offsetLeft - sl);
                        if (dist < bestDist) {
                            bestDist = dist;
                            bestIdx = i;
                        }
                    });
                    this.heroIndex = bestIdx;
                    syncDots(bestIdx);
                }, { passive: true });

                dots.forEach((dot, i) => {
                    dot.style.cursor = 'pointer';
                    dot.addEventListener('click', () => scrollToSlide(i, true));
                });

                this.heroTimer = setInterval(() => {
                    if (touchPaused || document.hidden || cards.length < 2) return;
                    scrollToSlide(this.heroIndex + 1, true);
                }, 4000);
            }
        }

        stopHeroTimer() {
            if (this.heroTimer) {
                clearInterval(this.heroTimer);
                this.heroTimer = null;
            }
            if (this._heroSnapRestoreTimer) {
                clearTimeout(this._heroSnapRestoreTimer);
                this._heroSnapRestoreTimer = null;
            }
        }

        resetHomeFilters() {
            this.homeCategory = 'All';
            this.searchQuery = '';
            this.maxPrice = null;
            this.minDiscount = null;
            this.inStockOnly = false;
            this.sortBy = 'featured';
            this.renderViewport();
        }

        // ------------------------------------------------------------------
        // TAB 2: CATEGORIES (Split-Pane Browser)
        // ------------------------------------------------------------------
        renderCategoriesTab(vp) {
            const meta = CATEGORY_META.find(c => c.name === this.catTabSelected) || CATEGORY_META[0];
            const budget = BUDGET_CHIPS[this.catBudgetIdx] || BUDGET_CHIPS[0];
            const list = this.filterProducts({
                category: this.catTabSelected,
                maxPrice: budget.maxPrice,
                minDiscount: budget.minDiscount
            });

            vp.innerHTML = `
                <div class="mka-cat-split">
                    <aside class="mka-cat-rail" aria-label="Product categories">
                        ${CATEGORY_META.map(c => `
                            <button type="button" class="mka-rail-tab ${this.catTabSelected === c.name ? 'is-active' : ''}" data-mka-cat-rail="${this.esc(c.name)}">
                                <div class="mka-cat-circle">
                                    <img src="${this.esc(c.img)}" alt="${this.esc(c.short)}">
                                </div>
                                <span>${this.esc(c.short)}</span>
                            </button>
                        `).join('')}
                    </aside>

                    <div class="mka-cat-pane">
                        <div class="mka-panel" style="margin: 0 10px; display:flex; align-items:center; justify-content:space-between; gap:8px;">
                            <div>
                                <div style="font-size:0.95rem; font-weight:800; color:#0F172A;">${this.esc(meta.name)}</div>
                                <div style="font-size:0.72rem; color:#64748B;">${this.esc(meta.tagline)} &bull; ${list.length} items</div>
                            </div>
                            <span style="background:#FEE2E2; color:#E60000; font-size:0.64rem; font-weight:800; padding:3px 8px; border-radius:999px;">${this.esc(meta.badge)}</span>
                        </div>

                        <div class="mka-chips-row" style="padding: 0 10px;">
                            ${BUDGET_CHIPS.map((b, i) => `
                                <button type="button" class="mka-chip ${this.catBudgetIdx === i ? 'is-active' : ''}" data-mka-cat-budget="${i}">${this.esc(b.label)}</button>
                            `).join('')}
                        </div>

                        ${!list.length ? `
                            <div class="mka-panel" style="margin:0 10px; text-align:center; padding:24px; color:#64748B;">
                                No items match this filter in ${this.esc(meta.name)}.
                            </div>
                        ` : `
                            <div class="mka-grid-2col">
                                ${list.map(p => this.renderProductCard(p)).join('')}
                            </div>
                        `}
                    </div>
                </div>
            `;

            vp.querySelectorAll('[data-mka-cat-rail]').forEach(btn => {
                btn.addEventListener('click', () => {
                    this.catTabSelected = btn.getAttribute('data-mka-cat-rail') || 'All';
                    this.catBudgetIdx = 0;
                    this.renderViewport();
                });
            });

            vp.querySelectorAll('[data-mka-cat-budget]').forEach(btn => {
                btn.addEventListener('click', () => {
                    this.catBudgetIdx = Number(btn.getAttribute('data-mka-cat-budget') || 0);
                    this.renderViewport();
                });
            });

            this.bindCommonCardEvents(vp);
        }

        // ------------------------------------------------------------------
        // TAB 3: TRENDING STUDIO
        // ------------------------------------------------------------------
        renderTrendingTab(vp) {
            const all = this.getProducts();
            let slides = all
                .filter(p => p.specs && p.specs.is_trending)
                .sort((a, b) => Number(a.specs.trending_rank || 99) - Number(b.specs.trending_rank || 99));
            if (!slides.length) {
                slides = all.filter(p => p.stock_status !== 'out_of_stock').slice(0, 6);
            }

            vp.innerHTML = `
                <div class="mka-stack">
                    <div class="mka-studio-banner">
                        <div style="font-size:0.68rem; font-weight:800; letter-spacing:0.05em; opacity:0.92;">
                            <i class="fa-solid fa-fire" style="color:#FF9F00;"></i> MKART STUDIO &bull; VIRAL &amp; TRENDING
                        </div>
                        <div style="font-size:1.18rem; font-weight:800; margin:4px 0 2px;">Seen on Instagram Reels</div>
                        <div style="font-size:0.74rem; opacity:0.88;">Watch demos &amp; grab Vizag's top-selling tech gadgets before they sell out.</div>
                    </div>

                    ${!slides.length ? `
                        <div class="mka-panel" style="text-align:center; padding:24px; color:#64748B;">
                            Trending gadgets will appear once the catalog loads.
                        </div>
                    ` : slides.map(p => {
                        const isOut = p.stock_status === 'out_of_stock';
                        const ord = this.getOrder();
                        const inQty = ord?.cart.find(c => c.productId === p.id)?.quantity || 0;
                        const disc = this.getDiscount(p);
                        const hl = Array.isArray(p.highlights) && p.highlights[0] ? p.highlights[0] : '';
                        const videoUrl = p.specs?.video_url || '';
                        const badgeText = p.specs?.trending_badge || 'Trending Gadget';

                        return `
                            <article class="mka-trend-card">
                                <div class="mka-trend-media" data-mka-open="${this.esc(p.id)}">
                                    <img src="${this.esc(this.getImg(p))}" alt="${this.esc(p.title)}" loading="lazy">
                                    <span style="position:absolute; top:10px; left:10px; background:#0F172A; color:#fff; font-size:0.64rem; font-weight:800; padding:3px 8px; border-radius:999px;">
                                        <i class="fa-solid fa-fire" style="color:#FF9F00;"></i> ${this.esc(badgeText)}
                                    </span>
                                </div>
                                <div class="mka-trend-body">
                                    <div style="font-size:0.7rem; color:#64748B; font-weight:700;">${this.esc(p.brand || 'MKart')} &bull; ${this.esc(p.category || 'Gadgets')}</div>
                                    <div style="font-size:0.96rem; font-weight:800; color:#0F172A;" data-mka-open="${this.esc(p.id)}">${this.esc(p.title)}</div>
                                    ${hl ? `<div style="font-size:0.74rem; color:#334155;"><i class="fa-solid fa-circle-check" style="color:#16A34A;"></i> ${this.esc(hl)}</div>` : ''}
                                    <div class="mka-prod-price-row">
                                        <span class="mka-price-main" style="font-size:1.1rem;">${this.fmtPrice(p.selling_price)}</span>
                                        ${Number(p.mrp || 0) > Number(p.selling_price || 0) ? `<span class="mka-price-mrp">${this.fmtPrice(p.mrp)}</span>` : ''}
                                        ${disc > 0 ? `<span class="mka-price-off">${disc}% OFF</span>` : ''}
                                    </div>
                                    <div style="display:flex; gap:8px; margin-top:6px;">
                                        ${isOut ? `
                                            <button type="button" class="mka-btn-bag is-out" disabled style="flex:1; padding:10px;">Sold Out</button>
                                        ` : `
                                            <button type="button" class="mka-btn-bag" data-mka-add="${this.esc(p.id)}" style="flex:1; padding:10px; background:#E60000; border-color:#E60000;">
                                                <i class="fa-solid fa-bag-shopping"></i> ${inQty > 0 ? `Added (${inQty}) • +1` : 'Add to Bag'}
                                            </button>
                                        `}
                                        ${videoUrl && videoUrl.startsWith('http') ? `
                                            <a href="${this.esc(videoUrl)}" target="_blank" rel="noopener" class="mka-detail-btn-outline" style="text-decoration:none; display:inline-flex; align-items:center; gap:5px; padding:9px 12px; font-size:0.78rem;">
                                                <i class="fa-brands fa-instagram" style="color:#E1306C;"></i> Reel
                                            </a>
                                        ` : ''}
                                    </div>
                                </div>
                            </article>
                        `;
                    }).join('')}
                </div>
            `;

            this.bindCommonCardEvents(vp);
        }

        // ------------------------------------------------------------------
        // TAB 4: BAG (Synced with MKartOrder & SmartHub Vyapar Checkout)
        // ------------------------------------------------------------------
        renderBagTab(vp) {
            const ord = this.getOrder();
            const cart = ord?.cart || [];
            if (!cart.length) {
                vp.innerHTML = `
                    <div class="mka-stack" style="padding:28px 16px;">
                        <div class="mka-panel" style="text-align:center; padding:30px 18px;">
                            <div style="font-size:2.4rem; color:#94A3B8; margin-bottom:10px;"><i class="fa-solid fa-bag-shopping"></i></div>
                            <div style="font-size:1.05rem; font-weight:800; color:#0F172A;">Your Shopping Bag is Empty</div>
                            <p style="font-size:0.8rem; color:#64748B; margin:6px 0 16px;">Add trending gadgets, MagSafe cases, or 65W chargers to place an instant order.</p>
                            <button type="button" id="mkaBagBrowseBtn" class="mka-detail-btn-primary" style="padding:10px 22px;">Browse Deals</button>
                        </div>
                    </div>
                `;
                document.getElementById('mkaBagBrowseBtn')?.addEventListener('click', () => this.switchTab('home'));
                return;
            }

            const bagPin = String(ord.addresses?.[0]?.pincode || this.selectedPincode || '').replace(/\D/g, '').slice(0, 6);
            const summary = ord.calculateSummary(cart, ord.appliedCoupon, { deliveryType: 'HOME_DELIVERY', pincode: bagPin, addressMeta: ord.addresses?.[0] || null });
            const activeCoupons = (ord.storeConfig?.coupons || []).filter(c => c && c.active !== false);
            const bagDeliveryRow = `<div class="mk-summary-row"><span>Delivery</span><span>+${this.fmtPrice(summary.deliveryFee)}</span></div>`;
            const bagIds = new Set(cart.map(i => i.productId));
            const catalog = this.getProducts();
            const cartCats = new Set(cart.map(i => (catalog.find(p => p.id === i.productId) || {}).category).filter(Boolean));
            const recs = catalog
                .filter(p => p && p.id && !bagIds.has(p.id) && p.stock_status !== 'out_of_stock')
                .sort((a, b) => {
                    const ca = cartCats.has(a.category) ? 0 : 1;
                    const cb = cartCats.has(b.category) ? 0 : 1;
                    if (ca !== cb) return ca - cb;
                    return Number(b.discount_percent || 0) - Number(a.discount_percent || 0);
                })
                .slice(0, 6);

            const billOpen = Boolean(this.bagBillOpen);

            vp.innerHTML = `
                <div class="mka-bag-page">
                <div class="mka-stack mka-bag-stack">
                    ${cart.map(item => `
                        <div class="mka-panel" style="display:flex; gap:10px; align-items:center;">
                            <img src="${this.esc(item.image)}" alt="${this.esc(item.title)}" data-mka-open="${this.esc(item.productId)}" style="width:72px; height:72px; object-fit:contain; background:#F8FAFC; border-radius:10px; padding:4px; cursor:pointer;">
                            <div style="flex:1; min-width:0;">
                                <div style="font-size:0.84rem; font-weight:800; color:#0F172A;" data-mka-open="${this.esc(item.productId)}">${this.esc(item.title)}</div>
                                <div class="mka-prod-price-row" style="margin-top:4px;">
                                    <span class="mka-price-main">${this.fmtPrice(item.sellingPrice * item.quantity)}</span>
                                    ${item.mrp > item.sellingPrice ? `<span class="mka-price-mrp">${this.fmtPrice(item.mrp * item.quantity)}</span>` : ''}
                                </div>
                                <div style="display:flex; align-items:center; justify-content:space-between; margin-top:8px;">
                                    <div class="mka-card-stepper" style="width:110px;">
                                        <button type="button" data-mka-cart-dec="${this.esc(item.productId)}">−</button>
                                        <span>${item.quantity}</span>
                                        <button type="button" data-mka-cart-inc="${this.esc(item.productId)}">+</button>
                                    </div>
                                    <button type="button" data-mka-cart-del="${this.esc(item.productId)}" style="border:none; background:#FEE2E2; color:#B91C1C; border-radius:8px; padding:6px 10px; font-size:0.74rem; font-weight:800;">
                                        <i class="fa-solid fa-trash"></i>
                                    </button>
                                </div>
                            </div>
                        </div>
                    `).join('')}

                    <!-- Coupons -->
                    <div class="mka-panel">
                        <details class="mk-offers-acc" ${summary.couponCode ? 'open' : ''}>
                            <summary class="mk-offers-head">
                                <span class="mk-offers-ico"><i class="fa-solid fa-ticket"></i></span>
                                <span class="mk-offers-titles">
                                    <strong>${summary.couponCode ? `Coupon applied: ${this.esc(summary.couponCode)}` : 'Offers &amp; Coupons'}</strong>
                                    <small>${summary.couponCode
                                        ? (summary.couponMessage ? this.esc(summary.couponMessage) : 'Tap to view or change')
                                        : (activeCoupons.length ? `${activeCoupons.length} offer${activeCoupons.length > 1 ? 's' : ''} available — tap to view` : 'No offers right now')}</small>
                                </span>
                                <i class="fa-solid fa-chevron-down mk-offers-chevron"></i>
                            </summary>
                            <div class="mk-offers-body">
                                ${activeCoupons.length ? `
                                    <div style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:8px;">
                                        ${activeCoupons.map(c => {
                                            const ruleHint = typeof ord.formatCouponRuleHint === 'function' ? ord.formatCouponRuleHint(c) : '';
                                            return `
                                            <button type="button" class="mka-chip ${summary.couponCode === c.code ? 'is-active' : ''}" data-mka-coupon="${this.esc(c.code)}" style="text-align:left;">
                                                <span>${this.esc(c.code)} &bull; ${this.esc(c.title)}</span>
                                                ${ruleHint ? `<small style="display:block;font-size:0.62rem;font-weight:700;opacity:0.8;">${this.esc(ruleHint)}</small>` : ''}
                                            </button>
                                            `;
                                        }).join('')}
                                    </div>
                                ` : ''}
                                <div class="mk-coupon-input-row">
                                    <input type="text" id="mkaCouponInput" value="${this.esc(ord.appliedCoupon)}" placeholder="Enter coupon code">
                                    <button type="button" class="mk-coupon-apply-btn" id="mkaApplyCouponBtn">Apply</button>
                                </div>
                                ${summary.couponMessage ? `
                                    <div class="mk-coupon-msg ${summary.couponValid ? 'is-ok' : 'is-err'}">${this.esc(summary.couponMessage)}</div>
                                ` : ''}
                            </div>
                        </details>
                    </div>

                    ${recs.length ? `
                    <!-- You May Also Like -->
                    <div class="mka-rec-section">
                        <div class="mka-section-head" style="padding:0 0 8px;">
                            <div class="mka-section-title"><i class="fa-solid fa-wand-magic-sparkles" style="color:#E60000;"></i> You may also like</div>
                            <span style="font-size:0.68rem; font-weight:700; color:#64748B;">Tap + to add</span>
                        </div>
                        <div class="mka-h-rail" style="padding:0;">
                            ${recs.map(r => {
                                const rPrice = Number(r.selling_price || 0);
                                const rMrp = Number(r.mrp || 0);
                                return `
                                <div class="mka-rec-card">
                                    <div class="mka-rail-img-box" data-mka-open="${this.esc(r.id)}">
                                        <img src="${this.esc(this.getImg(r))}" alt="${this.esc(r.title)}" loading="lazy">
                                    </div>
                                    <div class="mka-rec-title" data-mka-open="${this.esc(r.id)}">${this.esc(r.title)}</div>
                                    <div class="mka-rec-price-row">
                                        <span class="mka-rec-price">${this.fmtPrice(rPrice)}</span>
                                        ${rMrp > rPrice ? `<span class="mka-rec-mrp">${this.fmtPrice(rMrp)}</span>` : ''}
                                    </div>
                                    <button type="button" class="mka-rec-add" data-mka-rec-add="${this.esc(r.id)}"><i class="fa-solid fa-plus"></i> Add to Bag</button>
                                </div>
                                `;
                            }).join('')}
                        </div>
                    </div>
                    ` : ''}
                </div>
                <div class="mka-bag-footer">
                    <button type="button" class="mka-bill-toggle" id="mkaBillToggleBtn" aria-expanded="${billOpen}" aria-controls="mkaBillPanel">
                        <span class="mka-bill-toggle-left">
                            <i class="fa-solid fa-receipt"></i>
                            <span>Price Details</span>
                            <small>(${summary.totalItems} item${summary.totalItems > 1 ? 's' : ''})</small>
                        </span>
                        <span class="mka-bill-toggle-right">
                            <strong>${this.fmtPrice(summary.finalPayable)}</strong>
                            <i class="fa-solid fa-chevron-down mka-bill-chevron"></i>
                        </span>
                    </button>
                    <div class="mka-bill-panel ${billOpen ? 'is-open' : ''}" id="mkaBillPanel">
                        <div class="mka-bill-panel-inner">
                            <div class="mka-bill-rows mk-summary-rows">
                                <div class="mk-summary-row"><span>Total MRP</span><span>${this.fmtPrice(summary.totalMrp)}</span></div>
                                <div class="mk-summary-row is-green"><span>Product Discount</span><span>-${this.fmtPrice(summary.totalDiscount)}</span></div>
                                ${summary.couponDiscount > 0 ? `<div class="mk-summary-row is-green"><span>Coupon (${this.esc(summary.couponCode)})</span><span>-${this.fmtPrice(summary.couponDiscount)}</span></div>` : ''}
                                ${bagDeliveryRow}
                                <div class="mk-summary-row is-total"><span>Total Payable</span><span>${this.fmtPrice(summary.finalPayable)}</span></div>
                            </div>
                        </div>
                    </div>
                    <button type="button" id="mkaProceedCheckoutBtn" class="mka-detail-btn-primary mka-bag-pay-btn">
                        Proceed to Checkout (${this.fmtPrice(summary.finalPayable)}) &rarr;
                    </button>
                </div>
                </div>
            `;

            vp.querySelectorAll('[data-mka-open]').forEach(el => el.addEventListener('click', () => this.openProductDetailById(el.getAttribute('data-mka-open'))));
            vp.querySelectorAll('[data-mka-rec-add]').forEach(b => b.addEventListener('click', (e) => {
                e.stopPropagation();
                const prod = this.getProducts().find(x => x.id === b.getAttribute('data-mka-rec-add'));
                if (prod && ord) {
                    ord.addToCart(prod, 1, false);
                    this.renderAll();
                }
            }));
            vp.querySelectorAll('[data-mka-cart-inc]').forEach(b => b.addEventListener('click', () => { ord.updateCartQty(b.getAttribute('data-mka-cart-inc'), 1); this.renderAll(); }));
            vp.querySelectorAll('[data-mka-cart-dec]').forEach(b => b.addEventListener('click', () => { ord.updateCartQty(b.getAttribute('data-mka-cart-dec'), -1); this.renderAll(); }));
            vp.querySelectorAll('[data-mka-cart-del]').forEach(b => b.addEventListener('click', () => { ord.removeFromCart(b.getAttribute('data-mka-cart-del')); this.renderAll(); }));
            vp.querySelectorAll('[data-mka-coupon]').forEach(b => b.addEventListener('click', () => {
                const code = b.getAttribute('data-mka-coupon');
                ord.appliedCoupon = (ord.appliedCoupon === code) ? '' : code;
                localStorage.setItem('mkart_web_coupon_v1', ord.appliedCoupon);
                this.renderBagTab(vp);
            }));
            document.getElementById('mkaApplyCouponBtn')?.addEventListener('click', () => {
                ord.appliedCoupon = (document.getElementById('mkaCouponInput')?.value || '').trim().toUpperCase();
                localStorage.setItem('mkart_web_coupon_v1', ord.appliedCoupon);
                if (ord.appliedCoupon && typeof ord.evaluateCoupon === 'function') {
                    const ev = ord.evaluateCoupon(ord.appliedCoupon, ord.cart);
                    ord.showDynamicPill({
                        tag: ev.isValid ? 'COUPON APPLIED' : 'COUPON NOTICE',
                        title: ev.message || 'Updated coupon',
                        tone: ev.isValid ? 'promo' : 'error',
                        icon: 'fa-solid fa-ticket'
                    });
                }
                this.renderBagTab(vp);
            });
            document.getElementById('mkaBillToggleBtn')?.addEventListener('click', () => {
                this.bagBillOpen = !this.bagBillOpen;
                const btn = document.getElementById('mkaBillToggleBtn');
                const panel = document.getElementById('mkaBillPanel');
                btn?.setAttribute('aria-expanded', String(this.bagBillOpen));
                panel?.classList.toggle('is-open', this.bagBillOpen);
            });
            document.getElementById('mkaProceedCheckoutBtn')?.addEventListener('click', () => ord.proceedCartToCheckout());
        }

        // ------------------------------------------------------------------
        // TAB 5: ACCOUNT (Orders, Wishlist, Addresses, Store Support & Policies)
        // ------------------------------------------------------------------
        renderAccountTab(vp) {
            const ord = this.getOrder();
            const cfg = ord?.storeConfig || {};
            const mergedMap = new Map();
            (ord?.cloudOrders || []).forEach(o => mergedMap.set(o.order_id, o));
            (ord?.localOrders || []).forEach(o => { if (!mergedMap.has(o.order_id)) mergedMap.set(o.order_id, o); });
            const orders = Array.from(mergedMap.values()).sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));

            const all = this.getProducts();
            const wishIds = new Set((ord?.wishlist || []).map(w => w.productId));
            const wishProducts = all.filter(p => wishIds.has(p.id));
            const fallbackWish = wishProducts.length ? wishProducts : (ord?.wishlist || []).map(w => ({
                id: w.productId,
                title: w.title,
                image: w.image,
                selling_price: w.sellingPrice,
                mrp: w.mrp,
                rating: 4.8,
                rating_count: 50,
                stock_status: 'in_stock'
            }));

            const addresses = ord?.addresses || [];
            const waNum = String(cfg.whatsapp_number || '919966258855').replace(/\D/g, '');
            const phone = cfg.store_phone || '+919966258855';
            const loyaltyPhone = window.mkartMobileLoyalty?.phone || '';
            const phoneQuery = this.trackPhoneInput || loyaltyPhone || ord?.trackPhoneQuery || addresses[0]?.phone || orders[0]?.phone || '';

            vp.innerHTML = `
                <div class="mka-stack">
                    <!-- Top Loyalty Card (Replaces static store card in Account) -->
                    ${window.mkartMobileLoyalty ? window.mkartMobileLoyalty.renderAccountTopCard(phoneQuery) : `
                        <div class="mka-account-banner">
                            <img src="images/icon-192.png" alt="MKart" style="width:46px; height:46px; border-radius:12px; background:#111; padding:4px;">
                            <div style="flex:1; min-width:0;">
                                <div style="font-size:0.95rem; font-weight:800;">MKart Mobile Accessories &amp; Gadgets</div>
                                <div style="font-size:0.72rem; opacity:0.8;">${this.esc(cfg.store_timings || '9:00 AM – 10:00 PM (All 7 Days)')}</div>
                            </div>
                        </div>
                    `}

                    <!-- Sub-tabs: Orders | Wishlist | Addresses -->
                    <div class="mka-subtabs">
                        <button type="button" class="mka-subtab-btn ${this.accountSubTab === 'orders' ? 'is-active' : ''}" data-mka-acc="orders">Orders (${orders.length})</button>
                        <button type="button" class="mka-subtab-btn ${this.accountSubTab === 'wishlist' ? 'is-active' : ''}" data-mka-acc="wishlist">Wishlist (${fallbackWish.length})</button>
                        <button type="button" class="mka-subtab-btn ${this.accountSubTab === 'addresses' ? 'is-active' : ''}" data-mka-acc="addresses">Addresses (${addresses.length})</button>
                    </div>

                    ${this.accountSubTab === 'orders' ? `
                        ${!orders.length ? `
                            <div class="mka-panel" style="text-align:center; padding:22px; color:#64748B;">
                                ${loyaltyPhone
                                    ? 'No orders found for +91 ' + this.esc(loyaltyPhone) + ' yet.'
                                    : 'Log in with your mobile number on the card above to view your orders.'}
                            </div>
                        ` : orders.map(o => {
                            const dt = o.created_at
                                ? new Date(o.created_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
                                : 'Recent order';
                            return `
                                <button type="button" class="mka-order-row-btn" data-mka-order-open="${this.esc(o.order_id)}" aria-label="Order #${this.esc(o.order_id)}, ${this.esc(dt)}, ${this.fmtPrice(o.total_amount)}">
                                    <div class="mka-order-row-left">
                                        <strong>#${this.esc(o.order_id)}</strong>
                                        <span>${this.esc(dt)}</span>
                                    </div>
                                    <div class="mka-order-row-right">
                                        <strong>${this.fmtPrice(o.total_amount)}</strong>
                                        <span>Details <i class="fa-solid fa-chevron-right" aria-hidden="true"></i></span>
                                    </div>
                                </button>
                            `;
                        }).join('')}
                    ` : (this.accountSubTab === 'wishlist' ? `
                        ${!fallbackWish.length ? `
                            <div class="mka-panel" style="text-align:center; padding:22px; color:#64748B;">
                                Tap the heart icon on any gadget to save it here.
                            </div>
                        ` : `
                            <div class="mka-grid-2col">
                                ${fallbackWish.map(p => this.renderProductCard(p)).join('')}
                            </div>
                        `}
                    ` : `
                        ${!addresses.length ? `
                            <div class="mka-panel" style="text-align:center; padding:22px; color:#64748B;">
                                Saved delivery addresses appear after your first checkout.
                            </div>
                        ` : addresses.map(a => `
                            <div class="mka-panel">
                                <strong style="font-size:0.86rem; color:#0F172A;">${this.esc(a.fullName)} &bull; ${this.esc(a.phone)}</strong>
                                <div style="font-size:0.76rem; color:#475569; margin-top:3px;">
                                    ${this.esc(a.addressLine)}${a.landmark ? ` (${this.esc(a.landmark)})` : ''}, ${this.esc(a.area)}, ${this.esc(a.city)} - ${this.esc(a.pincode)}
                                </div>
                            </div>
                        `).join('')}
                    `)}

                    <!-- Gajuwaka Branch Support -->
                    <div class="mka-panel">
                        <div style="font-size:0.86rem; font-weight:800; color:#0F172A;">MKart Old Gajuwaka Store</div>
                        <div style="font-size:0.74rem; color:#64748B; margin:4px 0 10px;">
                            ${this.esc(cfg.store_address || 'Shop No: 5, Indira Nagar, Old Gajuwaka, Opp Sree Kanya Theater Road, Visakhapatnam - 530026')}
                        </div>
                        <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:8px;">
                            <a href="tel:${this.esc(phone)}" style="border:1px solid #CBD5E1; border-radius:9px; padding:8px; text-align:center; text-decoration:none; color:#0F172A; font-size:0.75rem; font-weight:800;">
                                <i class="fa-solid fa-phone"></i> Call
                            </a>
                            <a href="https://wa.me/${waNum}?text=${encodeURIComponent('Hi MKart Store! Need help with an accessory/order.')}" target="_blank" rel="noopener" style="background:#16A34A; border-radius:9px; padding:8px; text-align:center; text-decoration:none; color:#FFFFFF; font-size:0.75rem; font-weight:800;">
                                <i class="fa-brands fa-whatsapp"></i> WhatsApp
                            </a>
                            <a href="https://maps.google.com/?q=MKart+Mobile+Accessories+Gajuwaka+Visakhapatnam" target="_blank" rel="noopener" style="border:1px solid #CBD5E1; border-radius:9px; padding:8px; text-align:center; text-decoration:none; color:#0F172A; font-size:0.75rem; font-weight:800;">
                                <i class="fa-solid fa-location-dot" style="color:#E60000;"></i> Maps
                            </a>
                        </div>
                    </div>

                    <!-- Policies & App Info -->
                    <div class="mka-panel" style="display:flex; flex-direction:column; gap:8px;">
                        <a href="privacy-policy.html" style="color:#0F172A; text-decoration:none; font-size:0.78rem; font-weight:700; display:flex; justify-content:space-between;">
                            <span><i class="fa-solid fa-shield-halved" style="color:#2874F0;"></i> Privacy Policy</span>
                            <i class="fa-solid fa-chevron-right" style="color:#94A3B8;"></i>
                        </a>
                        <a href="terms.html" style="color:#0F172A; text-decoration:none; font-size:0.78rem; font-weight:700; display:flex; justify-content:space-between; border-top:1px solid #F1F5F9; padding-top:8px;">
                            <span><i class="fa-solid fa-file-contract" style="color:#E60000;"></i> Terms, No Return &amp; No Refund Policy</span>
                            <i class="fa-solid fa-chevron-right" style="color:#94A3B8;"></i>
                        </a>
                    </div>
                </div>
            `;

            window.mkartMobileLoyalty?.bindAccountTopCardEvents(vp);

            vp.querySelectorAll('[data-mka-acc]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const nextSub = btn.getAttribute('data-mka-acc') || 'orders';
                    if (nextSub !== this.accountSubTab) {
                        this.accountSubTab = nextSub;
                        this.pushMobileHistory({}, '#account');
                    }
                    this.persistNavState(false);
                    this.renderViewport();
                });
            });

            vp.querySelectorAll('[data-mka-order-open]').forEach(btn => {
                btn.addEventListener('click', () => {
                    this.openOrderDetailSheet(btn.getAttribute('data-mka-order-open'));
                });
            });

            this.bindCommonCardEvents(vp);
        }

        bindCommonCardEvents(root) {
            const ord = this.getOrder();
            root.querySelectorAll('[data-mka-open]').forEach(el => {
                el.addEventListener('click', (e) => {
                    e.stopPropagation();
                    this.openProductDetailById(el.getAttribute('data-mka-open'));
                });
            });
            root.querySelectorAll('[data-mka-wish]').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const pid = btn.getAttribute('data-mka-wish');
                    const prod = this.getProducts().find(x => x.id === pid) || (ord?.wishlist || []).find(w => w.productId === pid);
                    if (prod && ord) {
                        ord.toggleWishlist(prod.productId ? { ...prod, id: prod.productId, selling_price: prod.sellingPrice } : prod);
                        this.renderAll();
                    }
                });
            });
            root.querySelectorAll('[data-mka-add]').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const pid = btn.getAttribute('data-mka-add');
                    const prod = this.getProducts().find(x => x.id === pid);
                    if (prod && ord) {
                        ord.addToCart(prod, 1, false);
                        this.renderAll();
                    }
                });
            });
            root.querySelectorAll('[data-mka-inc]').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    ord?.updateCartQty(btn.getAttribute('data-mka-inc'), 1);
                    this.renderAll();
                });
            });
            root.querySelectorAll('[data-mka-dec]').forEach(btn => {
                btn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    ord?.updateCartQty(btn.getAttribute('data-mka-dec'), -1);
                    this.renderAll();
                });
            });
        }

        // ------------------------------------------------------------------
        // FULL-SCREEN SEARCH OVERLAY
        // ------------------------------------------------------------------
        openSearchOverlay() {
            const overlay = document.getElementById('mkMobSearchOverlay');
            if (!overlay) return;
            overlay.classList.add('is-open');
            overlay.setAttribute('aria-hidden', 'false');
            try { window.history.pushState({ mkaModal: 'search' }, ''); } catch (_) {}
            this.renderSearchOverlay('');
            setTimeout(() => document.getElementById('mkaSearchField')?.focus(), 60);
        }

        closeSearchOverlay(popHistory = true) {
            const overlay = document.getElementById('mkMobSearchOverlay');
            if (overlay) {
                overlay.classList.remove('is-open');
                overlay.setAttribute('aria-hidden', 'true');
            }
            if (popHistory && window.history.state?.mkaModal === 'search') {
                window.history.back();
            }
        }

        renderSearchOverlay(liveText) {
            const overlay = document.getElementById('mkMobSearchOverlay');
            if (!overlay) return;
            const q = String(liveText || '').trim();
            const matches = q ? this.filterProducts({ query: q }) : [];

            let input = document.getElementById('mkaSearchField');
            if (!input) {
                overlay.innerHTML = `
                    <div class="mka-search-bar-head">
                        <button type="button" id="mkaSearchBackBtn" class="mka-icon-btn" aria-label="Back">
                            <i class="fa-solid fa-arrow-left"></i>
                        </button>
                        <div class="mka-search-input-wrap">
                            <i class="fa-solid fa-magnifying-glass" style="color:#64748B;"></i>
                            <input type="search" id="mkaSearchField" value="${this.esc(liveText)}" placeholder="Search cases, 65W charger, watch...">
                        </div>
                    </div>
                    <div class="mka-viewport" id="mkaSearchResultsArea" style="padding:12px;"></div>
                `;
                document.getElementById('mkaSearchBackBtn')?.addEventListener('click', () => this.closeSearchOverlay());
                input = document.getElementById('mkaSearchField');
                input?.addEventListener('input', (e) => {
                    this.renderSearchOverlay(e.target.value);
                });
                input?.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter' && input.value.trim()) {
                        this.saveRecentSearch(input.value.trim());
                        this.searchQuery = input.value.trim();
                        this.homeCategory = 'All';
                        this.activeTab = 'home';
                        this.closeSearchOverlay();
                        this.renderAll();
                    }
                });
            } else if (input.value !== String(liveText || '') && document.activeElement !== input) {
                input.value = String(liveText || '');
            }

            const resultsArea = document.getElementById('mkaSearchResultsArea');
            if (!resultsArea) return;
            resultsArea.innerHTML = !q ? `
                ${this.recentSearches.length ? `
                    <div style="font-size:0.78rem; font-weight:800; color:#64748B; margin-bottom:8px;">RECENT SEARCHES</div>
                    <div style="display:flex; flex-wrap:wrap; gap:7px; margin-bottom:16px;">
                        ${this.recentSearches.map(s => `<button type="button" class="mka-chip" data-mka-pick-q="${this.esc(s)}">${this.esc(s)}</button>`).join('')}
                    </div>
                ` : ''}
                <div style="font-size:0.78rem; font-weight:800; color:#64748B; margin-bottom:8px;">POPULAR SEARCHES</div>
                <div style="display:flex; flex-wrap:wrap; gap:7px;">
                    ${POPULAR_SEARCHES.map(s => `<button type="button" class="mka-chip" data-mka-pick-q="${this.esc(s)}">${this.esc(s)}</button>`).join('')}
                </div>
            ` : (!matches.length ? `
                <div class="mka-panel" style="margin:0; text-align:center; padding:24px; color:#64748B;">
                    No products found for "${this.esc(q)}".
                </div>
            ` : `
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                    <span style="font-size:0.76rem; font-weight:700; color:#64748B;">${matches.length} results</span>
                    <button type="button" id="mkaApplySearchFilterBtn" style="border:none; background:transparent; color:#E60000; font-size:0.78rem; font-weight:800;">View in Grid &rarr;</button>
                </div>
                <div style="display:flex; flex-direction:column; gap:8px;">
                    ${matches.slice(0, 20).map(p => `
                        <div class="mka-panel" style="margin:0; display:flex; align-items:center; gap:10px; cursor:pointer;" data-mka-search-open="${this.esc(p.id)}">
                            <img src="${this.esc(this.getImg(p))}" alt="${this.esc(p.title)}" style="width:48px; height:48px; object-fit:contain; background:#F8FAFC; border-radius:8px;">
                            <div style="flex:1; min-width:0;">
                                <div style="font-size:0.82rem; font-weight:700; color:#0F172A; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${this.esc(p.title)}</div>
                                <div style="font-size:0.75rem; font-weight:800; color:#16A34A;">${this.fmtPrice(p.selling_price)}</div>
                            </div>
                            <i class="fa-solid fa-chevron-right" style="color:#94A3B8; font-size:0.75rem;"></i>
                        </div>
                    `).join('')}
                </div>
            `);

            document.getElementById('mkaApplySearchFilterBtn')?.addEventListener('click', () => {
                this.saveRecentSearch(q);
                this.searchQuery = q;
                this.homeCategory = 'All';
                this.activeTab = 'home';
                this.closeSearchOverlay();
                this.renderAll();
            });
            resultsArea.querySelectorAll('[data-mka-pick-q]').forEach(b => {
                b.addEventListener('click', () => {
                    const pick = b.getAttribute('data-mka-pick-q');
                    this.saveRecentSearch(pick);
                    this.searchQuery = pick;
                    this.homeCategory = 'All';
                    this.activeTab = 'home';
                    this.closeSearchOverlay();
                    this.renderAll();
                });
            });
            resultsArea.querySelectorAll('[data-mka-search-open]').forEach(row => {
                row.addEventListener('click', () => {
                    if (q) this.saveRecentSearch(q);
                    const pid = row.getAttribute('data-mka-search-open');
                    this.closeSearchOverlay(false);
                    this.openProductDetailById(pid);
                });
            });
        }

        // ------------------------------------------------------------------
        // FULL-SCREEN PRODUCT DETAIL VIEW (Matches ProductDetailScreen.kt)
        // ------------------------------------------------------------------
        openProductDetailById(productId) {
            const p = this.getProducts().find(x => x.id === productId);
            if (!p) return;
            this.detailProduct = p;
            this.detailImgIndex = 0;
            this.detailPincode = this.selectedPincode;
            this.detailPincodeCheckResult = this.pincodeEstimate(this.detailPincode);

            const view = document.getElementById('mkMobDetailView');
            if (!view) return;
            view.classList.add('is-open');
            view.setAttribute('aria-hidden', 'false');
            try {
                if (window.history.state?.mkaModal === 'search') {
                    window.history.replaceState({
                        mkaTab: this.activeTab,
                        mkaSub: this.accountSubTab,
                        homeCategory: this.homeCategory,
                        searchQuery: this.searchQuery,
                        mkaModal: 'detail',
                        pid: p.id
                    }, '');
                } else {
                    this.pushMobileHistory({ mkaModal: 'detail', pid: p.id }, window.location.hash || `#${this.activeTab}`);
                }
            } catch (_) {}
            this.renderProductDetail();
        }

        closeProductDetail(popHistory = true) {
            const view = document.getElementById('mkMobDetailView');
            if (view) {
                view.classList.remove('is-open');
                view.setAttribute('aria-hidden', 'true');
            }
            this.detailProduct = null;
            if (popHistory && window.history.state?.mkaModal === 'detail') {
                window.history.back();
            }
        }

        renderProductDetail() {
            const view = document.getElementById('mkMobDetailView');
            const p = this.detailProduct;
            if (!view || !p) return;

            const ord = this.getOrder();
            const gallery = this.getGallery(p);
            const activeImg = gallery[this.detailImgIndex] || gallery[0];
            const isAvailable = p.stock_status !== 'out_of_stock';
            const isLiked = ord ? ord.isWishlisted(p.id) : false;
            const bagCount = (ord?.cart || []).reduce((s, i) => s + Number(i.quantity || 1), 0);
            const inCartQty = ord?.cart.find(c => c.productId === p.id)?.quantity || 0;
            const mrp = Number(p.mrp || 0);
            const price = Number(p.selling_price || 0);
            const disc = this.getDiscount(p);
            const savings = mrp > price ? Math.round(mrp - price) : 0;
            const pinEst = this.detailPincodeCheckResult || this.pincodeEstimate(this.detailPincode);
            const cfg = ord?.storeConfig || {};
            const related = this.getProducts().filter(x => x.id !== p.id && x.category === p.category).slice(0, 6);

            view.innerHTML = `
                <header class="mka-topbar">
                    <div style="display:flex; align-items:center; gap:8px; min-width:0; flex:1;">
                        <button type="button" id="mkaDetailBackBtn" class="mka-icon-btn" aria-label="Back"><i class="fa-solid fa-arrow-left"></i></button>
                        <div style="font-size:0.88rem; font-weight:700; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${this.esc(p.title)}</div>
                    </div>
                    <div class="mka-topbar-actions">
                        <button type="button" id="mkaDetailShareBtn" class="mka-icon-btn" aria-label="Share"><i class="fa-solid fa-share-nodes"></i></button>
                        <button type="button" id="mkaDetailWishBtn" class="mka-icon-btn" aria-label="Wishlist">
                            <i class="${isLiked ? 'fa-solid' : 'fa-regular'} fa-heart" style="color:${isLiked ? '#FF3F6C' : '#fff'};"></i>
                        </button>
                        <button type="button" id="mkaDetailBagBtn" class="mka-icon-btn" aria-label="Bag">
                            <i class="fa-solid fa-bag-shopping"></i>
                            ${bagCount > 0 ? `<span class="mka-pill-badge" style="background:#E60000;">${bagCount}</span>` : ''}
                        </button>
                    </div>
                </header>

                <div class="mka-viewport" style="padding-bottom: 18px;">
                    <!-- Gallery Card -->
                    <div style="background:#FFFFFF; padding:14px; border-bottom:1px solid #E2E8F0;">
                        <div style="height:260px; background:#F8FAFC; border-radius:14px; display:flex; align-items:center; justify-content:center; padding:12px;">
                            <img src="${this.esc(activeImg)}" alt="${this.esc(p.title)}" style="max-width:100%; max-height:100%; object-fit:contain;">
                        </div>
                        ${gallery.length > 1 ? `
                            <div style="display:flex; gap:8px; overflow-x:auto; margin-top:10px; justify-content:center;">
                                ${gallery.map((g, idx) => `
                                    <button type="button" data-mka-thumb="${idx}" style="width:48px; height:48px; padding:3px; border-radius:8px; background:#fff; border:2px solid ${idx === this.detailImgIndex ? '#E60000' : '#E2E8F0'};">
                                        <img src="${this.esc(g)}" alt="View ${idx + 1}" style="width:100%; height:100%; object-fit:contain;">
                                    </button>
                                `).join('')}
                            </div>
                        ` : ''}
                    </div>

                    <div class="mka-stack">
                        <!-- Title, Rating & Price -->
                        <div class="mka-panel">
                            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                                <span style="font-size:0.7rem; font-weight:800; color:#2874F0;">${this.esc(p.brand || 'MKart')} &bull; ${this.esc(p.category || 'Accessories')}</span>
                                <span style="font-size:0.66rem; font-weight:800; padding:2px 8px; border-radius:999px; background:${isAvailable ? '#DCFCE7' : '#FEE2E2'}; color:${isAvailable ? '#16A34A' : '#B91C1C'};">
                                    ${isAvailable ? 'In Stock • Gajuwaka' : 'Out of Stock'}
                                </span>
                            </div>
                            <h2 style="font-size:1.08rem; font-weight:800; color:#0F172A; margin:0 0 8px;">${this.esc(p.title)}</h2>
                            <div class="mka-rating-row" style="margin-bottom:8px;">
                                <span class="mka-rating-pill">${Number(p.rating || 4.8).toFixed(1)} <i class="fa-solid fa-star" style="font-size:0.55rem;"></i></span>
                                <span>(${Number(p.rating_count || 50)} ratings)</span>
                            </div>
                            <div class="mka-prod-price-row">
                                <span style="font-size:1.45rem; font-weight:800; color:#0F172A;">${this.fmtPrice(price)}</span>
                                ${mrp > price ? `<span class="mka-price-mrp" style="font-size:0.9rem;">${this.fmtPrice(mrp)}</span>` : ''}
                                ${disc > 0 ? `<span class="mka-price-off" style="font-size:0.85rem;">${disc}% OFF</span>` : ''}
                            </div>
                            ${savings > 0 ? `<div style="font-size:0.76rem; font-weight:800; color:#16A34A; margin-top:3px;">You save ${this.fmtPrice(savings)} on this item!</div>` : ''}
                        </div>

                        <!-- Available Store & Coupon Offers -->
                        <div class="mka-panel">
                            <div style="font-size:0.84rem; font-weight:800; color:#0F172A; margin-bottom:6px;">
                                <i class="fa-solid fa-tags" style="color:#E60000;"></i> Store &amp; Payment Offers
                            </div>
                            <div style="font-size:0.76rem; color:#334155; display:flex; flex-direction:column; gap:5px;">
                                <div>&bull; Use code <strong>UPI30</strong> in Bag for extra ₹30 OFF on ₹349+</div>
                                <div>&bull; 15-Minute Express Pickup available at Old Gajuwaka branch</div>
                                <div>&bull; Instant PayU Online Payments (UPI, Cards &amp; NetBanking) supported at checkout</div>
                            </div>
                        </div>

                        <!-- Delivery Check & Store Call -->
                        <div class="mka-panel">
                            <div style="font-size:0.84rem; font-weight:800; color:#0F172A; margin-bottom:6px;">Delivery &amp; Pickup Check</div>
                            <div style="display:flex; gap:8px;">
                                <input type="tel" id="mkaDetailPinInput" maxlength="6" value="${this.esc(this.detailPincode)}" style="flex:1; border:1px solid #CBD5E1; border-radius:8px; padding:8px 10px; font-size:0.84rem;" placeholder="6-digit PIN code">
                                <button type="button" id="mkaDetailPinCheckBtn" style="border:none; background:#2874F0; color:#fff; border-radius:8px; padding:8px 14px; font-size:0.78rem; font-weight:800;">Check</button>
                            </div>
                            <div style="font-size:0.74rem; color:${pinEst.valid ? '#166534' : '#B91C1C'}; font-weight:700; margin-top:6px;">
                                ${this.esc(pinEst.detail)}
                            </div>
                            <a href="tel:${this.esc(cfg.store_phone || '+919966258855')}" style="margin-top:9px; border:1px solid #CBD5E1; border-radius:9px; padding:8px; display:block; text-align:center; text-decoration:none; color:#0F172A; font-size:0.76rem; font-weight:800;">
                                <i class="fa-solid fa-phone" style="color:#16A34A;"></i> Call Gajuwaka Store for Compatibility
                            </a>
                        </div>

                        ${(Array.isArray(p.highlights) && p.highlights.length) || p.description ? `
                            <div class="mka-panel">
                                ${Array.isArray(p.highlights) && p.highlights.length ? `
                                    <div style="font-size:0.84rem; font-weight:800; color:#0F172A; margin-bottom:6px;">Highlights</div>
                                    <ul style="margin:0 0 10px 16px; font-size:0.76rem; color:#334155; display:flex; flex-direction:column; gap:4px;">
                                        ${p.highlights.map(h => `<li>${this.esc(h)}</li>`).join('')}
                                    </ul>
                                ` : ''}
                                ${p.description ? `<div style="font-size:0.76rem; color:#475569; line-height:1.45;">${this.esc(p.description)}</div>` : ''}
                            </div>
                        ` : ''}

                        <!-- Store Policy Box -->
                        <div class="mka-panel" style="background:#FFFBEB; border-color:#FDE68A;">
                            <div style="font-size:0.8rem; font-weight:800; color:#92400E; margin-bottom:4px;">Store Policy &amp; Warranty</div>
                            <div style="font-size:0.73rem; color:#78350F; line-height:1.45;">
                                Warranty: No Warranty &bull; Exchange: No Exchange &bull; Return: No Return &bull; Refund: No Refund.
                            </div>
                        </div>

                        ${related.length ? `
                            <div>
                                <div class="mka-section-head" style="margin-bottom:7px;">
                                    <div class="mka-section-title">Similar Accessories</div>
                                </div>
                                <div class="mka-h-rail">
                                    ${related.map(r => `
                                        <div class="mka-rail-card" data-mka-rel-open="${this.esc(r.id)}">
                                            <div class="mka-rail-img-box"><img src="${this.esc(this.getImg(r))}" alt="${this.esc(r.title)}"></div>
                                            <div class="mka-prod-title">${this.esc(r.title)}</div>
                                            <div class="mka-price-main">${this.fmtPrice(r.selling_price)}</div>
                                        </div>
                                    `).join('')}
                                </div>
                            </div>
                        ` : ''}
                    </div>
                </div>

                <footer class="mka-detail-sticky-bar">
                    <button type="button" id="mkaDetailAddBagBtn" class="mka-detail-btn-outline ${(!isAvailable && inCartQty === 0) ? 'is-disabled' : ''}" ${(!isAvailable && inCartQty === 0) ? 'disabled' : ''}>
                        <i class="fa-solid fa-bag-shopping"></i> ${inCartQty > 0 ? `Go to Bag (${inCartQty})` : 'Add to Bag'}
                    </button>
                    <button type="button" id="mkaDetailBuyNowBtn" class="mka-detail-btn-primary ${!isAvailable ? 'is-disabled' : ''}" ${!isAvailable ? 'disabled' : ''}>
                        <i class="fa-solid fa-bolt"></i> ${isAvailable ? 'Buy Now' : 'Out of Stock'}
                    </button>
                </footer>
            `;

            document.getElementById('mkaDetailBackBtn')?.addEventListener('click', () => this.closeProductDetail());
            document.getElementById('mkaDetailShareBtn')?.addEventListener('click', async () => {
                const url = `${window.location.origin}/product.html?id=${encodeURIComponent(p.id)}`;
                if (navigator.share) {
                    navigator.share({ title: p.title, text: `Check out ${p.title} at ${this.fmtPrice(price)} on MKart`, url }).catch(() => {});
                } else {
                    try {
                        await navigator.clipboard.writeText(url);
                        ord?.showToast('Product link copied!');
                    } catch (_) {}
                }
            });
            document.getElementById('mkaDetailWishBtn')?.addEventListener('click', () => {
                ord?.toggleWishlist(p);
                this.renderProductDetail();
            });
            document.getElementById('mkaDetailBagBtn')?.addEventListener('click', () => {
                this.closeProductDetail(false);
                this.switchTab('bag');
            });
            view.querySelectorAll('[data-mka-thumb]').forEach(b => {
                b.addEventListener('click', () => {
                    this.detailImgIndex = Number(b.getAttribute('data-mka-thumb') || 0);
                    this.renderProductDetail();
                });
            });
            document.getElementById('mkaDetailPinCheckBtn')?.addEventListener('click', () => {
                const digits = (document.getElementById('mkaDetailPinInput')?.value || '').replace(/\D/g, '').slice(0, 6);
                this.detailPincode = digits;
                if (digits.length === 6) {
                    this.selectedPincode = digits;
                    localStorage.setItem('mkart_mob_pincode', digits);
                }
                this.detailPincodeCheckResult = this.pincodeEstimate(digits);
                this.renderProductDetail();
            });
            view.querySelectorAll('[data-mka-rel-open]').forEach(card => {
                card.addEventListener('click', () => {
                    const nextProd = this.getProducts().find(x => x.id === card.getAttribute('data-mka-rel-open'));
                    if (nextProd) {
                        this.detailProduct = nextProd;
                        this.detailImgIndex = 0;
                        this.renderProductDetail();
                    }
                });
            });
            document.getElementById('mkaDetailAddBagBtn')?.addEventListener('click', () => {
                if (inCartQty > 0) {
                    this.closeProductDetail(false);
                    this.switchTab('bag');
                } else {
                    ord?.addToCart(p, 1, false);
                    this.renderAll();
                }
            });
            document.getElementById('mkaDetailBuyNowBtn')?.addEventListener('click', () => {
                if (isAvailable) ord?.buyNow(p, 1);
            });
        }

        // ------------------------------------------------------------------
        // BOTTOM SHEETS: PINCODE & SORT/FILTER
        // ------------------------------------------------------------------
        openPincodeSheet() {
            const back = document.getElementById('mkMobSheetBackdrop');
            if (!back) return;
            back.innerHTML = `
                <div class="mka-sheet-card">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
                        <strong style="font-size:1rem; color:#0F172A;">Check Delivery Pincode</strong>
                        <button type="button" id="mkaSheetCloseBtn" style="border:none; background:#F1F5F9; border-radius:50%; width:30px; height:30px;">✕</button>
                    </div>
                    <p style="font-size:0.78rem; color:#64748B; margin:0 0 10px;">Enter a 6-digit PIN code (Vizag 530xxx offers Same-Day / 15-Min Pickup).</p>
                    <div style="display:flex; gap:8px;">
                        <input type="tel" id="mkaSheetPinInput" maxlength="6" value="${this.esc(this.selectedPincode)}" style="flex:1; border:1px solid #CBD5E1; border-radius:9px; padding:10px 12px; font-size:0.92rem;">
                        <button type="button" id="mkaSheetPinSaveBtn" class="mka-detail-btn-primary" style="padding:10px 18px;">Apply</button>
                    </div>
                </div>
            `;
            back.classList.add('is-open');
            back.setAttribute('aria-hidden', 'false');
            if (window.history.state?.mkaModal !== 'sheet') {
                this.pushMobileHistory({ mkaModal: 'sheet', kind: 'pincode' }, window.location.hash || `#${this.activeTab}`);
            }
            document.getElementById('mkaSheetCloseBtn')?.addEventListener('click', () => this.closeBottomSheet());
            document.getElementById('mkaSheetPinSaveBtn')?.addEventListener('click', () => {
                const digits = (document.getElementById('mkaSheetPinInput')?.value || '').replace(/\D/g, '').slice(0, 6);
                if (digits.length === 6) {
                    this.selectedPincode = digits;
                    localStorage.setItem('mkart_mob_pincode', digits);
                    this.closeBottomSheet();
                    this.renderViewport();
                } else {
                    this.getOrder()?.showToast('Enter a valid 6-digit PIN code.');
                }
            });
        }

        openFilterSheet() {
            const back = document.getElementById('mkMobSheetBackdrop');
            if (!back) return;
            back.innerHTML = `
                <div class="mka-sheet-card">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
                        <strong style="font-size:1rem; color:#0F172A;">Sort &amp; Filter</strong>
                        <button type="button" id="mkaSheetCloseBtn" style="border:none; background:#F1F5F9; border-radius:50%; width:30px; height:30px;">✕</button>
                    </div>
                    <div style="font-size:0.76rem; font-weight:800; color:#64748B; margin-bottom:6px;">SORT BY</div>
                    <div style="display:flex; flex-direction:column; gap:6px; margin-bottom:14px;">
                        ${SORT_OPTIONS.map(s => `
                            <label class="mk-option-card ${this.sortBy === s.id ? 'is-selected' : ''}">
                                <input type="radio" name="mkaSortOpt" value="${s.id}" ${this.sortBy === s.id ? 'checked' : ''}>
                                <span class="mk-option-title">${this.esc(s.label)}</span>
                            </label>
                        `).join('')}
                    </div>
                    <label style="display:flex; align-items:center; justify-content:space-between; padding:10px 0; border-top:1px solid #E2E8F0; font-size:0.84rem; font-weight:700; color:#0F172A;">
                        <span>Hide Out-of-Stock Items</span>
                        <input type="checkbox" id="mkaInStockOnlyChk" ${this.inStockOnly ? 'checked' : ''} style="width:18px; height:18px; accent-color:#E60000;">
                    </label>
                    <button type="button" id="mkaApplySortSheetBtn" class="mka-detail-btn-primary" style="width:100%; margin-top:10px; padding:12px;">Apply Filters</button>
                </div>
            `;
            back.classList.add('is-open');
            back.setAttribute('aria-hidden', 'false');
            if (window.history.state?.mkaModal !== 'sheet') {
                this.pushMobileHistory({ mkaModal: 'sheet', kind: 'filter' }, window.location.hash || `#${this.activeTab}`);
            }
            document.getElementById('mkaSheetCloseBtn')?.addEventListener('click', () => this.closeBottomSheet());
            document.getElementById('mkaApplySortSheetBtn')?.addEventListener('click', () => {
                const picked = back.querySelector('input[name="mkaSortOpt"]:checked');
                if (picked) this.sortBy = picked.value;
                this.inStockOnly = Boolean(document.getElementById('mkaInStockOnlyChk')?.checked);
                this.closeBottomSheet();
                this.renderViewport();
            });
        }

        async openOrderDetailSheet(orderId) {
            const back = document.getElementById('mkMobSheetBackdrop');
            const ord = this.getOrder();
            if (!back || !ord || !orderId) return;

            const findCached = () => (ord.cloudOrders || []).find(x => x.order_id === orderId)
                || (ord.localOrders || []).find(x => x.order_id === orderId);

            let o = findCached();
            if (!o) return;

            const renderDetail = (orderObj, isLoading) => {
                const cfg = ord.storeConfig || {};
                const waNum = String(cfg.whatsapp_number || '919966258855').replace(/\D/g, '');
                const items = Array.isArray(orderObj.items_json) ? orderObj.items_json : [];
                const stepIdx = ord.getStepProgressIndex(orderObj.order_status, orderObj.delivery_type);
                const alertMeta = typeof ord.getOrderAlertMeta === 'function' ? ord.getOrderAlertMeta(orderObj) : null;
                const isCancelled = stepIdx === -1 || Boolean(alertMeta?.isCancelled);
                const isDelivered = !isCancelled && stepIdx === 3;
                const step3 = orderObj.delivery_type === 'STORE_PICKUP' ? 'Ready Pickup' : 'On the Way';
                const steps = ['Placed', 'Confirmed', step3, 'Delivered'];
                const dt = orderObj.created_at
                    ? new Date(orderObj.created_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
                    : '';
                const helpMsg = alertMeta
                    ? `Hi MKart, checking ${orderObj.order_status} / payment (${orderObj.payment_status}) for Order #${orderObj.order_id} (₹${Math.round(orderObj.total_amount || 0)}).`
                    : `Hi MKart, checking update for Order #${orderObj.order_id} (₹${Math.round(orderObj.total_amount || 0)}).`;

                back.innerHTML = `
                    <div class="mka-sheet-card" role="dialog" aria-modal="true" aria-label="Order #${this.esc(orderObj.order_id)} details" style="max-height:82vh; overflow-y:auto;">
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; margin-bottom:12px;">
                            <div>
                                <strong style="font-size:1rem; color:#0F172A;">Order #${this.esc(orderObj.order_id)}</strong>
                                ${dt ? `<div style="font-size:0.74rem; color:#475569; margin-top:2px;">${this.esc(dt)}</div>` : ''}
                            </div>
                            <button type="button" id="mkaSheetCloseBtn" class="mka-sheet-close-btn" aria-label="Close order details"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
                        </div>

                        ${isLoading ? `
                            <div style="text-align:center; padding:18px; color:#64748B; font-size:0.84rem;">
                                <i class="fa-solid fa-spinner fa-spin"></i> Loading order details...
                            </div>
                        ` : `
                            <div style="margin-bottom:10px;">
                                <span class="mk-status-pill ${isDelivered ? 'is-delivered' : (isCancelled ? 'is-cancelled' : '')}">${isDelivered ? '<i class="fa-solid fa-circle-check"></i> ' : ''}${this.esc(orderObj.order_status || 'Order Placed')}</span>
                            </div>

                            ${alertMeta ? `
                                <div class="mk-payment-alert-box" style="margin-bottom:10px;">
                                    <i class="fa-solid fa-circle-exclamation"></i>
                                    <div>
                                        <div style="font-weight:800; color:#991B1B;">${this.esc(alertMeta.heading)}</div>
                                        <div style="margin-top:2px;">${this.esc(alertMeta.subtitle)}</div>
                                    </div>
                                </div>
                            ` : `
                                <div class="mk-track-progress" style="margin-bottom:12px;">
                                    ${steps.map((lbl, idx) => `
                                        <div class="mk-track-step ${(isDelivered || idx < stepIdx) ? 'is-done' : (idx === stepIdx ? 'is-current' : '')}">
                                            <span class="mk-track-dot">${idx <= stepIdx ? '✓' : idx + 1}</span>
                                            <span>${lbl}</span>
                                        </div>
                                    `).join('')}
                                </div>
                            `}

                            ${items.length ? `
                                <div style="border-top:1px solid #E2E8F0; padding-top:10px; margin-bottom:10px;">
                                    <div style="font-size:0.74rem; font-weight:800; color:#64748B; margin-bottom:6px;">ITEMS</div>
                                    ${items.map(it => `
                                        <div style="display:flex; justify-content:space-between; font-size:0.82rem; color:#0F172A; padding:3px 0;">
                                            <span>${this.esc(it.title)} &times; ${Number(it.quantity || 1)}</span>
                                            <strong>${this.fmtPrice((it.unitPrice || it.sellingPrice || 0) * Number(it.quantity || 1))}</strong>
                                        </div>
                                    `).join('')}
                                </div>
                            ` : ''}

                            ${orderObj.address_text ? `
                                <div style="border-top:1px solid #E2E8F0; padding-top:10px; margin-bottom:10px; font-size:0.78rem; color:#475569;">
                                    <div style="font-size:0.72rem; font-weight:800; color:#64748B; margin-bottom:3px;">${orderObj.delivery_type === 'STORE_PICKUP' ? 'PICKUP' : 'DELIVERY ADDRESS'}</div>
                                    ${this.esc(orderObj.address_text)}
                                </div>
                            ` : ''}

                            <div style="display:flex; justify-content:space-between; align-items:center; border-top:1px solid #E2E8F0; padding-top:10px;">
                                <div>
                                    <strong style="font-size:0.98rem; color:#0F172A;">Total: ${this.fmtPrice(orderObj.total_amount)}</strong>
                                    ${orderObj.payment_status ? `<div class="${alertMeta?.isPayIssue ? 'mk-pay-badge-bad' : ''}" style="font-size:0.72rem; color:#64748B;">${this.esc(orderObj.payment_status)}</div>` : ''}
                                </div>
                                <a href="https://wa.me/${waNum}?text=${encodeURIComponent(helpMsg)}" target="_blank" rel="noopener" style="border:1px solid #CBD5E1; border-radius:9px; padding:8px 12px; text-decoration:none; font-size:0.78rem; font-weight:800; color:#0F172A;">
                                    <i class="fa-brands fa-whatsapp" style="color:#16A34A;"></i> Support
                                </a>
                            </div>
                        `}
                    </div>
                `;
                document.getElementById('mkaSheetCloseBtn')?.addEventListener('click', () => this.closeBottomSheet());
                document.getElementById('mkaSheetCloseBtn')?.focus?.({ preventScroll: true });
            };

            const hasDetails = Boolean(o._fullLoaded || (Array.isArray(o.items_json) && o.items_json.length && o.payment_status));
            back.classList.add('is-open');
            back.setAttribute('aria-hidden', 'false');
            if (window.history.state?.mkaModal !== 'sheet') {
                this.pushMobileHistory({ mkaModal: 'sheet', kind: 'order', orderId }, window.location.hash || `#${this.activeTab}`);
            }

            if (hasDetails) {
                renderDetail(o, false);
                return;
            }

            renderDetail(o, true);
            const phone = window.mkartMobileLoyalty?.phone || this.trackPhoneInput || ord.trackPhoneQuery || '';
            const loaded = typeof ord.fetchCloudOrderDetail === 'function'
                ? await ord.fetchCloudOrderDetail(orderId, phone)
                : null;
            if (loaded) {
                o = loaded;
            }
            renderDetail(o, false);
        }

        closeBottomSheet(popHistory = true) {
            const back = document.getElementById('mkMobSheetBackdrop');
            if (back) {
                back.classList.remove('is-open');
                back.setAttribute('aria-hidden', 'true');
            }
            if (popHistory && window.history.state?.mkaModal === 'sheet') {
                window.history.back();
            }
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        window.mkartMobileApp = new MKartMobileApp();
    });
})();
