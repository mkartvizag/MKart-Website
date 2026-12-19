import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');

function makeElement() {
    return {
        innerHTML: '',
        style: {},
        dataset: {},
        value: '',
        textContent: '',
        classList: { add() {}, remove() {}, contains() { return false; }, toggle() {} },
        addEventListener() {},
        removeEventListener() {},
        setAttribute() {},
        removeAttribute() {},
        appendChild() {},
        querySelector() { return null; },
        querySelectorAll() { return []; },
        closest() { return null; },
        focus() {},
        click() {},
        showModal() {},
        close() {}
    };
}

function loadOrderSystem() {
    const storage = new Map();
    const listeners = {};
    const document = {
        visibilityState: 'visible',
        body: makeElement(),
        documentElement: makeElement(),
        addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
        dispatchEvent() { return true; },
        getElementById() { return null; },
        querySelector() { return null; },
        querySelectorAll() { return []; },
        createElement() { return makeElement(); }
    };
    const window = {
        location: { search: '', pathname: '/', hash: '', href: 'http://localhost/' },
        history: { replaceState() {} },
        addEventListener() {},
        removeEventListener() {},
        dispatchEvent() { return true; },
        setTimeout: () => 0,
        clearTimeout() {},
        setInterval: () => 0,
        clearInterval() {}
    };
    const context = {
        window,
        document,
        console,
        localStorage: {
            getItem: (k) => (storage.has(k) ? storage.get(k) : null),
            setItem: (k, v) => storage.set(k, String(v)),
            removeItem: (k) => storage.delete(k)
        },
        navigator: {},
        CustomEvent: class { constructor(type, opts = {}) { this.type = type; this.detail = opts.detail; } },
        Event: class { constructor(type) { this.type = type; } },
        fetch: () => Promise.resolve({ ok: false }),
        setTimeout: () => 0,
        clearTimeout() {},
        setInterval: () => 0,
        clearInterval() {},
        URLSearchParams
    };
    vm.createContext(context);
    vm.runInContext(read('js/order-system.js'), context);
    const ready = listeners.DOMContentLoaded?.[0];
    assert.ok(ready, 'order-system.js registers a DOMContentLoaded handler');
    ready();
    assert.ok(context.window.MKartOrder, 'MKartOrder instance is created');
    return context.window.MKartOrder;
}

const item = (quantity = 1) => ({ productId: 'mk-cs-01', sellingPrice: 299, mrp: 799, quantity });

test('local Vizag PIN 530026 pays ₹99 delivery, never free', () => {
    const ord = loadOrderSystem();
    const info = ord.getDeliveryFeeInfo('530026', 'HOME_DELIVERY');
    assert.equal(info.fee, 99);
    assert.equal(info.isFree, false);
});

test('AP outside Vizag is ₹99 and outside AP is ₹199', () => {
    const ord = loadOrderSystem();
    assert.equal(ord.getDeliveryFeeInfo('520010', 'HOME_DELIVERY').fee, 99);
    assert.equal(ord.getDeliveryFeeInfo('500001', 'HOME_DELIVERY').fee, 199);
});

test('store pickup has no delivery fee', () => {
    const ord = loadOrderSystem();
    assert.equal(ord.getDeliveryFeeInfo('530026', 'STORE_PICKUP').fee, 0);
});

test('saved delivery fee below ₹99 is clamped to ₹99', () => {
    const ord = loadOrderSystem();
    const original = { ...ord.storeConfig };
    ord.storeConfig = { ...original, delivery_fee: 49 };
    assert.equal(ord.getDeliveryConfig().fee, 99);
    ord.storeConfig = { ...original, delivery_fee: 149 };
    assert.equal(ord.getDeliveryConfig().fee, 149);
});

test('MKART50 boundary: ₹299 rejected, 3 × ₹299 applies ₹50 off and total includes ₹99 delivery', () => {
    const ord = loadOrderSystem();
    let summary = ord.calculateSummary([item(1)], 'MKART50', { deliveryType: 'HOME_DELIVERY', pincode: '530026' });
    assert.equal(summary.couponValid, false);
    assert.equal(summary.couponMessage, 'Add ₹300 more to unlock MKART50.');
    assert.equal(summary.deliveryFee, 99);
    assert.equal(summary.finalPayable, 398);

    summary = ord.calculateSummary([item(3)], 'MKART50', { deliveryType: 'HOME_DELIVERY', pincode: '530026' });
    assert.equal(summary.couponValid, true);
    assert.equal(summary.couponDiscount, 50);
    assert.equal(summary.deliveryFee, 99);
    assert.equal(summary.finalPayable, 946);
});

test('store pickup summary excludes delivery from total payable', () => {
    const ord = loadOrderSystem();
    const summary = ord.calculateSummary([item(1)], '', { deliveryType: 'STORE_PICKUP', pincode: '530026' });
    assert.equal(summary.deliveryFee, 0);
    assert.equal(summary.finalPayable, 299);
});

test('customer checkout files contain no free-delivery wording', () => {
    for (const file of ['index.html', 'product.html', 'js/order-system.js', 'js/mobile-app.js']) {
        assert.doesNotMatch(read(file), /free\s+delivery/i, `${file} mentions free delivery`);
    }
});

test('bag recommendations expose add-to-cart controls on mobile and desktop', () => {
    assert.match(read('js/mobile-app.js'), /data-mka-rec-add=/);
    assert.match(read('js/order-system.js'), /data-cart-rec-add=/);
});
