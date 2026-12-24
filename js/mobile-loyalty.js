/**
 * MKart Mobile Web Loyalty Engine (Strictly Mobile <= 768px)
 * - Persistent customer login by mobile number (localStorage)
 * - Account top card -> Full Loyalty section (Levels, continuous stamps 1,2,3 / 4,5,6...)
 * - Unclaimed / Claimed / Expired rewards with MPIN reveal (set after 1st 3-stamp reward)
 * - 6-digit code + QR code generation (via qrcode.min.js)
 * - In-store Counter QR 2-step check-in (?loyalty=checkin)
 */
(function () {
    const SB_URL = 'https://qryizrgkzamytqyebmuy.supabase.co';
    const SB_KEY = 'sb_publishable_TYj0vqJF7UYuWS08CwONsQ_C17O8oxD';

    const KEYS = {
        phone: 'mkart_loyalty_phone_v1',
        cache: 'mkart_loyalty_profile_cache_v1',
        loyaltyOpen: 'mkart_loyalty_view_open_v1',
        rewardsTab: 'mkart_loyalty_rewards_tab_v1'
    };

    function isMobileViewport() {
        return window.matchMedia('(max-width: 768px)').matches;
    }

    function esc(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function normalizePhone(raw) {
        return String(raw || '').replace(/\D/g, '').slice(-10);
    }

    function fmtDate(iso) {
        if (!iso) return '';
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return String(iso);
        return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    }

    function fmtDateTime(iso) {
        if (!iso) return '';
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return String(iso);
        return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    }

    function showToast(msg) {
        if (window.MKartOrder && typeof window.MKartOrder.showToast === 'function') {
            window.MKartOrder.showToast(msg);
        } else {
            alert(msg);
        }
    }

    class MKartMobileLoyalty {
        constructor() {
            this.phone = normalizePhone(localStorage.getItem(KEYS.phone) || '');
            if (this.phone.length !== 10) this.phone = '';
            this.account = this.loadCachedAccount();
            this.loading = false;
            this.errorMsg = '';
            this.fullOpen = false;
            this.rewardsTab = sessionStorage.getItem(KEYS.rewardsTab) || 'unclaimed';
            this.revealedRewards = null; // In-memory only until MPIN verified
            this.revealError = '';

            // Counter QR check-in state
            this.checkinOpen = false;
            this.checkinStep = 1; // 1 = enter phone, 2 = new/existing bill, 3 = submitted/already today
            this.checkinPhone = this.phone || '';
            this.checkinLookup = null;
            this.checkinResult = null;
            this.checkinError = '';
            this.checkinBusy = false;

            this.initFromUrlAndStorage();
        }

        loadCachedAccount() {
            try {
                const raw = localStorage.getItem(KEYS.cache);
                const parsed = raw ? JSON.parse(raw) : null;
                if (parsed && parsed.phone === this.phone) return parsed;
            } catch (_) {}
            return null;
        }

        saveAccountCache(acc) {
            this.account = acc;
            try {
                if (acc && acc.phone) {
                    localStorage.setItem(KEYS.cache, JSON.stringify(acc));
                } else {
                    localStorage.removeItem(KEYS.cache);
                }
            } catch (_) {}
        }

        setLoggedInPhone(phone) {
            const clean = normalizePhone(phone);
            if (clean.length !== 10) return;
            this.phone = clean;
            try { localStorage.setItem(KEYS.phone, clean); } catch (_) {}
            if (window.MKartOrder) {
                window.MKartOrder.trackPhoneQuery = clean;
                try { localStorage.setItem('mkart_web_track_phone_v1', clean); } catch (_) {}
            }
        }

        logout() {
            this.phone = '';
            this.account = null;
            this.revealedRewards = null;
            this.revealError = '';
            this.errorMsg = '';
            try {
                localStorage.removeItem(KEYS.phone);
                localStorage.removeItem(KEYS.cache);
            } catch (_) {}
            this.closeFullView(true);
            window.mkartMobileApp?.renderViewport?.();
        }

        async rpc(fnName, payload) {
            const res = await fetch(`${SB_URL}/rest/v1/rpc/${fnName}`, {
                method: 'POST',
                headers: {
                    'apikey': SB_KEY,
                    'Authorization': `Bearer ${SB_KEY}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(payload || {})
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                throw new Error(data.message || data.hint || data.details || `Request failed (${res.status})`);
            }
            return data;
        }

        initFromUrlAndStorage() {
            try {
                const params = new URLSearchParams(window.location.search || '');
                const loyaltyParam = (params.get('loyalty') || '').toLowerCase();
                const hash = (window.location.hash || '').toLowerCase();

                if (loyaltyParam === 'checkin') {
                    if (isMobileViewport()) {
                        this.checkinOpen = true;
                        this.checkinStep = 1;
                    } else {
                        this.showDesktopQrNotice();
                    }
                } else if (isMobileViewport() && (hash === '#loyalty' || sessionStorage.getItem(KEYS.loyaltyOpen) === '1')) {
                    this.fullOpen = true;
                }
            } catch (_) {}

            if (this.phone && isMobileViewport()) {
                this.refreshAccount(false);
            }
        }

        showDesktopQrNotice() {
            if (document.getElementById('mkDesktopQrNotice')) return;
            const dlg = document.createElement('dialog');
            dlg.id = 'mkDesktopQrNotice';
            dlg.style.cssText = 'border:none;border-radius:16px;padding:22px;max-width:380px;margin:auto;box-shadow:0 20px 50px rgba(15,23,42,.28);font-family:Outfit,sans-serif;text-align:center;';
            dlg.innerHTML = `
                <div style="width:48px;height:48px;border-radius:14px;background:#fee2e2;color:#e60000;display:inline-flex;align-items:center;justify-content:center;font-size:1.35rem;margin-bottom:10px;">
                    <i class="fa-solid fa-mobile-screen-button"></i>
                </div>
                <h3 style="margin:0 0 8px;font-size:1.1rem;color:#0f172a;">Mobile Only Counter Check-In</h3>
                <p style="margin:0 0 14px;font-size:0.88rem;color:#475569;line-height:1.45;">
                    MKart Loyalty Check-In is built for mobile phones. Please scan the counter QR using your phone camera.
                </p>
                <button type="button" id="mkCloseDesktopQrNotice" style="background:#e60000;color:#fff;border:none;border-radius:10px;padding:10px 18px;font-weight:700;cursor:pointer;">OK</button>
            `;
            document.body.appendChild(dlg);
            dlg.querySelector('#mkCloseDesktopQrNotice')?.addEventListener('click', () => {
                dlg.close();
                dlg.remove();
            });
            dlg.showModal?.();
        }

        async refreshAccount(showError = true) {
            if (!this.phone || this.phone.length !== 10) return null;
            this.loading = true;
            this.errorMsg = '';
            try {
                const data = await this.rpc('loyalty_get_account', { p_phone: this.phone });
                this.saveAccountCache(data);
                this.loading = false;
                this.renderIfMounted();
                return data;
            } catch (err) {
                this.loading = false;
                this.errorMsg = err.message || 'Could not load loyalty card.';
                if (showError) showToast(this.errorMsg);
                this.renderIfMounted();
                return null;
            }
        }

        renderIfMounted() {
            if (!isMobileViewport()) return;
            if (this.fullOpen) this.renderFullView();
            if (this.checkinOpen) this.renderCheckinView();
            if (window.mkartMobileApp && window.mkartMobileApp.activeTab === 'account') {
                window.mkartMobileApp.renderViewport();
            }
        }

        // ------------------------------------------------------------------
        // ACCOUNT TOP CARD (Replaces old store-info banner in Account Tab)
        // ------------------------------------------------------------------
        renderAccountTopCard(defaultPhone = '') {
            if (!this.phone) {
                const prefill = esc(defaultPhone || '');
                return `
                    <div class="mka-loyalty-card is-logged-out">
                        <div class="mka-loy-card-top">
                            <div>
                                <div class="mka-loy-badge-pill"><i class="fa-solid fa-crown"></i> MKart Loyalty Club</div>
                                <h3 class="mka-loy-card-title">3 Visits = Free Store Gift</h3>
                                <p class="mka-loy-card-sub">Log in with your WhatsApp mobile number to view your stamps, level &amp; gift codes.</p>
                            </div>
                        </div>
                        <div class="mka-loy-login-row">
                            <input type="tel" id="mkaLoyCardPhoneInput" maxlength="10" inputmode="numeric" value="${prefill}" placeholder="Enter 10-digit mobile number">
                            <button type="button" id="mkaLoyCardLoginBtn" class="mka-loy-login-btn">Login</button>
                        </div>
                    </div>
                `;
            }

            const acc = this.account;
            const exists = acc ? Boolean(acc.exists) : true;
            const name = acc?.name ? acc.name : 'MKart Member';
            const totalStamps = Number(acc?.total_stamps || 0);
            const level = Number(acc?.current_level || (Math.floor(totalStamps / 3) + 1));
            const progress = Number(acc?.level_progress ?? (totalStamps % 3));
            const stampsToNext = Number(acc?.stamps_to_next ?? (3 - progress));
            const unclaimed = Array.isArray(acc?.unclaimed_rewards) ? acc.unclaimed_rewards : [];
            const baseStamp = (level - 1) * 3;
            const pendingToday = acc?.today_visit?.status === 'pending';
            const liveGift = acc?.settings?.current_gift_title || 'Free Store Gift';

            return `
                <div class="mka-loyalty-card" id="mkaOpenLoyaltyFullCard" role="button" tabindex="0" aria-label="Open full loyalty card">
                    <div class="mka-loy-card-head">
                        <div class="mka-loy-user-block">
                            <div class="mka-loy-avatar">${esc((name[0] || 'M').toUpperCase())}</div>
                            <div style="min-width:0;">
                                <div class="mka-loy-name">${esc(name)}</div>
                                <div class="mka-loy-phone">+91 ${esc(this.phone)}</div>
                            </div>
                        </div>
                        <div style="display:flex;align-items:center;gap:6px;">
                            <span class="mka-loy-level-chip">Level ${level}</span>
                            <button type="button" id="mkaLoySwitchBtn" class="mka-loy-switch-btn" title="Switch mobile number">Switch</button>
                        </div>
                    </div>

                    ${!acc && this.loading ? `
                        <div class="mka-loy-loading-bar"><i class="fa-solid fa-spinner fa-spin"></i> Loading your loyalty card...</div>
                    ` : (!exists ? `
                        <div class="mka-loy-mini-msg">
                            New to Loyalty! Scan the store counter QR on your next purchase to collect <strong>Stamp 1</strong>.
                        </div>
                    ` : `
                        <div class="mka-loy-mini-stamps">
                            ${[1, 2, 3].map(slot => {
                                const num = baseStamp + slot;
                                const done = slot <= progress;
                                return `
                                    <div class="mka-loy-mini-dot ${done ? 'is-done' : ''}">
                                        <span class="dot-circle">${done ? '<i class="fa-solid fa-check"></i>' : num}</span>
                                        <span class="dot-lbl">Stamp ${num}</span>
                                    </div>
                                `;
                            }).join('')}
                        </div>
                    `)}

                    <div class="mka-loy-card-foot">
                        <div class="mka-loy-status-text">
                            ${unclaimed.length > 0
                                ? `<span class="is-reward"><i class="fa-solid fa-gift"></i> ${unclaimed.length} Unclaimed Gift Ready!</span>`
                                : (pendingToday
                                    ? `<span class="is-pending"><i class="fa-solid fa-clock"></i> Today's bill awaiting confirmation</span>`
                                    : `<span><i class="fa-solid fa-sparkles"></i> ${stampsToNext} more visit${stampsToNext === 1 ? '' : 's'} for ${esc(liveGift)}</span>`)}
                        </div>
                        <span class="mka-loy-open-cta">View Card <i class="fa-solid fa-chevron-right"></i></span>
                    </div>
                </div>
            `;
        }

        bindAccountTopCardEvents(root) {
            const phoneInp = root.querySelector('#mkaLoyCardPhoneInput');
            const loginBtn = root.querySelector('#mkaLoyCardLoginBtn');
            if (phoneInp && loginBtn) {
                phoneInp.addEventListener('input', () => {
                    phoneInp.value = normalizePhone(phoneInp.value);
                });
                phoneInp.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter') {
                        e.preventDefault();
                        loginBtn.click();
                    }
                });
                loginBtn.addEventListener('click', async () => {
                    const clean = normalizePhone(phoneInp.value);
                    if (clean.length !== 10) {
                        showToast('Enter a valid 10-digit WhatsApp mobile number.');
                        phoneInp.focus();
                        return;
                    }
                    loginBtn.disabled = true;
                    loginBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
                    this.setLoggedInPhone(clean);
                    this.revealedRewards = null;
                    await this.refreshAccount(true);
                    if (window.MKartOrder?.fetchCloudOrdersByPhone) {
                        window.MKartOrder.fetchCloudOrdersByPhone(clean, false);
                    }
                    window.mkartMobileApp?.renderViewport?.();
                });
            }

            root.querySelector('#mkaLoySwitchBtn')?.addEventListener('click', (e) => {
                e.stopPropagation();
                this.logout();
            });

            const openCard = root.querySelector('#mkaOpenLoyaltyFullCard');
            if (openCard) {
                openCard.addEventListener('click', () => this.openFullView());
                openCard.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        this.openFullView();
                    }
                });
            }
        }

        // ------------------------------------------------------------------
        // FULL LOYALTY SECTION (Opened on clicking the Account Loyalty Card)
        // ------------------------------------------------------------------
        ensureContainers() {
            if (!document.getElementById('mkMobLoyaltyView')) {
                const div = document.createElement('div');
                div.id = 'mkMobLoyaltyView';
                div.setAttribute('aria-hidden', 'true');
                document.body.appendChild(div);
            }
            if (!document.getElementById('mkMobCheckinView')) {
                const div = document.createElement('div');
                div.id = 'mkMobCheckinView';
                div.setAttribute('aria-hidden', 'true');
                document.body.appendChild(div);
            }
        }

        openFullView() {
            if (!isMobileViewport()) return;
            this.ensureContainers();
            this.fullOpen = true;
            try {
                sessionStorage.setItem(KEYS.loyaltyOpen, '1');
                if (window.location.hash !== '#loyalty') {
                    window.history.replaceState({}, '', `${window.location.pathname}${window.location.search}#loyalty`);
                }
            } catch (_) {}
            this.renderFullView();
            if (this.phone) this.refreshAccount(false);
        }

        closeFullView(silent = false) {
            this.fullOpen = false;
            this.revealedRewards = null;
            this.revealError = '';
            try {
                sessionStorage.removeItem(KEYS.loyaltyOpen);
                if (!silent && window.location.hash === '#loyalty') {
                    window.history.replaceState({}, '', `${window.location.pathname}${window.location.search}#account`);
                }
            } catch (_) {}
            const el = document.getElementById('mkMobLoyaltyView');
            if (el) {
                el.classList.remove('is-open');
                el.setAttribute('aria-hidden', 'true');
            }
        }

        renderFullView() {
            if (!isMobileViewport()) return;
            this.ensureContainers();
            const view = document.getElementById('mkMobLoyaltyView');
            if (!view) return;

            const acc = this.account;
            const settings = acc?.settings || {
                current_gift_title: 'Tempered Glass',
                current_gift_subtitle: 'Free Store Gift on completing every 3 visits',
                instagram_url: 'https://instagram.com/mkartvizag',
                whatsapp_group_url: 'https://chat.whatsapp.com/'
            };
            const name = acc?.name || 'MKart Member';
            const exists = acc ? Boolean(acc.exists) : false;
            const totalStamps = Number(acc?.total_stamps || 0);
            const level = Number(acc?.current_level || 1);
            const progress = Number(acc?.level_progress || 0);
            const stampsToNext = Number(acc?.stamps_to_next || 3);
            const baseStamp = (level - 1) * 3;
            const unclaimed = Array.isArray(acc?.unclaimed_rewards) ? acc.unclaimed_rewards : [];
            const claimed = Array.isArray(acc?.claimed_rewards) ? acc.claimed_rewards : [];
            const expired = Array.isArray(acc?.expired_rewards) ? acc.expired_rewards : [];
            const visits = Array.isArray(acc?.recent_visits) ? acc.recent_visits : [];
            const todayVisit = acc?.today_visit || null;

            view.innerHTML = `
                <header class="mka-loy-topbar">
                    <button type="button" id="mkaLoyBackBtn" class="mka-icon-btn" aria-label="Back to Account">
                        <i class="fa-solid fa-arrow-left"></i>
                    </button>
                    <div class="mka-loy-top-title">
                        <strong>MKart Loyalty Card</strong>
                        <small>+91 ${esc(this.phone)}</small>
                    </div>
                    <div style="display:flex;gap:6px;">
                        <button type="button" id="mkaLoyRefreshBtn" class="mka-icon-btn" aria-label="Refresh">
                            <i class="fa-solid fa-rotate ${this.loading ? 'fa-spin' : ''}"></i>
                        </button>
                        <button type="button" id="mkaLoyFullLogoutBtn" class="mka-icon-btn" aria-label="Switch number" title="Logout / Switch Number">
                            <i class="fa-solid fa-right-from-bracket"></i>
                        </button>
                    </div>
                </header>

                <div class="mka-loy-scroll">
                    <!-- Hero Level & Continuous Stamp Card -->
                    <div class="mka-loy-hero">
                        <div class="mka-loy-hero-row">
                            <div>
                                <div class="mka-loy-hero-hello">Welcome, ${esc(name)}</div>
                                <div class="mka-loy-hero-stats">
                                    <span><i class="fa-solid fa-stamp"></i> ${totalStamps} Total Stamp${totalStamps === 1 ? '' : 's'}</span>
                                </div>
                            </div>
                            <div class="mka-loy-hero-lvl">
                                <small>CURRENT</small>
                                <strong>LEVEL ${level}</strong>
                            </div>
                        </div>

                        <div class="mka-loy-stamps-grid">
                            ${[1, 2, 3].map(slot => {
                                const num = baseStamp + slot;
                                const isDone = slot <= progress;
                                const isNext = slot === progress + 1;
                                const isRewardSlot = slot === 3;
                                return `
                                    <div class="mka-loy-stamp-box ${isDone ? 'is-done' : (isNext ? 'is-next' : '')}">
                                        <div class="mka-loy-stamp-circle">
                                            ${isDone ? '<i class="fa-solid fa-check"></i>' : (isRewardSlot ? '<i class="fa-solid fa-gift"></i>' : num)}
                                        </div>
                                        <div class="mka-loy-stamp-label">Stamp ${num}</div>
                                        ${isRewardSlot ? '<div class="mka-loy-stamp-tag">FREE GIFT</div>' : ''}
                                    </div>
                                `;
                            }).join('')}
                        </div>

                        <div class="mka-loy-gift-strip">
                            <i class="fa-solid fa-gift"></i>
                            <div>
                                <div style="font-size:0.72rem;opacity:0.8;">Current Store Free Gift</div>
                                <div style="font-size:0.88rem;font-weight:800;">${esc(settings.current_gift_title)} &bull; <span style="font-weight:600;opacity:0.9;">${stampsToNext} more visit${stampsToNext === 1 ? '' : 's'} to unlock</span></div>
                            </div>
                        </div>

                        ${todayVisit ? `
                            <div class="mka-loy-today-pill ${todayVisit.status === 'approved' ? 'is-ok' : 'is-wait'}">
                                <i class="fa-solid ${todayVisit.status === 'approved' ? 'fa-circle-check' : 'fa-hourglass-half'}"></i>
                                <span>
                                    ${todayVisit.status === 'approved'
                                        ? `Today's stamp approved (Bill ₹${Math.round(todayVisit.bill_amount)}). Come back tomorrow for your next stamp!`
                                        : `Today's bill (₹${Math.round(todayVisit.bill_amount)}) is waiting for store confirmation.`}
                                </span>
                            </div>
                        ` : ''}

                        ${!exists && !this.loading ? `
                            <div class="mka-loy-today-pill is-wait" style="margin-top:8px;">
                                <i class="fa-solid fa-qrcode"></i>
                                <span>Scan the MKart Counter QR on your store visit to collect Stamp 1!</span>
                            </div>
                        ` : ''}
                    </div>

                    <!-- Clean, Prominent Social Follow & WhatsApp Group Buttons -->
                    <div class="mka-loy-social-card">
                        <div class="mka-loy-social-head">
                            <strong>Stay Connected for VIP Drops &amp; Gifts</strong>
                            <span>Follow our Instagram &amp; join our WhatsApp Group</span>
                        </div>
                        <div class="mka-loy-social-btns">
                            <a href="${esc(settings.instagram_url || 'https://instagram.com/mkartvizag')}" target="_blank" rel="noopener" class="mka-loy-btn-insta">
                                <i class="fa-brands fa-instagram"></i>
                                <div>
                                    <strong>Follow Instagram</strong>
                                    <small>@mkartvizag</small>
                                </div>
                            </a>
                            <a href="${esc(settings.whatsapp_group_url || 'https://chat.whatsapp.com/')}" target="_blank" rel="noopener" class="mka-loy-btn-wa">
                                <i class="fa-brands fa-whatsapp"></i>
                                <div>
                                    <strong>WhatsApp Group</strong>
                                    <small>Join VIP Deals</small>
                                </div>
                            </a>
                        </div>
                    </div>

                    <!-- Rewards Tabs: Unclaimed | Claimed | Expired -->
                    <div class="mka-loy-section-title">My Free Gift Rewards</div>
                    <div class="mka-subtabs" style="margin:0;">
                        <button type="button" class="mka-subtab-btn ${this.rewardsTab === 'unclaimed' ? 'is-active' : ''}" data-loy-rtab="unclaimed">Unclaimed (${unclaimed.length})</button>
                        <button type="button" class="mka-subtab-btn ${this.rewardsTab === 'claimed' ? 'is-active' : ''}" data-loy-rtab="claimed">Claimed (${claimed.length})</button>
                        <button type="button" class="mka-subtab-btn ${this.rewardsTab === 'expired' ? 'is-active' : ''}" data-loy-rtab="expired">Expired (${expired.length})</button>
                    </div>

                    <div id="mkaLoyRewardsList">
                        ${this.renderRewardsTabContent(acc, settings)}
                    </div>

                    <!-- Recent Visits -->
                    <div class="mka-loy-section-title">Store Visit History</div>
                    <div class="mka-loy-visits-box">
                        ${!visits.length ? `
                            <div style="text-align:center;color:#64748B;font-size:0.8rem;padding:12px 0;">
                                No store visits recorded yet. Scan the counter QR at MKart Gajuwaka to start!
                            </div>
                        ` : visits.map(v => `
                            <div class="mka-loy-visit-row">
                                <div>
                                    <div style="font-size:0.82rem;font-weight:800;color:#0F172A;">
                                        ${v.stamp_number ? `Stamp #${v.stamp_number} (Level ${v.level_number})` : 'Store Visit Request'}
                                    </div>
                                    <div style="font-size:0.7rem;color:#64748B;">${fmtDateTime(v.created_at)} &bull; Bill ₹${Math.round(v.bill_amount)}</div>
                                </div>
                                <span class="mka-loy-vstatus is-${esc(v.status)}">${esc(String(v.status || '').toUpperCase())}</span>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `;

            view.classList.add('is-open');
            view.setAttribute('aria-hidden', 'false');

            view.querySelector('#mkaLoyBackBtn')?.addEventListener('click', () => this.closeFullView());
            view.querySelector('#mkaLoyRefreshBtn')?.addEventListener('click', () => this.refreshAccount(true));
            view.querySelector('#mkaLoyFullLogoutBtn')?.addEventListener('click', () => this.logout());

            view.querySelectorAll('[data-loy-rtab]').forEach(btn => {
                btn.addEventListener('click', () => {
                    this.rewardsTab = btn.getAttribute('data-loy-rtab') || 'unclaimed';
                    try { sessionStorage.setItem(KEYS.rewardsTab, this.rewardsTab); } catch (_) {}
                    this.renderFullView();
                });
            });

            this.bindFullRewardsEvents(view);
        }

        renderRewardsTabContent(acc, settings) {
            const unclaimed = Array.isArray(acc?.unclaimed_rewards) ? acc.unclaimed_rewards : [];
            const claimed = Array.isArray(acc?.claimed_rewards) ? acc.claimed_rewards : [];
            const expired = Array.isArray(acc?.expired_rewards) ? acc.expired_rewards : [];

            if (this.rewardsTab === 'claimed') {
                if (!claimed.length) {
                    return `<div class="mka-loy-empty-box">No claimed gifts yet. Complete 3 visits to unlock ${esc(settings.current_gift_title)}!</div>`;
                }
                return claimed.map(r => `
                    <div class="mka-loy-reward-card is-claimed">
                        <div class="mka-loy-reward-head">
                            <span class="mka-loy-rcat">Level ${r.level_number} Gift</span>
                            <span class="mka-loy-rstatus is-claimed"><i class="fa-solid fa-circle-check"></i> CLAIMED</span>
                        </div>
                        <div class="mka-loy-rgift">${esc(r.gift_title)}</div>
                        <div class="mka-loy-rmeta">Code #${esc(r.claim_code)} &bull; Claimed on ${fmtDate(r.claimed_at)}</div>
                    </div>
                `).join('');
            }

            if (this.rewardsTab === 'expired') {
                if (!expired.length) {
                    return `<div class="mka-loy-empty-box">No expired rewards. All unlocked gifts stay valid for 3 months!</div>`;
                }
                return expired.map(r => `
                    <div class="mka-loy-reward-card is-expired">
                        <div class="mka-loy-reward-head">
                            <span class="mka-loy-rcat">Level ${r.level_number} Gift</span>
                            <span class="mka-loy-rstatus is-expired">EXPIRED</span>
                        </div>
                        <div class="mka-loy-rgift">${esc(r.gift_title)}</div>
                        <div class="mka-loy-rmeta">Earned ${fmtDate(r.earned_at)} &bull; Expired ${fmtDate(r.expires_at)}</div>
                    </div>
                `).join('');
            }

            // UNCLAIMED TAB
            if (!unclaimed.length) {
                return `
                    <div class="mka-loy-empty-box">
                        <i class="fa-solid fa-gift" style="font-size:1.3rem;color:#E60000;margin-bottom:6px;display:block;"></i>
                        No unclaimed gifts right now. Collect 3 stamps per level to unlock <strong>${esc(settings.current_gift_title)}</strong>!
                    </div>
                `;
            }

            const needsSetup = Boolean(acc?.needs_mpin_setup);
            const revealedMap = new Map((this.revealedRewards || []).map(x => [x.id, x]));
            const isUnlocked = Array.isArray(this.revealedRewards);

            return `
                ${needsSetup ? `
                    <div class="mka-loy-mpin-box is-setup">
                        <div class="mka-loy-mpin-title"><i class="fa-solid fa-shield-halved"></i> Set Your 4-Digit MPIN</div>
                        <p class="mka-loy-mpin-sub">Congrats on unlocking your 1st Free Gift! Set a secret 4-digit MPIN to protect and reveal your 6-digit code &amp; QR.</p>
                        <div class="mka-loy-mpin-grid">
                            <input type="password" id="mkaLoySetPin1" maxlength="4" inputmode="numeric" placeholder="Enter 4-digit MPIN">
                            <input type="password" id="mkaLoySetPin2" maxlength="4" inputmode="numeric" placeholder="Confirm MPIN">
                        </div>
                        ${this.revealError ? `<div class="mka-loy-err">${esc(this.revealError)}</div>` : ''}
                        <button type="button" id="mkaLoySetPinBtn" class="mka-loy-primary-btn">Save MPIN &amp; Reveal Gift</button>
                    </div>
                ` : (!isUnlocked ? `
                    <div class="mka-loy-mpin-box">
                        <div class="mka-loy-mpin-title"><i class="fa-solid fa-lock"></i> Enter MPIN to Reveal Code &amp; QR</div>
                        <p class="mka-loy-mpin-sub">Enter your 4-digit MPIN to view your 6-digit gift code &amp; QR for store redemption.</p>
                        <div class="mka-loy-mpin-row">
                            <input type="password" id="mkaLoyVerifyPinInp" maxlength="4" inputmode="numeric" placeholder="4-digit MPIN">
                            <button type="button" id="mkaLoyVerifyPinBtn" class="mka-loy-primary-btn">Reveal</button>
                        </div>
                        ${this.revealError ? `<div class="mka-loy-err">${esc(this.revealError)}</div>` : ''}
                        <div class="mka-loy-mpin-hint">Forgot MPIN? Ask store staff at MKart counter to check or reset it.</div>
                    </div>
                ` : `
                    <div style="display:flex;justify-content:flex-end;margin-bottom:6px;">
                        <button type="button" id="mkaLoyHideCodesBtn" class="mka-loy-link-btn"><i class="fa-solid fa-eye-slash"></i> Lock / Hide Codes</button>
                    </div>
                `)}

                ${unclaimed.map(r => {
                    const rev = revealedMap.get(r.id);
                    return `
                        <div class="mka-loy-reward-card is-unclaimed">
                            <div class="mka-loy-reward-head">
                                <span class="mka-loy-rcat">Level ${r.level_number} Free Gift</span>
                                <span class="mka-loy-rstatus is-unclaimed">${r.days_left} days left</span>
                            </div>
                            <div class="mka-loy-rgift"><i class="fa-solid fa-gift text-red"></i> ${esc(r.gift_title)}</div>
                            <div class="mka-loy-rmeta">Earned ${fmtDate(r.earned_at)} &bull; Valid till ${fmtDate(r.expires_at)}</div>

                            ${rev ? `
                                <div class="mka-loy-revealed-box">
                                    <div class="mka-loy-code-display">
                                        <small>TELL THIS 6-DIGIT CODE AT COUNTER</small>
                                        <div class="mka-loy-code-digits">${esc(String(rev.claim_code).split('').join(' '))}</div>
                                    </div>
                                    <div class="mka-loy-qr-wrap">
                                        <div class="mka-loy-qr-box" data-loy-qr="${esc(rev.qr_payload)}"></div>
                                        <small>Or let Admin scan this QR</small>
                                    </div>
                                </div>
                            ` : `
                                <div class="mka-loy-locked-code">
                                    <i class="fa-solid fa-lock"></i> Code: • • • • • • &nbsp;(Enter MPIN above to reveal)
                                </div>
                            `}
                        </div>
                    `;
                }).join('')}
            `;
        }

        bindFullRewardsEvents(view) {
            // Render QR codes for any revealed rewards using bundled qrcode.min.js (window.qrcode)
            view.querySelectorAll('[data-loy-qr]').forEach(el => {
                const payload = el.getAttribute('data-loy-qr');
                if (payload && typeof window.qrcode === 'function') {
                    try {
                        const qr = window.qrcode(0, 'M');
                        qr.addData(payload);
                        qr.make();
                        el.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
                        const svg = el.querySelector('svg');
                        if (svg) {
                            svg.style.width = '128px';
                            svg.style.height = '128px';
                            svg.style.display = 'block';
                        }
                    } catch (_) {}
                }
            });

            const p1 = view.querySelector('#mkaLoySetPin1');
            const p2 = view.querySelector('#mkaLoySetPin2');
            [p1, p2].forEach(inp => inp?.addEventListener('input', () => {
                inp.value = inp.value.replace(/\D/g, '').slice(0, 4);
            }));

            view.querySelector('#mkaLoySetPinBtn')?.addEventListener('click', async (e) => {
                const btn = e.currentTarget;
                const pin1 = (p1?.value || '').trim();
                const pin2 = (p2?.value || '').trim();
                if (!/^\d{4}$/.test(pin1)) {
                    this.revealError = 'MPIN must be 4 digits.';
                    this.renderFullView();
                    return;
                }
                if (pin1 !== pin2) {
                    this.revealError = 'Both MPIN entries must match.';
                    this.renderFullView();
                    return;
                }
                btn.disabled = true;
                btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Saving...';
                this.revealError = '';
                try {
                    const res = await this.rpc('loyalty_set_mpin', { p_phone: this.phone, p_mpin: pin1 });
                    if (res?.account) this.saveAccountCache(res.account);
                    const rev = await this.rpc('loyalty_reveal_rewards', { p_phone: this.phone, p_mpin: pin1 });
                    if (rev?.ok) {
                        this.revealedRewards = rev.rewards || [];
                    }
                    showToast('MPIN saved! Gift code unlocked.');
                } catch (err) {
                    this.revealError = err.message || 'Could not save MPIN.';
                }
                this.renderFullView();
            });

            const vPin = view.querySelector('#mkaLoyVerifyPinInp');
            vPin?.addEventListener('input', () => { vPin.value = vPin.value.replace(/\D/g, '').slice(0, 4); });
            vPin?.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    view.querySelector('#mkaLoyVerifyPinBtn')?.click();
                }
            });

            view.querySelector('#mkaLoyVerifyPinBtn')?.addEventListener('click', async (e) => {
                const btn = e.currentTarget;
                const pin = (vPin?.value || '').trim();
                if (!/^\d{4}$/.test(pin)) {
                    this.revealError = 'Enter your 4-digit MPIN.';
                    this.renderFullView();
                    return;
                }
                btn.disabled = true;
                btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
                this.revealError = '';
                try {
                    const rev = await this.rpc('loyalty_reveal_rewards', { p_phone: this.phone, p_mpin: pin });
                    if (rev?.ok) {
                        this.revealedRewards = rev.rewards || [];
                    } else {
                        this.revealError = rev?.message || 'Incorrect MPIN.';
                    }
                } catch (err) {
                    this.revealError = err.message || 'Verification failed.';
                }
                this.renderFullView();
            });

            view.querySelector('#mkaLoyHideCodesBtn')?.addEventListener('click', () => {
                this.revealedRewards = null;
                this.renderFullView();
            });
        }

        // ------------------------------------------------------------------
        // COUNTER QR CHECK-IN FLOW (?loyalty=checkin)
        // ------------------------------------------------------------------
        openCheckinView() {
            if (!isMobileViewport()) {
                this.showDesktopQrNotice();
                return;
            }
            this.ensureContainers();
            this.checkinOpen = true;
            this.checkinStep = 1;
            this.checkinPhone = this.phone || '';
            this.checkinLookup = null;
            this.checkinResult = null;
            this.checkinError = '';
            this.renderCheckinView();
        }

        closeCheckinView(openLoyaltyCard = false) {
            this.checkinOpen = false;
            try {
                const params = new URLSearchParams(window.location.search || '');
                if (params.has('loyalty')) {
                    params.delete('loyalty');
                    const qs = params.toString();
                    const hash = openLoyaltyCard ? '#loyalty' : (window.location.hash || '#account');
                    window.history.replaceState({}, '', `${window.location.pathname}${qs ? '?' + qs : ''}${hash}`);
                }
            } catch (_) {}
            const el = document.getElementById('mkMobCheckinView');
            if (el) {
                el.classList.remove('is-open');
                el.setAttribute('aria-hidden', 'true');
            }
            if (openLoyaltyCard && window.mkartMobileApp) {
                window.mkartMobileApp.switchTab('account');
                this.openFullView();
            }
        }

        renderCheckinView() {
            if (!isMobileViewport()) return;
            this.ensureContainers();
            const view = document.getElementById('mkMobCheckinView');
            if (!view) return;

            const lk = this.checkinLookup;
            const gift = lk?.settings?.current_gift_title || 'Free Store Gift';

            view.innerHTML = `
                <header class="mka-loy-topbar">
                    <button type="button" id="mkaChkCloseBtn" class="mka-icon-btn" aria-label="Close Check-In">
                        <i class="fa-solid fa-xmark"></i>
                    </button>
                    <div class="mka-loy-top-title">
                        <strong>MKart Counter Check-In</strong>
                        <small>Collect 3 Stamps = Free Gift</small>
                    </div>
                    <div style="width:34px;"></div>
                </header>

                <div class="mka-loy-scroll">
                    ${this.checkinStep === 1 ? `
                        <div class="mka-loy-checkin-card">
                            <div class="mka-loy-checkin-icon"><i class="fa-brands fa-whatsapp"></i></div>
                            <h2>Enter Your WhatsApp Number</h2>
                            <p>We'll check your loyalty stamps &amp; level automatically.</p>
                            <input type="tel" id="mkaChkPhoneInp" class="mka-loy-big-input" maxlength="10" inputmode="numeric" value="${esc(this.checkinPhone)}" placeholder="10-digit mobile number">
                            ${this.checkinError ? `<div class="mka-loy-err">${esc(this.checkinError)}</div>` : ''}
                            <button type="button" id="mkaChkContinueBtn" class="mka-loy-primary-btn" ${this.checkinBusy ? 'disabled' : ''}>
                                ${this.checkinBusy ? '<i class="fa-solid fa-spinner fa-spin"></i> Checking...' : 'Continue <i class="fa-solid fa-arrow-right"></i>'}
                            </button>
                        </div>
                    ` : (this.checkinStep === 2 && lk ? (
                        lk.today_visit ? `
                            <div class="mka-loy-checkin-card">
                                <div class="mka-loy-checkin-icon ${lk.today_visit.status === 'approved' ? 'is-green' : 'is-amber'}">
                                    <i class="fa-solid ${lk.today_visit.status === 'approved' ? 'fa-circle-check' : 'fa-hourglass-half'}"></i>
                                </div>
                                <h2>Hi ${esc(lk.name || 'Customer')}!</h2>
                                <div class="mka-loy-encourage-pill">
                                    Level ${lk.current_level} &bull; ${lk.total_stamps} Stamp${lk.total_stamps === 1 ? '' : 's'} Collected
                                </div>
                                <p style="margin-top:10px;">
                                    ${lk.today_visit.status === 'approved'
                                        ? `Today's stamp is already added (Bill ₹${Math.round(lk.today_visit.bill_amount)}). Only 1 visit stamp per day counts — see you tomorrow!`
                                        : `Today's bill (₹${Math.round(lk.today_visit.bill_amount)}) is already sent to the counter admin for confirmation.`}
                                </p>
                                <button type="button" id="mkaChkOpenCardBtn" class="mka-loy-primary-btn">Open My Loyalty Card</button>
                                <button type="button" id="mkaChkDiffNumBtn" class="mka-loy-link-btn" style="margin-top:10px;">Use a different mobile number</button>
                            </div>
                        ` : (lk.exists ? `
                            <div class="mka-loy-checkin-card">
                                <div class="mka-loy-welcome-banner">
                                    <div class="mka-loy-welcome-top">
                                        <span>WELCOME BACK</span>
                                        <strong>Level ${lk.current_level}</strong>
                                    </div>
                                    <h3>${esc(lk.name)}! 🎉</h3>
                                    <p>You have collected <strong>${lk.total_stamps} Stamp${lk.total_stamps === 1 ? '' : 's'}</strong> so far.</p>
                                    <div class="mka-loy-mini-stamps" style="margin-top:10px;">
                                        ${[1, 2, 3].map(slot => {
                                            const num = ((lk.current_level - 1) * 3) + slot;
                                            const done = slot <= lk.level_progress;
                                            return `
                                                <div class="mka-loy-mini-dot ${done ? 'is-done' : ''}">
                                                    <span class="dot-circle">${done ? '<i class="fa-solid fa-check"></i>' : num}</span>
                                                    <span class="dot-lbl">Stamp ${num}</span>
                                                </div>
                                            `;
                                        }).join('')}
                                    </div>
                                    <div class="mka-loy-encourage-note">
                                        <i class="fa-solid fa-gift"></i> Just <strong>${lk.stamps_to_next} more visit${lk.stamps_to_next === 1 ? '' : 's'}</strong> to unlock <strong>${esc(gift)}</strong>!
                                    </div>
                                </div>

                                <div class="mka-loy-form-group">
                                    <label for="mkaChkBillInp">Today's Bill Amount (₹)</label>
                                    <input type="number" id="mkaChkBillInp" class="mka-loy-big-input" min="1" inputmode="decimal" placeholder="e.g. 350">
                                </div>
                                ${this.checkinError ? `<div class="mka-loy-err">${esc(this.checkinError)}</div>` : ''}
                                <button type="button" id="mkaChkSubmitBtn" class="mka-loy-primary-btn" ${this.checkinBusy ? 'disabled' : ''}>
                                    ${this.checkinBusy ? '<i class="fa-solid fa-spinner fa-spin"></i> Submitting...' : 'Submit for Store Approval'}
                                </button>
                                <button type="button" id="mkaChkDiffNumBtn" class="mka-loy-link-btn" style="margin-top:10px;">Change mobile number</button>
                            </div>
                        ` : `
                            <div class="mka-loy-checkin-card">
                                <div class="mka-loy-badge-pill" style="background:#FEE2E2;color:#B91C1C;margin-bottom:8px;">NEW MEMBER</div>
                                <h2>Join MKart Loyalty</h2>
                                <p>Collect 3 stamps on 3 visits &amp; get <strong>${esc(gift)}</strong> free!</p>
                                <div class="mka-loy-form-group">
                                    <label for="mkaChkNameInp">Your Name</label>
                                    <input type="text" id="mkaChkNameInp" class="mka-loy-big-input" placeholder="Enter your full name">
                                </div>
                                <div class="mka-loy-form-group">
                                    <label for="mkaChkBillInp">Today's Bill Amount (₹)</label>
                                    <input type="number" id="mkaChkBillInp" class="mka-loy-big-input" min="1" inputmode="decimal" placeholder="e.g. 350">
                                </div>
                                ${this.checkinError ? `<div class="mka-loy-err">${esc(this.checkinError)}</div>` : ''}
                                <button type="button" id="mkaChkSubmitBtn" class="mka-loy-primary-btn" ${this.checkinBusy ? 'disabled' : ''}>
                                    ${this.checkinBusy ? '<i class="fa-solid fa-spinner fa-spin"></i> Submitting...' : 'Join &amp; Submit for Approval'}
                                </button>
                                <button type="button" id="mkaChkDiffNumBtn" class="mka-loy-link-btn" style="margin-top:10px;">Change mobile number</button>
                            </div>
                        `)
                    ) : `
                        <div class="mka-loy-checkin-card">
                            <div class="mka-loy-checkin-icon is-amber"><i class="fa-solid fa-hourglass-half"></i></div>
                            <h2>Sent to Store Admin!</h2>
                            <p>${esc(this.checkinResult?.message || 'Please ask the counter staff to confirm your bill so your stamp is added.')}</p>
                            <button type="button" id="mkaChkOpenCardBtn" class="mka-loy-primary-btn">Open My Loyalty Card</button>
                        </div>
                    `)}
                </div>
            `;

            view.classList.add('is-open');
            view.setAttribute('aria-hidden', 'false');

            view.querySelector('#mkaChkCloseBtn')?.addEventListener('click', () => this.closeCheckinView(false));
            view.querySelector('#mkaChkDiffNumBtn')?.addEventListener('click', () => {
                this.checkinStep = 1;
                this.checkinLookup = null;
                this.checkinError = '';
                this.renderCheckinView();
            });
            view.querySelector('#mkaChkOpenCardBtn')?.addEventListener('click', () => this.closeCheckinView(true));

            const phoneInp = view.querySelector('#mkaChkPhoneInp');
            phoneInp?.addEventListener('input', () => { phoneInp.value = normalizePhone(phoneInp.value); });
            phoneInp?.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    view.querySelector('#mkaChkContinueBtn')?.click();
                }
            });

            view.querySelector('#mkaChkContinueBtn')?.addEventListener('click', async () => {
                const clean = normalizePhone(phoneInp?.value || '');
                if (clean.length !== 10) {
                    this.checkinError = 'Enter a valid 10-digit WhatsApp mobile number.';
                    this.renderCheckinView();
                    return;
                }
                this.checkinPhone = clean;
                this.checkinBusy = true;
                this.checkinError = '';
                this.renderCheckinView();
                try {
                    const data = await this.rpc('loyalty_get_account', { p_phone: clean });
                    this.checkinLookup = data;
                    this.setLoggedInPhone(clean);
                    this.saveAccountCache(data);
                    this.checkinStep = 2;
                } catch (err) {
                    this.checkinError = err.message || 'Could not verify number. Please try again.';
                }
                this.checkinBusy = false;
                this.renderCheckinView();
            });

            view.querySelector('#mkaChkSubmitBtn')?.addEventListener('click', async () => {
                const bill = Number(view.querySelector('#mkaChkBillInp')?.value || 0);
                const nameVal = lk?.exists ? lk.name : (view.querySelector('#mkaChkNameInp')?.value || '').trim();
                if (!lk?.exists && nameVal.length < 2) {
                    this.checkinError = 'Please enter your name.';
                    this.renderCheckinView();
                    return;
                }
                if (!Number.isFinite(bill) || bill <= 0) {
                    this.checkinError = 'Please enter today\'s bill amount.';
                    this.renderCheckinView();
                    return;
                }
                this.checkinBusy = true;
                this.checkinError = '';
                this.renderCheckinView();
                try {
                    const res = await this.rpc('loyalty_submit_visit', {
                        p_phone: this.checkinPhone,
                        p_name: nameVal,
                        p_bill_amount: bill
                    });
                    if (res?.account) {
                        this.setLoggedInPhone(this.checkinPhone);
                        this.saveAccountCache(res.account);
                    }
                    this.checkinResult = res;
                    this.checkinStep = 3;
                } catch (err) {
                    this.checkinError = err.message || 'Submission failed. Please retry.';
                }
                this.checkinBusy = false;
                this.renderCheckinView();
            });
        }
    }

    window.mkartMobileLoyalty = new MKartMobileLoyalty();
})();
