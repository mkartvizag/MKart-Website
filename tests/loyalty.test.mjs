import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

function makeElement(id = '') {
    return {
        id,
        innerHTML: '',
        style: {},
        dataset: {},
        value: '',
        textContent: '',
        children: [],
        attributes: {},
        classList: {
            _set: new Set(),
            add(...c) { c.forEach(x => this._set.add(x)); },
            remove(...c) { c.forEach(x => this._set.delete(x)); },
            contains(c) { return this._set.has(c); },
            toggle(c, force) {
                if (force === undefined) {
                    if (this._set.has(c)) this._set.delete(c);
                    else this._set.add(c);
                } else if (force) this._set.add(c);
                else this._set.delete(c);
            }
        },
        addEventListener() {},
        removeEventListener() {},
        setAttribute(k, v) { this.attributes[k] = String(v); },
        getAttribute(k) { return this.attributes[k]; },
        removeAttribute(k) { delete this.attributes[k]; },
        appendChild(child) { this.children.push(child); return child; },
        insertAdjacentHTML() {},
        querySelector() { return null; },
        querySelectorAll() { return []; },
        closest() { return null; },
        focus() {},
        click() {},
        showModal() {},
        close() {}
    };
}

function loadMobileLoyalty({ isMobile = true, search = '', hash = '', local = {}, session = {} } = {}) {
    const localMap = new Map(Object.entries(local));
    const sessionMap = new Map(Object.entries(session));
    const elements = new Map();
    const document = {
        body: makeElement('body'),
        documentElement: makeElement('html'),
        addEventListener() {},
        dispatchEvent() { return true; },
        getElementById(id) { return elements.get(id) || null; },
        querySelector() { return null; },
        querySelectorAll() { return []; },
        createElement(tag) {
            const el = makeElement(tag);
            const origSetAttr = el.setAttribute.bind(el);
            el.setAttribute = (k, v) => {
                origSetAttr(k, v);
                if (k === 'id') elements.set(String(v), el);
            };
            Object.defineProperty(el, 'id', {
                get() { return el._id || ''; },
                set(v) { el._id = String(v); if (v) elements.set(String(v), el); }
            });
            return el;
        }
    };
    const window = {
        location: { search, pathname: '/', hash, href: `http://localhost/${search}${hash}` },
        history: { replaceState(_s, _t, u) { window.location.href = u; const idx = u.indexOf('#'); window.location.hash = idx >= 0 ? u.slice(idx) : ''; } },
        matchMedia: (q) => ({ matches: isMobile && q.includes('max-width: 768px'), addEventListener() {}, addListener() {} }),
        addEventListener() {},
        removeEventListener() {},
        dispatchEvent() { return true; },
        setTimeout: () => 0,
        clearTimeout() {},
        URLSearchParams
    };
    const context = {
        window,
        document,
        console,
        localStorage: {
            getItem: (k) => (localMap.has(k) ? localMap.get(k) : null),
            setItem: (k, v) => localMap.set(k, String(v)),
            removeItem: (k) => localMap.delete(k)
        },
        sessionStorage: {
            getItem: (k) => (sessionMap.has(k) ? sessionMap.get(k) : null),
            setItem: (k, v) => sessionMap.set(k, String(v)),
            removeItem: (k) => sessionMap.delete(k)
        },
        fetch: () => Promise.resolve({ ok: true, json: async () => ({ exists: false, phone: '9876543210', total_stamps: 0, current_level: 1, level_progress: 0, stamps_to_next: 3, unclaimed_rewards: [], claimed_rewards: [], expired_rewards: [], recent_visits: [], settings: { current_gift_title: 'Tempered Glass' } }) }),
        URLSearchParams
    };
    vm.createContext(context);
    vm.runInContext(read('js/mobile-loyalty.js'), context);
    return { loyalty: context.window.mkartMobileLoyalty, localMap, sessionMap, elements, window };
}

