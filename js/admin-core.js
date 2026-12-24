/**
 * MKart Web Admin Core — Auth, Lazy Tab Router, Alerts & Shared Utilities
 */
(function () {
    window.MKAdmin = {
        state: {
            activeTab: 'orders',
            loadedTabs: { orders: false, products: false, storefront: false, loyalty: false },
            products: [],
            orders: [],
            ordersLimit: 30,
            ordersHasMore: false,
            ordersLoading: false,
            ordersFilter: 'active',
            ordersSearch: '',
            productsPage: 1,
            productsPerPage: 25,
            productsSearch: '',
            productsCategory: 'all',
            productsStockFilter: 'all',
            appConfig: null,
            adminSoundMuted: localStorage.getItem('mkart_admin_sound_muted_v1') === '1',
            audioCtx: null,
            deferredInstallPrompt: null
        }
    };

    function escapeHtml(str) {
        return String(str || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    let toastTimer = null;
    function showToast(msg) {
        const t = document.getElementById('toast');
        if (!t) return;
        t.textContent = msg;
        t.style.display = 'block';
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => { t.style.display = 'none'; }, 3200);
    }

    function getSbConfig() {
        const url = (document.getElementById('sbUrl')?.value || 'https://qryizrgkzamytqyebmuy.supabase.co').trim().replace(/\/+$/, '');
        const key = (document.getElementById('sbKey')?.value || 'sb_publishable_TYj0vqJF7UYuWS08CwONsQ_C17O8oxD').trim();
        return { url, key };
    }

    function getSbSession() {
        const raw = localStorage.getItem('mkart_sb_session') || sessionStorage.getItem('mkart_sb_session');
        if (!raw) return null;
        try { return JSON.parse(raw); } catch (_) { return null; }
    }

    function saveSbSession(sessionObj, persist) {
        const store = persist ? localStorage : sessionStorage;
        localStorage.removeItem('mkart_sb_session');
        sessionStorage.removeItem('mkart_sb_session');
        if (sessionObj) store.setItem('mkart_sb_session', JSON.stringify(sessionObj));
        if (window.MKartAdminNative && typeof window.MKartAdminNative.syncSession === 'function') {
            try { window.MKartAdminNative.syncSession(sessionObj ? JSON.stringify(sessionObj) : ''); } catch (_) {}
        }
    }

    function getHeaders() {
        const { key } = getSbConfig();
        const session = getSbSession();
        const bearer = (session && session.access_token) ? session.access_token : key;
        return {
            'apikey': key,
            'Authorization': `Bearer ${bearer}`,
            'Content-Type': 'application/json'
        };
    }

    function setConnStatus(ok, label) {
        const el = document.getElementById('connIndicator');
        if (!el) return;
        el.style.background = ok ? '#dcfce7' : '#fee2e2';
        el.style.color = ok ? '#15803d' : '#b91c1c';
        el.innerHTML = ok
            ? `<i class="fa-solid fa-circle-check"></i> ${escapeHtml(label || 'Connected')}`
            : `<i class="fa-solid fa-lock"></i> ${escapeHtml(label || 'Sign in required')}`;
    }

    function isInsideNativeAdminApp() {
        try {
            return Boolean(window.MKartAdminNative && typeof window.MKartAdminNative.isNativeAdmin === 'function' && window.MKartAdminNative.isNativeAdmin());
        } catch (_) {
            return false;
        }
    }

    async function refreshSbSession(session) {
        if (!session || !session.refresh_token) return null;
        const { url, key } = getSbConfig();
        if (!url || !key) return null;
        try {
            const res = await fetch(`${url}/auth/v1/token?grant_type=refresh_token`, {
                method: 'POST',
                headers: { 'apikey': key, 'Content-Type': 'application/json' },
                body: JSON.stringify({ refresh_token: session.refresh_token })
            });
            if (!res.ok) return null;
            const data = await res.json();
            const updated = {
                access_token: data.access_token,
                refresh_token: data.refresh_token || session.refresh_token,
                expires_at: Math.floor(Date.now() / 1000) + Number(data.expires_in || 3600),
                email: data.user?.email || session.email || ''
            };
            saveSbSession(updated, Boolean(localStorage.getItem('mkart_sb_session')));
            return updated;
        } catch (_) {
            return null;
        }
    }

    async function ensureValidAuth() {
        let session = getSbSession();
        if (!session || !session.access_token) {
            showAuthOverlay('Session expired — please sign in.');
            return false;
        }
        const nowSec = Math.floor(Date.now() / 1000);
        if (session.expires_at && nowSec >= (Number(session.expires_at) - 45)) {
            session = await refreshSbSession(session);
            if (!session) {
                saveSbSession(null, false);
                showAuthOverlay('Session expired — please sign in again.');
                return false;
            }
        }
        return true;
    }

    function showAuthOverlay(msg = '') {
        if (typeof window.stopAdminOrdersSync === 'function') window.stopAdminOrdersSync();
        const overlay = document.getElementById('pinLockOverlay');
        if (overlay) overlay.style.display = 'flex';
        const err = document.getElementById('pinErrorMsg');
        if (err) err.textContent = msg;
        setConnStatus(false, 'Sign in required');
    }

    function hideAuthOverlay(email) {
        const overlay = document.getElementById('pinLockOverlay');
        if (overlay) overlay.style.display = 'none';
        const err = document.getElementById('pinErrorMsg');
        if (err) err.textContent = '';
        const emailNote = document.getElementById('adminSignedInEmail');
        if (emailNote && email) emailNote.textContent = `Signed in as ${email}.`;
        setConnStatus(true, email || 'Signed In');
    }

    async function verifyAdminWhitelistStatus(url) {
        try {
            const res = await fetch(`${url}/rest/v1/rpc/is_mkart_admin`, {
                method: 'POST',
                headers: getHeaders(),
                body: '{}'
            });
            if (!res.ok) return true;
            return (await res.json()) === true;
        } catch (_) {
            return true;
        }
    }

    function copyAppControlSql() {
        const email = (getSbSession()?.email || 'your-admin-email@example.com').trim();
        const sqlSnippet = `-- Authorize your signed-in Admin email in Supabase SQL Editor:\nINSERT INTO public.admin_users (email) VALUES ('${email}') ON CONFLICT DO NOTHING;`;
        navigator.clipboard.writeText(sqlSnippet)
            .then(() => showToast(`Copied SQL to whitelist ${email}!`))
            .catch(() => alert(`Run in Supabase SQL Editor:\n${sqlSnippet}`));
    }

    // Audio & Desktop Notifications
    function unlockAdminAudio() {
        try {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return null;
            if (!window.MKAdmin.state.audioCtx) window.MKAdmin.state.audioCtx = new AC();
            if (window.MKAdmin.state.audioCtx.state === 'suspended') {
                window.MKAdmin.state.audioCtx.resume().catch(() => {});
            }
            return window.MKAdmin.state.audioCtx;
        } catch (_) {
            return null;
        }
    }

    function playOrderChime() {
        if (window.MKAdmin.state.adminSoundMuted) return;
        const ctx = unlockAdminAudio();
        if (!ctx) return;
        try {
            const now = ctx.currentTime;
            [[880, 0, 0.16], [1174.66, 0.18, 0.2]].forEach(([freq, delay, dur]) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(freq, now + delay);
                gain.gain.setValueAtTime(0.0001, now + delay);
                gain.gain.exponentialRampToValueAtTime(0.24, now + delay + 0.02);
                gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(now + delay);
                osc.stop(now + delay + dur + 0.02);
            });
        } catch (_) {}
    }

    function updateAdminAlertStatusUi() {
        const btn = document.getElementById('adminAlertStatusBtn');
        if (!btn) return;
        const perm = ('Notification' in window) ? Notification.permission : 'unsupported';
        btn.classList.remove('is-active', 'is-muted');
        if (window.MKAdmin.state.adminSoundMuted) {
            btn.classList.add('is-muted');
            btn.innerHTML = '<i class="fa-solid fa-bell-slash"></i> <span>Muted</span>';
        } else if (perm === 'granted' || perm === 'unsupported') {
            btn.classList.add('is-active');
            btn.innerHTML = '<i class="fa-solid fa-bell"></i> <span>Alerts ON</span>';
        } else if (perm === 'denied') {
            btn.classList.add('is-muted');
            btn.innerHTML = '<i class="fa-solid fa-volume-high"></i> <span>Sound ON</span>';
        } else {
            btn.innerHTML = '<i class="fa-solid fa-bell"></i> <span>Enable Alerts</span>';
        }
    }

    async function toggleOrEnableAdminAlerts() {
        unlockAdminAudio();
        const perm = ('Notification' in window) ? Notification.permission : 'unsupported';
        if (perm === 'default') {
            try {
                const res = await Notification.requestPermission();
                if (res === 'granted') {
                    window.MKAdmin.state.adminSoundMuted = false;
                    localStorage.setItem('mkart_admin_sound_muted_v1', '0');
                    playOrderChime();
                    showToast('Desktop & Sound Notifications enabled!');
                }
            } catch (_) {}
        } else {
            window.MKAdmin.state.adminSoundMuted = !window.MKAdmin.state.adminSoundMuted;
            localStorage.setItem('mkart_admin_sound_muted_v1', window.MKAdmin.state.adminSoundMuted ? '1' : '0');
            if (!window.MKAdmin.state.adminSoundMuted) playOrderChime();
            showToast(window.MKAdmin.state.adminSoundMuted ? 'Order notification sound muted.' : 'Order notification sound unmuted!');
        }
        updateAdminAlertStatusUi();
    }

    async function fireAdminDesktopOrderNotification(order, isTest = false) {
        if (!('Notification' in window) || Notification.permission !== 'granted') return;
        const items = Array.isArray(order.items_json) ? order.items_json : [];
        const itemsText = items.map(i => `${i.title} x${i.quantity || 1}`).join(', ') || 'Customer order';
        const delLabel = order.delivery_type === 'STORE_PICKUP' ? '15m Store Pickup' : 'Home Delivery';
        const title = isTest
            ? '🔔 MKart Admin Notifications Active!'
            : `🔔 New Order #${order.order_id} • ₹${Number(order.total_amount || 0).toLocaleString('en-IN')}`;
        const body = isTest
            ? itemsText
            : `${order.customer_name} (${order.phone || ''}) • ${delLabel}\n${itemsText}`;
        const tag = isTest ? 'mkart-admin-test' : `mkart-admin-order-${order.order_id}`;
        try {
            if ('serviceWorker' in navigator) {
                const reg = await navigator.serviceWorker.getRegistration();
                if (reg && typeof reg.showNotification === 'function') {
                    await reg.showNotification(title, {
                        body,
                        icon: 'images/icon-192.png',
                        badge: 'images/icon-192.png',
                        tag,
                        vibrate: [240, 100, 240],
                        data: { target: 'admin-orders', orderId: order.order_id }
                    });
                    return;
                }
            }
            const n = new Notification(title, { body, icon: 'images/icon-192.png', tag });
            n.onclick = () => { window.focus(); switchAdminTab('orders'); n.close(); };
        } catch (_) {}
    }

    // Lazy Tab Router
    const TAB_META = {
        orders: { title: 'Orders & Dispatch', sideId: 'sideTabOrders', mobId: 'mobTabOrders', panelId: 'tab-orders' },
        products: { title: 'Products & Stock', sideId: 'sideTabProducts', mobId: 'mobTabProducts', panelId: 'tab-products' },
        storefront: { title: 'Storefront & Offers', sideId: 'sideTabStorefront', mobId: 'mobTabStorefront', panelId: 'tab-storefront' },
        loyalty: { title: 'Loyalty Club', sideId: 'sideTabLoyalty', mobId: 'mobTabLoyalty', panelId: 'tab-loyalty' },
        settings: { title: 'Settings & Alerts', sideId: 'sideTabSettings', mobId: 'mobTabSettings', panelId: 'tab-settings' }
    };

    function switchAdminTab(tabName) {
        if (!TAB_META[tabName]) tabName = 'orders';
        if (tabName !== 'loyalty' && typeof window.stopLoyaltyQrScanner === 'function') {
            window.stopLoyaltyQrScanner();
        }
        window.MKAdmin.state.activeTab = tabName;

        document.querySelectorAll('.admin-tab-section').forEach(el => el.classList.remove('active-tab'));
        document.querySelectorAll('.sidebar-btn, .mobile-nav-item').forEach(el => el.classList.remove('active'));

        const meta = TAB_META[tabName];
        document.getElementById(meta.panelId)?.classList.add('active-tab');
        document.getElementById(meta.sideId)?.classList.add('active');
        document.getElementById(meta.mobId)?.classList.add('active');

        const titleEl = document.getElementById('adminTopbarTitle');
        if (titleEl) titleEl.textContent = meta.title;

        // Lazy load tab data only when first opened
        if (tabName === 'orders' && !window.MKAdmin.state.loadedTabs.orders) {
            window.MKAdmin.state.loadedTabs.orders = true;
            if (typeof window.loadOrders === 'function') window.loadOrders(false);
        } else if (tabName === 'products' && !window.MKAdmin.state.loadedTabs.products) {
            window.MKAdmin.state.loadedTabs.products = true;
            if (typeof window.loadProducts === 'function') window.loadProducts(false);
        } else if (tabName === 'storefront' && !window.MKAdmin.state.loadedTabs.storefront) {
            window.MKAdmin.state.loadedTabs.storefront = true;
            if (typeof window.loadAppConfig === 'function') window.loadAppConfig(false);
        } else if (tabName === 'loyalty' && !window.MKAdmin.state.loadedTabs.loyalty) {
            window.MKAdmin.state.loadedTabs.loyalty = true;
            if (typeof window.loadLoyaltyData === 'function') window.loadLoyaltyData(false);
        }
        window.scrollTo({ top: 0, behavior: 'instant' });
    }

    function refreshActiveTab() {
        const tab = window.MKAdmin.state.activeTab;
        if (tab === 'orders' && typeof window.loadOrders === 'function') window.loadOrders(true);
        else if (tab === 'products' && typeof window.loadProducts === 'function') window.loadProducts(true);
        else if (tab === 'storefront' && typeof window.loadAppConfig === 'function') window.loadAppConfig(true);
        else if (tab === 'loyalty' && typeof window.loadLoyaltyData === 'function') window.loadLoyaltyData(true);
        else showToast('Refreshed');
    }

    async function bootstrapAdminData() {
        window.MKAdmin.state.loadedTabs = { orders: false, products: false, storefront: false, loyalty: false };
        switchAdminTab(window.MKAdmin.state.activeTab || 'orders');
        if (typeof window.startAdminOrdersSync === 'function') window.startAdminOrdersSync();
        if (typeof window.loadProductCountsSummary === 'function') window.loadProductCountsSummary();
        if (typeof window.loadLoyaltySummaryBadge === 'function') window.loadLoyaltySummaryBadge();
        updateAdminAlertStatusUi();
    }

    async function unlockAdminPin(e) {
        if (e) e.preventDefault();
        const email = (document.getElementById('pinEmailInput')?.value || '').trim();
        const password = document.getElementById('pinInput')?.value || '';
        const err = document.getElementById('pinErrorMsg');
        const btn = document.getElementById('pinUnlockBtn');
        const { url, key } = getSbConfig();

        if (!email || !password) {
            if (err) err.textContent = 'Enter your admin email and password.';
            return;
        }
        if (btn) { btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Signing in...'; }
        if (err) err.textContent = '';

        try {
            const res = await fetch(`${url}/auth/v1/token?grant_type=password`, {
                method: 'POST',
                headers: { 'apikey': key, 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.access_token) {
                if (err) err.textContent = data.error_description || data.msg || 'Invalid email or password.';
                return;
            }
            const persist = Boolean(document.getElementById('rememberPhoneCheck')?.checked);
            saveSbSession({
                access_token: data.access_token,
                refresh_token: data.refresh_token,
                expires_at: Math.floor(Date.now() / 1000) + Number(data.expires_in || 3600),
                email: data.user?.email || email
            }, persist);
            if (document.getElementById('pinInput')) document.getElementById('pinInput').value = '';
            hideAuthOverlay(data.user?.email || email);
            bootstrapAdminData();
            showToast('Signed in to MKart Admin');
        } catch (ex) {
            if (err) err.textContent = `Network error: ${ex.message}`;
        } finally {
            if (btn) { btn.disabled = false; btn.innerHTML = '<i class="fa-solid fa-right-to-bracket"></i> Sign In'; }
        }
    }

    function lockAdminSession() {
        if (!confirm('Sign out of MKart Admin on this browser?')) return;
        saveSbSession(null, false);
        window.MKAdmin.state.orders = [];
        window.MKAdmin.state.products = [];
        showAuthOverlay('Signed out safely.');
    }

    async function changeAdminPin() {
        const p1 = (document.getElementById('currentPinSetting')?.value || '').trim();
        const p2 = (document.getElementById('newPinSetting')?.value || '').trim();
        if (p1.length < 6 || p1 !== p2) {
            showToast('Passwords must match and be at least 6 characters.');
            return;
        }
        if (!(await ensureValidAuth())) return;
        const { url } = getSbConfig();
        try {
            const res = await fetch(`${url}/auth/v1/user`, {
                method: 'PUT',
                headers: getHeaders(),
                body: JSON.stringify({ password: p1 })
            });
            if (res.ok) {
                document.getElementById('currentPinSetting').value = '';
                document.getElementById('newPinSetting').value = '';
                showToast('Admin password updated!');
            } else {
                const err = await res.json().catch(() => ({}));
                showToast(`Password update failed: ${err.message || res.status}`);
            }
        } catch (ex) {
            showToast(`Network error: ${ex.message}`);
        }
    }

    async function checkPinAuth() {
        const session = getSbSession();
        if (session && session.access_token) {
            const ok = await ensureValidAuth();
            if (ok) {
                hideAuthOverlay(getSbSession()?.email || '');
                bootstrapAdminData();
                return;
            }
        }
        showAuthOverlay('');
    }

    function refreshNativeAndroidSettingsUi() {
        const card = document.getElementById('nativeAndroidSettingsCard');
        if (!card) return;
        if (!isInsideNativeAdminApp() || !window.MKartAdminNative || typeof window.MKartAdminNative.getStatusJson !== 'function') {
            card.style.display = 'none';
            return;
        }
        card.style.display = 'block';
        try {
            const st = JSON.parse(window.MKartAdminNative.getStatusJson());
            window._nativeAdminStatusCache = st;
            const syncLine = document.getElementById('nativeSyncStatusLine');
            if (syncLine) {
                syncLine.textContent = `${st.monitorEnabled && st.monitorRunning ? '24/7 Background Listener ACTIVE' : 'Monitor Paused'} • ${st.lastSyncMsg || 'Ready'}`;
                syncLine.style.color = (st.monitorEnabled && st.monitorRunning) ? '#15803d' : '#b45309';
            }
        } catch (_) {}
    }

    function installAdminApp() {
        const p = window.MKAdmin.state.deferredInstallPrompt;
        if (p) {
            p.prompt();
            p.userChoice.then(() => { window.MKAdmin.state.deferredInstallPrompt = null; });
        } else {
            document.getElementById('installGuideModal')?.showModal?.();
        }
    }

    // Export globals used by HTML handlers and sibling modules
    Object.assign(window.MKAdmin, {
        escapeHtml,
        showToast,
        getSbConfig,
        getSbSession,
        getHeaders,
        ensureValidAuth,
        verifyAdminWhitelistStatus,
        isInsideNativeAdminApp,
        unlockAdminAudio,
        playOrderChime,
        fireAdminDesktopOrderNotification
    });

    window.escapeHtml = escapeHtml;
    window.showToast = showToast;
    window.switchAdminTab = switchAdminTab;
    window.switchMobileTab = switchAdminTab;
    window.refreshActiveTab = refreshActiveTab;
    window.unlockAdminPin = unlockAdminPin;
    window.lockAdminSession = lockAdminSession;
    window.changeAdminPin = changeAdminPin;
    window.copyAppControlSql = copyAppControlSql;
    window.toggleOrEnableAdminAlerts = toggleOrEnableAdminAlerts;
    window.installAdminApp = installAdminApp;
    window.refreshNativeAndroidSettingsUi = refreshNativeAndroidSettingsUi;

    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        window.MKAdmin.state.deferredInstallPrompt = e;
        const btn = document.getElementById('mobileInstallAppBtn');
        if (btn) btn.style.display = 'inline-flex';
    });

    if ('serviceWorker' in navigator) {
        window.addEventListener('load', () => {
            navigator.serviceWorker.register('sw.js').catch(() => {});
        });
        navigator.serviceWorker.addEventListener('message', (event) => {
            if (event.data && event.data.type === 'mkart:admin-open-orders') {
                switchAdminTab('orders');
                if (typeof window.loadOrders === 'function') window.loadOrders(false);
            }
        });
    }

    document.addEventListener('DOMContentLoaded', () => {
        updateAdminAlertStatusUi();
        if (isInsideNativeAdminApp()) {
            ['mobileInstallAppBtn', 'adminApkDownloadLink', 'adminAlertStatusBtn'].forEach(id => {
                const el = document.getElementById(id);
                if (el) el.style.display = 'none';
            });
            try {
                const raw = localStorage.getItem('mkart_sb_session') || sessionStorage.getItem('mkart_sb_session') || '';
                if (raw && window.MKartAdminNative?.syncSession) window.MKartAdminNative.syncSession(raw);
            } catch (_) {}
            refreshNativeAndroidSettingsUi();
        }
        checkPinAuth();
    });
})();
