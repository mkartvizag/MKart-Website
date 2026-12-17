/**
 * MKart Web Admin Products & Stock — Lazy Loading, 25/Page Pagination,
 * Inline Stock/Price Quick Edit, Unified Add/Edit Modal & Cropper Upload
 */
(function () {
    const { state, escapeHtml, showToast, getSbConfig, getSbSession, getHeaders, ensureValidAuth } = window.MKAdmin;

    let prodModalMode = 'add';
    let prodPhotos = [];
    let slugTouchedManually = false;
    let cropQueue = [];
    let cropQueueIndex = 0;
    let cropTargetArray = null;
    let cropPrefix = '';
    let cropperInstance = null;
    let cropScaleX = 1;
    let cropScaleY = 1;
    let lastDesktopMode = window.innerWidth > 860;

    function generateSlug(text) {
        return String(text || '')
            .toLowerCase()
            .replace(/[^a-z0-9\s-]/g, '')
            .trim()
            .replace(/\s+/g, '-')
            .replace(/-+/g, '-')
            .slice(0, 75);
    }

    function updateProductCountBadges(total, outCount) {
        const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
        set('sideProductsBadge', total);
        set('kpiOutOfStock', outCount);
    }

    async function loadProductCountsSummary() {
        const { url } = getSbConfig();
        if (!url || !getSbSession()) return;
        try {
            const res = await fetch(`${url}/rest/v1/products?select=id,stock_status`, { headers: getHeaders() });
            if (!res.ok) return;
            const rows = await res.json();
            if (!Array.isArray(rows)) return;
            const outCount = rows.filter(p => p && p.stock_status === 'out_of_stock').length;
            updateProductCountBadges(rows.length, outCount);
        } catch (_) {}
    }

    async function loadProducts(notify = false) {
        const { url } = getSbConfig();
        try {
            if (url) {
                const res = await fetch(`${url}/rest/v1/products?select=*&order=created_at.desc`, { headers: getHeaders() });
                if (res.ok) {
                    const raw = await res.json();
                    state.products = (raw || []).map(p => {
                        const imgs = (p.specs && Array.isArray(p.specs.images) && p.specs.images.length)
                            ? p.specs.images
                            : (Array.isArray(p.images) && p.images.length ? p.images : (p.image ? [p.image] : []));
                        const seo = (p.specs && p.specs.seo) || {};
                        const sell = Number(p.selling_price || 0);
                        const mrp = Number(p.mrp || 0);
                        return {
                            ...p,
                            slug: p.slug || seo.slug || generateSlug(p.title),
                            meta_title: p.meta_title || seo.meta_title || '',
                            meta_description: p.meta_description || seo.meta_description || '',
                            meta_keywords: p.meta_keywords || seo.meta_keywords || '',
                            images: imgs,
                            image: imgs[0] || p.image || 'images/category-cases-v2.png',
                            offer_tag: (p.specs && p.specs.offer_tag) || p.offer_tag || '',
                            discount_percent: (mrp > sell && mrp > 0) ? Math.round(((mrp - sell) / mrp) * 100) : Number(p.discount_percent || 0)
                        };
                    });
                    state.loadedTabs.products = true;
                    updateProductCountBadges(state.products.length, state.products.filter(p => p.stock_status === 'out_of_stock').length);
                    renderInventory();
                    if (typeof window.populateTrendingSlots === 'function') window.populateTrendingSlots();
                    if (notify) showToast(`Loaded ${state.products.length} products`);
                    return;
                }
            }
        } catch (_) {}

        try {
            const res = await fetch('data/products.json');
            const rawLocal = await res.json();
            state.products = Array.isArray(rawLocal) ? rawLocal : [];
            state.loadedTabs.products = true;
            updateProductCountBadges(state.products.length, state.products.filter(p => p.stock_status === 'out_of_stock').length);
            renderInventory();
        } catch (_) {
            showToast('Failed to load products');
        }
    }

    function getFilteredProducts() {
        const q = (state.productsSearch || '').trim().toLowerCase();
        const cat = state.productsCategory || 'all';
        const stk = state.productsStockFilter || 'all';
        return (state.products || []).filter(p => {
            if (!p) return false;
            if (cat !== 'all' && p.category !== cat) return false;
            if (stk !== 'all' && p.stock_status !== stk) return false;
            if (q) {
                const hay = `${p.title || ''} ${p.category || ''} ${p.brand || ''} ${p.badge || ''}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }

    function renderInventory() {
        const filtered = getFilteredProducts();
        const totalPages = Math.max(1, Math.ceil(filtered.length / state.productsPerPage));
        if (state.productsPage > totalPages) state.productsPage = totalPages;
        const start = (state.productsPage - 1) * state.productsPerPage;
        const pageItems = filtered.slice(start, start + state.productsPerPage);

        const countEl = document.getElementById('invFilteredCount');
        if (countEl) countEl.textContent = `${filtered.length} product(s)`;

        const pageInfo = document.getElementById('invPageInfo');
        if (pageInfo) pageInfo.textContent = `Page ${state.productsPage} of ${totalPages} (${filtered.length} total)`;
        const prevBtn = document.getElementById('invPrevBtn');
        const nextBtn = document.getElementById('invNextBtn');
        if (prevBtn) prevBtn.disabled = state.productsPage <= 1;
        if (nextBtn) nextBtn.disabled = state.productsPage >= totalPages;

        const isDesktop = window.innerWidth > 860;
        const tbody = document.getElementById('inventoryTableBody');
        const mobList = document.getElementById('mobileInventoryList');

        if (isDesktop && tbody) {
            if (mobList) mobList.innerHTML = '';
            if (!pageItems.length) {
                tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:#64748b;padding:28px;">No products match your filter.</td></tr>`;
                return;
            }
            tbody.innerHTML = pageItems.map(p => {
                const coverImg = p.images?.[0] || p.image || 'images/category-cases-v2.png';
                const safeId = escapeHtml(p.id);
                const sell = Number(p.selling_price || 0);
                const mrp = Number(p.mrp || 0);
                const stockBg = p.stock_status === 'in_stock' ? '#dcfce7' : (p.stock_status === 'low_stock' ? '#fef3c7' : '#fee2e2');
                const stockColor = p.stock_status === 'in_stock' ? '#15803d' : (p.stock_status === 'low_stock' ? '#b45309' : '#b91c1c');
                return `
                <tr>
                    <td><img src="${escapeHtml(coverImg)}" class="prod-thumb" alt="${escapeHtml(p.title)}" loading="lazy"></td>
                    <td>
                        <strong>${escapeHtml(p.title)}</strong>
                        <div style="font-size:0.74rem;color:#64748b;">${escapeHtml(p.category)} • ${escapeHtml(p.brand || 'MKart')}${(p.specs && p.specs.is_trending) ? ` • <span style="color:#e60000;font-weight:800;">Trending #${Number(p.specs.trending_rank || 1)}</span>` : ''}</div>
                    </td>
                    <td>
                        <div class="inline-price-box">
                            <span>₹</span>
                            <input type="number" class="inline-price-input" id="qPrice-${safeId}" value="${sell}" min="1">
                            <button type="button" class="btn btn-outline btn-sm" onclick="quickUpdatePrice('${safeId}')" title="Save Price"><i class="fa-solid fa-check"></i></button>
                        </div>
                        <div style="font-size:0.72rem;color:#94a3b8;margin-top:2px;">MRP ₹${mrp.toLocaleString('en-IN')} (${Number(p.discount_percent || 0)}% off)</div>
                    </td>
                    <td>
                        <select class="inline-stock-select" style="background:${stockBg};color:${stockColor};" onchange="quickUpdateStock('${safeId}', this.value)">
                            <option value="in_stock" ${p.stock_status === 'in_stock' ? 'selected' : ''}>In Stock</option>
                            <option value="low_stock" ${p.stock_status === 'low_stock' ? 'selected' : ''}>Low Stock</option>
                            <option value="out_of_stock" ${p.stock_status === 'out_of_stock' ? 'selected' : ''}>Out of Stock</option>
                        </select>
                    </td>
                    <td>
                        <div style="display:flex;gap:6px;">
                            <a href="product.html?id=${encodeURIComponent(p.id)}" target="_blank" class="btn btn-outline btn-sm" title="Preview"><i class="fa-solid fa-arrow-up-right-from-square"></i></a>
                            <button type="button" class="btn btn-outline btn-sm" onclick="openEditModal('${safeId}')"><i class="fa-solid fa-pen-to-square"></i> Edit</button>
                            <button type="button" class="btn btn-danger btn-sm" onclick="deleteProduct('${safeId}')"><i class="fa-solid fa-trash"></i></button>
                        </div>
                    </td>
                </tr>`;
            }).join('');
        } else if (mobList) {
            if (tbody) tbody.innerHTML = '';
            if (!pageItems.length) {
                mobList.innerHTML = `<div class="settings-card" style="text-align:center;color:#64748b;">No products match your filter.</div>`;
                return;
            }
            mobList.innerHTML = pageItems.map(p => {
                const coverImg = p.images?.[0] || p.image || 'images/category-cases-v2.png';
                const safeId = escapeHtml(p.id);
                const sell = Number(p.selling_price || 0);
                const stockBg = p.stock_status === 'in_stock' ? '#dcfce7' : (p.stock_status === 'low_stock' ? '#fef3c7' : '#fee2e2');
                const stockColor = p.stock_status === 'in_stock' ? '#15803d' : (p.stock_status === 'low_stock' ? '#b45309' : '#b91c1c');
                return `
                <div class="mobile-prod-card">
                    <img src="${escapeHtml(coverImg)}" class="mobile-card-thumb" alt="${escapeHtml(p.title)}" loading="lazy">
                    <div class="mobile-card-info">
                        <div class="mobile-card-title">${escapeHtml(p.title)}</div>
                        <div class="mobile-card-sub">${escapeHtml(p.category)} • MRP ₹${Number(p.mrp || 0).toLocaleString('en-IN')}</div>
                        <div class="mobile-card-controls">
                            <div class="inline-price-box">
                                <span style="font-size:0.8rem;font-weight:800;">₹</span>
                                <input type="number" class="inline-price-input" id="qPrice-${safeId}" value="${sell}" min="1" style="width:66px;">
                                <button type="button" class="btn btn-outline btn-sm" onclick="quickUpdatePrice('${safeId}')"><i class="fa-solid fa-check"></i></button>
                            </div>
                            <select class="inline-stock-select" style="background:${stockBg};color:${stockColor};" onchange="quickUpdateStock('${safeId}', this.value)">
                                <option value="in_stock" ${p.stock_status === 'in_stock' ? 'selected' : ''}>In Stock</option>
                                <option value="low_stock" ${p.stock_status === 'low_stock' ? 'selected' : ''}>Low</option>
                                <option value="out_of_stock" ${p.stock_status === 'out_of_stock' ? 'selected' : ''}>Out</option>
                            </select>
                            <button type="button" class="btn btn-outline btn-sm" onclick="openEditModal('${safeId}')"><i class="fa-solid fa-pen"></i></button>
                            <button type="button" class="btn btn-danger btn-sm" onclick="deleteProduct('${safeId}')"><i class="fa-solid fa-trash"></i></button>
                        </div>
                    </div>
                </div>`;
            }).join('');
        }
    }

    window.addEventListener('resize', () => {
        const nowDesktop = window.innerWidth > 860;
        if (nowDesktop !== lastDesktopMode) {
            lastDesktopMode = nowDesktop;
            if (state.loadedTabs.products) renderInventory();
        }
    });

    async function quickUpdateStock(id, newStatus) {
        if (!(await ensureValidAuth())) { renderInventory(); return; }
        const p = state.products.find(x => x.id === id);
        if (!p) return;
        const { url } = getSbConfig();
        const specsObj = (p.specs && typeof p.specs === 'object') ? { ...p.specs } : {};
        if (newStatus === 'out_of_stock') {
            delete specsObj.is_trending;
            delete specsObj.trending_rank;
            delete specsObj.trending_badge;
            delete specsObj.video_url;
        }
        try {
            const res = await fetch(`${url}/rest/v1/products?id=eq.${encodeURIComponent(id)}`, {
                method: 'PATCH',
                headers: { ...getHeaders(), 'Prefer': 'return=representation' },
                body: JSON.stringify({ stock_status: newStatus, specs: specsObj, updated_at: new Date().toISOString() })
            });
            if (!res.ok) { showToast(`Failed (HTTP ${res.status})`); renderInventory(); return; }
            p.stock_status = newStatus;
            p.specs = specsObj;
            updateProductCountBadges(state.products.length, state.products.filter(x => x.stock_status === 'out_of_stock').length);
            renderInventory();
            showToast(`Stock updated: ${p.title}`);
        } catch (ex) {
            showToast(`Error: ${ex.message}`);
        }
    }

    async function quickUpdatePrice(id) {
        const inp = document.getElementById(`qPrice-${id}`);
        const newPrice = Number(inp?.value);
        if (!Number.isFinite(newPrice) || newPrice <= 0) { showToast('Enter valid price'); return; }
        if (!(await ensureValidAuth())) return;
        const p = state.products.find(x => x.id === id);
        if (!p) return;
        const { url } = getSbConfig();
        const mrp = Math.max(Number(p.mrp || 0), newPrice);
        try {
            const res = await fetch(`${url}/rest/v1/products?id=eq.${encodeURIComponent(id)}`, {
                method: 'PATCH',
                headers: { ...getHeaders(), 'Prefer': 'return=representation' },
                body: JSON.stringify({ selling_price: Math.round(newPrice), mrp: Math.round(mrp), updated_at: new Date().toISOString() })
            });
            if (!res.ok) { showToast(`Price update failed (HTTP ${res.status})`); return; }
            p.selling_price = Math.round(newPrice);
            p.mrp = Math.round(mrp);
            p.discount_percent = mrp > newPrice ? Math.round(((mrp - newPrice) / mrp) * 100) : 0;
            renderInventory();
            showToast(`Price updated to ₹${p.selling_price}`);
        } catch (ex) {
            showToast(`Error: ${ex.message}`);
        }
    }

    function setProductsFilter(type, val) {
        if (type === 'search') state.productsSearch = val;
        if (type === 'category') state.productsCategory = val;
        if (type === 'stock') state.productsStockFilter = val;
        state.productsPage = 1;
        renderInventory();
    }

    function changeProductsPage(delta) {
        state.productsPage = Math.max(1, state.productsPage + delta);
        renderInventory();
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    // Unified Add / Edit Product Modal
    function updateModalPricingPreview() {
        const sell = Number(document.getElementById('epPrice')?.value || 0);
        const mrp = Number(document.getElementById('epMrp')?.value || 0);
        const txt = document.getElementById('epSavingsText');
        if (!txt) return;
        if (mrp > sell && sell > 0) {
            const pct = Math.round(((mrp - sell) / mrp) * 100);
            txt.textContent = `${pct}% OFF (Saves ₹${Math.round(mrp - sell)})`;
        } else {
            txt.textContent = sell > 0 ? `Selling ₹${Math.round(sell)}` : 'Enter prices';
        }
    }

    function updateSeoPreviewFromForm() {
        const title = (document.getElementById('epTitle')?.value || '').trim();
        const cat = document.getElementById('epCategory')?.value || 'Accessories';
        const sell = Number(document.getElementById('epPrice')?.value || 0);
        if (!slugTouchedManually && prodModalMode === 'add') {
            document.getElementById('epSlug').value = generateSlug(title);
        }
        const mt = document.getElementById('epMetaTitle');
        if (mt && mt.dataset.auto === 'true') mt.value = title ? `Buy ${title} in Vizag | MKart` : '';
        const md = document.getElementById('epMetaDesc');
        if (md && md.dataset.auto === 'true') md.value = title ? `Shop ${title} (${cat}) at ₹${sell || 'best price'} from MKart Old Gajuwaka, Visakhapatnam.` : '';

        const slugEl = document.getElementById('epPreviewSlug');
        const titleEl = document.getElementById('epPreviewTitle');
        const descEl = document.getElementById('epPreviewDesc');
        if (slugEl) slugEl.textContent = document.getElementById('epSlug')?.value || 'product-link';
        if (titleEl) titleEl.textContent = mt?.value || title || 'Product SEO Title';
        if (descEl) descEl.textContent = md?.value || 'Product search snippet...';
    }

    function renderProdPhotosGrid() {
        const grid = document.getElementById('editProdPhotosGrid');
        if (!grid) return;
        if (!prodPhotos.length) {
            grid.innerHTML = `<div style="font-size:0.8rem;color:#64748b;">No photos added yet. Default category image will be used unless you upload photos.</div>`;
            return;
        }
        grid.innerHTML = prodPhotos.map((url, idx) => `
            <div class="photo-card ${idx === 0 ? 'is-cover' : ''}">
                <img src="${escapeHtml(url)}" alt="Photo ${idx + 1}">
                <div class="photo-actions">
                    <button type="button" class="btn btn-outline btn-sm" onclick="setCoverProdPhoto(${idx})" ${idx === 0 ? 'disabled' : ''}>${idx === 0 ? 'Cover ★' : 'Set Cover'}</button>
                    <button type="button" class="btn btn-danger btn-sm" onclick="removeProdPhoto(${idx})"><i class="fa-solid fa-trash"></i></button>
                </div>
            </div>
        `).join('');
    }

    function setCoverProdPhoto(idx) {
        if (idx <= 0 || idx >= prodPhotos.length) return;
        const [picked] = prodPhotos.splice(idx, 1);
        prodPhotos.unshift(picked);
        renderProdPhotosGrid();
    }

    function removeProdPhoto(idx) {
        prodPhotos.splice(idx, 1);
        renderProdPhotosGrid();
    }

    function openAddProductModal() {
        prodModalMode = 'add';
        document.getElementById('epModalHeading').innerHTML = '<i class="fa-solid fa-circle-plus text-red"></i> Add New Product';
        document.getElementById('editProductForm').reset();
        document.getElementById('epId').value = '';
        document.getElementById('epStock').value = 'in_stock';
        document.getElementById('epMetaTitle').dataset.auto = 'true';
        document.getElementById('epMetaDesc').dataset.auto = 'true';
        slugTouchedManually = false;
        prodPhotos = [];
        renderProdPhotosGrid();
        updateModalPricingPreview();
        updateSeoPreviewFromForm();
        document.getElementById('editProductModal')?.showModal();
    }

    function openEditModal(productId) {
        const p = state.products.find(x => x.id === productId);
        if (!p) return;
        prodModalMode = 'edit';
        document.getElementById('epModalHeading').innerHTML = '<i class="fa-solid fa-pen-to-square text-red"></i> Edit Product &amp; Photos';
        document.getElementById('epId').value = p.id;
        document.getElementById('epTitle').value = p.title || '';
        const catSel = document.getElementById('epCategory');
        if (catSel && p.category && !Array.from(catSel.options).some(o => o.value === p.category)) {
            const opt = document.createElement('option');
            opt.value = p.category;
            opt.textContent = p.category;
            catSel.appendChild(opt);
        }
        if (catSel) catSel.value = p.category || 'Cases & Covers';
        document.getElementById('epBrand').value = p.brand || '';
        document.getElementById('epStock').value = p.stock_status || 'in_stock';
        document.getElementById('epPrice').value = p.selling_price || 0;
        document.getElementById('epMrp').value = p.mrp || 0;
        document.getElementById('epBadge').value = p.badge || '';
        document.getElementById('epOfferTag').value = p.offer_tag || (p.specs && p.specs.offer_tag) || '';
        document.getElementById('epHighlights').value = Array.isArray(p.highlights) ? p.highlights.join(', ') : '';
        document.getElementById('epDescription').value = p.description || '';

        const seo = (p.specs && p.specs.seo) || {};
        document.getElementById('epSlug').value = p.slug || seo.slug || generateSlug(p.title);
        const mt = document.getElementById('epMetaTitle');
        const md = document.getElementById('epMetaDesc');
        const mk = document.getElementById('epMetaKeywords');
        mt.value = p.meta_title || seo.meta_title || '';
        md.value = p.meta_description || seo.meta_description || '';
        mk.value = p.meta_keywords || seo.meta_keywords || '';
        mt.dataset.auto = mt.value ? 'false' : 'true';
        md.dataset.auto = md.value ? 'false' : 'true';
        slugTouchedManually = true;

        prodPhotos = Array.isArray(p.images) && p.images.length ? [...p.images] : (p.image ? [p.image] : []);
        renderProdPhotosGrid();
        updateModalPricingPreview();
        updateSeoPreviewFromForm();
        document.getElementById('editProductModal')?.showModal();
    }

    function closeEditModal() {
        document.getElementById('editProductModal')?.close();
    }

    async function saveProductModal() {
        const title = document.getElementById('epTitle').value.trim();
        const category = document.getElementById('epCategory').value;
        const brand = document.getElementById('epBrand').value.trim() || 'MKart';
        const stock_status = document.getElementById('epStock').value;
        const selling_price = Math.round(Number(document.getElementById('epPrice').value || 0));
        const mrp = Math.round(Number(document.getElementById('epMrp').value || selling_price));
        const badge = document.getElementById('epBadge').value.trim();
        const offer_tag = document.getElementById('epOfferTag').value.trim();
        const highlightsRaw = document.getElementById('epHighlights').value.trim();
        const description = document.getElementById('epDescription').value.trim();
        if (!title || selling_price <= 0) { showToast('Enter product title and valid selling price'); return; }

        const slugVal = generateSlug(document.getElementById('epSlug').value.trim() || title);
        const metaTitleVal = document.getElementById('epMetaTitle').value.trim() || `Buy ${title} in Vizag | MKart`;
        const metaDescVal = document.getElementById('epMetaDesc').value.trim() || `Shop ${title} at ₹${selling_price} from MKart Gajuwaka.`;
        const metaKwVal = document.getElementById('epMetaKeywords').value.trim();

        const images = prodPhotos.length ? [...prodPhotos] : ['images/category-cases-v2.png'];
        const highlights = highlightsRaw ? highlightsRaw.split(',').map(s => s.trim()).filter(Boolean) : [];
        const discount_percent = (mrp > selling_price && mrp > 0) ? Math.round(((mrp - selling_price) / mrp) * 100) : 0;

        if (!(await ensureValidAuth())) return;
        const { url } = getSbConfig();

        if (prodModalMode === 'add') {
            const id = `prod-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
            const specsObj = {
                Brand: brand,
                Warranty: 'No Warranty',
                'Exchange Policy': 'No Exchange',
                'Return Policy': 'No Return',
                'Refund Policy': 'No Refund',
                images,
                seo: { slug: slugVal, meta_title: metaTitleVal, meta_description: metaDescVal, meta_keywords: metaKwVal }
            };
            if (offer_tag) specsObj.offer_tag = offer_tag;

            const payload = {
                id, title, slug: slugVal, category, brand, selling_price, mrp,
                rating: 4.8, rating_count: 50, badge: badge || 'NEW', stock_status,
                image: images[0], images, highlights, specs: specsObj, description
            };
            const res = await fetch(`${url}/rest/v1/products`, {
                method: 'POST',
                headers: { ...getHeaders(), 'Prefer': 'return=representation' },
                body: JSON.stringify(payload)
            });
            if (!res.ok) { const e = await res.json().catch(() => ({})); alert(`Failed: ${e.message || res.status}`); return; }
            const rows = await res.json().catch(() => []);
            const created = (rows && rows[0]) ? { ...payload, ...rows[0], discount_percent, offer_tag, meta_title: metaTitleVal, meta_description: metaDescVal, meta_keywords: metaKwVal } : { ...payload, discount_percent, offer_tag };
            state.products.unshift(created);
            showToast('Product published to Supabase!');
        } else {
            const id = document.getElementById('epId').value;
            const p = state.products.find(x => x.id === id);
            if (!p) return;
            const specsObj = (p.specs && typeof p.specs === 'object') ? { ...p.specs } : {};
            specsObj.images = images;
            specsObj.seo = { slug: slugVal, meta_title: metaTitleVal, meta_description: metaDescVal, meta_keywords: metaKwVal };
            if (offer_tag) specsObj.offer_tag = offer_tag;
            else delete specsObj.offer_tag;
            if (stock_status === 'out_of_stock') {
                delete specsObj.is_trending; delete specsObj.trending_rank; delete specsObj.trending_badge; delete specsObj.video_url;
            }
            const payload = {
                title, slug: slugVal, category, brand, stock_status, selling_price, mrp,
                badge, image: images[0], images, highlights, specs: specsObj, description, updated_at: new Date().toISOString()
            };
            const res = await fetch(`${url}/rest/v1/products?id=eq.${encodeURIComponent(id)}`, {
                method: 'PATCH',
                headers: { ...getHeaders(), 'Prefer': 'return=representation' },
                body: JSON.stringify(payload)
            });
            if (!res.ok) { const e = await res.json().catch(() => ({})); alert(`Update failed: ${e.message || res.status}`); return; }
            Object.assign(p, payload, { discount_percent, offer_tag, meta_title: metaTitleVal, meta_description: metaDescVal, meta_keywords: metaKwVal });
            showToast(`Updated "${title}"`);
        }

        updateProductCountBadges(state.products.length, state.products.filter(x => x.stock_status === 'out_of_stock').length);
        renderInventory();
        closeEditModal();
    }

    async function deleteProduct(id) {
        if (!confirm('Delete this product permanently?')) return;
        if (!(await ensureValidAuth())) return;
        const { url } = getSbConfig();
        const res = await fetch(`${url}/rest/v1/products?id=eq.${encodeURIComponent(id)}`, {
            method: 'DELETE',
            headers: { ...getHeaders(), 'Prefer': 'return=representation' }
        });
        if (!res.ok) { showToast(`Delete failed (HTTP ${res.status})`); return; }
        state.products = state.products.filter(p => p.id !== id);
        updateProductCountBadges(state.products.length, state.products.filter(x => x.stock_status === 'out_of_stock').length);
        renderInventory();
        showToast('Product deleted');
    }

    // Image Compression, Cropper & Supabase Storage Upload
    function compressImage(file, maxDim = 1200, quality = 0.85) {
        return new Promise((resolve) => {
            const img = new Image();
            const objUrl = URL.createObjectURL(file);
            img.onload = () => {
                URL.revokeObjectURL(objUrl);
                let w = img.width, h = img.height;
                if (w > maxDim || h > maxDim) {
                    if (w > h) { h = Math.round((h * maxDim) / w); w = maxDim; }
                    else { w = Math.round((w * maxDim) / h); h = maxDim; }
                }
                const canvas = document.createElement('canvas');
                canvas.width = w; canvas.height = h;
                canvas.getContext('2d').drawImage(img, 0, 0, w, h);
                canvas.toBlob(async (blob) => {
                    if (!blob) return resolve(null);
                    resolve({ buffer: await blob.arrayBuffer(), contentType: 'image/jpeg', ext: 'jpg' });
                }, 'image/jpeg', quality);
            };
            img.onerror = () => { URL.revokeObjectURL(objUrl); resolve(null); };
            img.src = objUrl;
        });
    }

    async function uploadBufferToSupabase(buffer, contentType, ext, originalName) {
        if (!(await ensureValidAuth())) return false;
        const { url, key } = getSbConfig();
        const session = getSbSession();
        const bearer = (session && session.access_token) ? session.access_token : key;
        const cleanName = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${ext}`;
        const res = await fetch(`${url}/storage/v1/object/products/${cleanName}`, {
            method: 'POST',
            headers: { 'apikey': key, 'Authorization': `Bearer ${bearer}`, 'Content-Type': contentType },
            body: buffer
        });
        if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            alert(`Upload failed: ${err.message || res.status}`);
            return false;
        }
        const publicUrl = `${url}/storage/v1/object/public/products/${cleanName}`;
        cropTargetArray.push(publicUrl);
        showToast(`Uploaded ${originalName}`);
        if (cropPrefix === 'editProd') renderProdPhotosGrid();
        else if (String(cropPrefix).startsWith('banner_') && typeof window.applyUploadedBannerUrl === 'function') {
            window.applyUploadedBannerUrl(Number(String(cropPrefix).slice(7)), publicUrl);
        }
        return true;
    }

    function handleFileUpload(files, targetArray, prefix) {
        if (!files || !files.length) return;
        cropQueue = Array.from(files);
        cropQueueIndex = 0;
        cropTargetArray = targetArray;
        cropPrefix = prefix;
        loadCurrentCropItem();
    }

    function loadCurrentCropItem() {
        const file = cropQueue[cropQueueIndex];
        if (!file) { closeCropModal(); return; }
        const badge = document.getElementById('cropQueueBadge');
        const fname = document.getElementById('cropFileName');
        if (badge) badge.textContent = `Photo ${cropQueueIndex + 1} of ${cropQueue.length}`;
        if (fname) fname.textContent = file.name;
        const modal = document.getElementById('cropModal');
        if (modal && !modal.open) modal.showModal();

        const img = document.getElementById('cropTargetImage');
        const reader = new FileReader();
        reader.onload = (e) => {
            img.onload = () => {
                if (cropperInstance) cropperInstance.destroy();
                cropScaleX = 1; cropScaleY = 1;
                cropperInstance = new Cropper(img, { aspectRatio: String(cropPrefix).startsWith('banner_') ? NaN : 1, viewMode: 1, autoCropArea: 0.92 });
            };
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    }

    async function confirmCropCurrent() {
        if (!cropperInstance) return;
        const canvas = cropperInstance.getCroppedCanvas({ maxWidth: 1200, maxHeight: 1200, fillColor: '#ffffff' });
        const blob = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.88));
        if (blob) await uploadBufferToSupabase(await blob.arrayBuffer(), 'image/jpeg', 'jpg', cropQueue[cropQueueIndex]?.name || 'cropped.jpg');
        cropQueueIndex++;
        if (cropQueueIndex < cropQueue.length) loadCurrentCropItem();
        else closeCropModal();
    }

    async function skipCropCurrent() {
        const file = cropQueue[cropQueueIndex];
        if (file) {
            const comp = await compressImage(file);
            if (comp) await uploadBufferToSupabase(comp.buffer, comp.contentType, comp.ext, file.name);
        }
        cropQueueIndex++;
        if (cropQueueIndex < cropQueue.length) loadCurrentCropItem();
        else closeCropModal();
    }

    function closeCropModal() {
        if (cropperInstance) { cropperInstance.destroy(); cropperInstance = null; }
        cropQueue = []; cropQueueIndex = 0;
        document.getElementById('cropModal')?.close();
    }

    async function downloadProductsJsonBackup() {
        if (!state.loadedTabs.products) await loadProducts(false);
        const blob = new Blob([JSON.stringify(state.products, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'products.json';
        a.click();
        showToast('Downloaded products.json backup');
    }

    async function downloadGoogleSitemap() {
        if (!state.loadedTabs.products) await loadProducts(false);
        const SITE_URL = 'https://www.mkartvizag.in';
        const today = new Date().toISOString().split('T')[0];
        const escXml = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        let xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${SITE_URL}/</loc><lastmod>${today}</lastmod><priority>1.0</priority></url>\n`;
        state.products.forEach(p => {
            xml += `  <url><loc>${SITE_URL}/product.html?id=${encodeURIComponent(p.id)}</loc><lastmod>${today}</lastmod><priority>0.8</priority></url>\n`;
        });
        xml += '</urlset>';
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([xml], { type: 'application/xml' }));
        a.download = 'sitemap.xml';
        a.click();
        showToast('Downloaded sitemap.xml');
    }

    document.addEventListener('DOMContentLoaded', () => {
        document.getElementById('editProdFileInput')?.addEventListener('change', (e) => {
            const files = Array.from(e.target.files || []);
            e.target.value = '';
            if (files.length) handleFileUpload(files, prodPhotos, 'editProd');
        });
        document.getElementById('editProdCameraInput')?.addEventListener('change', (e) => {
            const files = Array.from(e.target.files || []);
            e.target.value = '';
            if (files.length) handleFileUpload(files, prodPhotos, 'editProd');
        });
    });

    window.loadProductCountsSummary = loadProductCountsSummary;
    window.loadProducts = loadProducts;
    window.renderInventory = renderInventory;
    window.setProductsFilter = setProductsFilter;
    window.changeProductsPage = changeProductsPage;
    window.quickUpdateStock = quickUpdateStock;
    window.quickUpdatePrice = quickUpdatePrice;
    window.openAddProductModal = openAddProductModal;
    window.openEditModal = openEditModal;
    window.closeEditModal = closeEditModal;
    window.saveProductModal = saveProductModal;
    window.deleteProduct = deleteProduct;
    window.setCoverProdPhoto = setCoverProdPhoto;
    window.removeProdPhoto = removeProdPhoto;
    window.updateModalPricingPreview = updateModalPricingPreview;
    window.updateSeoPreviewFromForm = updateSeoPreviewFromForm;
    window.markSlugTouched = () => { slugTouchedManually = true; updateSeoPreviewFromForm(); };
    window.markSeoManual = (id) => { const el = document.getElementById(id); if (el) el.dataset.auto = 'false'; updateSeoPreviewFromForm(); };
    window.handleFileUpload = handleFileUpload;
    window.setCropAspectRatio = (r, btn) => {
        if (cropperInstance) cropperInstance.setAspectRatio(r);
        document.querySelectorAll('.crop-aspect-btn').forEach(b => b.classList.remove('active'));
        btn?.classList.add('active');
    };
    window.rotateCropper = (deg) => cropperInstance?.rotate(deg);
    window.flipCropperH = () => { cropScaleX *= -1; cropperInstance?.scaleX(cropScaleX); };
    window.flipCropperV = () => { cropScaleY *= -1; cropperInstance?.scaleY(cropScaleY); };
    window.zoomCropper = (d) => cropperInstance?.zoom(d);
    window.resetCropperState = () => { cropScaleX = 1; cropScaleY = 1; cropperInstance?.reset(); };
    window.confirmCropCurrent = confirmCropCurrent;
    window.skipCropCurrent = skipCropCurrent;
    window.cancelCropAll = closeCropModal;
    window.downloadProductsJsonBackup = downloadProductsJsonBackup;
    window.downloadGoogleSitemap = downloadGoogleSitemap;
})();
