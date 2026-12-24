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
        rewardsTab: 'mkart_loyalty_rewards_tab_v1',
        seenStamps: 'mkart_loyalty_seen_stamps_v1'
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

    function stampLogoHtml() {
        return '<img src="images/icon-192.png" alt="MKart" width="36" height="36" decoding="sync" loading="eager" class="mka-loy-stamp-logo">';
    }

    function goldGiftSvgHtml() {
        return `
            <svg viewBox="0 0 64 64" width="54" height="54" class="mka-loy-gold-gift-svg" aria-hidden="true">
                <path d="M10 22 L4 18 M13 15 L9 9 M19 13 L18 7" stroke="#F59E0B" stroke-width="2.4" stroke-linecap="round"/>
                <rect x="15" y="28" width="34" height="27" rx="4" fill="#FACC15"/>
                <rect x="15" y="28" width="17" height="27" rx="4" fill="#EAB308"/>
                <rect x="29" y="28" width="6" height="27" fill="#E60000"/>
                <rect x="12" y="21" width="40" height="9" rx="3" fill="#FDE047"/>
                <rect x="12" y="21" width="20" height="9" rx="3" fill="#FACC15"/>
                <rect x="29" y="21" width="6" height="9" fill="#DC2626"/>
                <path d="M32 21 C26 11, 16 12, 18 20 C20 22, 28 21, 32 21 Z" fill="#EF4444"/>
                <path d="M32 21 C38 11, 48 12, 46 20 C44 22, 36 21, 32 21 Z" fill="#DC2626"/>
                <circle cx="32" cy="21" r="3" fill="#B91C1C"/>
            </svg>
        `;
    }

    function giftBoxSvgHtml() {
        return `
            <svg viewBox="0 0 64 64" width="54" height="54" class="mka-loy-giftbox-svg" aria-hidden="true">
                <path d="M12 18 L8 12 M18 12 L16 6 M24 14 L26 9" stroke="#FF4D4D" stroke-width="2.5" stroke-linecap="round"/>
                <rect x="14" y="28" width="36" height="28" rx="4" fill="#F8FAFC"/>
                <rect x="14" y="28" width="18" height="28" rx="4" fill="#E2E8F0"/>
                <rect x="29" y="28" width="6" height="28" fill="#E60000"/>
                <rect x="11" y="21" width="42" height="9" rx="3" fill="#FFFFFF"/>
                <rect x="11" y="21" width="21" height="9" rx="3" fill="#CBD5E1"/>
                <rect x="29" y="21" width="6" height="9" fill="#DC2626"/>
                <path d="M32 21 C26 11, 16 12, 18 20 C20 22, 28 21, 32 21 Z" fill="#FF2E2E"/>
                <path d="M32 21 C38 11, 48 12, 46 20 C44 22, 36 21, 32 21 Z" fill="#DC2626"/>
                <circle cx="32" cy="21" r="3.2" fill="#B91C1C"/>
            </svg>
        `;
    }

    function collectedSealSvgHtml() {
        return `
            <span class="mka-loy-vstamp-seal" title="Collected Stamp" aria-label="Collected Stamp">
                <svg viewBox="0 0 100 100" width="42" height="42" aria-hidden="true">
                    <path d="M50 3 L56.8 8.9 L64.5 5.3 L69.2 13 L77.6 11.9 L79.7 20.7 L88.1 22.3 L87.4 31.3 L94.7 35.5 L91.3 43.9 L97 50 L91.3 56.1 L94.7 64.5 L87.4 68.7 L88.1 77.7 L79.7 79.3 L77.6 88.1 L69.2 87 L64.5 94.7 L56.8 91.1 L50 97 L43.2 91.1 L35.5 94.7 L30.8 87 L22.4 88.1 L20.3 79.3 L11.9 77.7 L12.6 68.7 L5.3 64.5 L8.7 56.1 L3 50 L8.7 43.9 L5.3 35.5 L12.6 31.3 L11.9 22.3 L20.3 20.7 L22.4 11.9 L30.8 13 L35.5 5.3 L43.2 8.9 Z" fill="#22C55E" opacity="0.92"/>
                    <circle cx="50" cy="50" r="37" fill="#121722"/>
                    <circle cx="50" cy="50" r="33.5" fill="none" stroke="#22C55E" stroke-width="2.4"/>
                    <path d="M32 52 L44 64 L69 36" fill="none" stroke="#22C55E" stroke-width="8.5" stroke-linecap="butt" stroke-linejoin="miter"/>
                    <circle cx="24" cy="24" r="1.4" fill="#121722"/>
                    <circle cx="78" cy="29" r="1.6" fill="#121722"/>
                    <circle cx="74" cy="77" r="1.5" fill="#121722"/>
                    <circle cx="28" cy="74" r="1.3" fill="#121722"/>
                    <circle cx="53" cy="55" r="1.2" fill="#121722"/>
                    <circle cx="62" cy="43" r="1.1" fill="#121722"/>
                </svg>
            </span>
        `;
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
            this.verifiedMpin = ''; // In-memory only for scratch RPC
            this.revealError = '';
            this.credModal = null; // { rewardId, levelNumber, stage: 'mpin_setup'|'mpin_verify'|'game'|'spinning'|'scratch'|'revealed', revealedData, error, busy }
            this.visitsOpen = false;
            this.visitsLoaded = false;
            this.visitsLoading = false;
            this.visitsList = [];

            // Counter QR check-in state
            this.checkinOpen = false;
            this.checkinStep = 1; // 1 = enter phone, 2 = new/existing bill, 3 = submitted/already today
            this.checkinPhone = this.phone || '';
            this.checkinLookup = null;
            this.checkinResult = null;
            this.checkinBill = 0;
            this.checkinError = '';
            this.checkinBusy = false;

            // GSAP motion contexts & stamp-earn tracking (strictly mobile <= 768px)
            this._gsapCtx = {};
            this._lastPassCardAnimKey = '';
            this._pendingStampSlamPass = false;
            this._pendingStampSlamFull = false;
            this._credSpinFallbackTimer = null;

            this.initFromUrlAndStorage();
        }

        canAnimateGsap() {
            return Boolean(
                window.gsap &&
                typeof window.gsap.timeline === 'function' &&
                typeof window.gsap.matchMedia === 'function' &&
                isMobileViewport() &&
                !window.matchMedia('(prefers-reduced-motion: reduce)').matches
            );
        }

        killGsap(slot) {
            if (slot === 'cred' && this._credSpinFallbackTimer) {
                clearTimeout(this._credSpinFallbackTimer);
                this._credSpinFallbackTimer = null;
            }
            const ctx = this._gsapCtx?.[slot];
            if (ctx) {
                try {
                    if (typeof ctx.revert === 'function') ctx.revert();
                    else if (typeof ctx.kill === 'function') ctx.kill();
                } catch (_) {}
                delete this._gsapCtx[slot];
            }
        }

        runGsap(slot, builder) {
            this.killGsap(slot);
            if (!this.canAnimateGsap()) return false;
            try {
                const mm = window.gsap.matchMedia();
                mm.add('(max-width: 768px) and (prefers-reduced-motion: no-preference)', () => {
                    builder(window.gsap);
                });
                this._gsapCtx[slot] = mm;
                return true;
            } catch (_) {
                return false;
            }
        }

        trackStampProgressChange(acc) {
            if (!acc || !acc.phone || !acc.exists) return;
            const total = Number(acc.total_stamps || 0);
            try {
                const raw = localStorage.getItem(KEYS.seenStamps);
                const seenMap = raw ? JSON.parse(raw) : {};
                const prev = Object.prototype.hasOwnProperty.call(seenMap, acc.phone)
                    ? Number(seenMap[acc.phone])
                    : null;
                if (prev !== null && total > prev) {
                    this._pendingStampSlamPass = true;
                    this._pendingStampSlamFull = true;
                }
                if (prev !== total) {
                    seenMap[acc.phone] = total;
                    localStorage.setItem(KEYS.seenStamps, JSON.stringify(seenMap));
                }
            } catch (_) {}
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
            this.trackStampProgressChange(acc);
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
            this.killGsap('account');
            this.killGsap('full');
            this.killGsap('cred');
            this._lastPassCardAnimKey = '';
            this._pendingStampSlamPass = false;
            this._pendingStampSlamFull = false;
            this.phone = '';
            this.account = null;
            this.revealedRewards = null;
            this.verifiedMpin = '';
            this.credModal = null;
            this.revealError = '';
            this.visitsOpen = false;
            this.visitsLoaded = false;
            this.visitsLoading = false;
            this.visitsList = [];
            this.errorMsg = '';
            try {
                localStorage.removeItem(KEYS.phone);
                localStorage.removeItem(KEYS.cache);
                localStorage.removeItem('mkart_web_track_phone_v1');
            } catch (_) {}
            if (window.MKartOrder) {
                window.MKartOrder.trackPhoneQuery = '';
                window.MKartOrder.cloudOrders = [];
            }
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
            const prevJson = this.account ? JSON.stringify(this.account) : '';
            this.loading = true;
            this.errorMsg = '';
            try {
                const data = await this.rpc('loyalty_get_account', { p_phone: this.phone });
                const nextJson = data ? JSON.stringify(data) : '';
                const dataChanged = prevJson !== nextJson;
                this.saveAccountCache(data);
                this.loading = false;
                if (this.visitsOpen) {
                    this.fetchVisitsOnDemand(true);
                }
                if (showError || dataChanged || !prevJson) {
                    this.renderIfMounted();
                }
                return data;
            } catch (err) {
                this.loading = false;
                this.errorMsg = err.message || 'Could not load loyalty card.';
                if (showError) showToast(this.errorMsg);
                if (showError || !prevJson) {
                    this.renderIfMounted();
                }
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
                    <div class="mka-loyalty-card mka-loy-hero mka-account-loy-hero is-logged-out">
                        <div class="mka-loy-watermark" aria-hidden="true">M.</div>
                        <div class="mka-loy-pass-top">
                            <span class="mka-loy-pass-brand"><i class="fa-solid fa-crown"></i> MKART LOYALTY CLUB</span>
                        </div>
                        <h3 class="mka-loy-card-title">Collect 3 stamps for a FREE Gift!</h3>
                        <p class="mka-loy-card-sub">Enter your WhatsApp mobile number to view your Loyalty Club pass, stamps, and free gifts.</p>
                        <div class="mka-loy-login-row">
                            <input type="tel" id="mkaLoyCardPhoneInput" maxlength="10" inputmode="numeric" value="${prefill}" placeholder="10-digit WhatsApp number">
                            <button type="button" id="mkaLoyCardLoginBtn" class="mka-loy-login-btn">Continue</button>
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
            const pendingToday = acc?.today_visit?.status === 'pending';
            const memberId = `MKC${this.phone.slice(-5)}`;

            return `
                <div class="mka-loyalty-card mka-loy-hero mka-account-loy-hero" id="mkaOpenLoyaltyFullCard" role="button" tabindex="0" aria-label="Open full loyalty card">
                    <div class="mka-loy-watermark" aria-hidden="true">M.</div>
                    <div class="mka-loy-pass-top">
                        <span class="mka-loy-pass-brand"><i class="fa-solid fa-crown"></i> MKART LOYALTY CLUB</span>
                        <div class="mka-loy-hero-lvl"><span>LEVEL ${level}</span></div>
                    </div>

                    <div class="mka-loy-hero-row">
                        <div>
                            <div class="mka-loy-hero-hello">Hi ${esc(name)}</div>
                            <div class="mka-loy-hero-stats">
                                Member ID: ${esc(memberId)} &bull; ${totalStamps} Stamp${totalStamps === 1 ? '' : 's'}
                            </div>
                        </div>
                    </div>

                    ${!acc && this.loading ? `
                        <div class="mka-loy-loading-bar"><i class="fa-solid fa-spinner fa-spin"></i> Loading your Loyalty Club pass...</div>
                    ` : (!exists ? `
                        <div class="mka-loy-mini-msg">
                            Scan the store counter QR on your next visit to collect <strong>Stamp 1</strong> &amp; unlock a <strong>FREE Gift!</strong>
                        </div>
                    ` : `
                        <div class="mka-loy-progress-box">
                            <div class="mka-loy-prog-left">
                                <div class="mka-loy-prog-lbl">Your Loyalty Progress</div>
                                <div class="mka-loy-prog-count">
                                    <span class="mka-loy-red-num">${progress}</span> <span class="mka-loy-prog-denom">/ 3</span> <small>Stamps</small>
                                </div>
                                <div class="mka-loy-seg-bars">
                                    ${[1, 2, 3].map(s => `<span class="mka-loy-seg ${s <= progress ? 'is-filled' : ''}"></span>`).join('')}
                                </div>
                            </div>
                            <div class="mka-loy-prog-right">
                                ${giftBoxSvgHtml()}
                                <div class="mka-loy-prog-cta-wrap">
                                    ${unclaimed.length > 0 ? `
                                        <span class="mka-loy-prog-more">${unclaimed.length} Surprise Gift Unlocked</span>
                                        <span class="mka-loy-free-pill">Claim Gift!</span>
                                    ` : `
                                        <span class="mka-loy-prog-more">${stampsToNext} More Stamp${stampsToNext === 1 ? '' : 's'} to Get</span>
                                        <span class="mka-loy-free-pill">FREE Gift!</span>
                                    `}
                                </div>
                            </div>
                        </div>
                    `)}

                    <div class="mka-loy-card-foot">
                        <div class="mka-loy-status-text">
                            ${pendingToday
                                ? `<span class="is-pending"><i class="fa-solid fa-clock"></i> Visit confirmation pending</span>`
                                : (unclaimed.length > 0
                                    ? `<span class="is-reward"><i class="fa-solid fa-gift"></i> ${unclaimed.length} Surprise Gift Ready!</span>`
                                    : `<span>Tap to view stamps &amp; rewards</span>`)}
                        </div>
                        <span class="mka-loy-open-cta">Open card <i class="fa-solid fa-chevron-right" aria-hidden="true"></i></span>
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
                    if (window.MKartOrder?.fetchCloudOrderSummariesByPhone) {
                        window.MKartOrder.fetchCloudOrderSummariesByPhone(clean, false);
                    } else if (window.MKartOrder?.fetchCloudOrdersByPhone) {
                        window.MKartOrder.fetchCloudOrdersByPhone(clean, false);
                    }
                    window.mkartMobileApp?.renderViewport?.();
                });
            }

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

            this.animateAccountPassCard(root);
        }

        animateAccountPassCard(root) {
            const card = root?.querySelector('.mka-loyalty-card');
            if (!card) return;
            const acc = this.account;
            const total = Number(acc?.total_stamps || 0);
            const animKey = !this.phone
                ? 'logged-out'
                : `${this.phone}:${acc ? Boolean(acc.exists) : 'loading'}:${total}`;
            const stampEarned = Boolean(this._pendingStampSlamPass);
            if (animKey === this._lastPassCardAnimKey && !stampEarned) return;
            this._lastPassCardAnimKey = animKey;
            this._pendingStampSlamPass = false;

            this.runGsap('account', (gsap) => {
                const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
                tl.fromTo(card,
                    { y: 18, scale: 0.96, autoAlpha: 0.35 },
                    { y: 0, scale: 1, autoAlpha: 1, duration: 0.42, clearProps: 'transform,opacity,visibility' }
                );
                const segs = card.querySelectorAll('.mka-loy-seg.is-filled');
                if (segs.length) {
                    tl.from(segs, {
                        scaleX: 0,
                        transformOrigin: 'left center',
                        stagger: 0.1,
                        duration: 0.48,
                        ease: 'power2.out',
                        clearProps: 'transform'
                    }, '<0.1');
                }
                const giftIcon = card.querySelector('.mka-loy-giftbox-svg');
                if (giftIcon) {
                    tl.fromTo(giftIcon,
                        { scale: stampEarned ? 1.45 : 0.82, rotation: stampEarned ? -14 : -8 },
                        { scale: 1, rotation: 0, duration: stampEarned ? 0.55 : 0.38, ease: 'back.out(2)', clearProps: 'transform' },
                        '<0.08'
                    );
                }
            });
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
            if (!document.getElementById('mkMobCredModal')) {
                const div = document.createElement('div');
                div.id = 'mkMobCredModal';
                div.setAttribute('aria-hidden', 'true');
                document.body.appendChild(div);
            }
        }

        openFullView(pushHistory = true) {
            if (!isMobileViewport()) return;
            this.ensureContainers();
            const wasFull = this.fullOpen;
            this.fullOpen = true;
            try {
                sessionStorage.setItem(KEYS.loyaltyOpen, '1');
                if (pushHistory && !wasFull && typeof window.history?.pushState === 'function' && window.history.state?.mkaModal !== 'loyalty') {
                    window.history.pushState({
                        mkaTab: 'account',
                        mkaSub: window.mkartMobileApp?.accountSubTab || 'orders',
                        mkaModal: 'loyalty'
                    }, '', `${window.location.pathname}${window.location.search}#loyalty`);
                } else if (window.location.hash !== '#loyalty') {
                    window.history.replaceState({}, '', `${window.location.pathname}${window.location.search}#loyalty`);
                }
            } catch (_) {}
            this.renderFullView();
            if (this.phone) this.refreshAccount(false);
        }

        closeFullView(silent = false, popHistory = true) {
            this.killGsap('full');
            this.killGsap('cred');
            this.fullOpen = false;
            this.revealedRewards = null;
            this.verifiedMpin = '';
            this.credModal = null;
            this.revealError = '';
            const credEl = document.getElementById('mkMobCredModal');
            if (credEl) {
                credEl.classList.remove('is-open', 'has-gsap');
                credEl.setAttribute('aria-hidden', 'true');
                credEl.innerHTML = '';
            }
            try {
                sessionStorage.removeItem(KEYS.loyaltyOpen);
                if (!silent && popHistory && window.history?.state?.mkaModal === 'loyalty' && typeof window.history.back === 'function') {
                    const el = document.getElementById('mkMobLoyaltyView');
                    if (el) {
                        el.classList.remove('is-open');
                        el.setAttribute('aria-hidden', 'true');
                    }
                    window.history.back();
                    return;
                }
                if (!silent && window.location.hash === '#loyalty') {
                    window.history.replaceState({
                        mkaTab: 'account',
                        mkaSub: window.mkartMobileApp?.accountSubTab || 'orders'
                    }, '', `${window.location.pathname}${window.location.search}#account`);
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
            this.killGsap('full');
            const wasOpen = view.classList.contains('is-open');
            const prevScrollTop = wasOpen ? (view.querySelector('.mka-loy-scroll')?.scrollTop || 0) : 0;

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
            const visits = this.visitsLoaded ? this.visitsList : (Array.isArray(acc?.recent_visits) ? acc.recent_visits : []);
            const todayVisit = acc?.today_visit || null;

            const memberId = `MKC${this.phone.slice(-5)}`;

            view.innerHTML = `
                <header class="mka-loy-topbar">
                    <button type="button" id="mkaLoyBackBtn" class="mka-icon-btn" aria-label="Back to Account">
                        <i class="fa-solid fa-arrow-left"></i>
                    </button>
                    <div class="mka-loy-top-brand">
                        <img src="images/icon-192.png" alt="MKart" class="mka-loy-top-logo">
                        <div class="mka-loy-top-title">
                            <strong>Mkart<span>.</span></strong>
                            <small>Mobile Accessories &amp; Gadgets</small>
                        </div>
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
                    <!-- Hero Black + Crimson Metallic Card -->
                    <div class="mka-loy-hero">
                        <div class="mka-loy-watermark" aria-hidden="true">M.</div>
                        <div class="mka-loy-pass-top">
                            <span class="mka-loy-pass-brand"><i class="fa-solid fa-crown"></i> MKART LOYALTY CLUB</span>
                            <div class="mka-loy-hero-lvl">
                                <span>LEVEL ${level}</span>
                            </div>
                        </div>

                        <div class="mka-loy-hero-row">
                            <div>
                                <div class="mka-loy-hero-hello">Hi ${esc(name)}</div>
                                <div class="mka-loy-hero-stats">
                                    Member ID: ${esc(memberId)} &bull; ${totalStamps} Stamp${totalStamps === 1 ? '' : 's'}
                                </div>
                            </div>
                        </div>

                        <div class="mka-loy-progress-box">
                            <div class="mka-loy-prog-left">
                                <div class="mka-loy-prog-lbl">Your Loyalty Progress</div>
                                <div class="mka-loy-prog-count">
                                    <span class="mka-loy-red-num">${progress}</span> <span class="mka-loy-prog-denom">/ 3</span> <small>Stamps</small>
                                </div>
                                <div class="mka-loy-seg-bars">
                                    ${[1, 2, 3].map(s => `<span class="mka-loy-seg ${s <= progress ? 'is-filled' : ''}"></span>`).join('')}
                                </div>
                            </div>
                            <div class="mka-loy-prog-right">
                                ${giftBoxSvgHtml()}
                                <div class="mka-loy-prog-cta-wrap">
                                    <span class="mka-loy-prog-more">${stampsToNext} More Stamp${stampsToNext === 1 ? '' : 's'} to Get</span>
                                    <span class="mka-loy-free-pill">FREE Gift!</span>
                                </div>
                            </div>
                        </div>

                        ${todayVisit && todayVisit.status === 'pending' ? `
                            <div class="mka-loy-today-pill is-wait">
                                <i class="fa-solid fa-hourglass-half"></i>
                                <span>Visit confirmation pending at counter</span>
                            </div>
                        ` : ''}

                        ${!exists && !this.loading ? `
                            <div class="mka-loy-today-pill is-wait" style="margin-top:10px;">
                                <i class="fa-solid fa-qrcode"></i>
                                <span>Scan the MKart Counter QR on your store visit to collect Stamp 1</span>
                            </div>
                        ` : ''}
                    </div>

                    <!-- 3 Glowing Stamp Cards Row -->
                    <div class="mka-loy-stamps-grid">
                        ${[1, 2, 3].map(slot => {
                            const num = baseStamp + slot;
                            const isDone = slot <= progress;
                            const isNext = slot === progress + 1;
                            const isRewardSlot = slot === 3;
                            return `
                                <div class="mka-loy-stamp-box ${isDone ? 'is-done' : (isNext ? 'is-next' : '')}">
                                    <div class="mka-loy-stamp-circle">
                                        ${isDone ? stampLogoHtml() : (isRewardSlot ? '<i class="fa-solid fa-gift"></i>' : num)}
                                    </div>
                                    <div class="mka-loy-stamp-label">Stamp ${num}</div>
                                    <div class="mka-loy-stamp-tag ${isDone ? 'is-earned' : (isRewardSlot ? 'is-mystery' : (isNext ? 'is-next-tag' : ''))}">
                                        ${isDone ? 'EARNED' : (isRewardSlot ? 'GET FREE GIFT' : (isNext ? 'NEXT VISIT' : 'LOCKED'))}
                                    </div>
                                </div>
                            `;
                        }).join('')}
                    </div>

                    <!-- Balanced 2-Line Social Follow & WhatsApp Group Row -->
                    <div class="mka-loy-social-btns">
                        <a href="${esc(settings.instagram_url || 'https://instagram.com/mkartvizag')}" target="_blank" rel="noopener" class="mka-loy-btn-insta">
                            <span class="mka-loy-soc-icon"><i class="fa-brands fa-instagram" aria-hidden="true"></i></span>
                            <div style="flex:1;min-width:0;">
                                <strong>Follow Instagram</strong>
                                <small>@mkartvizag</small>
                            </div>
                            <i class="fa-solid fa-chevron-right mka-loy-soc-arr" aria-hidden="true"></i>
                        </a>
                        <a href="${esc(settings.whatsapp_group_url || 'https://chat.whatsapp.com/')}" target="_blank" rel="noopener" class="mka-loy-btn-wa">
                            <span class="mka-loy-soc-icon"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i></span>
                            <div style="flex:1;min-width:0;">
                                <strong>WhatsApp Group</strong>
                                <small>VIP deals</small>
                            </div>
                            <i class="fa-solid fa-chevron-right mka-loy-soc-arr" aria-hidden="true"></i>
                        </a>
                    </div>

                    <!-- Golden Your Reward Card -->
                    <button type="button" id="mkaLoyJumpRewardsBtn" class="mka-loy-reward-strip">
                        <span class="mka-loy-reward-strip-gift">${goldGiftSvgHtml()}</span>
                        <span class="mka-loy-reward-strip-div" aria-hidden="true"></span>
                        <span class="mka-loy-reward-strip-text">
                            <strong>Your Reward</strong>
                            <small>Get a <b>FREE</b> Surprise Gift after 3 qualifying purchases!</small>
                        </span>
                        <svg viewBox="0 0 28 28" width="24" height="24" class="mka-loy-gold-sparks" aria-hidden="true">
                            <path d="M8 6 L12 12 M18 4 L17 11 M24 12 L18 15" stroke="#F59E0B" stroke-width="2.6" stroke-linecap="round"/>
                        </svg>
                    </button>

                    <!-- Rewards Tabs: Unclaimed | Claimed | Expired -->
                    <div class="mka-loy-section-title">REWARDS VAULT</div>
                    <div class="mka-loy-subtabs" role="tablist">
                        <button type="button" class="mka-loy-subtab-btn ${this.rewardsTab === 'unclaimed' ? 'is-active' : ''}" data-loy-rtab="unclaimed">Unclaimed (${unclaimed.length})</button>
                        <button type="button" class="mka-loy-subtab-btn ${this.rewardsTab === 'claimed' ? 'is-active' : ''}" data-loy-rtab="claimed">Claimed (${claimed.length})</button>
                        <button type="button" class="mka-loy-subtab-btn ${this.rewardsTab === 'expired' ? 'is-active' : ''}" data-loy-rtab="expired">Expired (${expired.length})</button>
                    </div>

                    <div id="mkaLoyRewardsList">
                        ${this.renderRewardsTabContent(acc, settings)}
                    </div>

                    <!-- Lazy-Loaded Visit History (Hidden until clicked) -->
                    <button type="button" id="mkaLoyToggleVisitsBtn" class="mka-loy-visits-toggle ${this.visitsOpen ? 'is-open' : ''}">
                        <span><i class="fa-solid fa-clock-rotate-left"></i> Visit History</span>
                        <span class="mka-loy-visits-toggle-right">
                            <span>${this.visitsOpen ? 'Hide' : 'View'}</span>
                            <i class="fa-solid ${this.visitsOpen ? 'fa-chevron-up' : 'fa-chevron-down'}"></i>
                        </span>
                    </button>

                    ${this.visitsOpen ? `
                        <div class="mka-loy-visits-box">
                            ${this.visitsLoading ? `
                                <div style="text-align:center;color:#94A3B8;font-size:0.78rem;padding:14px 0;">
                                    <i class="fa-solid fa-spinner fa-spin"></i> Loading visits...
                                </div>
                            ` : (!visits.length ? `
                                <div style="text-align:center;color:#94A3B8;font-size:0.78rem;padding:12px 0;">
                                    No store visits recorded yet. Scan the counter QR at MKart Gajuwaka to start.
                                </div>
                            ` : visits.map(v => `
                                <div class="mka-loy-visit-row">
                                    <div>
                                        <div style="font-size:0.82rem;font-weight:800;color:#F8FAFC;">
                                            ${v.stamp_number ? `Stamp #${v.stamp_number} &bull; Level ${v.level_number}` : 'Store Visit Request'}
                                        </div>
                                        <div style="font-size:0.7rem;color:#94A3B8;">${fmtDateTime(v.created_at)} &bull; ₹${Math.round(v.bill_amount)}</div>
                                    </div>
                                    ${v.status === 'approved'
                                        ? collectedSealSvgHtml()
                                        : `<span class="mka-loy-vstatus is-${esc(v.status)}">${esc(String(v.status || '').toUpperCase())}</span>`}
                                </div>
                            `).join(''))}
                        </div>
                    ` : ''}
                </div>
            `;

            view.classList.add('is-open');
            view.setAttribute('aria-hidden', 'false');
            const nextScrollEl = view.querySelector('.mka-loy-scroll');
            if (nextScrollEl && wasOpen && prevScrollTop > 0) {
                nextScrollEl.scrollTop = prevScrollTop;
            }

            view.querySelector('#mkaLoyBackBtn')?.addEventListener('click', () => this.closeFullView());
            view.querySelector('#mkaLoyRefreshBtn')?.addEventListener('click', () => this.refreshAccount(true));
            view.querySelector('#mkaLoyFullLogoutBtn')?.addEventListener('click', () => this.logout());
            view.querySelector('#mkaLoyJumpRewardsBtn')?.addEventListener('click', () => {
                view.querySelector('#mkaLoyRewardsList')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            });
            view.querySelector('#mkaLoyToggleVisitsBtn')?.addEventListener('click', () => this.toggleVisitsSection());

            view.querySelectorAll('[data-loy-rtab]').forEach(btn => {
                btn.addEventListener('click', () => {
                    this.rewardsTab = btn.getAttribute('data-loy-rtab') || 'unclaimed';
                    try { sessionStorage.setItem(KEYS.rewardsTab, this.rewardsTab); } catch (_) {}
                    this.renderFullView();
                });
            });

            this.bindFullRewardsEvents(view);
            this.animateFullLoyaltyView(view, wasOpen);
        }

        animateFullLoyaltyView(view, wasOpen) {
            const stampEarned = Boolean(this._pendingStampSlamFull);
            if (wasOpen && !stampEarned) return;
            this._pendingStampSlamFull = false;

            this.runGsap('full', (gsap) => {
                const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
                if (!wasOpen) {
                    const hero = view.querySelector('.mka-loy-hero');
                    if (hero) {
                        tl.fromTo(hero,
                            { y: 28, scale: 0.96, autoAlpha: 0 },
                            { y: 0, scale: 1, autoAlpha: 1, duration: 0.44, clearProps: 'transform,opacity,visibility' }
                        );
                    }
                    const segs = view.querySelectorAll('.mka-loy-seg.is-filled');
                    if (segs.length) {
                        tl.from(segs, {
                            scaleX: 0,
                            transformOrigin: 'left center',
                            stagger: 0.1,
                            duration: 0.45,
                            ease: 'power2.out',
                            clearProps: 'transform'
                        }, '<0.12');
                    }
                    const stampCards = view.querySelectorAll('.mka-loy-stamp-box');
                    if (stampCards.length) {
                        tl.fromTo(stampCards,
                            { y: 22, scale: 0.84, autoAlpha: 0 },
                            { y: 0, scale: 1, autoAlpha: 1, stagger: 0.1, duration: 0.4, ease: 'back.out(1.8)', clearProps: 'transform,opacity,visibility' },
                            '<0.08'
                        );
                    }
                    const actionStrips = view.querySelectorAll('.mka-loy-social-btns > a, .mka-loy-reward-strip');
                    if (actionStrips.length) {
                        tl.fromTo(actionStrips,
                            { y: 18, autoAlpha: 0 },
                            { y: 0, autoAlpha: 1, stagger: 0.08, duration: 0.34, clearProps: 'transform,opacity,visibility' },
                            '<0.08'
                        );
                    }
                }
                const doneCircles = view.querySelectorAll('.mka-loy-stamp-box.is-done .mka-loy-stamp-circle');
                const latestCircle = doneCircles[doneCircles.length - 1];
                if (latestCircle && (stampEarned || !wasOpen)) {
                    tl.fromTo(latestCircle,
                        { scale: stampEarned ? 1.9 : 1.38, rotation: stampEarned ? -24 : -12 },
                        { scale: 1, rotation: 0, duration: stampEarned ? 0.6 : 0.42, ease: 'back.out(2.3)', clearProps: 'transform' },
                        wasOpen ? 0 : '<0.12'
                    );
                }
            });
        }

        async toggleVisitsSection() {
            this.visitsOpen = !this.visitsOpen;
            this.renderFullView();
            if (this.visitsOpen && !this.visitsLoaded && this.phone) {
                await this.fetchVisitsOnDemand(false);
            }
        }

        async fetchVisitsOnDemand(force = false) {
            if (!this.phone || (this.visitsLoading && !force)) return;
            this.visitsLoading = true;
            if (this.fullOpen) this.renderFullView();
            try {
                const res = await this.rpc('loyalty_get_visits', { p_phone: this.phone });
                this.visitsList = Array.isArray(res?.visits) ? res.visits : [];
                this.visitsLoaded = true;
            } catch (_) {
                if (Array.isArray(this.account?.recent_visits)) {
                    this.visitsList = this.account.recent_visits;
                    this.visitsLoaded = true;
                }
            }
            this.visitsLoading = false;
            if (this.fullOpen) this.renderFullView();
        }

        renderRewardsTabContent(acc, settings) {
            const unclaimed = Array.isArray(acc?.unclaimed_rewards) ? acc.unclaimed_rewards : [];
            const claimed = Array.isArray(acc?.claimed_rewards) ? acc.claimed_rewards : [];
            const expired = Array.isArray(acc?.expired_rewards) ? acc.expired_rewards : [];

            if (this.rewardsTab === 'claimed') {
                if (!claimed.length) {
                    return `<div class="mka-loy-empty-box">No claimed gifts yet. Complete 3 visits to unlock a Mystery Gift!</div>`;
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
                        <div class="mka-loy-rgift">${esc(r.gift_title || 'Mystery Free Gift')}</div>
                        <div class="mka-loy-rmeta">Earned ${fmtDate(r.earned_at)} &bull; Expired ${fmtDate(r.expires_at)}</div>
                    </div>
                `).join('');
            }

            // UNCLAIMED TAB
            if (!unclaimed.length) {
                return `
                    <div class="mka-loy-empty-box">
                        <i class="fa-solid fa-gift" style="font-size:1.3rem;color:#E60000;margin-bottom:6px;display:block;"></i>
                        No unclaimed gifts right now. Complete 3 visits per level to play &amp; unlock a <strong>Surprise Gift</strong>!
                    </div>
                `;
            }

            const needsSetup = Boolean(acc?.needs_mpin_setup);
            const revealedMap = new Map((this.revealedRewards || []).map(x => [x.id, x]));
            const isUnlocked = Array.isArray(this.revealedRewards);
            const hasScratchedRewards = unclaimed.some(r => r.is_scratched);

            return `
                ${(!needsSetup && hasScratchedRewards && !isUnlocked) ? `
                    <div class="mka-loy-mpin-box">
                        <div class="mka-loy-mpin-title"><i class="fa-solid fa-lock"></i> Enter MPIN to View Your Gift Code &amp; QR</div>
                        <p class="mka-loy-mpin-sub">Enter your 4-digit MPIN to unlock your revealed gift code &amp; QR for store pickup.</p>
                        <div class="mka-loy-mpin-row">
                            <input type="password" id="mkaLoyVerifyPinInp" maxlength="4" inputmode="numeric" placeholder="4-digit MPIN">
                            <button type="button" id="mkaLoyVerifyPinBtn" class="mka-loy-primary-btn">Unlock</button>
                        </div>
                        ${this.revealError ? `<div class="mka-loy-err">${esc(this.revealError)}</div>` : ''}
                        <div class="mka-loy-mpin-hint">Forgot MPIN? Ask store staff at MKart counter to check or reset it.</div>
                    </div>
                ` : (isUnlocked ? `
                    <div style="display:flex;justify-content:flex-end;margin-bottom:6px;">
                        <button type="button" id="mkaLoyHideCodesBtn" class="mka-loy-link-btn"><i class="fa-solid fa-eye-slash"></i> Lock / Hide Codes</button>
                    </div>
                ` : '')}

                ${unclaimed.map(r => {
                    const rev = revealedMap.get(r.id);
                    const scratched = Boolean(r.is_scratched || rev?.is_scratched);
                    if (!scratched) {
                        return `
                            <div class="mka-loy-mystery-card">
                                <div class="mka-loy-reward-head">
                                    <span class="mka-loy-mystery-pill"><i class="fa-solid fa-sparkles"></i> LEVEL ${r.level_number} UNLOCKED</span>
                                    <span class="mka-loy-rstatus is-unclaimed">${r.days_left} days left</span>
                                </div>
                                <div class="mka-loy-mystery-body">
                                    <div class="mka-loy-mystery-icon"><i class="fa-solid fa-gift"></i></div>
                                    <div style="flex:1;min-width:0;">
                                        <div class="mka-loy-mystery-title">Mystery Free Gift Ready!</div>
                                        <div class="mka-loy-mystery-sub">Play the reward drop &amp; scratch to reveal your surprise gift + code.</div>
                                    </div>
                                </div>
                                <button type="button" class="mka-loy-claim-btn" data-loy-claim-id="${esc(r.id)}" data-loy-claim-lvl="${r.level_number}">
                                    <i class="fa-solid fa-wand-magic-sparkles"></i> Claim Mystery Gift
                                </button>
                            </div>
                        `;
                    }

                    return `
                        <div class="mka-loy-reward-card is-unclaimed">
                            <div class="mka-loy-reward-head">
                                <span class="mka-loy-rcat">Level ${r.level_number} Free Gift</span>
                                <span class="mka-loy-rstatus is-unclaimed">${r.days_left} days left</span>
                            </div>
                            <div class="mka-loy-rgift"><i class="fa-solid fa-gift text-red"></i> ${esc(rev?.gift_title || r.gift_title)}</div>
                            <div class="mka-loy-rmeta">Earned ${fmtDate(r.earned_at)} &bull; Valid till ${fmtDate(r.expires_at)}</div>

                            ${rev && rev.claim_code ? `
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
                                    <i class="fa-solid fa-lock"></i> Code: • • • • • • &nbsp;(Enter MPIN above to view code &amp; QR)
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
                        this.verifiedMpin = pin;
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
                this.verifiedMpin = '';
                this.renderFullView();
            });

            view.querySelectorAll('[data-loy-claim-id]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const rewardId = btn.getAttribute('data-loy-claim-id');
                    const levelNumber = Number(btn.getAttribute('data-loy-claim-lvl') || 1);
                    this.openCredClaimModal(rewardId, levelNumber);
                });
            });
        }

        // ------------------------------------------------------------------
        // CRED-STYLE MYSTERY GAME + SCRATCH CARD REVEAL MODAL
        // ------------------------------------------------------------------
        openCredClaimModal(rewardId, levelNumber) {
            if (!isMobileViewport()) return;
            this.ensureContainers();
            const needsSetup = Boolean(this.account?.needs_mpin_setup);
            let initialStage = 'game';
            if (needsSetup) initialStage = 'mpin_setup';
            else if (!this.verifiedMpin) initialStage = 'mpin_verify';

            this.credModal = {
                rewardId,
                levelNumber,
                stage: initialStage,
                revealedData: null,
                error: '',
                busy: false
            };
            try {
                if (typeof window.history?.pushState === 'function' && window.history.state?.mkaModal !== 'cred') {
                    window.history.pushState({
                        mkaTab: 'account',
                        mkaModal: 'cred',
                        rewardId
                    }, '', `${window.location.pathname}${window.location.search}#loyalty`);
                }
            } catch (_) {}
            this.renderCredModal();
        }

        closeCredModal(popHistory = true) {
            this.killGsap('cred');
            this.credModal = null;
            const modal = document.getElementById('mkMobCredModal');
            if (modal) {
                modal.classList.remove('is-open', 'has-gsap');
                modal.setAttribute('aria-hidden', 'true');
                modal.innerHTML = '';
            }
            if (popHistory && window.history?.state?.mkaModal === 'cred' && typeof window.history.back === 'function') {
                window.history.back();
                return;
            }
            this.renderIfMounted();
        }

        renderCredModal() {
            const modal = document.getElementById('mkMobCredModal');
            const cm = this.credModal;
            if (!modal || !cm) return;
            const wasOpen = modal.classList.contains('is-open');
            this.killGsap('cred');

            let bodyHtml = '';
            if (cm.stage === 'mpin_setup') {
                bodyHtml = `
                    <div class="mka-cred-stage">
                        <div class="mka-cred-badge"><i class="fa-solid fa-shield-halved"></i> LEVEL ${cm.levelNumber} REWARD</div>
                        <h3 class="mka-cred-title">Set Your 4-Digit MPIN</h3>
                        <p class="mka-cred-sub">Create a secret 4-digit MPIN first to protect your gift &amp; unlock the Mystery Vault!</p>
                        <div class="mka-cred-pin-pair">
                            <input type="password" id="mkaCredPin1" maxlength="4" inputmode="numeric" placeholder="4-digit MPIN">
                            <input type="password" id="mkaCredPin2" maxlength="4" inputmode="numeric" placeholder="Confirm MPIN">
                        </div>
                        ${cm.error ? `<div class="mka-loy-err">${esc(cm.error)}</div>` : ''}
                        <button type="button" id="mkaCredSetPinBtn" class="mka-cred-gold-btn" ${cm.busy ? 'disabled' : ''}>
                            ${cm.busy ? '<i class="fa-solid fa-spinner fa-spin"></i> Saving...' : 'Save MPIN &amp; Enter Vault'}
                        </button>
                    </div>
                `;
            } else if (cm.stage === 'mpin_verify') {
                bodyHtml = `
                    <div class="mka-cred-stage">
                        <div class="mka-cred-badge"><i class="fa-solid fa-lock"></i> LEVEL ${cm.levelNumber} REWARD</div>
                        <h3 class="mka-cred-title">Enter 4-Digit MPIN</h3>
                        <p class="mka-cred-sub">Unlock the Mystery Vault to play &amp; scratch your Level ${cm.levelNumber} reward.</p>
                        <input type="password" id="mkaCredVerifyPin" class="mka-cred-pin-single" maxlength="4" inputmode="numeric" placeholder="• • • •">
                        ${cm.error ? `<div class="mka-loy-err">${esc(cm.error)}</div>` : ''}
                        <button type="button" id="mkaCredVerifyBtn" class="mka-cred-gold-btn" ${cm.busy ? 'disabled' : ''}>
                            ${cm.busy ? '<i class="fa-solid fa-spinner fa-spin"></i> Verifying...' : 'Unlock Mystery Vault'}
                        </button>
                        <div class="mka-cred-hint">Forgot MPIN? Ask MKart counter staff to view or reset it.</div>
                    </div>
                `;
            } else if (cm.stage === 'game' || cm.stage === 'spinning') {
                const isSpin = cm.stage === 'spinning';
                bodyHtml = `
                    <div class="mka-cred-stage">
                        <div class="mka-cred-badge"><i class="fa-solid fa-coins"></i> MKART REWARD VAULT</div>
                        <h3 class="mka-cred-title">${isSpin ? 'Dropping Your Scratch Card...' : `Level ${cm.levelNumber} Mystery Drop`}</h3>
                        <p class="mka-cred-sub">${isSpin ? 'Coins spinning! Get ready to scratch...' : 'Tap the golden coin vault to drop your surprise scratch card!'}</p>

                        <div class="mka-cred-machine ${isSpin ? 'is-spinning' : ''}">
                            <div class="mka-cred-coin-ring">
                                <div class="mka-cred-coin-core"><i class="fa-solid ${isSpin ? 'fa-coins' : 'fa-gift'}"></i></div>
                            </div>
                            <div class="mka-cred-particles" aria-hidden="true">
                                <span><i class="fa-solid fa-coins"></i></span>
                                <span><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5Z"/></svg></span>
                                <span><i class="fa-solid fa-gem"></i></span>
                                <span><i class="fa-solid fa-gift"></i></span>
                                <span><i class="fa-solid fa-star"></i></span>
                            </div>
                        </div>

                        <button type="button" id="mkaCredPlayBtn" class="mka-cred-gold-btn" ${isSpin ? 'disabled' : ''}>
                            ${isSpin ? '<i class="fa-solid fa-spinner fa-spin"></i> Unlocking...' : '<i class="fa-solid fa-bolt"></i> Tap to Drop Scratch Card'}
                        </button>
                    </div>
                `;
            } else if (cm.stage === 'scratch') {
                bodyHtml = `
                    <div class="mka-cred-stage">
                        <div class="mka-cred-badge"><i class="fa-solid fa-hand-pointer"></i> SCRATCH &amp; WIN</div>
                        <h3 class="mka-cred-title">Scratch Card to Reveal!</h3>
                        <p class="mka-cred-sub">Rub your finger across the silver foil below to reveal your Level ${cm.levelNumber} gift.</p>

                        <div class="mka-scratch-wrap" id="mkaScratchWrap">
                            <div class="mka-scratch-under">
                                <i class="fa-solid fa-gift"></i>
                                <strong>REVEALING YOUR GIFT...</strong>
                            </div>
                            <canvas id="mkaScratchCanvas" class="mka-scratch-canvas" width="280" height="170"></canvas>
                        </div>

                        <div class="mka-scratch-progress" id="mkaScratchProgress">Scratch the foil with your finger...</div>
                        ${cm.error ? `<div class="mka-loy-err">${esc(cm.error)}</div>` : ''}
                        <button type="button" id="mkaScratchQuickBtn" class="mka-cred-link-btn">Tap here if unable to scratch</button>
                    </div>
                `;
            } else if (cm.stage === 'revealed' && cm.revealedData) {
                const rev = cm.revealedData;
                bodyHtml = `
                    <div class="mka-cred-stage is-revealed">
                        <div class="mka-confetti-burst" aria-hidden="true">
                            <span><i class="fa-solid fa-award"></i></span>
                            <span><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5Z"/></svg></span>
                            <span><i class="fa-solid fa-gift"></i></span>
                            <span><i class="fa-solid fa-star"></i></span>
                            <span><i class="fa-solid fa-coins"></i></span>
                        </div>
                        <div class="mka-cred-badge is-win"><i class="fa-solid fa-trophy"></i> CONGRATULATIONS!</div>
                        <h3 class="mka-cred-title">You Won: ${esc(rev.gift_title)}!</h3>
                        <p class="mka-cred-sub">Show this QR code or tell the 6-digit code at the MKart store counter within 3 months.</p>

                        <div class="mka-cred-win-box">
                            <div class="mka-loy-code-display">
                                <small>6-DIGIT CLAIM CODE</small>
                                <div class="mka-loy-code-digits">${esc(String(rev.claim_code).split('').join(' '))}</div>
                            </div>
                            <div class="mka-loy-qr-wrap">
                                <div class="mka-loy-qr-box" data-cred-qr="${esc(rev.qr_payload)}"></div>
                            </div>
                        </div>

                        <button type="button" id="mkaCredDoneBtn" class="mka-cred-gold-btn">Done &amp; Save to My Card</button>
                    </div>
                `;
            }

            modal.innerHTML = `
                <div class="mka-cred-card">
                    <button type="button" id="mkaCredCloseBtn" class="mka-cred-close" aria-label="Close"><i class="fa-solid fa-xmark"></i></button>
                    ${bodyHtml}
                </div>
            `;
            modal.classList.add('is-open');
            modal.classList.toggle('has-gsap', this.canAnimateGsap());
            modal.setAttribute('aria-hidden', 'false');

            this.bindCredModalEvents(modal);
            this.animateCredModal(modal, cm.stage, wasOpen);
        }

        animateCredModal(modal, stage, wasOpen) {
            return this.runGsap('cred', (gsap) => {
                const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
                if (!wasOpen) {
                    const card = modal.querySelector('.mka-cred-card');
                    if (card) {
                        tl.fromTo(card,
                            { y: 24, scale: 0.94, autoAlpha: 0 },
                            { y: 0, scale: 1, autoAlpha: 1, duration: 0.34, ease: 'back.out(1.4)', clearProps: 'transform,opacity,visibility' }
                        );
                    }
                }
                if (stage === 'game') {
                    const ring = modal.querySelector('.mka-cred-coin-ring');
                    if (ring) {
                        tl.to(ring, {
                            y: -5,
                            duration: 1.35,
                            repeat: -1,
                            yoyo: true,
                            ease: 'sine.inOut'
                        }, '<0.05');
                    }
                } else if (stage === 'spinning') {
                    const ring = modal.querySelector('.mka-cred-coin-ring');
                    const particles = modal.querySelectorAll('.mka-cred-particles span');
                    if (ring) {
                        tl.to(ring, {
                            rotation: 900,
                            scale: 1.08,
                            duration: 1.15,
                            ease: 'power3.inOut'
                        }, 0);
                    }
                    if (particles.length) {
                        tl.fromTo(particles,
                            { y: 10, scale: 0.4, autoAlpha: 0 },
                            {
                                y: -12,
                                x: (i) => (i - 2) * 20,
                                scale: 1.2,
                                rotation: (i) => (i % 2 ? 28 : -28),
                                autoAlpha: 1,
                                duration: 0.55,
                                stagger: 0.08,
                                yoyo: true,
                                repeat: 1,
                                ease: 'power2.out'
                            },
                            0.06
                        );
                    }
                    tl.eventCallback('onComplete', () => {
                        if (this.credModal && this.credModal.stage === 'spinning') {
                            this.credModal.stage = 'scratch';
                            this.renderCredModal();
                        }
                    });
                } else if (stage === 'scratch') {
                    const wrap = modal.querySelector('#mkaScratchWrap');
                    if (wrap) {
                        tl.fromTo(wrap,
                            { y: -28, scale: 0.88, rotation: -3, autoAlpha: 0 },
                            { y: 0, scale: 1, rotation: 0, autoAlpha: 1, duration: 0.48, ease: 'back.out(1.7)', clearProps: 'transform,opacity,visibility' }
                        );
                    }
                } else if (stage === 'revealed') {
                    const badge = modal.querySelector('.mka-cred-badge.is-win');
                    const confetti = modal.querySelectorAll('.mka-confetti-burst span');
                    const items = modal.querySelectorAll('.mka-cred-title, .mka-cred-sub, .mka-cred-win-box, #mkaCredDoneBtn');
                    if (badge) {
                        tl.fromTo(badge,
                            { scale: 0.72, autoAlpha: 0 },
                            { scale: 1, autoAlpha: 1, duration: 0.34, ease: 'back.out(2)', clearProps: 'transform,opacity,visibility' }
                        );
                    }
                    if (confetti.length) {
                        tl.fromTo(confetti,
                            { y: 14, scale: 0.4, autoAlpha: 0 },
                            {
                                y: -6,
                                scale: 1.12,
                                rotation: (i) => (i % 2 ? 14 : -14),
                                autoAlpha: 1,
                                stagger: 0.06,
                                duration: 0.42,
                                ease: 'back.out(2)',
                                clearProps: 'transform,opacity,visibility'
                            },
                            '<0.06'
                        );
                    }
                    if (items.length) {
                        tl.fromTo(items,
                            { y: 12, autoAlpha: 0 },
                            { y: 0, autoAlpha: 1, stagger: 0.07, duration: 0.3, clearProps: 'transform,opacity,visibility' },
                            '<0.08'
                        );
                    }
                }
            });
        }

        bindCredModalEvents(modal) {
            const cm = this.credModal;
            if (!cm) return;

            modal.querySelector('#mkaCredCloseBtn')?.addEventListener('click', () => this.closeCredModal());

            const p1 = modal.querySelector('#mkaCredPin1');
            const p2 = modal.querySelector('#mkaCredPin2');
            [p1, p2].forEach(inp => inp?.addEventListener('input', () => {
                inp.value = inp.value.replace(/\D/g, '').slice(0, 4);
            }));

            modal.querySelector('#mkaCredSetPinBtn')?.addEventListener('click', async () => {
                const pin1 = (p1?.value || '').trim();
                const pin2 = (p2?.value || '').trim();
                if (!/^\d{4}$/.test(pin1)) {
                    cm.error = 'MPIN must be 4 digits.';
                    this.renderCredModal();
                    return;
                }
                if (pin1 !== pin2) {
                    cm.error = 'Both MPIN entries must match.';
                    this.renderCredModal();
                    return;
                }
                cm.busy = true;
                cm.error = '';
                this.renderCredModal();
                try {
                    const res = await this.rpc('loyalty_set_mpin', { p_phone: this.phone, p_mpin: pin1 });
                    if (res?.account) this.saveAccountCache(res.account);
                    const rev = await this.rpc('loyalty_reveal_rewards', { p_phone: this.phone, p_mpin: pin1 });
                    if (rev?.ok) {
                        this.verifiedMpin = pin1;
                        this.revealedRewards = rev.rewards || [];
                    }
                    cm.busy = false;
                    cm.stage = 'game';
                    this.renderCredModal();
                } catch (err) {
                    cm.busy = false;
                    cm.error = err.message || 'Could not save MPIN.';
                    this.renderCredModal();
                }
            });

            const vp = modal.querySelector('#mkaCredVerifyPin');
            vp?.addEventListener('input', () => { vp.value = vp.value.replace(/\D/g, '').slice(0, 4); });
            vp?.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    modal.querySelector('#mkaCredVerifyBtn')?.click();
                }
            });

            modal.querySelector('#mkaCredVerifyBtn')?.addEventListener('click', async () => {
                const pin = (vp?.value || '').trim();
                if (!/^\d{4}$/.test(pin)) {
                    cm.error = 'Enter your 4-digit MPIN.';
                    this.renderCredModal();
                    return;
                }
                cm.busy = true;
                cm.error = '';
                this.renderCredModal();
                try {
                    const rev = await this.rpc('loyalty_reveal_rewards', { p_phone: this.phone, p_mpin: pin });
                    if (!rev?.ok) {
                        cm.busy = false;
                        cm.error = rev?.message || 'Incorrect MPIN.';
                        this.renderCredModal();
                        return;
                    }
                    this.verifiedMpin = pin;
                    this.revealedRewards = rev.rewards || [];
                    const matched = (rev.rewards || []).find(x => x.id === cm.rewardId);
                    cm.busy = false;
                    if (matched && matched.is_scratched) {
                        cm.revealedData = matched;
                        cm.stage = 'revealed';
                    } else {
                        cm.stage = 'game';
                    }
                    this.renderCredModal();
                } catch (err) {
                    cm.busy = false;
                    cm.error = err.message || 'Verification failed.';
                    this.renderCredModal();
                }
            });

            modal.querySelector('#mkaCredPlayBtn')?.addEventListener('click', () => {
                cm.stage = 'spinning';
                this.renderCredModal();
                if (!this.canAnimateGsap()) {
                    this._credSpinFallbackTimer = setTimeout(() => {
                        this._credSpinFallbackTimer = null;
                        if (this.credModal && this.credModal.stage === 'spinning') {
                            this.credModal.stage = 'scratch';
                            this.renderCredModal();
                        }
                    }, 1150);
                }
            });

            if (cm.stage === 'scratch') {
                this.setupScratchCanvas(modal);
            }

            modal.querySelectorAll('[data-cred-qr]').forEach(el => {
                const payload = el.getAttribute('data-cred-qr');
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

            modal.querySelector('#mkaCredDoneBtn')?.addEventListener('click', () => this.closeCredModal());
        }

        async finishScratchReveal() {
            const cm = this.credModal;
            if (!cm || cm.busy) return;
            cm.busy = true;
            cm.error = '';
            const prog = document.getElementById('mkaScratchProgress');
            if (prog) prog.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Unlocking your surprise gift...';
            try {
                const res = await this.rpc('loyalty_mark_scratched', {
                    p_phone: this.phone,
                    p_reward_id: cm.rewardId,
                    p_mpin: this.verifiedMpin
                });
                if (!res?.ok || !res?.reward) {
                    throw new Error(res?.message || 'Could not reveal reward.');
                }
                const reward = res.reward;
                if (Array.isArray(this.revealedRewards)) {
                    const idx = this.revealedRewards.findIndex(x => x.id === reward.id);
                    if (idx >= 0) this.revealedRewards[idx] = reward;
                    else this.revealedRewards.push(reward);
                } else {
                    this.revealedRewards = [reward];
                }
                await this.refreshAccount(false);
                cm.busy = false;
                cm.revealedData = reward;
                cm.stage = 'revealed';
                this.renderCredModal();
            } catch (err) {
                cm.busy = false;
                cm.error = err.message || 'Could not reveal reward.';
                this.renderCredModal();
            }
        }

        setupScratchCanvas(modal) {
            const canvas = modal.querySelector('#mkaScratchCanvas');
            const quickBtn = modal.querySelector('#mkaScratchQuickBtn');
            quickBtn?.addEventListener('click', () => this.finishScratchReveal());
            if (!canvas) return;

            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            const w = canvas.width;
            const h = canvas.height;

            // Metallic gold/silver CRED-style scratch foil
            const grad = ctx.createLinearGradient(0, 0, w, h);
            grad.addColorStop(0, '#CBD5E1');
            grad.addColorStop(0.35, '#F8FAFC');
            grad.addColorStop(0.65, '#94A3B8');
            grad.addColorStop(1, '#E2E8F0');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, w, h);

            ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
            for (let y = 14; y < h; y += 22) {
                for (let x = 14; x < w; x += 28) {
                    ctx.beginPath();
                    ctx.arc(x, y, 2, 0, Math.PI * 2);
                    ctx.fill();
                }
            }

            ctx.fillStyle = '#0F172A';
            ctx.font = '800 16px Outfit, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('SCRATCH HERE', w / 2, h / 2 - 4);
            ctx.font = '600 12px Outfit, sans-serif';
            ctx.fillStyle = '#475569';
            ctx.fillText('Swipe finger to reveal gift', w / 2, h / 2 + 18);

            let scratching = false;
            let completed = false;
            let moveTicks = 0;

            const scratchAt = (clientX, clientY) => {
                if (completed) return;
                const rect = canvas.getBoundingClientRect();
                const x = ((clientX - rect.left) / rect.width) * w;
                const y = ((clientY - rect.top) / rect.height) * h;
                ctx.globalCompositeOperation = 'destination-out';
                ctx.beginPath();
                ctx.arc(x, y, 22, 0, Math.PI * 2);
                ctx.fill();

                moveTicks += 1;
                if (moveTicks % 4 === 0) {
                    const data = ctx.getImageData(0, 0, w, h).data;
                    let cleared = 0;
                    const total = data.length / 16;
                    for (let i = 3; i < data.length; i += 16) {
                        if (data[i] < 128) cleared += 1;
                    }
                    const pct = Math.round((cleared / total) * 100);
                    const prog = modal.querySelector('#mkaScratchProgress');
                    if (prog) prog.textContent = `Scratched ${Math.min(100, pct)}%...`;
                    if (pct >= 38) {
                        completed = true;
                        this.finishScratchReveal();
                    }
                }
            };

            canvas.addEventListener('pointerdown', (e) => {
                scratching = true;
                canvas.setPointerCapture?.(e.pointerId);
                scratchAt(e.clientX, e.clientY);
            });
            canvas.addEventListener('pointermove', (e) => {
                if (scratching) scratchAt(e.clientX, e.clientY);
            });
            canvas.addEventListener('pointerup', () => { scratching = false; });
            canvas.addEventListener('pointercancel', () => { scratching = false; });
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
            this.checkinBill = 0;
            this.checkinError = '';
            try {
                if (typeof window.history?.pushState === 'function' && window.history.state?.mkaModal !== 'checkin') {
                    window.history.pushState({ mkaModal: 'checkin' }, '', window.location.href);
                }
            } catch (_) {}
            this.renderCheckinView();
        }

        closeCheckinView(openLoyaltyCard = false, popHistory = true) {
            this.killGsap('checkin');
            this.checkinOpen = false;
            try {
                const params = new URLSearchParams(window.location.search || '');
                if (params.has('loyalty')) {
                    params.delete('loyalty');
                    const qs = params.toString();
                    const hash = openLoyaltyCard ? '#loyalty' : (window.location.hash || '#account');
                    window.history.replaceState({
                        mkaTab: 'account',
                        mkaSub: window.mkartMobileApp?.accountSubTab || 'orders'
                    }, '', `${window.location.pathname}${qs ? '?' + qs : ''}${hash}`);
                } else if (!openLoyaltyCard && popHistory && window.history?.state?.mkaModal === 'checkin' && typeof window.history.back === 'function') {
                    const el = document.getElementById('mkMobCheckinView');
                    if (el) {
                        el.classList.remove('is-open');
                        el.setAttribute('aria-hidden', 'true');
                    }
                    window.history.back();
                    return;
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
            this.killGsap('checkin');
            const wasOpen = view.classList.contains('is-open');
            const prevScrollTop = wasOpen ? (view.querySelector('.mka-loy-scroll')?.scrollTop || 0) : 0;

            const lk = this.checkinLookup;
            const cleanPhone = normalizePhone(this.checkinPhone || this.phone || '');
            const memberId = cleanPhone.length >= 5 ? `MKC${cleanPhone.slice(-5)}` : '';

            view.innerHTML = `
                <header class="mka-loy-topbar">
                    <button type="button" id="mkaChkCloseBtn" class="mka-icon-btn mka-chk-close-btn" aria-label="Close Check-In">
                        <i class="fa-solid fa-xmark" aria-hidden="true"></i>
                    </button>
                    <div class="mka-loy-top-brand">
                        <img src="images/icon-192.png" alt="MKart" width="34" height="34" decoding="sync" loading="eager" class="mka-loy-top-logo">
                        <div class="mka-loy-top-title">
                            <strong>Mkart<span>.</span></strong>
                            <small>Counter QR Check-In</small>
                        </div>
                    </div>
                    <span class="mka-chk-step-pill">Step ${this.checkinStep}/3</span>
                </header>

                <div class="mka-loy-scroll">
                    ${this.checkinStep === 1 ? `
                        <div class="mka-loy-hero mka-chk-hero">
                            <div class="mka-loy-watermark" aria-hidden="true">M.</div>
                            <div class="mka-loy-pass-top">
                                <span class="mka-loy-pass-brand"><i class="fa-solid fa-crown" aria-hidden="true"></i> MKART LOYALTY CLUB</span>
                                <div class="mka-loy-hero-lvl"><span>STEP 1</span></div>
                            </div>
                            <div class="mka-chk-hero-body">
                                <div class="mka-chk-badge-icon is-wa"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i></div>
                                <h2 class="mka-chk-title">Enter WhatsApp Number</h2>
                                <p class="mka-chk-sub">Check your existing Loyalty stamps or join the club in 10 seconds to earn today&rsquo;s stamp.</p>

                                <div class="mka-chk-field-box">
                                    <label for="mkaChkPhoneInp">WhatsApp Mobile Number</label>
                                    <div class="mka-chk-input-wrap">
                                        <span class="mka-chk-prefix">+91</span>
                                        <input type="tel" id="mkaChkPhoneInp" class="mka-chk-input" maxlength="10" inputmode="numeric" autocomplete="tel-national" value="${esc(this.checkinPhone)}" placeholder="10-digit mobile number">
                                    </div>
                                </div>
                                ${this.checkinError ? `<div class="mka-loy-err">${esc(this.checkinError)}</div>` : ''}
                                <button type="button" id="mkaChkContinueBtn" class="mka-loy-primary-btn" ${this.checkinBusy ? 'disabled' : ''}>
                                    ${this.checkinBusy ? '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> Checking...' : 'Continue <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>'}
                                </button>
                            </div>
                        </div>

                        <div class="mka-chk-steps-guide">
                            <div class="mka-chk-guide-item is-active">
                                <span>1</span>
                                <strong>Number</strong>
                            </div>
                            <div class="mka-chk-guide-item">
                                <span>2</span>
                                <strong>Bill Amount</strong>
                            </div>
                            <div class="mka-chk-guide-item">
                                <span>3</span>
                                <strong>Earn M. Stamp</strong>
                            </div>
                        </div>
                    ` : (this.checkinStep === 2 && lk ? (
                        lk.today_visit ? `
                            <div class="mka-loy-hero mka-chk-hero">
                                <div class="mka-loy-watermark" aria-hidden="true">M.</div>
                                <div class="mka-loy-pass-top">
                                    <span class="mka-loy-pass-brand"><i class="fa-solid fa-crown" aria-hidden="true"></i> MKART LOYALTY CLUB</span>
                                    <div class="mka-loy-hero-lvl"><span>LEVEL ${lk.current_level}</span></div>
                                </div>
                                <div class="mka-chk-hero-body">
                                    <div class="mka-chk-badge-icon ${lk.today_visit.status === 'approved' ? 'is-green' : 'is-amber'}">
                                        <i class="fa-solid ${lk.today_visit.status === 'approved' ? 'fa-circle-check' : 'fa-hourglass-half'}" aria-hidden="true"></i>
                                    </div>
                                    <h2 class="mka-chk-title">Hi ${esc(lk.name || 'Member')}</h2>
                                    <div class="mka-chk-meta-pill">
                                        ${memberId ? `${esc(memberId)} &bull; ` : ''}Level ${lk.current_level} &bull; ${lk.total_stamps} Stamp${lk.total_stamps === 1 ? '' : 's'}
                                    </div>
                                    <p class="mka-chk-sub" style="margin-top:12px;">
                                        ${lk.today_visit.status === 'approved'
                                            ? `Today&rsquo;s stamp is already added (Bill ₹${Math.round(lk.today_visit.bill_amount)}). One visit stamp counts per day &mdash; see you tomorrow!`
                                            : `Today&rsquo;s bill (₹${Math.round(lk.today_visit.bill_amount)}) is already sent to counter staff for confirmation.`}
                                    </p>
                                    <button type="button" id="mkaChkOpenCardBtn" class="mka-loy-primary-btn">Open My Loyalty Card</button>
                                    <button type="button" id="mkaChkDiffNumBtn" class="mka-chk-secondary-btn">Use a different mobile number</button>
                                </div>
                            </div>
                        ` : (lk.exists ? `
                            <div class="mka-loy-hero mka-chk-hero">
                                <div class="mka-loy-watermark" aria-hidden="true">M.</div>
                                <div class="mka-loy-pass-top">
                                    <span class="mka-loy-pass-brand"><i class="fa-solid fa-crown" aria-hidden="true"></i> MKART LOYALTY CLUB</span>
                                    <div class="mka-loy-hero-lvl"><span>LEVEL ${lk.current_level}</span></div>
                                </div>
                                <div class="mka-loy-hero-row">
                                    <div>
                                        <div class="mka-loy-hero-hello">Welcome back, ${esc(lk.name)}</div>
                                        <div class="mka-loy-hero-stats">
                                            ${memberId ? `Member ID: ${esc(memberId)} &bull; ` : ''}${lk.total_stamps} Stamp${lk.total_stamps === 1 ? '' : 's'} Collected
                                        </div>
                                    </div>
                                </div>

                                <div class="mka-loy-stamps-grid" style="margin-top:14px;position:relative;z-index:1;">
                                    ${[1, 2, 3].map(slot => {
                                        const baseStamp = (Number(lk.current_level || 1) - 1) * 3;
                                        const num = baseStamp + slot;
                                        const done = slot <= Number(lk.level_progress || 0);
                                        const isNext = slot === Number(lk.level_progress || 0) + 1;
                                        const isRewardSlot = slot === 3;
                                        return `
                                            <div class="mka-loy-stamp-box ${done ? 'is-done' : (isNext ? 'is-next' : '')}">
                                                <div class="mka-loy-stamp-circle">
                                                    ${done ? stampLogoHtml() : (isRewardSlot ? '<i class="fa-solid fa-gift" aria-hidden="true"></i>' : num)}
                                                </div>
                                                <div class="mka-loy-stamp-label">Stamp ${num}</div>
                                                <div class="mka-loy-stamp-tag ${done ? 'is-earned' : (isRewardSlot ? 'is-mystery' : (isNext ? 'is-next-tag' : ''))}">
                                                    ${done ? 'EARNED' : (isRewardSlot ? 'FREE GIFT' : (isNext ? 'TODAY' : 'LOCKED'))}
                                                </div>
                                            </div>
                                        `;
                                    }).join('')}
                                </div>

                                <div class="mka-chk-encourage-bar">
                                    <i class="fa-solid fa-gift" aria-hidden="true"></i>
                                    <span>Just <strong>${lk.stamps_to_next} more visit${lk.stamps_to_next === 1 ? '' : 's'}</strong> to unlock a <strong>Surprise Gift!</strong></span>
                                </div>
                            </div>

                            <div class="mka-chk-bill-card">
                                <div class="mka-chk-phone-chip">
                                    <span><i class="fa-brands fa-whatsapp" aria-hidden="true"></i> +91 ${esc(cleanPhone)}</span>
                                    <button type="button" id="mkaChkDiffNumBtn" class="mka-chk-inline-edit">Change</button>
                                </div>
                                <div class="mka-chk-field-box">
                                    <label for="mkaChkBillInp">Today&rsquo;s Bill Amount</label>
                                    <div class="mka-chk-input-wrap">
                                        <span class="mka-chk-prefix">₹</span>
                                        <input type="number" id="mkaChkBillInp" class="mka-chk-input" min="1" inputmode="decimal" placeholder="Enter bill amount (e.g. 350)">
                                    </div>
                                </div>
                                ${this.checkinError ? `<div class="mka-loy-err">${esc(this.checkinError)}</div>` : ''}
                                <button type="button" id="mkaChkSubmitBtn" class="mka-loy-primary-btn" ${this.checkinBusy ? 'disabled' : ''}>
                                    ${this.checkinBusy ? '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> Submitting...' : 'Submit for Store Approval <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>'}
                                </button>
                                <div class="mka-chk-note">1 stamp is awarded per day after MKart counter confirmation.</div>
                            </div>
                        ` : `
                            <div class="mka-loy-hero mka-chk-hero">
                                <div class="mka-loy-watermark" aria-hidden="true">M.</div>
                                <div class="mka-loy-pass-top">
                                    <span class="mka-loy-pass-brand"><i class="fa-solid fa-crown" aria-hidden="true"></i> MKART LOYALTY CLUB</span>
                                    <div class="mka-loy-hero-lvl"><span>NEW MEMBER</span></div>
                                </div>
                                <div class="mka-loy-hero-row">
                                    <div>
                                        <div class="mka-loy-hero-hello">Join MKart Loyalty</div>
                                        <div class="mka-loy-hero-stats">Collect 3 stamps on 3 visits to win a Surprise Free Gift</div>
                                    </div>
                                </div>

                                <div class="mka-loy-stamps-grid" style="margin-top:14px;position:relative;z-index:1;">
                                    <div class="mka-loy-stamp-box is-next">
                                        <div class="mka-loy-stamp-circle">1</div>
                                        <div class="mka-loy-stamp-label">Stamp 1</div>
                                        <div class="mka-loy-stamp-tag is-next-tag">TODAY</div>
                                    </div>
                                    <div class="mka-loy-stamp-box">
                                        <div class="mka-loy-stamp-circle">2</div>
                                        <div class="mka-loy-stamp-label">Stamp 2</div>
                                        <div class="mka-loy-stamp-tag">NEXT VISIT</div>
                                    </div>
                                    <div class="mka-loy-stamp-box">
                                        <div class="mka-loy-stamp-circle"><i class="fa-solid fa-gift" aria-hidden="true"></i></div>
                                        <div class="mka-loy-stamp-label">Stamp 3</div>
                                        <div class="mka-loy-stamp-tag is-mystery">FREE GIFT</div>
                                    </div>
                                </div>
                            </div>

                            <div class="mka-chk-bill-card">
                                <div class="mka-chk-phone-chip">
                                    <span><i class="fa-brands fa-whatsapp" aria-hidden="true"></i> +91 ${esc(cleanPhone)}</span>
                                    <button type="button" id="mkaChkDiffNumBtn" class="mka-chk-inline-edit">Change</button>
                                </div>
                                <div class="mka-chk-field-box">
                                    <label for="mkaChkNameInp">Your Name</label>
                                    <div class="mka-chk-input-wrap">
                                        <span class="mka-chk-prefix"><i class="fa-solid fa-user" aria-hidden="true"></i></span>
                                        <input type="text" id="mkaChkNameInp" class="mka-chk-input" autocomplete="name" placeholder="Enter your full name">
                                    </div>
                                </div>
                                <div class="mka-chk-field-box">
                                    <label for="mkaChkBillInp">Today&rsquo;s Bill Amount</label>
                                    <div class="mka-chk-input-wrap">
                                        <span class="mka-chk-prefix">₹</span>
                                        <input type="number" id="mkaChkBillInp" class="mka-chk-input" min="1" inputmode="decimal" placeholder="Enter bill amount (e.g. 350)">
                                    </div>
                                </div>
                                ${this.checkinError ? `<div class="mka-loy-err">${esc(this.checkinError)}</div>` : ''}
                                <button type="button" id="mkaChkSubmitBtn" class="mka-loy-primary-btn" ${this.checkinBusy ? 'disabled' : ''}>
                                    ${this.checkinBusy ? '<i class="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> Joining...' : 'Join &amp; Submit for Approval <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>'}
                                </button>
                                <div class="mka-chk-note">1 stamp is awarded per day after MKart counter confirmation.</div>
                            </div>
                        `)
                    ) : `
                        <div class="mka-loy-hero mka-chk-hero">
                            <div class="mka-loy-watermark" aria-hidden="true">M.</div>
                            <div class="mka-loy-pass-top">
                                <span class="mka-loy-pass-brand"><i class="fa-solid fa-crown" aria-hidden="true"></i> MKART LOYALTY CLUB</span>
                                <div class="mka-loy-hero-lvl"><span>PENDING</span></div>
                            </div>
                            <div class="mka-chk-hero-body">
                                <div class="mka-chk-badge-icon is-amber"><i class="fa-solid fa-hourglass-half" aria-hidden="true"></i></div>
                                <h2 class="mka-chk-title">Sent to Store Admin!</h2>
                                <p class="mka-chk-sub">${esc(this.checkinResult?.message || 'Show this screen to MKart counter staff to confirm your bill and unlock today’s stamp.')}</p>
                                <div class="mka-chk-summary-box">
                                    <div>
                                        <small>MOBILE NUMBER</small>
                                        <strong>+91 ${esc(cleanPhone)}</strong>
                                    </div>
                                    ${this.checkinBill > 0 ? `
                                        <div>
                                            <small>BILL AMOUNT</small>
                                            <strong>₹${Math.round(this.checkinBill)}</strong>
                                        </div>
                                    ` : ''}
                                </div>
                                <button type="button" id="mkaChkOpenCardBtn" class="mka-loy-primary-btn">Open My Loyalty Card</button>
                            </div>
                        </div>
                    `)}
                </div>
            `;

            view.classList.add('is-open');
            view.setAttribute('aria-hidden', 'false');
            const nextScrollEl = view.querySelector('.mka-loy-scroll');
            if (nextScrollEl && wasOpen && prevScrollTop > 0) {
                nextScrollEl.scrollTop = prevScrollTop;
            }
            this.animateCheckinView(view, wasOpen);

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
                this.checkinBill = bill;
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

        animateCheckinView(view, wasOpen) {
            return this.runGsap('checkin', (gsap) => {
                const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
                const cards = view.querySelectorAll('.mka-chk-hero, .mka-chk-bill-card, .mka-chk-steps-guide');
                if (cards.length) {
                    tl.fromTo(cards,
                        { y: wasOpen ? 16 : 24, scale: 0.97, autoAlpha: 0 },
                        { y: 0, scale: 1, autoAlpha: 1, stagger: 0.08, duration: 0.38, clearProps: 'transform,opacity,visibility' }
                    );
                }
                const stampCards = view.querySelectorAll('.mka-chk-hero .mka-loy-stamp-box');
                if (stampCards.length) {
                    tl.fromTo(stampCards,
                        { y: 12, scale: 0.88, autoAlpha: 0 },
                        { y: 0, scale: 1, autoAlpha: 1, stagger: 0.07, duration: 0.32, ease: 'back.out(1.7)', clearProps: 'transform,opacity,visibility' },
                        '<0.08'
                    );
                }
            });
        }
    }

    window.mkartMobileLoyalty = new MKartMobileLoyalty();
})();