test('desktop index.html has zero desktop loyalty UI elements and strictly mobile CSS scoping', () => {
    const html = read('index.html');
    const css = read('css/mobile-app.css');
    assert.doesNotMatch(html, /mka-loyalty-card|mkMobLoyaltyView|mkMobCheckinView|mkMobCredModal/);
    assert.match(css, /#mkMobLoyaltyView,\s*\r?\n#mkMobCheckinView,\s*\r?\n#mkMobCredModal[\s\S]*?display:\s*none;/);
});

test('desktop viewport (>= 769px) does not auto-open full loyalty or checkin overlay', () => {
    const { loyalty } = loadMobileLoyalty({ isMobile: false, hash: '#loyalty' });
    assert.equal(loyalty.fullOpen, false);
    assert.equal(loyalty.checkinOpen, false);
    loyalty.openFullView();
    assert.equal(loyalty.fullOpen, false);
});

test('persistent login and reload state restore #loyalty on mobile reload', () => {
    const cachedAccount = {
        exists: true,
        phone: '9876543210',
        name: 'Arjun',
        total_stamps: 4,
        current_level: 2,
        level_progress: 1,
        stamps_to_next: 2,
        has_mpin: true,
        needs_mpin_setup: false,
        today_visit: { status: 'approved', bill_amount: 100 },
        unclaimed_rewards: [{ id: 'r1', level_number: 1, is_scratched: true, gift_title: 'Phone Pouch', earned_at: '2026-12-01T00:00:00Z', expires_at: '2027-03-01T00:00:00Z', days_left: 65 }],
        claimed_rewards: [],
        expired_rewards: [],
        recent_visits: [],
        settings: { current_gift_title: 'Surprise Free Gift', instagram_url: 'https://instagram.com/mkartvizag', whatsapp_group_url: 'https://chat.whatsapp.com/abc' }
    };

    const { loyalty, elements } = loadMobileLoyalty({
        isMobile: true,
        hash: '#loyalty',
        local: {
            mkart_loyalty_phone_v1: '9876543210',
            mkart_loyalty_profile_cache_v1: JSON.stringify(cachedAccount)
        }
    });

    assert.equal(loyalty.phone, '9876543210');
    assert.equal(loyalty.fullOpen, true);

    const topHtml = loyalty.renderAccountTopCard('');
    assert.match(topHtml, /MKART LOYALTY CLUB/);
    assert.match(topHtml, /Hi Arjun/);
    assert.match(topHtml, /MKC43210/);
    assert.match(topHtml, /LEVEL 2/);
    assert.match(topHtml, /Your Loyalty Progress/);
    assert.match(topHtml, /Claim Gift!/);
    assert.doesNotMatch(topHtml, /fa-check/);
    assert.doesNotMatch(topHtml, /mkaLoySwitchBtn/);
    assert.match(topHtml, /1 Surprise Gift Ready!/);
    assert.match(topHtml, /Open card/);

    loyalty.renderFullView();
    const view = elements.get('mkMobLoyaltyView');
    assert.ok(view, 'Full loyalty overlay created on mobile');
    assert.match(view.innerHTML, /LEVEL 2/);
    assert.match(view.innerHTML, /MKC43210/);
    assert.match(view.innerHTML, /Your Loyalty Progress/);
    assert.match(view.innerHTML, /mka-loy-stamp-logo/);
    assert.doesNotMatch(view.innerHTML, /fa-check/);
    assert.doesNotMatch(view.innerHTML, /Today's stamp approved/);
    assert.doesNotMatch(view.innerHTML, /Come back tomorrow/);
    assert.match(view.innerHTML, /Follow Instagram/);
    assert.match(view.innerHTML, /WhatsApp Group/);
    assert.match(view.innerHTML, /VIP deals/);
    assert.doesNotMatch(view.innerHTML, /[👋🪙✨🎉🎊⭐]/u);
    assert.match(view.innerHTML, /Your Reward/);
    assert.match(view.innerHTML, /mkaLoyToggleVisitsBtn/);
    assert.doesNotMatch(view.innerHTML, /mka-loy-visits-box/);
    assert.match(view.innerHTML, /Enter MPIN to View Your Gift Code/);
});

test('unscratched 3-stamp unlock hides gift name and opens CRED mystery vault + MPIN setup -> game -> scratch', () => {
    const firstRewardAccount = {
        exists: true,
        phone: '9876543210',
        name: 'Sneha',
        total_stamps: 3,
        current_level: 2,
        level_progress: 0,
        stamps_to_next: 3,
        has_mpin: false,
        needs_mpin_setup: true,
        unclaimed_rewards: [{ id: 'r1', level_number: 1, is_scratched: false, gift_title: 'Mystery Free Gift', earned_at: '2026-12-25T00:00:00Z', expires_at: '2027-03-25T00:00:00Z', days_left: 90 }],
        claimed_rewards: [],
        expired_rewards: [],
        recent_visits: [],
        settings: { current_gift_title: 'Surprise Free Gift' }
    };

    const { loyalty, elements } = loadMobileLoyalty({
        isMobile: true,
        hash: '#loyalty',
        local: {
            mkart_loyalty_phone_v1: '9876543210',
            mkart_loyalty_profile_cache_v1: JSON.stringify(firstRewardAccount)
        }
    });

    loyalty.renderFullView();
    const html = elements.get('mkMobLoyaltyView').innerHTML;
    assert.doesNotMatch(html, /Tempered Glass/);
    assert.match(html, /Claim Mystery Gift/);

    loyalty.openCredClaimModal('r1', 1);
    const credHtml = elements.get('mkMobCredModal').innerHTML;
    assert.match(credHtml, /Set Your 4-Digit MPIN/);
    assert.match(credHtml, /mkaCredPin1/);

    loyalty.credModal.stage = 'game';
    loyalty.renderCredModal();
    assert.match(elements.get('mkMobCredModal').innerHTML, /Tap to Drop Scratch Card/);

    loyalty.credModal.stage = 'scratch';
    loyalty.renderCredModal();
    assert.match(elements.get('mkMobCredModal').innerHTML, /mkaScratchCanvas/);
});

test('mobile-app.js and mobile-loyalty.js preserve scrollTop on in-page re-renders', () => {
    const mobJs = read('js/mobile-app.js');
    const loyJs = read('js/mobile-loyalty.js');
    assert.match(mobJs, /loadPersistedNavState/);
    assert.match(mobJs, /mkart_mob_nav_state_v1/);
    assert.match(mobJs, /renderAccountTopCard/);
    assert.match(mobJs, /const prevScroll = vp\.scrollTop \|\| 0;[\s\S]*?vp\.scrollTop = prevScroll;/);
    assert.match(loyJs, /const prevScrollTop = wasOpen \? \(view\.querySelector\('\.mka-loy-scroll'\)\?\.scrollTop \|\| 0\) : 0;/);
    assert.match(loyJs, /nextScrollEl\.scrollTop = prevScrollTop;/);
});

test('mobile Account Orders removes duplicate phone box and loads summary rows + on-click detail', () => {
    const mobJs = read('js/mobile-app.js');
    const ordJs = read('js/order-system.js');
    assert.doesNotMatch(mobJs, /Track Cloud Orders by Phone/);
    assert.doesNotMatch(mobJs, /mkaPincodeBar/);
    assert.match(mobJs, /data-mka-order-open=/);
    assert.match(mobJs, /openOrderDetailSheet/);
    assert.match(ordJs, /fetchCloudOrderSummariesByPhone/);
    assert.match(ordJs, /fetchCloudOrderDetail/);
});

test('admin loyalty wiring and SQL schema invariants exist', () => {
    const adminHtml = read('admin-local.html');
    const adminCore = read('js/admin-core.js');
    const adminLoy = read('js/admin-loyalty.js');
    const sql = read('supabase-loyalty-schema.sql');

    assert.match(adminHtml, /sideTabLoyalty/);
    assert.match(adminHtml, /mobTabLoyalty/);
    assert.match(adminHtml, /id="tab-loyalty"/);
    assert.match(adminHtml, /js\/admin-loyalty\.js/);
    assert.match(adminCore, /loyalty:\s*\{/);
    assert.match(adminLoy, /startLoyaltyQrScanner/);
    assert.match(adminLoy, /admin_loyalty_check_coupon/);
    assert.match(adminLoy, /admin_loyalty_redeem_coupon/);
    assert.match(adminLoy, /admin_loyalty_reset_mpin/);
    assert.match(sql, /loyalty_visits_one_per_day_idx/);
    assert.match(sql, /interval '3 months'/);
    assert.match(sql, /admin_loyalty_approve_visit/);
    assert.match(sql, /loyalty_mark_scratched/);
    assert.match(sql, /scratched_at/);
});

test('bundled qrcode.min.js exposes window.qrcode(0, "M") used by admin-loyalty and mobile-loyalty', () => {
    const qrSrc = read('js/qrcode.min.js');
    const adminLoy = read('js/admin-loyalty.js');
    const mobLoy = read('js/mobile-loyalty.js');

    const ctx = { window: {} };
    vm.createContext(ctx);
    vm.runInContext(`${qrSrc}; window.qrcode = qrcode;`, ctx);
    const qr = ctx.window.qrcode(0, 'M');
    qr.addData('https://www.mkartvizag.in/?loyalty=checkin');
    qr.make();
    assert.ok(qr.getModuleCount() >= 21);
    assert.match(qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true }), /<svg/);

    assert.match(adminLoy, /window\.qrcode\(0,\s*'M'\)/);
    assert.match(mobLoy, /window\.qrcode\(0,\s*'M'\)/);
    assert.doesNotMatch(adminLoy, /window\.QRCode/);
    assert.doesNotMatch(mobLoy, /window\.QRCode/);
});

test('bundled gsap.min.js and mobile-only GSAP motion helpers respect reduced-motion and <=768px', () => {
    const indexHtml = read('index.html');
    const swSrc = read('sw.js');
    const mobLoy = read('js/mobile-loyalty.js');
    const css = read('css/mobile-app.css');
    const gsapSrc = read('js/gsap.min.js');

    assert.match(indexHtml, /<script src="js\/gsap\.min\.js"><\/script>/);
    assert.match(swSrc, /\.\/js\/gsap\.min\.js/);
    assert.ok(gsapSrc.length > 50000);
    assert.match(mobLoy, /canAnimateGsap/);
    assert.match(mobLoy, /mm\.add\('\(max-width: 768px\) and \(prefers-reduced-motion: no-preference\)'/);
    assert.match(mobLoy, /animateAccountPassCard/);
    assert.match(mobLoy, /animateFullLoyaltyView/);
    assert.match(mobLoy, /animateCredModal/);
    assert.match(mobLoy, /trackStampProgressChange/);
    assert.match(css, /#mkMobCredModal:not\(\.has-gsap\)/);
});

test('mobile shell and overlays push history entries and unwind step-by-step on popstate', () => {
    const mobJs = read('js/mobile-app.js');
    const loyJs = read('js/mobile-loyalty.js');
    const ordJs = read('js/order-system.js');

    assert.match(mobJs, /pushMobileHistory/);
    assert.match(mobJs, /initMobileHistoryBase/);
    assert.match(mobJs, /closeBottomSheet\(popHistory = true\)/);
    assert.match(loyJs, /openFullView\(pushHistory = true\)/);
    assert.match(loyJs, /closeFullView\(silent = false, popHistory = true\)/);
    assert.match(loyJs, /closeCredModal\(popHistory = true\)/);
    assert.match(ordJs, /_mkaFromPop/);
});

test('counter QR check-in renders unified Obsidian + Crimson design across step 1, new member, existing member, and submitted pages', () => {
    const { loyalty, elements } = loadMobileLoyalty({
        isMobile: true,
        search: '?loyalty=checkin'
    });

    assert.equal(loyalty.checkinOpen, true);
    assert.equal(loyalty.checkinStep, 1);
    loyalty.renderCheckinView();
    const chk = elements.get('mkMobCheckinView');
    assert.match(chk.innerHTML, /MKART LOYALTY CLUB/);
    assert.match(chk.innerHTML, /Enter WhatsApp Number/);
    assert.match(chk.innerHTML, /mkaChkPhoneInp/);

    loyalty.checkinStep = 2;
    loyalty.checkinPhone = '9876543210';
    loyalty.checkinLookup = { exists: false, current_level: 1, total_stamps: 0, level_progress: 0, stamps_to_next: 3 };
    loyalty.renderCheckinView();
    assert.match(chk.innerHTML, /Join MKart Loyalty/);
    assert.match(chk.innerHTML, /mkaChkNameInp/);
    assert.match(chk.innerHTML, /mkaChkBillInp/);

    loyalty.checkinLookup = { exists: true, name: 'Arjun', current_level: 1, total_stamps: 1, level_progress: 1, stamps_to_next: 2 };
    loyalty.renderCheckinView();
    assert.match(chk.innerHTML, /Welcome back, Arjun/);
    assert.match(chk.innerHTML, /mka-loy-stamp-logo/);
    assert.doesNotMatch(chk.innerHTML, /🎉/);

    loyalty.checkinStep = 3;
    loyalty.checkinBill = 450;
    loyalty.checkinResult = { message: 'Ask store counter staff to confirm.' };
    loyalty.renderCheckinView();
    assert.match(chk.innerHTML, /Sent to Store Admin!/);
    assert.match(chk.innerHTML, /₹450/);
});
