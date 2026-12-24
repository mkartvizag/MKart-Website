/**
 * MKart Progressive Web App Service Worker
 */
const CACHE_NAME = 'mkart-store-v42';
const SHELL_ASSETS = [
    './',
    './index.html',
    './css/style.css',
    './css/order-system.css?v=20261217c',
    './css/mobile-app.css?v=20261225q',
    './js/main.js',
    './js/qrcode.min.js',
    './js/gsap.min.js',
    './js/order-system.js?v=20261225q',
    './js/products.js',
    './js/mobile-loyalty.js?v=20261225q',
    './js/mobile-app.js?v=20261225q'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => cache.addAll(SHELL_ASSETS).catch(() => {}))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(
                keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
            ))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    // CRITICAL: NEVER intercept non-GET requests (POST, PUT, DELETE, PATCH)
    if (event.request.method !== 'GET') {
        return;
    }

    let reqUrl;
    try {
        reqUrl = new URL(event.request.url);
    } catch (_) {
        return;
    }

    // NEVER intercept external third-party requests (Supabase, Google Fonts, CDNs, etc.)
    if (reqUrl.origin !== self.location.origin) {
        return;
    }

    // Never cache admin page HTML so latest auth/security controls always load
    const skipCache = reqUrl.pathname.endsWith('/admin-local.html') || reqUrl.pathname.endsWith('admin-local.html');

    event.respondWith(
        fetch(event.request)
            .then((networkRes) => {
                if (!skipCache && networkRes && networkRes.ok && networkRes.type === 'basic') {
                    const copy = networkRes.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy)).catch(() => {});
                }
                return networkRes;
            })
            .catch(async () => {
                const cached = await caches.match(event.request);
                if (cached) return cached;
                if (event.request.mode === 'navigate') {
                    const shell = await caches.match('./index.html');
                    if (shell) return shell;
                }
                return new Response('Offline', { status: 503, statusText: 'Offline' });
            })
    );
});

self.addEventListener('notificationclick', (event) => {
    const data = (event.notification && event.notification.data) || {};
    const target = data.target || 'orders';
    event.notification.close();

    if (target === 'admin-orders') {
        event.waitUntil(
            self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsList) => {
                for (const client of clientsList) {
                    if (client.url && client.url.includes('admin-local.html') && 'focus' in client) {
                        client.postMessage({ type: 'mkart:admin-open-orders', orderId: data.orderId || '' });
                        return client.focus();
                    }
                }
                if (self.clients.openWindow) {
                    return self.clients.openWindow('./admin-local.html');
                }
                return null;
            })
        );
        return;
    }

    const targetUrl = `./?notifyTarget=${encodeURIComponent(target)}`;

    event.waitUntil(
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsList) => {
            for (const client of clientsList) {
                if ('focus' in client) {
                    client.postMessage({ type: 'mkart:notify-target', target });
                    return client.focus();
                }
            }
            if (self.clients.openWindow) {
                return self.clients.openWindow(targetUrl);
            }
            return null;
        })
    );
});
