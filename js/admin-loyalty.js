/**
 * MKart Web Admin Loyalty — Pending Visit Approvals, 6-Digit / Camera QR Coupon Redemption,
 * Dynamic Free Gift & Social Settings, Counter QR Generator, and Customer/MPIN Directory
 */
(function () {
    const { state, escapeHtml, showToast, getSbConfig, getHeaders, ensureValidAuth } = window.MKAdmin;

    let loyState = {
        subtab: 'pending', // pending | redeem | settings | customers
        settings: {
            current_gift_title: 'Tempered Glass',
            current_gift_subtitle: 'Free Store Gift on completing every 3 visits',
            instagram_url: 'https://instagram.com/mkartvizag',
            whatsapp_group_url: 'https://chat.whatsapp.com/'
        },
        visits: [],
        customers: [],
        rewards: [],
        customerSearch: '',
        revealedMpins: new Set(),
        couponCheckResult: null,
        scannerStream: null,
        scannerRaf: null,
        scannerActive: false
    };

    function fmtDate(iso) {
        if (!iso) return '—';
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return String(iso);
        return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    }

    function fmtDateTime(iso) {
        if (!iso) return '—';
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return String(iso);
        return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    }

    async function adminRpc(fnName, payload) {
        const { url } = getSbConfig();
        const res = await fetch(`${url}/rest/v1/rpc/${fnName}`, {
            method: 'POST',
            headers: getHeaders(),
            body: JSON.stringify(payload || {})
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            throw new Error(data.message || data.hint || data.details || `RPC failed (${res.status})`);
        }
        return data;
    }

    function updatePendingBadges() {
        const pendingCount = loyState.visits.filter(v => v.status === 'pending').length;
        const sideBadge = document.getElementById('sideLoyaltyBadge');
        if (sideBadge) sideBadge.textContent = pendingCount;
        const mobBadge = document.getElementById('mobLoyaltyBadge');
        if (mobBadge) {
            mobBadge.textContent = pendingCount;
            mobBadge.style.display = pendingCount > 0 ? 'inline-block' : 'none';
        }
        const tabPendingBadge = document.getElementById('loyPendingCountLabel');
        if (tabPendingBadge) tabPendingBadge.textContent = pendingCount;
    }

    async function loadLoyaltySummaryBadge() {
        if (!(await ensureValidAuth())) return;
        const { url } = getSbConfig();
        try {
            const res = await fetch(`${url}/rest/v1/loyalty_visits?status=eq.pending&select=id`, { headers: getHeaders() });
            if (res.ok) {
                const rows = await res.json();
                const cnt = Array.isArray(rows) ? rows.length : 0;
                const sideBadge = document.getElementById('sideLoyaltyBadge');
                if (sideBadge) sideBadge.textContent = cnt;
                const mobBadge = document.getElementById('mobLoyaltyBadge');
                if (mobBadge) {
                    mobBadge.textContent = cnt;
                    mobBadge.style.display = cnt > 0 ? 'inline-block' : 'none';
                }
            }
        } catch (_) {}
    }

    async function loadLoyaltyData(notify = false) {
        if (!(await ensureValidAuth())) return;
        const { url } = getSbConfig();
        const alertBox = document.getElementById('loyaltySqlAlert');
        try {
            const [sRes, vRes, cRes, rRes] = await Promise.all([
                fetch(`${url}/rest/v1/loyalty_settings?id=eq.default&select=*`, { headers: getHeaders() }),
                fetch(`${url}/rest/v1/loyalty_visits?order=created_at.desc&limit=120`, { headers: getHeaders() }),
                fetch(`${url}/rest/v1/loyalty_customers?order=updated_at.desc&limit=400`, { headers: getHeaders() }),
                fetch(`${url}/rest/v1/loyalty_rewards?order=earned_at.desc&limit=400`, { headers: getHeaders() })
            ]);

            if (!vRes.ok || !cRes.ok || !rRes.ok) {
                if (alertBox) alertBox.style.display = 'block';
                renderLoyaltyTab();
                return;
            }
            if (alertBox) alertBox.style.display = 'none';

            const [sRows, vRows, cRows, rRows] = await Promise.all([
                sRes.ok ? sRes.json() : Promise.resolve([]),
                vRes.json(),
                cRes.json(),
                rRes.json()
            ]);

            if (Array.isArray(sRows) && sRows[0]) {
                loyState.settings = { ...loyState.settings, ...sRows[0] };
            }
            loyState.visits = Array.isArray(vRows) ? vRows : [];
            loyState.customers = Array.isArray(cRows) ? cRows : [];
            loyState.rewards = Array.isArray(rRows) ? rRows : [];

            updatePendingBadges();
            renderLoyaltyTab();
            if (notify) showToast('Loyalty data refreshed');
        } catch (err) {
            showToast(`Loyalty load error: ${err.message}`);
        }
    }

    function switchLoyaltySubtab(subKey, btnEl) {
        stopLoyaltyQrScanner();
        loyState.subtab = subKey;
        document.querySelectorAll('#tab-loyalty .subtab-btn').forEach(b => b.classList.remove('active'));
        document.querySelectorAll('#tab-loyalty .subtab-pane').forEach(p => p.classList.remove('active'));
        btnEl?.classList.add('active');
        document.getElementById(`loy-subtab-${subKey}`)?.classList.add('active');
        renderLoyaltyTab();
    }

    function renderLoyaltyTab() {
        const nowMs = Date.now();
        const pendingVisits = loyState.visits.filter(v => v.status === 'pending');
        const activeUnclaimed = loyState.rewards.filter(r => r.status === 'unclaimed' && new Date(r.expires_at).getTime() > nowMs);
        const claimedRewards = loyState.rewards.filter(r => r.status === 'claimed');

        const setEl = (id, val) => {
            const el = document.getElementById(id);
            if (el) el.textContent = val;
        };
        setEl('kpiLoyPending', pendingVisits.length);
        setEl('kpiLoyCustomers', loyState.customers.length);
        setEl('kpiLoyUnclaimed', activeUnclaimed.length);
        setEl('kpiLoyClaimed', claimedRewards.length);
        updatePendingBadges();

        if (loyState.subtab === 'pending') renderPendingVisits();
        else if (loyState.subtab === 'redeem') renderCouponCheckerResult();
        else if (loyState.subtab === 'settings') populateLoyaltySettingsForm();
        else if (loyState.subtab === 'customers') renderCustomersDirectory();
    }

    function renderPendingVisits() {
        const container = document.getElementById('loyPendingList');
        if (!container) return;

        const custMap = new Map(loyState.customers.map(c => [c.phone, c]));
        const pending = loyState.visits.filter(v => v.status === 'pending');
        const recentDone = loyState.visits.filter(v => v.status !== 'pending').slice(0, 15);

        if (!pending.length && !recentDone.length) {
            container.innerHTML = `<div class="settings-card" style="text-align:center;color:#64748b;padding:28px;">No store check-ins yet. Place your Counter QR at the billing desk!</div>`;
            return;
        }

        const pendingHtml = !pending.length
            ? `<div class="settings-card" style="text-align:center;color:#15803d;background:#f0fdf4;border-color:#bbf7d0;padding:18px;font-weight:700;"><i class="fa-solid fa-circle-check"></i> All counter check-ins are cleared!</div>`
            : pending.map(v => {
                const cust = custMap.get(v.phone);
                const curStamps = Number(cust?.total_stamps || 0);
                const nextStamp = curStamps + 1;
                const nextLevel = Math.floor((nextStamp - 1) / 3) + 1;
                const willUnlock = (nextStamp % 3) === 0;
                const waUrl = `https://wa.me/91${v.phone}?text=${encodeURIComponent(`Hi ${v.customer_name}, thanks for visiting MKart! Your bill of ₹${Math.round(v.bill_amount)} is confirmed.`)}`;
                return `
                    <div class="loy-visit-card">
                        <div class="loy-visit-main">
                            <div>
                                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                                    <strong style="font-size:0.98rem;color:#0f172a;">${escapeHtml(v.customer_name)}</strong>
                                    <span class="loy-badge ${curStamps === 0 ? 'is-new' : 'is-lvl'}">${curStamps === 0 ? 'NEW MEMBER' : `Level ${Math.floor(curStamps / 3) + 1} • ${curStamps} Stamps`}</span>
                                    ${willUnlock ? `<span class="loy-badge is-gift"><i class="fa-solid fa-gift"></i> Unlocks Level ${nextLevel} Gift!</span>` : ''}
                                </div>
                                <div style="font-size:0.82rem;color:#475569;margin-top:4px;">
                                    <i class="fa-brands fa-whatsapp" style="color:#16a34a;"></i> +91 ${escapeHtml(v.phone)}
                                    &bull; Bill: <strong style="color:#0f172a;">₹${Math.round(v.bill_amount)}</strong>
                                    &bull; ${fmtDateTime(v.created_at)}
                                </div>
                            </div>
                            <div class="loy-visit-actions">
                                <a href="${waUrl}" target="_blank" rel="noopener" class="btn btn-outline btn-sm" title="Message on WhatsApp"><i class="fa-brands fa-whatsapp" style="color:#16a34a;"></i></a>
                                <button type="button" class="btn btn-outline btn-sm" style="color:#b91c1c;border-color:#fecaca;" onclick="rejectLoyaltyVisit('${escapeHtml(v.id)}')"><i class="fa-solid fa-xmark"></i> Reject</button>
                                <button type="button" class="btn btn-primary btn-sm" style="background:#16a34a;" onclick="approveLoyaltyVisit('${escapeHtml(v.id)}')"><i class="fa-solid fa-check"></i> Approve Stamp #${nextStamp}</button>
                            </div>
                        </div>
                    </div>
                `;
            }).join('');

        const historyHtml = recentDone.length ? `
            <div class="settings-card" style="margin-top:14px;">
                <h4 style="margin-bottom:10px;font-size:0.9rem;color:#475569;">Recent Processed Visits</h4>
                <div style="display:flex;flex-direction:column;gap:8px;">
                    ${recentDone.map(v => `
                        <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid #f1f5f9;font-size:0.82rem;">
                            <div>
                                <strong>${escapeHtml(v.customer_name)}</strong> (+91 ${escapeHtml(v.phone)}) &bull; ₹${Math.round(v.bill_amount)}
                                <div style="font-size:0.74rem;color:#64748b;">${fmtDateTime(v.created_at)}</div>
                            </div>
                            <span class="loy-badge ${v.status === 'approved' ? 'is-ok' : 'is-bad'}">
                                ${v.status === 'approved' ? `Stamp #${v.stamp_number} (Lvl ${v.level_number})` : 'REJECTED'}
                            </span>
                        </div>
                    `).join('')}
                </div>
            </div>
        ` : '';

        container.innerHTML = pendingHtml + historyHtml;
    }

    async function approveLoyaltyVisit(visitId) {
        if (!(await ensureValidAuth())) return;
        try {
            const res = await adminRpc('admin_loyalty_approve_visit', { p_visit_id: visitId });
            if (res?.unlocked_reward) {
                showToast(`Approved Stamp #${res.stamp_number}! Level ${res.level_number} Gift Unlocked (Code: ${res.claim_code})`);
            } else {
                showToast(`Approved Stamp #${res?.stamp_number} for ${res?.customer_name || 'customer'}!`);
            }
            await loadLoyaltyData(false);
        } catch (err) {
            showToast(`Approve failed: ${err.message}`);
        }
    }

    async function rejectLoyaltyVisit(visitId) {
        if (!confirm('Reject this visit request?')) return;
        if (!(await ensureValidAuth())) return;
        try {
            await adminRpc('admin_loyalty_reject_visit', { p_visit_id: visitId, p_note: 'Rejected by store admin' });
            showToast('Visit request rejected.');
            await loadLoyaltyData(false);
        } catch (err) {
            showToast(`Reject failed: ${err.message}`);
        }
    }

    // ------------------------------------------------------------------
    // COUPON CHECKER & CAMERA QR SCANNER
    // ------------------------------------------------------------------
    async function checkLoyaltyCoupon(rawCode) {
        if (!(await ensureValidAuth())) return;
        const inp = document.getElementById('loyCheckCodeInput');
        const codeStr = String(rawCode !== undefined ? rawCode : (inp?.value || '')).trim();
        const digits = codeStr.replace(/\D/g, '').slice(-6);
        if (inp && digits) inp.value = digits;
        if (digits.length !== 6) {
            showToast('Enter a valid 6-digit gift code or scan the customer QR.');
            return;
        }
        try {
            const res = await adminRpc('admin_loyalty_check_coupon', { p_code: digits });
            loyState.couponCheckResult = res;
            renderCouponCheckerResult();
        } catch (err) {
            showToast(`Check failed: ${err.message}`);
        }
    }

    async function redeemLoyaltyCoupon(code) {
        if (!(await ensureValidAuth())) return;
        try {
            const res = await adminRpc('admin_loyalty_redeem_coupon', { p_code: code });
            showToast(`Gift "${res.claimed_gift_title}" marked as USED!`);
            await checkLoyaltyCoupon(code);
            await loadLoyaltyData(false);
        } catch (err) {
            showToast(`Redeem failed: ${err.message}`);
        }
    }

    function renderCouponCheckerResult() {
        const box = document.getElementById('loyCouponCheckResult');
        if (!box) return;
        const r = loyState.couponCheckResult;
        if (!r) {
            box.innerHTML = `<div style="color:#64748b;font-size:0.84rem;padding:10px 0;">Enter the customer's 6-digit code or scan their QR code to verify validity.</div>`;
            return;
        }

        if (!r.found) {
            box.innerHTML = `
                <div class="loy-check-banner is-bad">
                    <i class="fa-solid fa-circle-xmark"></i>
                    <div>
                        <strong>Invalid / Not Found</strong>
                        <div>${escapeHtml(r.message || 'No matching coupon found.')}</div>
                    </div>
                </div>
            `;
            return;
        }

        const isValid = r.validity === 'valid';
        const isClaimed = r.validity === 'claimed';
        const cls = isValid ? 'is-valid' : (isClaimed ? 'is-claimed' : 'is-bad');
        const heading = isValid
            ? 'VALID FREE GIFT COUPON'
            : (isClaimed ? 'ALREADY USED / CLAIMED' : 'EXPIRED COUPON (PAST 3 MONTHS)');

        box.innerHTML = `
            <div class="loy-check-banner ${cls}">
                <i class="fa-solid ${isValid ? 'fa-circle-check' : (isClaimed ? 'fa-receipt' : 'fa-clock')}"></i>
                <div style="flex:1;">
                    <strong style="font-size:1rem;">${heading}</strong>
                    <div style="font-size:0.84rem;margin-top:3px;">
                        Code: <strong>#${escapeHtml(r.claim_code)}</strong> &bull; Level ${r.level_number}
                    </div>
                </div>
            </div>
            <div class="loy-check-details">
                <div><span>Customer</span><strong>${escapeHtml(r.customer_name)} (+91 ${escapeHtml(r.phone)})</strong></div>
                <div><span>${isClaimed ? 'Gift Given' : 'Current Free Gift'}</span><strong style="color:#e60000;">${escapeHtml(isClaimed ? (r.claimed_gift_title || r.live_gift_title) : r.live_gift_title)}</strong></div>
                <div><span>Earned On</span><strong>${fmtDate(r.earned_at)}</strong></div>
                <div><span>${isClaimed ? 'Claimed On' : 'Valid Until'}</span><strong>${fmtDate(isClaimed ? r.claimed_at : r.expires_at)}</strong></div>
            </div>
            ${isValid ? `
                <button type="button" class="btn btn-primary" style="width:100%;margin-top:12px;background:#16a34a;padding:12px;" onclick="redeemLoyaltyCoupon('${escapeHtml(r.claim_code)}')">
                    <i class="fa-solid fa-gift"></i> Hand Over "${escapeHtml(r.live_gift_title)}" &amp; Mark Used
                </button>
            ` : ''}
        `;
    }

    function loadJsQrFallback() {
        return new Promise((resolve, reject) => {
            if (typeof window.jsQR === 'function') {
                resolve(window.jsQR);
                return;
            }
            const s = document.createElement('script');
            s.src = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js';
            s.onload = () => (typeof window.jsQR === 'function' ? resolve(window.jsQR) : reject(new Error('QR decoder unavailable')));
            s.onerror = () => reject(new Error('Could not load QR scanner library'));
            document.head.appendChild(s);
        });
    }

    async function startLoyaltyQrScanner() {
        if (loyState.scannerActive) {
            stopLoyaltyQrScanner();
            return;
        }
        const wrap = document.getElementById('loyQrScannerBox');
        const video = document.getElementById('loyQrVideo');
        const statusEl = document.getElementById('loyQrScanStatus');
        if (!wrap || !video) return;

        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            showToast('Camera access is not supported on this browser/connection. Use 6-digit code entry.');
            return;
        }

        try {
            const hasNative = ('BarcodeDetector' in window);
            let detector = null;
            if (hasNative) {
                try { detector = new window.BarcodeDetector({ formats: ['qr_code'] }); } catch (_) { detector = null; }
            }
            if (!detector) {
                if (statusEl) statusEl.textContent = 'Loading camera QR decoder...';
                await loadJsQrFallback();
            }

            const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
            loyState.scannerStream = stream;
            loyState.scannerActive = true;
            wrap.style.display = 'block';
            video.srcObject = stream;
            await video.play();
            if (statusEl) statusEl.textContent = 'Point camera at the customer\'s Reward QR code...';

            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d', { willReadFrequently: true });

            const tick = async () => {
                if (!loyState.scannerActive) return;
                if (video.readyState >= 2 && video.videoWidth > 0) {
                    try {
                        let rawText = '';
                        if (detector) {
                            const found = await detector.detect(video);
                            if (found && found[0]?.rawValue) rawText = found[0].rawValue;
                        } else if (typeof window.jsQR === 'function') {
                            canvas.width = video.videoWidth;
                            canvas.height = video.videoHeight;
                            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
                            const code = window.jsQR(imgData.data, imgData.width, imgData.height, { inversionAttempts: 'dontInvert' });
                            if (code?.data) rawText = code.data;
                        }

                        if (rawText) {
                            const match = String(rawText).match(/(\d{6})/);
                            if (match) {
                                stopLoyaltyQrScanner();
                                showToast(`Scanned code #${match[1]}`);
                                await checkLoyaltyCoupon(match[1]);
                                return;
                            }
                        }
                    } catch (_) {}
                }
                loyState.scannerRaf = requestAnimationFrame(tick);
            };
            loyState.scannerRaf = requestAnimationFrame(tick);
        } catch (err) {
            stopLoyaltyQrScanner();
            showToast(`Camera error: ${err.message}`);
        }
    }

    function stopLoyaltyQrScanner() {
        loyState.scannerActive = false;
        if (loyState.scannerRaf) cancelAnimationFrame(loyState.scannerRaf);
        loyState.scannerRaf = null;
        if (loyState.scannerStream) {
            loyState.scannerStream.getTracks().forEach(t => t.stop());
            loyState.scannerStream = null;
        }
        const video = document.getElementById('loyQrVideo');
        if (video) video.srcObject = null;
        const wrap = document.getElementById('loyQrScannerBox');
        if (wrap) wrap.style.display = 'none';
    }

    // ------------------------------------------------------------------
    // SETTINGS & COUNTER QR POSTER
    // ------------------------------------------------------------------
    function populateLoyaltySettingsForm() {
        const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ''; };
        setVal('loySetGiftTitle', loyState.settings.current_gift_title);
        setVal('loySetGiftSub', loyState.settings.current_gift_subtitle);
        setVal('loySetInsta', loyState.settings.instagram_url);
        setVal('loySetWaGroup', loyState.settings.whatsapp_group_url);
        renderCounterQrPreview();
    }

    function buildQrCanvas(text, sizePx = 220) {
        if (typeof window.qrcode !== 'function') return null;
        const qr = window.qrcode(0, 'M');
        qr.addData(String(text || ''));
        qr.make();
        const count = qr.getModuleCount();
        const quiet = 2;
        const totalModules = count + quiet * 2;
        const scale = Math.max(4, Math.floor(sizePx / totalModules));
        const dim = totalModules * scale;
        const canvas = document.createElement('canvas');
        canvas.width = dim;
        canvas.height = dim;
        canvas.style.width = `${sizePx}px`;
        canvas.style.height = `${sizePx}px`;
        canvas.style.display = 'block';
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, dim, dim);
        ctx.fillStyle = '#0F172A';
        for (let r = 0; r < count; r += 1) {
            for (let c = 0; c < count; c += 1) {
                if (qr.isDark(r, c)) {
                    ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
                }
            }
        }
        return canvas;
    }

    function renderCounterQrPreview() {
        const qrBox = document.getElementById('loyCounterQrBox');
        const urlInp = document.getElementById('loyCounterQrUrl');
        if (!qrBox) return;
        const defaultUrl = 'https://www.mkartvizag.in/?loyalty=checkin';
        const targetUrl = (urlInp && urlInp.value.trim()) ? urlInp.value.trim() : defaultUrl;
        if (urlInp && !urlInp.value) urlInp.value = defaultUrl;
        qrBox.innerHTML = '';
        try {
            const canvas = buildQrCanvas(targetUrl, 210);
            if (canvas) {
                qrBox.appendChild(canvas);
            } else {
                qrBox.innerHTML = '<div style="padding:16px;color:#b91c1c;font-size:0.8rem;">QR generator loading...</div>';
            }
        } catch (err) {
            qrBox.innerHTML = `<div style="padding:16px;color:#b91c1c;font-size:0.8rem;">QR error: ${escapeHtml(err.message)}</div>`;
        }
    }

    async function saveLoyaltySettings() {
        if (!(await ensureValidAuth())) return;
        const giftTitle = (document.getElementById('loySetGiftTitle')?.value || '').trim();
        const giftSub = (document.getElementById('loySetGiftSub')?.value || '').trim();
        const insta = (document.getElementById('loySetInsta')?.value || '').trim();
        const waGroup = (document.getElementById('loySetWaGroup')?.value || '').trim();

        if (!giftTitle) {
            showToast('Enter a Free Gift name (e.g. Tempered Glass).');
            return;
        }
        const { url } = getSbConfig();
        try {
            const res = await fetch(`${url}/rest/v1/loyalty_settings?id=eq.default`, {
                method: 'PATCH',
                headers: { ...getHeaders(), 'Prefer': 'return=representation' },
                body: JSON.stringify({
                    current_gift_title: giftTitle,
                    current_gift_subtitle: giftSub || 'Free Store Gift on completing every 3 visits',
                    instagram_url: insta || 'https://instagram.com/mkartvizag',
                    whatsapp_group_url: waGroup || 'https://chat.whatsapp.com/',
                    updated_at: new Date().toISOString()
                })
            });
            if (!res.ok) throw new Error(`Save failed (${res.status})`);
            const rows = await res.json();
            if (rows && rows[0]) loyState.settings = rows[0];
            showToast(`Saved! All unclaimed coupons now display "${giftTitle}".`);
        } catch (err) {
            showToast(`Could not save settings: ${err.message}`);
        }
    }

    function getCounterQrDataUrl() {
        let canvas = document.querySelector('#loyCounterQrBox canvas');
        if (!canvas) {
            renderCounterQrPreview();
            canvas = document.querySelector('#loyCounterQrBox canvas');
        }
        if (canvas) return canvas.toDataURL('image/png');
        const img = document.querySelector('#loyCounterQrBox img');
        return img?.src || '';
    }

    function downloadCounterQrPng() {
        const dataUrl = getCounterQrDataUrl();
        if (!dataUrl) {
            showToast('QR image could not be generated. Please refresh the page.');
            return;
        }
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = 'MKart-Counter-Loyalty-QR.png';
        document.body.appendChild(a);
        a.click();
        a.remove();
        showToast('Counter QR PNG downloaded!');
    }

    function printCounterQrPoster() {
        const dataUrl = getCounterQrDataUrl();
        if (!dataUrl) {
            showToast('QR image could not be generated. Please refresh the page.');
            return;
        }
        const win = window.open('', '_blank', 'width=520,height=680');
        if (!win) return;
        win.document.write(`
            <html><head><title>MKart Loyalty Counter QR</title>
            <style>
                body { font-family: Arial, sans-serif; text-align: center; padding: 32px; color: #0f172a; }
                .card { border: 3px solid #e60000; border-radius: 22px; padding: 28px 20px; max-width: 380px; margin: 0 auto; }
                h1 { margin: 0 0 6px; font-size: 26px; color: #e60000; }
                h2 { margin: 0 0 16px; font-size: 18px; }
                img { width: 240px; height: 240px; margin: 12px auto; display: block; }
                p { font-size: 15px; line-height: 1.5; margin: 10px 0 0; font-weight: bold; }
            </style></head>
            <body>
                <div class="card">
                    <h1>MKart Loyalty Club</h1>
                    <h2>3 Visits = ${escapeHtml(loyState.settings.current_gift_title || 'Free Gift')}!</h2>
                    <img src="${dataUrl}" alt="Counter QR">
                    <p>Scan with your phone camera after billing to collect today's stamp!</p>
                </div>
                <script>window.onload = () => { window.print(); };<\/script>
            </body></html>
        `);
        win.document.close();
    }

    // ------------------------------------------------------------------
    // CUSTOMERS & MPIN DIRECTORY
    // ------------------------------------------------------------------
    function onLoyaltyCustomerSearch(q) {
        loyState.customerSearch = String(q || '').trim().toLowerCase();
        renderCustomersDirectory();
    }

    function renderCustomersDirectory() {
        const container = document.getElementById('loyCustomersList');
        if (!container) return;

        const q = loyState.customerSearch;
        const list = loyState.customers.filter(c => {
            if (!q) return true;
            return String(c.name || '').toLowerCase().includes(q) || String(c.phone || '').includes(q);
        });

        const rewardsByPhone = new Map();
        const nowMs = Date.now();
        loyState.rewards.forEach(r => {
            const entry = rewardsByPhone.get(r.phone) || { unclaimed: 0, claimed: 0 };
            if (r.status === 'claimed') entry.claimed += 1;
            else if (new Date(r.expires_at).getTime() > nowMs) entry.unclaimed += 1;
            rewardsByPhone.set(r.phone, entry);
        });

        if (!list.length) {
            container.innerHTML = `<div style="text-align:center;color:#64748b;padding:24px;">No loyalty customers found.</div>`;
            return;
        }

        container.innerHTML = list.map(c => {
            const level = Math.floor(Number(c.total_stamps || 0) / 3) + 1;
            const rw = rewardsByPhone.get(c.phone) || { unclaimed: 0, claimed: 0 };
            const isMpinVisible = loyState.revealedMpins.has(c.phone);
            const waUrl = `https://wa.me/91${c.phone}?text=${encodeURIComponent(`Hi ${c.name}, check out new deals at MKart Gajuwaka! You currently have ${c.total_stamps} loyalty stamps (Level ${level}).`)}`;
            return `
                <div class="loy-cust-row">
                    <div>
                        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                            <strong style="font-size:0.94rem;color:#0f172a;">${escapeHtml(c.name)}</strong>
                            <span class="loy-badge is-lvl">Level ${level} &bull; ${c.total_stamps} Stamps</span>
                            ${rw.unclaimed > 0 ? `<span class="loy-badge is-ok">${rw.unclaimed} Unclaimed Gift</span>` : ''}
                        </div>
                        <div style="font-size:0.8rem;color:#475569;margin-top:3px;">
                            +91 ${escapeHtml(c.phone)} &bull; Total Spend: ₹${Math.round(c.total_bill_amount || 0)} &bull; Claimed: ${rw.claimed}
                        </div>
                        <div style="font-size:0.78rem;color:#334155;margin-top:4px;">
                            MPIN: <strong>${c.mpin ? (isMpinVisible ? escapeHtml(c.mpin) : '••••') : 'Not Set'}</strong>
                            ${c.mpin ? `
                                <button type="button" class="btn btn-outline btn-sm" style="padding:2px 8px;font-size:0.72rem;margin-left:4px;" onclick="toggleAdminMpinView('${escapeHtml(c.phone)}')">${isMpinVisible ? 'Hide' : 'Show'}</button>
                                <button type="button" class="btn btn-outline btn-sm" style="padding:2px 8px;font-size:0.72rem;color:#b91c1c;" onclick="resetCustomerMpin('${escapeHtml(c.phone)}', '${escapeHtml(c.name)}')">Reset MPIN</button>
                            ` : ''}
                        </div>
                    </div>
                    <div style="display:flex;gap:6px;align-items:center;">
                        <a href="${waUrl}" target="_blank" rel="noopener" class="btn btn-outline btn-sm" style="border-color:#16a34a;color:#15803d;">
                            <i class="fa-brands fa-whatsapp"></i> Message
                        </a>
                    </div>
                </div>
            `;
        }).join('');
    }

    function toggleAdminMpinView(phone) {
        if (loyState.revealedMpins.has(phone)) loyState.revealedMpins.delete(phone);
        else loyState.revealedMpins.add(phone);
        renderCustomersDirectory();
    }

    async function resetCustomerMpin(phone, name) {
        const next = prompt(`Clear or set a new 4-digit MPIN for ${name} (+91 ${phone}).\nLeave empty and click OK to clear MPIN so the customer can set a new one:`);
        if (next === null) return;
        const clean = next.trim();
        if (clean && !/^\d{4}$/.test(clean)) {
            showToast('MPIN must be 4 digits or left empty.');
            return;
        }
        if (!(await ensureValidAuth())) return;
        try {
            await adminRpc('admin_loyalty_reset_mpin', { p_phone: phone, p_new_mpin: clean || null });
            showToast(clean ? `MPIN updated for ${name}` : `MPIN cleared for ${name} — they can set a new one on next reveal.`);
            await loadLoyaltyData(false);
        } catch (err) {
            showToast(`MPIN reset failed: ${err.message}`);
        }
    }

    function copyAllLoyaltyPhones() {
        const nums = loyState.customers.map(c => `+91${c.phone}`).join('\n');
        if (!nums) {
            showToast('No customer numbers to copy yet.');
            return;
        }
        navigator.clipboard.writeText(nums)
            .then(() => showToast(`Copied ${loyState.customers.length} WhatsApp numbers!`))
            .catch(() => alert(nums));
    }

    function exportLoyaltyCustomersCsv() {
        if (!loyState.customers.length) {
            showToast('No customers to export.');
            return;
        }
        const rows = [['Name', 'WhatsApp Phone', 'Total Stamps', 'Level', 'Total Bill Spend', 'Last Visit Date']];
        loyState.customers.forEach(c => {
            const lvl = Math.floor(Number(c.total_stamps || 0) / 3) + 1;
            rows.push([
                `"${String(c.name || '').replace(/"/g, '""')}"`,
                c.phone,
                c.total_stamps || 0,
                lvl,
                Math.round(c.total_bill_amount || 0),
                c.last_approved_date || ''
            ]);
        });
        const blob = new Blob([rows.map(r => r.join(',')).join('\n')], { type: 'text/csv;charset=utf-8;' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'mkart-loyalty-customers.csv';
        a.click();
    }

    window.loadLoyaltyData = loadLoyaltyData;
    window.loadLoyaltySummaryBadge = loadLoyaltySummaryBadge;
    window.switchLoyaltySubtab = switchLoyaltySubtab;
    window.approveLoyaltyVisit = approveLoyaltyVisit;
    window.rejectLoyaltyVisit = rejectLoyaltyVisit;
    window.checkLoyaltyCoupon = checkLoyaltyCoupon;
    window.redeemLoyaltyCoupon = redeemLoyaltyCoupon;
    window.startLoyaltyQrScanner = startLoyaltyQrScanner;
    window.stopLoyaltyQrScanner = stopLoyaltyQrScanner;
    window.saveLoyaltySettings = saveLoyaltySettings;
    window.renderCounterQrPreview = renderCounterQrPreview;
    window.downloadCounterQrPng = downloadCounterQrPng;
    window.printCounterQrPoster = printCounterQrPoster;
    window.onLoyaltyCustomerSearch = onLoyaltyCustomerSearch;
    window.toggleAdminMpinView = toggleAdminMpinView;
    window.resetCustomerMpin = resetCustomerMpin;
    window.copyAllLoyaltyPhones = copyAllLoyaltyPhones;
    window.exportLoyaltyCustomersCsv = exportLoyaltyCustomersCsv;
})();
