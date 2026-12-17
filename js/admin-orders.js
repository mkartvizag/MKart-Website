/**
 * MKart Web Admin Orders — Paginated Orders, Realtime WebSocket Sync,
 * 1-Click Fulfillment & Notification-Only Incoming Order Alerts
 */
(function () {
    const { state, escapeHtml, showToast, getSbConfig, getSbSession, getHeaders, ensureValidAuth, verifyAdminWhitelistStatus, isInsideNativeAdminApp, playOrderChime, fireAdminDesktopOrderNotification } = window.MKAdmin;

    let ordersFallbackTimer = null;
    let realtimeSocket = null;
    let realtimeHeartbeatTimer = null;
    let realtimeReconnectTimer = null;
    let lastOrdersSyncMs = 0;
    let adminOrdersBaselineLoaded = false;
    let prevPayStatusMap = new Map();
    let incomingOrderQueue = [];
    let ordersSearchDebounce = null;
    let ordersWhitelistMissing = false;
    let ordersErrorMsg = '';

    const KNOWN_ORDER_IDS_KEY = 'mkart_admin_known_order_ids_v1';

    function loadKnownOrderIdsSet() {
        try {
            const raw = localStorage.getItem(KNOWN_ORDER_IDS_KEY);
            if (!raw) return null;
            const arr = JSON.parse(raw);
            return Array.isArray(arr) ? new Set(arr.filter(Boolean)) : null;
        } catch (_) { return null; }
    }

    function saveKnownOrderIdsSet(list) {
        try {
            const ids = (list || []).map(o => o && o.order_id).filter(Boolean).slice(0, 200);
            localStorage.setItem(KNOWN_ORDER_IDS_KEY, JSON.stringify(ids));
        } catch (_) {}
    }

    function isCancelledStatus(status) {
        const s = String(status || '').toLowerCase();
        return s.includes('cancel') || s.includes('declined');
    }

    function isPaymentFailedStatus(payStatus) {
        const p = String(payStatus || '').toLowerCase();
        return p.includes('declined') || p.includes('not received') || p.includes('failed');
    }

    function isOrderReadyForNotify(o) {
        if (!o || !o.order_id) return false;
        const p = String(o.payment_status || '').toLowerCase();
        const m = String(o.payment_method || '').toUpperCase();
        if (p.includes('declined') || p.includes('failed') || p.includes('not received')) return false;
        if (m === 'PAYU' && p.includes('pending')) return false;
        return true;
    }

    function setRealtimeStatusUi(connected, text) {
        const el = document.getElementById('realtimePill');
        if (!el) return;
        el.classList.toggle('is-offline', !connected);
        el.innerHTML = connected
            ? `<i class="fa-solid fa-circle" style="font-size:0.5rem;"></i> ${escapeHtml(text || 'Live Realtime')}`
            : `<i class="fa-solid fa-clock" style="font-size:0.7rem;"></i> ${escapeHtml(text || 'Auto-Sync')}`;
    }

    function connectOrdersRealtime() {
        stopOrdersRealtime();
        const { url, key } = getSbConfig();
        const session = getSbSession();
        if (!url || !key || !session?.access_token) return;

        try {
            const wsBase = url.replace(/^https:\/\//i, 'wss://').replace(/^http:\/\//i, 'ws://');
            const wsUrl = `${wsBase}/realtime/v1/websocket?apikey=${encodeURIComponent(key)}&vsn=1.0.0`;
            realtimeSocket = new WebSocket(wsUrl);

            let refCounter = 1;
            const sendMsg = (topic, event, payload) => {
                if (!realtimeSocket || realtimeSocket.readyState !== WebSocket.OPEN) return;
                realtimeSocket.send(JSON.stringify({ topic, event, payload, ref: String(refCounter++) }));
            };

            realtimeSocket.onopen = () => {
                sendMsg('realtime:public:orders', 'phx_join', {
                    config: {
                        broadcast: { self: false },
                        presence: { key: '' },
                        postgres_changes: [{ event: '*', schema: 'public', table: 'orders' }]
                    },
                    access_token: session.access_token
                });
                realtimeHeartbeatTimer = setInterval(() => {
                    sendMsg('phoenix', 'heartbeat', {});
                }, 25000);
            };

            realtimeSocket.onmessage = (evt) => {
                try {
                    const msg = JSON.parse(evt.data);
                    if (msg.event === 'phx_reply' && msg.payload?.status === 'ok') {
                        setRealtimeStatusUi(true, 'Live Realtime');
                    } else if (msg.event === 'postgres_changes' && msg.payload?.data) {
                        const change = msg.payload.data;
                        const rec = change.record;
                        if (change.type === 'INSERT' && rec && rec.order_id) {
                            handleRealtimeOrderUpsert(rec, true);
                        } else if (change.type === 'UPDATE' && rec && rec.order_id) {
                            handleRealtimeOrderUpsert(rec, false);
                        } else if (change.type === 'DELETE' && change.old_record?.order_id) {
                            state.orders = state.orders.filter(o => o.order_id !== change.old_record.order_id);
                            renderOrdersKpis();
                            renderOrders();
                        }
                    }
                } catch (_) {}
            };

            realtimeSocket.onerror = () => setRealtimeStatusUi(false, 'Polling Sync');
            realtimeSocket.onclose = () => {
                if (realtimeHeartbeatTimer) { clearInterval(realtimeHeartbeatTimer); realtimeHeartbeatTimer = null; }
                setRealtimeStatusUi(false, 'Polling Sync');
                if (getSbSession()) {
                    realtimeReconnectTimer = setTimeout(() => connectOrdersRealtime(), 12000);
                }
            };
        } catch (_) {
            setRealtimeStatusUi(false, 'Polling Sync');
        }
    }

    function stopOrdersRealtime() {
        if (realtimeReconnectTimer) { clearTimeout(realtimeReconnectTimer); realtimeReconnectTimer = null; }
        if (realtimeHeartbeatTimer) { clearInterval(realtimeHeartbeatTimer); realtimeHeartbeatTimer = null; }
        if (realtimeSocket) {
            try { realtimeSocket.close(); } catch (_) {}
            realtimeSocket = null;
        }
    }

    function handleRealtimeOrderUpsert(rec, isInsert) {
        const prevPay = prevPayStatusMap.get(rec.order_id);
        const curPay = String(rec.payment_status || '');
        const becamePaid = prevPay !== undefined && prevPay.toLowerCase().includes('pending') && curPay.toLowerCase().startsWith('paid');
        const idx = state.orders.findIndex(o => o.order_id === rec.order_id);
        if (idx >= 0) {
            state.orders[idx] = rec;
        } else {
            state.orders = [rec, ...state.orders];
        }
        prevPayStatusMap.set(rec.order_id, curPay);
        saveKnownOrderIdsSet(state.orders);
        if ((isInsert && isOrderReadyForNotify(rec)) || becamePaid) {
            triggerIncomingOrdersAlert([rec]);
        }
        renderOrdersKpis();
        renderOrders();
    }

    async function loadOrders(notify = false) {
        if (!getSbSession() || state.ordersLoading) return;
        const { url } = getSbConfig();
        if (!url) return;
        state.ordersLoading = true;
        try {
            if (!(await ensureValidAuth())) return;
            const q = state.ordersSearch.trim();
            const limit = state.ordersLimit || 30;
            let endpoint = `${url}/rest/v1/orders?select=*&order=created_at.desc&limit=${limit + 1}`;
            if (q) {
                const safeQ = q.replace(/[(),*]/g, '');
                endpoint = `${url}/rest/v1/orders?select=*&or=(order_id.ilike.*${encodeURIComponent(safeQ)}*,phone.ilike.*${encodeURIComponent(safeQ)}*,customer_name.ilike.*${encodeURIComponent(safeQ)}*)&order=created_at.desc&limit=50`;
            }

            const res = await fetch(endpoint, { headers: getHeaders() });
            if (!res.ok) {
                ordersErrorMsg = `Could not load orders (HTTP ${res.status}). Check admin auth / RLS.`;
                renderOrders();
                if (notify) showToast(`Orders sync failed (HTTP ${res.status})`);
                return;
            }

            const raw = await res.json();
            const rows = Array.isArray(raw) ? raw : [];
            state.ordersHasMore = !q && rows.length > limit;
            const pageRows = (!q && rows.length > limit) ? rows.slice(0, limit) : rows;
            const prevKnownSet = loadKnownOrderIdsSet();

            state.orders = pageRows;
            ordersErrorMsg = '';
            ordersWhitelistMissing = false;
            lastOrdersSyncMs = Date.now();

            if (pageRows.length === 0 && !q) {
                if (!(await verifyAdminWhitelistStatus(url))) {
                    ordersWhitelistMissing = true;
                    const alertBox = document.getElementById('ordersSqlAlert');
                    if (alertBox) alertBox.style.display = 'flex';
                }
            } else if (!q) {
                if (!adminOrdersBaselineLoaded) {
                    adminOrdersBaselineLoaded = true;
                    if (prevKnownSet !== null) {
                        const bootNew = pageRows.filter(o => o?.order_id && !prevKnownSet.has(o.order_id) && ['order placed', 'placed'].includes(String(o.order_status || 'Order Placed').toLowerCase()) && isOrderReadyForNotify(o));
                        if (bootNew.length) triggerIncomingOrdersAlert(bootNew);
                    }
                } else if (prevKnownSet !== null) {
                    const fresh = pageRows.filter(o => {
                        if (!o || !o.order_id) return false;
                        const prevPay = prevPayStatusMap.get(o.order_id);
                        const curPay = String(o.payment_status || '');
                        const becamePaid = prevPay !== undefined && prevPay.toLowerCase().includes('pending') && curPay.toLowerCase().startsWith('paid');
                        return (!prevKnownSet.has(o.order_id) && isOrderReadyForNotify(o)) || becamePaid;
                    });
                    if (fresh.length) triggerIncomingOrdersAlert(fresh);
                }
                prevPayStatusMap = new Map(pageRows.map(o => [o.order_id, String(o.payment_status || '')]));
                saveKnownOrderIdsSet(pageRows);
            }

            const syncEl = document.getElementById('ordersLastSyncLabel');
            if (syncEl) syncEl.textContent = `Synced ${new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`;
            renderOrdersKpis();
            renderOrders();
            if (notify) showToast(`Synced ${pageRows.length} order(s)`);
        } catch (ex) {
            ordersErrorMsg = `Sync error: ${ex.message}`;
            renderOrders();
        } finally {
            state.ordersLoading = false;
        }
    }

    function loadMoreOrders() {
        state.ordersLimit = (state.ordersLimit || 30) + 30;
        loadOrders(false);
    }

    function startAdminOrdersSync() {
        stopAdminOrdersSync();
        connectOrdersRealtime();
        // Gentle 60s fallback only when tab is visible
        ordersFallbackTimer = setInterval(() => {
            if (getSbSession() && document.visibilityState === 'visible') loadOrders(false);
        }, 60000);
    }

    function stopAdminOrdersSync() {
        stopOrdersRealtime();
        if (ordersFallbackTimer) { clearInterval(ordersFallbackTimer); ordersFallbackTimer = null; }
    }

    function renderOrdersKpis() {
        const list = state.orders || [];
        const todayStr = new Date().toLocaleDateString('en-CA');
        let todayPaidCount = 0;
        let todayPaidRevenue = 0;
        let activeCount = 0;

        list.forEach(o => {
            if (!o) return;
            const isCancelled = isCancelledStatus(o.order_status);
            if (o.order_status !== 'Delivered' && !isCancelled) activeCount++;
            const createdLocal = o.created_at ? new Date(o.created_at).toLocaleDateString('en-CA') : '';
            const isPaid = String(o.payment_status || '').toLowerCase().startsWith('paid');
            if (createdLocal === todayStr && !isCancelled && isPaid) {
                todayPaidCount++;
                todayPaidRevenue += Number(o.total_amount || 0);
            }
        });

        const setText = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
        setText('kpiTodayOrders', todayPaidCount);
        setText('kpiTodayRevenue', `₹${Math.round(todayPaidRevenue).toLocaleString('en-IN')}`);
        setText('kpiActiveOrders', activeCount);
        setText('sideOrdersBadge', activeCount);
        const mobBadge = document.getElementById('mobOrdersBadge');
        if (mobBadge) {
            mobBadge.textContent = activeCount;
            mobBadge.style.display = activeCount > 0 ? 'inline-block' : 'none';
        }
    }

    function setOrderFilter(filterKey, btnEl) {
        state.ordersFilter = filterKey;
        document.querySelectorAll('#ordersFilterChips .filter-chip-btn').forEach(b => b.classList.remove('active'));
        if (btnEl) btnEl.classList.add('active');
        renderOrders();
    }

    function onOrdersSearchInput(val) {
        state.ordersSearch = val;
        clearTimeout(ordersSearchDebounce);
        ordersSearchDebounce = setTimeout(() => loadOrders(false), 320);
    }

    function getNextStepMeta(o) {
        const st = String(o.order_status || 'Order Placed').toLowerCase();
        const isPickup = o.delivery_type === 'STORE_PICKUP';
        if (isCancelledStatus(st) || st === 'delivered') return null;
        if (st === 'order placed' || st === 'placed') {
            return { nextStatus: 'Confirmed', label: 'Confirm Order', icon: 'fa-check' };
        }
        if (st === 'confirmed') {
            return isPickup
                ? { nextStatus: 'Ready for Pickup', label: 'Ready for Pickup', icon: 'fa-store' }
                : { nextStatus: 'Out for Delivery', label: 'Out for Delivery', icon: 'fa-truck-fast' };
        }
        return { nextStatus: 'Delivered', label: 'Mark Delivered', icon: 'fa-circle-check' };
    }

    function renderOrders() {
        const container = document.getElementById('ordersListContainer');
        if (!container) return;

        if (ordersWhitelistMissing) {
            const email = escapeHtml(getSbSession()?.email || 'admin');
            container.innerHTML = `<div class="settings-card" style="border-color:#fcd34d;background:#fffbeb;color:#92400e;"><strong>Admin Whitelist Needed:</strong> Add <code>${email}</code> to <code>public.admin_users</code> in Supabase. <button type="button" class="btn btn-outline btn-sm" onclick="copyAppControlSql()" style="margin-left:8px;">Copy SQL</button></div>`;
            return;
        }
        if (ordersErrorMsg) {
            container.innerHTML = `<div class="settings-card" style="border-color:#fecaca;background:#fef2f2;color:#b91c1c;">${escapeHtml(ordersErrorMsg)}</div>`;
            return;
        }

        const f = state.ordersFilter || 'active';
        const filtered = (state.orders || []).filter(o => {
            if (!o) return false;
            const st = String(o.order_status || 'Order Placed').toLowerCase();
            const isBad = isCancelledStatus(st) || isPaymentFailedStatus(o.payment_status);
            if (f === 'active') return !isBad && st !== 'delivered' && st !== 'out for delivery' && st !== 'ready for pickup';
            if (f === 'transit') return st === 'out for delivery' || st === 'ready for pickup';
            if (f === 'delivered') return st === 'delivered';
            if (f === 'failed') return isBad;
            return true;
        });

        const loadMoreBtn = document.getElementById('ordersLoadMoreBtn');
        if (loadMoreBtn) loadMoreBtn.style.display = state.ordersHasMore ? 'inline-flex' : 'none';

        if (!filtered.length) {
            container.innerHTML = `<div class="settings-card" style="text-align:center;color:#64748b;padding:28px;">No orders in this view.</div>`;
            return;
        }

        const statuses = ['Order Placed', 'Confirmed', 'Ready for Pickup', 'Out for Delivery', 'Delivered', 'Cancelled - Payment Not Received', 'Cancelled - Payment Declined'];
        const payStatuses = ['Pending', 'Payment Pending (PayU)', 'Paid (PayU)', 'Pay at Store (Reserved)', 'Paid / Verified', 'Payment Not Received', 'Payment Declined / Failed', 'Refunded / Cancelled'];

        container.innerHTML = filtered.map(o => {
            const items = Array.isArray(o.items_json) ? o.items_json : [];
            const createdStr = o.created_at ? new Date(o.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : 'Recent';
            const isCancelled = isCancelledStatus(o.order_status);
            const isPayBad = isPaymentFailedStatus(o.payment_status);
            const isPaid = String(o.payment_status || '').toLowerCase().startsWith('paid');
            const isDelivered = o.order_status === 'Delivered';
            const statusBg = isDelivered ? '#dcfce7' : (isCancelled ? '#fee2e2' : '#eff6ff');
            const statusColor = isDelivered ? '#15803d' : (isCancelled ? '#b91c1c' : '#1d4ed8');
            const cleanPhone = String(o.phone || '').replace(/\D/g, '').slice(-10);
            const nextStep = getNextStepMeta(o);
            const statusOptions = statuses.includes(o.order_status) ? statuses : [o.order_status, ...statuses];
            const payOptions = payStatuses.includes(o.payment_status) ? payStatuses : [o.payment_status, ...payStatuses];

            return `
            <div class="order-card ${(isCancelled || isPayBad) ? 'is-bad-accent' : (isPaid ? 'is-paid-accent' : '')}">
                <div class="order-card-head">
                    <div>
                        <strong style="font-size:1rem;">#${escapeHtml(o.order_id)}</strong>
                        <span style="font-size:0.78rem;color:#64748b;margin-left:6px;">${escapeHtml(createdStr)}</span>
                    </div>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                        <span class="photo-badge" style="background:#f1f5f9;color:#0f172a;">${o.delivery_type === 'STORE_PICKUP' ? '🏪 Pickup' : '🚚 Delivery'}</span>
                        <span class="photo-badge" style="background:${statusBg};color:${statusColor};">
                            ${isDelivered ? '<i class="fa-solid fa-circle-check"></i> ' : ''}${escapeHtml(o.order_status || 'Order Placed')}
                        </span>
                    </div>
                </div>

                <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;font-size:0.86rem;">
                    <div>
                        <strong>${escapeHtml(o.customer_name)}</strong> •
                        <a href="tel:+91${cleanPhone}" style="color:#2563eb;font-weight:700;text-decoration:none;"><i class="fa-solid fa-phone"></i> ${escapeHtml(o.phone)}</a>
                        <div style="color:#475569;font-size:0.8rem;margin-top:2px;"><i class="fa-solid fa-location-dot text-red"></i> ${escapeHtml(o.address_text)}</div>
                    </div>
                    <div style="text-align:right;">
                        <div style="font-size:1.12rem;font-weight:800;">₹${Number(o.total_amount || 0).toLocaleString('en-IN')}</div>
                        <div style="font-size:0.78rem;color:${isPayBad ? '#b91c1c' : (isPaid ? '#15803d' : '#64748b')};font-weight:700;">
                            ${escapeHtml(o.payment_method)} • ${escapeHtml(o.payment_status)}
                        </div>
                        ${o.utr_ref ? `<div style="font-size:0.74rem;color:#15803d;font-weight:700;">Ref: ${escapeHtml(o.utr_ref)}</div>` : ''}
                    </div>
                </div>

                <div class="order-items-box">
                    ${items.map(it => `<div style="display:flex;justify-content:space-between;gap:8px;"><span>• ${escapeHtml(it.title)} × <strong>${Number(it.quantity || 1)}</strong></span><strong>₹${Number((it.unitPrice ?? it.unit_price ?? 0) * (it.quantity || 1)).toLocaleString('en-IN')}</strong></div>`).join('')}
                </div>

                <div class="order-controls-row">
                    <div class="form-group">
                        <label>Order Status</label>
                        <select class="form-control" onchange="updateOrderField('${escapeHtml(o.order_id)}', 'order_status', this.value)">
                            ${statusOptions.map(s => `<option value="${escapeHtml(s)}" ${s === o.order_status ? 'selected' : ''}>${escapeHtml(s)}</option>`).join('')}
                        </select>
                    </div>
                    <div class="form-group">
                        <label>Payment Status</label>
                        <select class="form-control" onchange="updateOrderField('${escapeHtml(o.order_id)}', 'payment_status', this.value)">
                            ${payOptions.map(s => `<option value="${escapeHtml(s)}" ${s === o.payment_status ? 'selected' : ''}>${escapeHtml(s)}</option>`).join('')}
                        </select>
                    </div>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                        ${nextStep ? `<button type="button" class="btn btn-success btn-sm" onclick="updateOrderField('${escapeHtml(o.order_id)}', 'order_status', '${nextStep.nextStatus}')"><i class="fa-solid ${nextStep.icon}"></i> ${nextStep.label}</button>` : ''}
                        <button type="button" class="btn btn-outline btn-sm" onclick="whatsappCustomerOrder('${escapeHtml(o.order_id)}')" title="WhatsApp Customer"><i class="fa-brands fa-whatsapp" style="color:#16a34a;"></i></button>
                        <button type="button" class="btn btn-danger btn-sm" onclick="deleteOrderRecord('${escapeHtml(o.order_id)}')" title="Delete Order"><i class="fa-solid fa-trash"></i></button>
                    </div>
                </div>
            </div>`;
        }).join('');
    }

    async function updateOrderField(orderId, field, value) {
        if (!(await ensureValidAuth())) { renderOrders(); return; }
        const { url } = getSbConfig();
        const current = state.orders.find(o => o.order_id === orderId);
        const patchBody = { [field]: value };

        if (field === 'order_status') {
            if (value === 'Cancelled - Payment Not Received') patchBody.payment_status = 'Payment Not Received';
            else if (value === 'Cancelled - Payment Declined') patchBody.payment_status = 'Payment Declined / Failed';
            else if (value === 'Confirmed' && current && (current.payment_method === 'UPI_DIRECT' || current.payment_method === 'PAYU') && !isPaymentFailedStatus(current.payment_status) && !String(current.payment_status || '').toLowerCase().startsWith('paid')) {
                patchBody.payment_status = current.payment_method === 'PAYU' ? 'Paid (PayU)' : 'Paid / Verified';
            }
        } else if (field === 'payment_status' && current && !isCancelledStatus(current.order_status)) {
            if (value === 'Payment Not Received') patchBody.order_status = 'Cancelled - Payment Not Received';
            else if (value === 'Payment Declined / Failed') patchBody.order_status = 'Cancelled - Payment Declined';
        }

        try {
            const res = await fetch(`${url}/rest/v1/orders?order_id=eq.${encodeURIComponent(orderId)}`, {
                method: 'PATCH',
                headers: { ...getHeaders(), 'Prefer': 'return=representation' },
                body: JSON.stringify(patchBody)
            });
            if (!res.ok) { showToast(`Order update failed (HTTP ${res.status})`); renderOrders(); return; }
            const rows = await res.json().catch(() => []);
            if (Array.isArray(rows) && rows[0]) {
                const idx = state.orders.findIndex(o => o.order_id === orderId);
                if (idx >= 0) state.orders[idx] = rows[0];
                renderOrdersKpis();
                renderOrders();
                showToast(`Order #${orderId} updated`);
            }
        } catch (ex) {
            showToast(`Network error: ${ex.message}`);
            renderOrders();
        }
    }

    async function deleteOrderRecord(orderId) {
        if (!confirm(`Delete Order #${orderId} permanently?`)) return;
        if (!(await ensureValidAuth())) return;
        const { url } = getSbConfig();
        try {
            const res = await fetch(`${url}/rest/v1/orders?order_id=eq.${encodeURIComponent(orderId)}`, {
                method: 'DELETE',
                headers: { ...getHeaders(), 'Prefer': 'return=representation' }
            });
            if (!res.ok) { showToast(`Delete failed (HTTP ${res.status})`); return; }
            state.orders = state.orders.filter(o => o.order_id !== orderId);
            renderOrdersKpis();
            renderOrders();
            showToast(`Deleted Order #${orderId}`);
        } catch (ex) {
            showToast(`Error: ${ex.message}`);
        }
    }

    function whatsappCustomerOrder(orderId) {
        const o = state.orders.find(x => x.order_id === orderId);
        if (!o) return;
        const phone = String(o.phone || '').replace(/\D/g, '').slice(-10);
        if (phone.length !== 10) { showToast('Invalid phone number'); return; }
        const msg = `Hello ${o.customer_name}, update on your MKart Order *#${o.order_id}* (₹${Number(o.total_amount || 0).toLocaleString('en-IN')}):\nStatus: *${o.order_status}*\nPayment: ${o.payment_status}\nThank you for shopping at MKart!`;
        window.open(`https://wa.me/91${phone}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
    }

    // Notification-Only Incoming Order Popup
    function triggerIncomingOrdersAlert(newOrders) {
        if (isInsideNativeAdminApp() || !Array.isArray(newOrders) || !newOrders.length) return;
        const existing = new Set(incomingOrderQueue.map(x => x.order_id));
        let added = false;
        newOrders.forEach(o => {
            if (o?.order_id && !existing.has(o.order_id)) {
                incomingOrderQueue.push(o);
                added = true;
                fireAdminDesktopOrderNotification(o, false);
            }
        });
        if (added) {
            playOrderChime();
            renderIncomingOrderOverlay();
        }
    }

    function renderIncomingOrderOverlay() {
        const overlay = document.getElementById('incomingOrderOverlay');
        const card = document.getElementById('incomingOrderCard');
        if (!overlay || !card) return;
        if (!incomingOrderQueue.length) {
            overlay.classList.remove('is-open');
            return;
        }
        const o = incomingOrderQueue[0];
        const isTest = Boolean(o._isTestPreview);
        const items = Array.isArray(o.items_json) ? o.items_json : [];
        const cleanPhone = String(o.phone || '').replace(/\D/g, '').slice(-10);
        const delLabel = o.delivery_type === 'STORE_PICKUP' ? '🏪 Store Pickup' : '🚚 Home Delivery';
        const isPaid = String(o.payment_status || '').toLowerCase().startsWith('paid');

        card.innerHTML = `
            <div class="incoming-order-banner" style="background:${isPaid ? 'linear-gradient(135deg,#15803d,#166534)' : 'linear-gradient(135deg,#0f172a,#1e293b)'};">
                <div style="display:flex;align-items:center;gap:12px;">
                    <div class="incoming-bell-circle"><i class="fa-solid ${isPaid ? 'fa-circle-check' : 'fa-bell'}"></i></div>
                    <div>
                        <div style="font-size:1.05rem;font-weight:800;">${isTest ? 'TEST ORDER NOTIFICATION' : 'NEW ORDER RECEIVED!'}</div>
                        <div style="font-size:0.78rem;opacity:0.9;">#${escapeHtml(o.order_id)} • ${escapeHtml(o.payment_status || 'Order Placed')}</div>
                    </div>
                </div>
                <button type="button" onclick="dismissIncomingOrderAlert(false)" style="background:rgba(255,255,255,0.18);border:none;color:#fff;width:32px;height:32px;border-radius:50%;cursor:pointer;"><i class="fa-solid fa-xmark"></i></button>
            </div>
            <div class="incoming-order-body">
                <div class="incoming-amount-row">
                    <div>
                        <div style="font-size:0.7rem;font-weight:700;color:#64748b;text-transform:uppercase;">Order Total</div>
                        <div style="font-size:1.4rem;font-weight:800;">₹${Number(o.total_amount || 0).toLocaleString('en-IN')}</div>
                    </div>
                    <div style="text-align:right;">
                        <span class="photo-badge" style="background:#eff6ff;color:#1d4ed8;">${delLabel}</span>
                        <div style="font-size:0.75rem;font-weight:700;color:${isPaid ? '#15803d' : '#475569'};margin-top:4px;">${escapeHtml(o.payment_method)} • ${escapeHtml(o.payment_status)}</div>
                    </div>
                </div>
                <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px;font-size:0.84rem;">
                    <strong>${escapeHtml(o.customer_name)}</strong>
                    ${cleanPhone ? ` • <a href="tel:+91${cleanPhone}" style="color:#2563eb;font-weight:700;text-decoration:none;">${escapeHtml(o.phone)}</a>` : ''}
                    <div style="color:#475569;font-size:0.78rem;margin-top:3px;">${escapeHtml(o.address_text)}</div>
                </div>
                <div class="order-items-box" style="max-height:140px;overflow-y:auto;">
                    ${items.map(it => `<div style="display:flex;justify-content:space-between;gap:8px;"><span>• ${escapeHtml(it.title)} × <strong>${Number(it.quantity || 1)}</strong></span><strong>₹${Number((it.unitPrice ?? it.unit_price ?? 0) * (it.quantity || 1)).toLocaleString('en-IN')}</strong></div>`).join('')}
                </div>
            </div>
            <div class="incoming-order-footer">
                <button type="button" class="incoming-accept-btn" style="background:linear-gradient(135deg,#2563eb,#1d4ed8);" onclick="dismissIncomingOrderAlert(${isTest ? 'false' : 'true'})">
                    <i class="fa-solid ${isTest ? 'fa-check' : 'fa-list-check'}"></i> ${isTest ? 'Close Test Notification' : 'View in Orders'}
                </button>
                <button type="button" class="btn btn-outline btn-sm" style="width:100%;" onclick="dismissIncomingOrderAlert(false)">Dismiss</button>
            </div>
        `;
        overlay.classList.add('is-open');
    }

    function dismissIncomingOrderAlert(openOrdersTab = false) {
        incomingOrderQueue.shift();
        renderIncomingOrderOverlay();
        if (openOrdersTab) window.switchAdminTab('orders');
    }

    function testIncomingOrderAlert() {
        if (isInsideNativeAdminApp() && window.MKartAdminNative?.triggerTestAlert) {
            try { window.MKartAdminNative.triggerTestAlert(); } catch (_) {}
            return;
        }
        const sample = state.orders[0] ? { ...state.orders[0], _isTestPreview: true } : {
            order_id: 'MK-TEST01',
            customer_name: 'Demo Customer',
            phone: '9966258855',
            delivery_type: 'HOME_DELIVERY',
            payment_method: 'PAYU',
            payment_status: 'Paid (PayU)',
            total_amount: 899,
            address_text: 'Old Gajuwaka, Visakhapatnam - 530026',
            items_json: [{ title: 'Mini Pocket Printer', unitPrice: 899, quantity: 1 }],
            _isTestPreview: true
        };
        incomingOrderQueue = [sample];
        playOrderChime();
        renderIncomingOrderOverlay();
        fireAdminDesktopOrderNotification(sample, false);
    }

    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && getSbSession() && (Date.now() - lastOrdersSyncMs > 15000)) {
            loadOrders(false);
        }
    });

    window.loadOrders = loadOrders;
    window.loadMoreOrders = loadMoreOrders;
    window.setOrderFilter = setOrderFilter;
    window.onOrdersSearchInput = onOrdersSearchInput;
    window.updateOrderField = updateOrderField;
    window.deleteOrderRecord = deleteOrderRecord;
    window.whatsappCustomerOrder = whatsappCustomerOrder;
    window.dismissIncomingOrderAlert = dismissIncomingOrderAlert;
    window.testIncomingOrderAlert = testIncomingOrderAlert;
    window.startAdminOrdersSync = startAdminOrdersSync;
    window.stopAdminOrdersSync = stopAdminOrdersSync;
})();
