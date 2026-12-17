/**
 * MKart Web Admin Storefront & Offers — Lazy-Loaded Sub-Tabs:
 * Store & Delivery (530026 / ₹49), Coupons (with on-demand product picker),
 * Trending & Hero Banners, and Live Broadcast Pill
 */
(function () {
    const { state, escapeHtml, showToast, getSbConfig, getHeaders, ensureValidAuth } = window.MKAdmin;

    const DEFAULT_APP_CONFIG = {
        store_open: true,
        announcement_banner: '15-Min Express Store Pickup Open at Old Gajuwaka • Best Local Prices',
        store_timings: '9:00 AM - 10:00 PM (Open All 7 Days)',
        store_phone: '+919966258855',
        whatsapp_number: '919966258855',
        store_email: 'sales@mkartvizag.in',
        store_address: 'Shop No: 5, Indira Nagar, Old Gajuwaka, Opp Sree Kanya Theater Road, Visakhapatnam - 530026',
        merchant_upi_id: 'Vyapar.175694221031@hdfcbank',
        merchant_code: '8999',
        delivery_fee: 49,
        delivery_fee_ap: 99,
        delivery_fee_national: 199,
        free_radius_km: 10,
        store_lat: 17.7000,
        store_lng: 83.2167,
        free_delivery_pincodes: ['530026', '530011', '530012', '530014', '530015', '530031', '530032', '530044', '530046'],
        latest_version_code: 3,
        latest_version_name: '2.0.1',
        android_update_url: 'https://www.mkartvizag.in/downloads/MKartStore.apk',
        ios_update_url: 'https://www.mkartvizag.in/#download-app',
        update_notes: 'Fast checkout & live order updates',
        live_pill: { enabled: false, id: '', tag: 'FLASH DROP', title: '', subtitle: '', tone: 'deal', ctaText: 'Shop Now', targetType: 'tab:trending', imageUrl: '' },
        coupons: [],
        hero_banners: []
    };

    let currentAppConfig = JSON.parse(JSON.stringify(DEFAULT_APP_CONFIG));
    let activeCouponModalIdx = -1;

    function switchStorefrontSubtab(subKey, btnEl) {
        document.querySelectorAll('#tab-storefront .subtab-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('#tab-storefront .subtab-pane').forEach(p => p.classList.remove('active'));
        btnEl?.classList.add('active');
        document.getElementById(`subtab-${subKey}`)?.classList.add('active');

        if ((subKey === 'trending' || subKey === 'broadcast') && !state.loadedTabs.products && typeof window.loadProducts === 'function') {
            window.loadProducts(false).then(() => {
                populateTrendingSlots();
                renderBroadcastProductPicker();
            });
        } else if (subKey === 'trending') {
            populateTrendingSlots();
        } else if (subKey === 'broadcast') {
            renderBroadcastProductPicker();
        }
    }

    async function loadAppConfig(notify = false) {
        const { url } = getSbConfig();
        if (!url) { populateAppConfigForm(); return; }
        try {
            const res = await fetch(`${url}/rest/v1/app_config?id=eq.mobile_store_config&select=*`, { headers: getHeaders() });
            if (res.ok) {
                const rows = await res.json();
                if (Array.isArray(rows) && rows[0]?.config_json) {
                    currentAppConfig = { ...JSON.parse(JSON.stringify(DEFAULT_APP_CONFIG)), ...rows[0].config_json };
                }
                state.appConfig = currentAppConfig;
                populateAppConfigForm();
                if (notify) showToast('Loaded Storefront config');
            } else {
                populateAppConfigForm();
            }
        } catch (_) {
            populateAppConfigForm();
        }
    }

    function populateAppConfigForm() {
        const c = currentAppConfig;
        const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
        const openEl = document.getElementById('acStoreOpen');
        const openLbl = document.getElementById('acStoreOpenLabel');
        if (openEl) {
            openEl.checked = c.store_open !== false;
            if (openLbl) openLbl.textContent = openEl.checked ? 'OPEN' : 'CLOSED';
            openEl.onchange = () => { if (openLbl) openLbl.textContent = openEl.checked ? 'OPEN' : 'CLOSED'; };
        }
        setVal('acAnnouncement', c.announcement_banner || '');
        setVal('acTimings', c.store_timings || '');
        setVal('acPhone', c.store_phone || '');
        setVal('acWhatsapp', c.whatsapp_number || '');
        setVal('acEmail', c.store_email || 'sales@mkartvizag.in');
        setVal('acAddress', c.store_address || '');
        setVal('acDeliveryFee', c.delivery_fee !== undefined && c.delivery_fee !== null ? Number(c.delivery_fee) : 49);
        setVal('acDeliveryFeeAp', c.delivery_fee_ap !== undefined && c.delivery_fee_ap !== null ? Number(c.delivery_fee_ap) : 99);
        setVal('acDeliveryFeeNational', c.delivery_fee_national !== undefined && c.delivery_fee_national !== null ? Number(c.delivery_fee_national) : 199);
        setVal('acFreeRadiusKm', c.free_radius_km !== undefined && c.free_radius_km !== null ? Number(c.free_radius_km) : 10);
        setVal('acStoreLat', c.store_lat !== undefined && c.store_lat !== null ? Number(c.store_lat) : 17.7000);
        setVal('acStoreLng', c.store_lng !== undefined && c.store_lng !== null ? Number(c.store_lng) : 83.2167);
        const pins = Array.isArray(c.free_delivery_pincodes) ? c.free_delivery_pincodes : DEFAULT_APP_CONFIG.free_delivery_pincodes;
        setVal('acFreeDeliveryPins', pins.join(', '));
        setVal('acUpiId', c.merchant_upi_id || '');
        setVal('acMerchantCode', c.merchant_code || '');

        const lp = (c.live_pill && typeof c.live_pill === 'object') ? c.live_pill : DEFAULT_APP_CONFIG.live_pill;
        const pillEn = document.getElementById('acPillEnabled');
        if (pillEn) pillEn.checked = Boolean(lp.enabled);
        setVal('acPillTone', lp.tone || 'deal');
        setVal('acPillTag', lp.tag || 'FLASH DROP');
        setVal('acPillTitle', lp.title || '');
        setVal('acPillSubtitle', lp.subtitle || '');
        setVal('acPillCtaText', lp.ctaText || 'Shop Now');
        setVal('acPillTarget', lp.targetType || 'tab:trending');
        setVal('acPillImageUrl', lp.imageUrl || '');

        updateLivePillPreview();
        renderAppCoupons();
        renderAppBanners();
    }

    // Coupons (Lightweight: Product picker opens in modal on demand)
    function renderAppCoupons() {
        const listEl = document.getElementById('acCouponsList');
        if (!listEl) return;
        const coupons = Array.isArray(currentAppConfig.coupons) ? currentAppConfig.coupons : [];
        if (!coupons.length) {
            listEl.innerHTML = `<div style="color:#64748b;font-size:0.86rem;padding:12px 0;">No coupons configured. Click "Add Coupon" above.</div>`;
            return;
        }
        listEl.innerHTML = coupons.map((cp, idx) => {
            const pids = Array.isArray(cp.productIds) ? cp.productIds : [];
            const dels = Array.isArray(cp.allowedDeliveryTypes) && cp.allowedDeliveryTypes.length ? cp.allowedDeliveryTypes : ['HOME_DELIVERY', 'STORE_PICKUP'];
            const pays = Array.isArray(cp.allowedPaymentMethods) && cp.allowedPaymentMethods.length ? cp.allowedPaymentMethods : ['UPI_DIRECT', 'PAY_AT_STORE'];
            return `
            <div class="settings-card" style="padding:14px;margin-bottom:10px;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
                    <label style="display:inline-flex;align-items:center;gap:6px;font-weight:800;cursor:pointer;">
                        <input type="checkbox" ${cp.active !== false ? 'checked' : ''} onchange="updateAppCoupon(${idx}, 'active', this.checked)">
                        Active Coupon #${idx + 1}
                    </label>
                    <div style="display:flex;gap:6px;">
                        <button type="button" class="btn btn-outline btn-sm" onclick="openCouponProductsModal(${idx})"><i class="fa-solid fa-box-open"></i> Products (${pids.length || 'All'})</button>
                        <button type="button" class="btn btn-danger btn-sm" onclick="removeAppCoupon(${idx})"><i class="fa-solid fa-trash"></i></button>
                    </div>
                </div>
                <div class="form-grid" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;">
                    <div class="form-group"><label>Code</label><input type="text" class="form-control" value="${escapeHtml(cp.code)}" oninput="updateAppCoupon(${idx}, 'code', this.value.toUpperCase())"></div>
                    <div class="form-group"><label>Title</label><input type="text" class="form-control" value="${escapeHtml(cp.title)}" oninput="updateAppCoupon(${idx}, 'title', this.value)"></div>
                    <div class="form-group"><label>Min Spend (₹)</label><input type="number" class="form-control" value="${Number(cp.minOrderAmount || 0)}" oninput="updateAppCoupon(${idx}, 'minOrderAmount', Number(this.value)||0)"></div>
                    <div class="form-group"><label>Flat Off (₹)</label><input type="number" class="form-control" value="${Number(cp.flatDiscount || 0)}" oninput="updateAppCoupon(${idx}, 'flatDiscount', Number(this.value)||0)"></div>
                    <div class="form-group"><label>% Off</label><input type="number" class="form-control" value="${Number(cp.percentDiscount || 0)}" oninput="updateAppCoupon(${idx}, 'percentDiscount', parseInt(this.value||'0',10))"></div>
                    <div class="form-group"><label>Max Cap (₹)</label><input type="number" class="form-control" value="${Number(cp.maxDiscount || 0)}" oninput="updateAppCoupon(${idx}, 'maxDiscount', Number(this.value)||0)"></div>
                </div>
                <div style="display:flex;gap:14px;flex-wrap:wrap;margin-top:10px;font-size:0.78rem;font-weight:700;">
                    <label><input type="checkbox" ${dels.includes('HOME_DELIVERY') ? 'checked' : ''} onchange="toggleCouponConstraint(${idx}, 'allowedDeliveryTypes', 'HOME_DELIVERY', this)"> Home Delivery</label>
                    <label><input type="checkbox" ${dels.includes('STORE_PICKUP') ? 'checked' : ''} onchange="toggleCouponConstraint(${idx}, 'allowedDeliveryTypes', 'STORE_PICKUP', this)"> Store Pickup</label>
                    <label><input type="checkbox" ${pays.includes('UPI_DIRECT') ? 'checked' : ''} onchange="toggleCouponConstraint(${idx}, 'allowedPaymentMethods', 'UPI_DIRECT', this)"> Paid Online (PayU)</label>
                    <label><input type="checkbox" ${pays.includes('PAY_AT_STORE') ? 'checked' : ''} onchange="toggleCouponConstraint(${idx}, 'allowedPaymentMethods', 'PAY_AT_STORE', this)"> Pay at Store</label>
                </div>
            </div>`;
        }).join('');
    }

    async function openCouponProductsModal(idx) {
        activeCouponModalIdx = idx;
        if (!state.loadedTabs.products && typeof window.loadProducts === 'function') {
            await window.loadProducts(false);
        }
        renderCouponModalList('');
        document.getElementById('couponProductsModal')?.showModal();
    }

    function renderCouponModalList(search = '') {
        const cp = currentAppConfig.coupons?.[activeCouponModalIdx];
        const box = document.getElementById('couponModalProdList');
        if (!cp || !box) return;
        const pids = new Set(Array.isArray(cp.productIds) ? cp.productIds.map(String) : []);
        const q = search.trim().toLowerCase();
        const prods = (state.products || []).filter(p => !q || `${p.title || ''} ${p.category || ''}`.toLowerCase().includes(q));
        box.innerHTML = prods.slice(0, 80).map(p => {
            const checked = pids.has(String(p.id));
            return `<label style="display:flex;align-items:center;gap:8px;padding:7px 9px;border:1px solid ${checked ? '#2563eb' : '#e2e8f0'};border-radius:8px;cursor:pointer;font-size:0.8rem;">
                <input type="checkbox" ${checked ? 'checked' : ''} onchange="toggleCouponProductId('${escapeHtml(p.id)}', this.checked)">
                <span style="flex:1;">${escapeHtml(p.title)}</span>
                <strong>₹${Math.round(p.selling_price || 0)}</strong>
            </label>`;
        }).join('') || '<div style="color:#64748b;font-size:0.82rem;">No products found.</div>';
    }

    function toggleCouponProductId(pid, checked) {
        const cp = currentAppConfig.coupons?.[activeCouponModalIdx];
        if (!cp) return;
        const set = new Set(Array.isArray(cp.productIds) ? cp.productIds.map(String) : []);
        if (checked) set.add(String(pid));
        else set.delete(String(pid));
        cp.productIds = Array.from(set);
        renderAppCoupons();
    }

    function clearCouponProductScope() {
        const cp = currentAppConfig.coupons?.[activeCouponModalIdx];
        if (!cp) return;
        cp.productIds = [];
        renderCouponModalList(document.getElementById('couponModalSearch')?.value || '');
        renderAppCoupons();
    }

    function addAppCouponRow() {
        currentAppConfig.coupons = currentAppConfig.coupons || [];
        currentAppConfig.coupons.unshift({ code: 'NEWOFFER', title: 'Flat ₹50 OFF', description: 'Valid on ₹499+', minOrderAmount: 499, flatDiscount: 50, percentDiscount: 0, maxDiscount: 50, active: true });
        renderAppCoupons();
    }

    function removeAppCoupon(idx) {
        currentAppConfig.coupons.splice(idx, 1);
        renderAppCoupons();
    }

    function toggleCouponConstraint(idx, field, key, el) {
        const cp = currentAppConfig.coupons?.[idx];
        if (!cp) return;
        const all = field === 'allowedDeliveryTypes' ? ['HOME_DELIVERY', 'STORE_PICKUP'] : ['UPI_DIRECT', 'PAY_AT_STORE'];
        let cur = Array.isArray(cp[field]) && cp[field].length ? [...cp[field]] : [...all];
        if (el.checked) { if (!cur.includes(key)) cur.push(key); }
        else cur = cur.filter(k => k !== key);
        if (!cur.length) { el.checked = true; showToast('At least one option must stay enabled.'); return; }
        cp[field] = cur.length >= all.length ? [] : cur;
    }

    // Trending Showcase (Slots 1-4)
    function populateTrendingSlots() {
        const available = (state.products || []).filter(p => p && p.stock_status !== 'out_of_stock');
        const trendingSorted = available.filter(p => p.specs && p.specs.is_trending).sort((a, b) => Number(a.specs.trending_rank || 99) - Number(b.specs.trending_rank || 99));
        for (let s = 1; s <= 4; s++) {
            const sel = document.getElementById(`tsProduct${s}`);
            const bInp = document.getElementById(`tsBadge${s}`);
            const vInp = document.getElementById(`tsVideo${s}`);
            if (!sel) continue;
            sel.innerHTML = `<option value="">-- ${s === 1 ? 'Choose Product *' : 'None / Empty'} --</option>` +
                available.map(p => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.title)} (₹${Math.round(p.selling_price || 0)})</option>`).join('');
            const match = trendingSorted.find(p => Number(p.specs?.trending_rank) === s) || trendingSorted[s - 1];
            if (match) {
                sel.value = match.id;
                if (bInp) bInp.value = match.specs?.trending_badge || (s === 1 ? "Today's Trending Gadget" : '');
                if (vInp) vInp.value = match.specs?.video_url || '';
            }
        }
    }

    async function saveTrendingShowcase() {
        if (!(await ensureValidAuth())) return;
        const { url } = getSbConfig();
        const chosen = [];
        const seen = new Set();
        for (let s = 1; s <= 4; s++) {
            const pid = document.getElementById(`tsProduct${s}`)?.value || '';
            if (!pid) continue;
            if (seen.has(pid)) { showToast('Duplicate product across trending slots'); return; }
            seen.add(pid);
            const p = state.products.find(x => x.id === pid);
            if (p) chosen.push({ slot: s, p, badge: document.getElementById(`tsBadge${s}`)?.value.trim() || '', video: document.getElementById(`tsVideo${s}`)?.value.trim() || '' });
        }
        if (!chosen.length) { showToast('Select at least Slot 1 product'); return; }

        for (const item of chosen) {
            const specsObj = (item.p.specs && typeof item.p.specs === 'object') ? { ...item.p.specs } : {};
            specsObj.is_trending = true;
            specsObj.trending_rank = item.slot;
            specsObj.trending_badge = item.badge;
            specsObj.video_url = item.video;
            await fetch(`${url}/rest/v1/products?id=eq.${encodeURIComponent(item.p.id)}`, {
                method: 'PATCH',
                headers: getHeaders(),
                body: JSON.stringify({ specs: specsObj, updated_at: new Date().toISOString() })
            });
            item.p.specs = specsObj;
        }
        for (const p of state.products) {
            if (!seen.has(p.id) && p.specs && p.specs.is_trending) {
                const specsObj = { ...p.specs };
                delete specsObj.is_trending; delete specsObj.trending_rank; delete specsObj.trending_badge; delete specsObj.video_url;
                await fetch(`${url}/rest/v1/products?id=eq.${encodeURIComponent(p.id)}`, {
                    method: 'PATCH',
                    headers: getHeaders(),
                    body: JSON.stringify({ specs: specsObj, updated_at: new Date().toISOString() })
                });
                p.specs = specsObj;
            }
        }
        showToast('Trending Showcase updated!');
    }

    // Hero Banners
    function renderAppBanners() {
        const listEl = document.getElementById('acBannersList');
        if (!listEl) return;
        const banners = Array.isArray(currentAppConfig.hero_banners) ? currentAppConfig.hero_banners : [];
        if (!banners.length) {
            listEl.innerHTML = `<div style="color:#64748b;font-size:0.84rem;">No banners configured.</div>`;
            return;
        }
        listEl.innerHTML = banners.map((b, idx) => `
            <div class="settings-card" style="padding:12px;margin-bottom:10px;">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                    <strong>Banner #${idx + 1}</strong>
                    <div style="display:flex;gap:6px;">
                        <button type="button" class="btn btn-outline btn-sm" onclick="triggerBannerUpload(${idx})"><i class="fa-solid fa-image"></i> Upload Image</button>
                        <button type="button" class="btn btn-danger btn-sm" onclick="removeAppBanner(${idx})"><i class="fa-solid fa-trash"></i></button>
                    </div>
                </div>
                <div class="form-grid" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;">
                    <div class="form-group"><label>Tag</label><input type="text" class="form-control" value="${escapeHtml(b.tag)}" oninput="updateAppBanner(${idx}, 'tag', this.value)"></div>
                    <div class="form-group"><label>Title</label><input type="text" class="form-control" value="${escapeHtml(b.title)}" oninput="updateAppBanner(${idx}, 'title', this.value)"></div>
                    <div class="form-group"><label>Subtitle</label><input type="text" class="form-control" value="${escapeHtml(b.subtitle)}" oninput="updateAppBanner(${idx}, 'subtitle', this.value)"></div>
                    <div class="form-group"><label>Image URL</label><input type="text" class="form-control" value="${escapeHtml(b.imagePath)}" oninput="updateAppBanner(${idx}, 'imagePath', this.value)"></div>
                </div>
            </div>`).join('');
    }

    function addAppBannerRow() {
        currentAppConfig.hero_banners = currentAppConfig.hero_banners || [];
        currentAppConfig.hero_banners.push({ id: 'banner-' + Date.now().toString(36), tag: 'FLASH DEAL', title: 'New Arrival', subtitle: 'Best local prices', ctaText: 'Shop Now', targetCategory: 'All', imagePath: 'images/gadgets.png', gradientStartHex: 4279179050, gradientEndHex: 4280166715 });
        renderAppBanners();
    }

    function triggerBannerUpload(idx) {
        const inp = document.getElementById('bannerDirectUploadInput');
        if (!inp) return;
        inp.onchange = (e) => {
            const files = Array.from(e.target.files || []);
            e.target.value = '';
            if (files.length && typeof window.handleFileUpload === 'function') {
                window.handleFileUpload([files[0]], [], `banner_${idx}`);
            }
        };
        inp.click();
    }

    function applyUploadedBannerUrl(idx, url) {
        if (currentAppConfig.hero_banners?.[idx]) {
            currentAppConfig.hero_banners[idx].imagePath = url;
            renderAppBanners();
        }
    }

    // Live Broadcast Pill
    function renderBroadcastProductPicker() {
        const sel = document.getElementById('acPillProductPick');
        if (!sel) return;
        const active = (state.products || []).filter(p => p && p.stock_status !== 'out_of_stock');
        sel.innerHTML = `<option value="">-- Optional: Pick product to announce --</option>` +
            active.map(p => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.title)} (₹${Math.round(p.selling_price || 0)})</option>`).join('');
    }

    function applyPillProductPick(pid) {
        const p = (state.products || []).find(x => String(x.id) === String(pid));
        if (!p) return;
        document.getElementById('acPillTag').value = 'FEATURED DEAL';
        document.getElementById('acPillTitle').value = `${p.title} — ₹${Math.round(p.selling_price || 0)}`;
        document.getElementById('acPillSubtitle').value = 'Limited stock at Old Gajuwaka';
        document.getElementById('acPillTarget').value = `product:${p.id}`;
        document.getElementById('acPillImageUrl').value = p.image || '';
        document.getElementById('acPillEnabled').checked = true;
        updateLivePillPreview();
    }

    function updateLivePillPreview() {
        const preview = document.getElementById('acPillPreview');
        if (!preview) return;
        const tag = document.getElementById('acPillTag')?.value || 'FLASH DROP';
        const title = document.getElementById('acPillTitle')?.value || 'New Offer Live on MKart!';
        const sub = document.getElementById('acPillSubtitle')?.value || '';
        preview.innerHTML = `<span style="font-size:0.65rem;font-weight:800;color:#fca5a5;">${escapeHtml(tag)}</span><strong style="font-size:0.86rem;flex:1;">${escapeHtml(title)}</strong>${sub ? `<span style="font-size:0.74rem;color:#cbd5e1;">${escapeHtml(sub)}</span>` : ''}`;
    }

    async function publishLivePill() {
        const title = (document.getElementById('acPillTitle')?.value || '').trim();
        if (!title) { showToast('Enter a Broadcast Title'); return; }
        document.getElementById('acPillEnabled').checked = true;
        currentAppConfig.live_pill = currentAppConfig.live_pill || {};
        currentAppConfig.live_pill.id = 'pill_' + Date.now().toString(36);
        await saveAppConfig();
    }

    async function saveAppConfig() {
        currentAppConfig.store_open = Boolean(document.getElementById('acStoreOpen')?.checked);
        currentAppConfig.announcement_banner = document.getElementById('acAnnouncement')?.value.trim() || '';
        currentAppConfig.store_timings = document.getElementById('acTimings')?.value.trim() || '';
        currentAppConfig.store_phone = document.getElementById('acPhone')?.value.trim() || '';
        currentAppConfig.whatsapp_number = document.getElementById('acWhatsapp')?.value.trim() || '';
        currentAppConfig.store_email = document.getElementById('acEmail')?.value.trim() || 'sales@mkartvizag.in';
        currentAppConfig.store_address = document.getElementById('acAddress')?.value.trim() || '';
        const rawFee = Number(document.getElementById('acDeliveryFee')?.value);
        currentAppConfig.delivery_fee = Number.isFinite(rawFee) && rawFee >= 0 ? Math.round(rawFee) : 49;
        const rawFeeAp = Number(document.getElementById('acDeliveryFeeAp')?.value);
        currentAppConfig.delivery_fee_ap = Number.isFinite(rawFeeAp) && rawFeeAp >= 0 ? Math.round(rawFeeAp) : 99;
        const rawFeeNat = Number(document.getElementById('acDeliveryFeeNational')?.value);
        currentAppConfig.delivery_fee_national = Number.isFinite(rawFeeNat) && rawFeeNat >= 0 ? Math.round(rawFeeNat) : 199;
        const rawRad = Number(document.getElementById('acFreeRadiusKm')?.value);
        currentAppConfig.free_radius_km = Number.isFinite(rawRad) && rawRad > 0 ? rawRad : 10;
        const rawLat = Number(document.getElementById('acStoreLat')?.value);
        currentAppConfig.store_lat = Number.isFinite(rawLat) && rawLat !== 0 ? rawLat : 17.7000;
        const rawLng = Number(document.getElementById('acStoreLng')?.value);
        currentAppConfig.store_lng = Number.isFinite(rawLng) && rawLng !== 0 ? rawLng : 83.2167;
        const parsedPins = (document.getElementById('acFreeDeliveryPins')?.value || '').split(/[\s,;]+/).map(p => p.replace(/\D/g, '').slice(0, 6)).filter(p => /^\d{6}$/.test(p));
        currentAppConfig.free_delivery_pincodes = parsedPins.length ? Array.from(new Set(parsedPins)) : [...DEFAULT_APP_CONFIG.free_delivery_pincodes];
        currentAppConfig.merchant_upi_id = document.getElementById('acUpiId')?.value.trim() || '';
        currentAppConfig.merchant_code = document.getElementById('acMerchantCode')?.value.trim() || '';

        const pillTitle = (document.getElementById('acPillTitle')?.value || '').trim();
        currentAppConfig.live_pill = {
            enabled: Boolean(document.getElementById('acPillEnabled')?.checked) && Boolean(pillTitle),
            id: currentAppConfig.live_pill?.id || ('pill_' + Date.now().toString(36)),
            tag: (document.getElementById('acPillTag')?.value || 'FLASH DROP').trim(),
            title: pillTitle,
            subtitle: (document.getElementById('acPillSubtitle')?.value || '').trim(),
            tone: document.getElementById('acPillTone')?.value || 'deal',
            ctaText: (document.getElementById('acPillCtaText')?.value || 'Shop Now').trim(),
            targetType: (document.getElementById('acPillTarget')?.value || 'tab:trending').trim(),
            imageUrl: (document.getElementById('acPillImageUrl')?.value || '').trim()
        };

        if (!(await ensureValidAuth())) return;
        const { url } = getSbConfig();
        const res = await fetch(`${url}/rest/v1/app_config`, {
            method: 'POST',
            headers: { ...getHeaders(), 'Prefer': 'resolution=merge-duplicates,return=representation' },
            body: JSON.stringify({ id: 'mobile_store_config', config_json: currentAppConfig, updated_at: new Date().toISOString() })
        });
        if (res.ok) showToast('✅ Saved & Published Storefront Settings!');
        else { const e = await res.json().catch(() => ({})); showToast(`Save failed: ${e.message || res.status}`); }
    }

    window.switchStorefrontSubtab = switchStorefrontSubtab;
    window.loadAppConfig = loadAppConfig;
    window.saveAppConfig = saveAppConfig;
    window.addAppCouponRow = addAppCouponRow;
    window.removeAppCoupon = removeAppCoupon;
    window.updateAppCoupon = (idx, f, v) => { if (currentAppConfig.coupons?.[idx]) currentAppConfig.coupons[idx][f] = v; };
    window.toggleCouponConstraint = toggleCouponConstraint;
    window.openCouponProductsModal = openCouponProductsModal;
    window.renderCouponModalList = renderCouponModalList;
    window.toggleCouponProductId = toggleCouponProductId;
    window.clearCouponProductScope = clearCouponProductScope;
    window.populateTrendingSlots = populateTrendingSlots;
    window.saveTrendingShowcase = saveTrendingShowcase;
    window.addAppBannerRow = addAppBannerRow;
    window.removeAppBanner = (idx) => { currentAppConfig.hero_banners.splice(idx, 1); renderAppBanners(); };
    window.updateAppBanner = (idx, f, v) => { if (currentAppConfig.hero_banners?.[idx]) currentAppConfig.hero_banners[idx][f] = v; };
    window.triggerBannerUpload = triggerBannerUpload;
    window.applyUploadedBannerUrl = applyUploadedBannerUrl;
    window.applyPillProductPick = applyPillProductPick;
    window.updateLivePillPreview = updateLivePillPreview;
    window.publishLivePill = publishLivePill;
})();
