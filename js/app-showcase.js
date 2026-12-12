/**
 * MKart App Showcase Animated Video-Guide Engine
 * Syncs live latest products into all Titanium iPhone showcase instances
 * (Hero Slide 2 + Full-Screen Get App Experience) and runs the 4-stage
 * interactive walkthrough: Download -> Order -> Delivery -> Rating.
 */
(function () {
    const FALLBACK_PRODUCTS = [
        {
            id: 'mk-mxc73fm1',
            title: 'M3 Max Drone',
            selling_price: 2499,
            mrp: 3999,
            discount_percent: 38,
            image: 'images/gadgets.png'
        },
        {
            id: 'mk-mw4yuqpz',
            title: 'AirPods Pro 2nd Gen Style TWS',
            selling_price: 599,
            mrp: 1499,
            discount_percent: 60,
            image: 'images/category-audio-v2.png'
        },
        {
            id: 'mk-gd-05',
            title: 'Mini Pocket Thermal Printer',
            selling_price: 1199,
            mrp: 1999,
            discount_percent: 40,
            image: 'images/hero-slider/mini-printer.png'
        },
        {
            id: 'mk-ch-02',
            title: '65W GaN Dual Fast Charger',
            selling_price: 599,
            mrp: 1499,
            discount_percent: 60,
            image: 'images/category-charging-v2.png'
        }
    ];

    const GUIDE_STEPS = [
        {
            key: 'download',
            pillBadge: '<i class="fa-solid fa-download"></i> Step 1',
            pillText: 'Easy 15-Sec App Install'
        },
        {
            key: 'order',
            pillBadge: '<i class="fa-solid fa-bag-shopping"></i> Step 2',
            pillText: 'Latest Drops & 1-Tap Order'
        },
        {
            key: 'delivery',
            pillBadge: '<i class="fa-solid fa-truck-fast"></i> Step 3',
            pillText: 'Live Pan-India Tracking'
        },
        {
            key: 'rating',
            pillBadge: '<i class="fa-solid fa-star"></i> 4.9',
            pillText: 'Verified Buyer Ratings'
        }
    ];

    class AppPhoneShowcase {
        constructor() {
            this.containers = Array.from(document.querySelectorAll('[data-app-showcase]')).map((root) => ({
                root,
                frontStage: root.querySelector('[data-front-stage]'),
                darkStage: root.querySelector('[data-dark-stage]'),
                storyBars: root.querySelectorAll('.phone-story-seg'),
                stepTabs: root.querySelectorAll('.phone-guide-tab'),
                floatingPill: root.querySelector('[data-floating-pill]')
            })).filter(c => c.frontStage && c.darkStage);

            if (!this.containers.length) return;

            this.products = [...FALLBACK_PRODUCTS];
            this.activeStep = 0;
            this.timer = null;
            this.isPaused = false;
            this.stepMs = 3800;

            this.bindEvents();
            this.updateClocks();
            this.clockTimer = setInterval(() => this.updateClocks(), 10000);
            this.renderAll();
            this.startLoop();
        }

        updateClocks() {
            const now = new Date();
            let hours = now.getHours() % 12;
            if (hours === 0) hours = 12;
            const mins = String(now.getMinutes()).padStart(2, '0');
            const timeStr = `${hours}:${mins}`;
            document.querySelectorAll('[data-phone-clock]').forEach((el) => {
                if (el.textContent !== timeStr) {
                    el.textContent = timeStr;
                }
            });
        }

        escapeHtml(str) {
            return String(str || '')
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;');
        }

        getImg(product) {
            if (!product) return 'images/gadgets.png';
            if (product.specs && Array.isArray(product.specs.images) && product.specs.images[0]) {
                return product.specs.images[0];
            }
            if (Array.isArray(product.images) && product.images[0]) {
                return product.images[0];
            }
            return product.image || 'images/gadgets.png';
        }

        getDiscount(product) {
            if (!product) return 0;
            if (product.discount_percent) return Number(product.discount_percent);
            const mrp = Number(product.mrp || 0);
            const price = Number(product.selling_price || 0);
            return mrp > price && price > 0 ? Math.round(((mrp - price) / mrp) * 100) : 0;
        }

        formatPrice(val) {
            return `₹${Number(val || 0).toLocaleString('en-IN')}`;
        }

        updateProducts(list) {
            if (!Array.isArray(list) || list.length === 0) return;
            const inStock = list.filter(p => p && p.stock_status !== 'out_of_stock');
            const source = inStock.length > 0 ? inStock : list;
            this.products = source.slice(0, 4);
            this.renderAll();
        }

        bindEvents() {
            this.containers.forEach((inst) => {
                inst.stepTabs.forEach((tab) => {
                    tab.addEventListener('click', (e) => {
                        e.stopPropagation();
                        const idx = Number(tab.getAttribute('data-guide-step') || 0);
                        this.goToStep(idx);
                        this.restartLoop();
                    });
                });

                inst.root.addEventListener('mouseenter', () => { this.isPaused = true; });
                inst.root.addEventListener('mouseleave', () => { this.isPaused = false; });
            });
        }

        goToStep(idx) {
            this.activeStep = (idx + GUIDE_STEPS.length) % GUIDE_STEPS.length;
            this.renderAll();
        }

        restartFromBeginning() {
            this.isPaused = false;
            this.goToStep(0);
            this.restartLoop();
        }

        startLoop() {
            this.stopLoop();
            this.timer = setInterval(() => {
                if (!this.isPaused) {
                    this.goToStep(this.activeStep + 1);
                }
            }, this.stepMs);
        }

        stopLoop() {
            if (this.timer) {
                clearInterval(this.timer);
                this.timer = null;
            }
        }

        restartLoop() {
            this.startLoop();
        }

        renderAll() {
            const frontHtml = this.buildFrontSceneHtml();
            const darkHtml = this.buildDarkFeedHtml();
            const step = GUIDE_STEPS[this.activeStep];

            this.containers.forEach((inst) => {
                inst.frontStage.innerHTML = frontHtml;
                inst.darkStage.innerHTML = darkHtml;

                inst.storyBars.forEach((seg, idx) => {
                    seg.classList.remove('is-done', 'is-active');
                    if (idx < this.activeStep) {
                        seg.classList.add('is-done');
                    } else if (idx === this.activeStep) {
                        void seg.offsetWidth;
                        seg.classList.add('is-active');
                    }
                });

                inst.stepTabs.forEach((tab, idx) => {
                    tab.classList.toggle('is-active', idx === this.activeStep);
                });

                if (inst.floatingPill) {
                    inst.floatingPill.innerHTML = `
                        <span class="pill-star pill-step-${step.key}">${step.pillBadge}</span>
                        <span>${step.pillText}</span>
                    `;
                }
            });
        }

        buildDarkFeedHtml() {
            const latest = this.products.slice(0, 3);
            const spotlightIdx = this.activeStep % latest.length;
            const heroProd = latest[spotlightIdx] || latest[0];
            const heroDisc = this.getDiscount(heroProd);

            const listHtml = latest.map((p, idx) => {
                const isSpot = idx === spotlightIdx;
                return `
                    <div class="phone-mini-item ${isSpot ? 'is-spotlight' : ''}">
                        <img src="${this.escapeHtml(this.getImg(p))}" alt="${this.escapeHtml(p.title)}">
                        <div class="phone-mini-info">
                            <strong>${this.escapeHtml(p.title)}</strong>
                            <span>${this.formatPrice(p.selling_price)}${p.mrp ? ` <small>${this.formatPrice(p.mrp)}</small>` : ''}</span>
                        </div>
                        <span class="phone-mini-btn ${isSpot ? 'is-pulsing' : ''}">Order</span>
                    </div>
                `;
            }).join('');

            return `
                <div class="phone-featured-dark anim-scene-in">
                    <div class="phone-featured-copy">
                        <span class="phone-banner-pill">LATEST DROP</span>
                        <strong>${this.escapeHtml(heroProd.title)}</strong>
                        <span class="phone-featured-price">${this.formatPrice(heroProd.selling_price)} ${heroDisc > 0 ? `<small>${heroDisc}% OFF</small>` : ''}</span>
                    </div>
                    <img src="${this.escapeHtml(this.getImg(heroProd))}" alt="${this.escapeHtml(heroProd.title)}">
                </div>
                <div class="phone-section-label">Latest Products</div>
                ${listHtml}
            `;
        }

        buildFrontSceneHtml() {
            const step = GUIDE_STEPS[this.activeStep].key;
            const p0 = this.products[0] || FALLBACK_PRODUCTS[0];
            const p1 = this.products[1] || FALLBACK_PRODUCTS[1];
            const p0Disc = this.getDiscount(p0);

            if (step === 'download') {
                return `
                    <div class="phone-scene anim-scene-in">
                        <div class="scene-dl-card">
                            <div class="scene-dl-top">
                                <img src="images/icon-192.png" alt="MKart" class="scene-dl-icon">
                                <div class="scene-dl-meta">
                                    <strong>MKart Official App</strong>
                                    <span>Installing v2.0.1 &bull; Free</span>
                                </div>
                                <span class="scene-dl-check"><i class="fa-solid fa-check"></i></span>
                            </div>
                            <div class="scene-dl-track">
                                <div class="scene-dl-fill"></div>
                            </div>
                            <div class="scene-dl-status">
                                <span>Verified &amp; Safe</span>
                                <span class="scene-dl-pct">100% Ready</span>
                            </div>
                        </div>

                        <div class="phone-section-label">Unlocked Inside App</div>
                        <div class="phone-mini-item is-highlighted">
                            <img src="${this.escapeHtml(this.getImg(p0))}" alt="${this.escapeHtml(p0.title)}">
                            <div class="phone-mini-info">
                                <strong>${this.escapeHtml(p0.title)}</strong>
                                <span>${this.formatPrice(p0.selling_price)}${p0Disc > 0 ? ` <small>${p0Disc}% OFF</small>` : ''}</span>
                            </div>
                            <span class="phone-mini-btn">New</span>
                        </div>
                        <div class="phone-mini-item">
                            <img src="${this.escapeHtml(this.getImg(p1))}" alt="${this.escapeHtml(p1.title)}">
                            <div class="phone-mini-info">
                                <strong>${this.escapeHtml(p1.title)}</strong>
                                <span>${this.formatPrice(p1.selling_price)}</span>
                            </div>
                            <span class="phone-mini-btn">Deal</span>
                        </div>
                    </div>
                `;
            }

            if (step === 'order') {
                return `
                    <div class="phone-scene anim-scene-in">
                        <div class="scene-order-banner">
                            <div>
                                <span class="phone-banner-pill">LATEST PRODUCTS</span>
                                <strong>1-Tap Instant Order</strong>
                            </div>
                            <span class="scene-tap-badge"><i class="fa-solid fa-hand-pointer"></i> Tap</span>
                        </div>

                        <div class="phone-mini-item is-order-target">
                            <img src="${this.escapeHtml(this.getImg(p0))}" alt="${this.escapeHtml(p0.title)}">
                            <div class="phone-mini-info">
                                <strong>${this.escapeHtml(p0.title)}</strong>
                                <span>${this.formatPrice(p0.selling_price)}${p0.mrp ? ` <small>${this.formatPrice(p0.mrp)}</small>` : ''}</span>
                            </div>
                            <span class="phone-mini-btn is-tapped">Ordered ✓</span>
                        </div>

                        <div class="phone-mini-item">
                            <img src="${this.escapeHtml(this.getImg(p1))}" alt="${this.escapeHtml(p1.title)}">
                            <div class="phone-mini-info">
                                <strong>${this.escapeHtml(p1.title)}</strong>
                                <span>${this.formatPrice(p1.selling_price)}</span>
                            </div>
                            <span class="phone-mini-btn">Order</span>
                        </div>

                        <div class="scene-order-toast">
                            <i class="fa-solid fa-circle-check"></i> Order Confirmed! Preparing dispatch...
                        </div>
                    </div>
                `;
            }

            if (step === 'delivery') {
                return `
                    <div class="phone-scene anim-scene-in">
                        <div class="scene-track-header">
                            <img src="${this.escapeHtml(this.getImg(p0))}" alt="${this.escapeHtml(p0.title)}">
                            <div class="scene-track-title">
                                <span class="scene-live-dot">LIVE TRACKING</span>
                                <strong>${this.escapeHtml(p0.title)}</strong>
                            </div>
                        </div>

                        <div class="scene-route-bar">
                            <span class="route-progress"></span>
                            <span class="route-truck"><i class="fa-solid fa-truck-fast"></i></span>
                        </div>

                        <div class="scene-timeline">
                            <div class="tl-row is-done">
                                <i class="fa-solid fa-circle-check"></i>
                                <span>Order Confirmed</span>
                                <small>Done</small>
                            </div>
                            <div class="tl-row is-done">
                                <i class="fa-solid fa-box"></i>
                                <span>Packed &amp; Quality Checked</span>
                                <small>Done</small>
                            </div>
                            <div class="tl-row is-moving">
                                <i class="fa-solid fa-truck-fast"></i>
                                <span>Express Pan-India Delivery</span>
                                <small>On Way</small>
                            </div>
                        </div>
                    </div>
                `;
            }

            return `
                <div class="phone-scene anim-scene-in">
                    <div class="scene-rating-hero">
                        <div class="scene-delivered-pill"><i class="fa-solid fa-box-open"></i> Delivered Safely!</div>
                        <div class="scene-stars-row">
                            <i class="fa-solid fa-star s1"></i>
                            <i class="fa-solid fa-star s2"></i>
                            <i class="fa-solid fa-star s3"></i>
                            <i class="fa-solid fa-star s4"></i>
                            <i class="fa-solid fa-star s5"></i>
                        </div>
                        <strong>4.9 / 5 Verified Rating</strong>
                        <p>&ldquo;Genuine ${this.escapeHtml(p0.title)} &amp; super fast delivery!&rdquo;</p>
                    </div>

                    <div class="phone-mini-item is-highlighted">
                        <img src="${this.escapeHtml(this.getImg(p0))}" alt="${this.escapeHtml(p0.title)}">
                        <div class="phone-mini-info">
                            <strong>${this.escapeHtml(p0.title)}</strong>
                            <span>Verified Purchase &bull; ★ 5.0</span>
                        </div>
                        <span class="phone-mini-btn">Buy</span>
                    </div>
                </div>
            `;
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        window.AppPhoneShowcase = new AppPhoneShowcase();
    });
})();
