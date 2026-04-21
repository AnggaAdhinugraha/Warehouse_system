/**
 * modules/orders.js
 * Purchase Orders Management
 */
(async () => {
    let currentPage = 1;
    let lineCount   = 0;
    let allItems    = [];
    let isLoadingDropdowns = false;

    const canManage = Auth.hasRole('ADMIN', 'MGR');

    // ========== STATUS LABEL MAP ==========
    const statusMap = {
        'Open':               'Terbuka',
        'InTransit':          'Dalam Perjalanan',
        'Receiving Started':  'Penerimaan Dimulai',
        'Receiving Verified': 'Terverifikasi',
        'Cancelled':          'Dibatalkan',
    };

    // ========== LOAD STATUSES ==========
    async function loadStatuses() {
        try {
            const res = await api.get('/orders/statuses');
            const sel = document.getElementById('filter-status');
            if (res?.success && res.data?.length > 0) {
                res.data.forEach(s => {
                    const opt = document.createElement('option');
                    opt.value = s.order_status_id;
                    opt.textContent = statusMap[s.status_name] ?? s.status_name;
                    sel.appendChild(opt);
                });
            }
        } catch (err) {
            console.error('Load Statuses Error:', err);
        }
    }

    // ========== LOAD DROPDOWNS ==========
    async function loadDropdowns() {
        if (isLoadingDropdowns) return;
        isLoadingDropdowns = true;
        try {
            const [suppliersRes, warehousesRes, approversRes, itemsRes] = await Promise.all([
                api.getWithParams('/suppliers',  { limit: 200, is_active: 1 }),
                api.getWithParams('/warehouses', { limit: 100, status: 'A' }),
                api.get('/users/approvers'),
                api.getWithParams('/items',      { limit: 500, status: 'A' }),
            ]);

            fillSelect('f-supplier_id',  suppliersRes?.data  || [], 'supplier_id',  'supplier_name');
            fillSelect('f-warehouse_id', warehousesRes?.data || [], 'warehouse_id', 'warehouse_name');
            fillSelect('f-approval_id',  approversRes?.data  || [], 'user_id',      'full_name');
            allItems = itemsRes?.data || [];

            if (!allItems.length) {
                toast.warning('Tidak ada barang aktif. Tambahkan barang terlebih dahulu.');
            }
        } catch (err) {
            toast.error('Gagal memuat data dropdown. Silakan refresh halaman.');
        } finally {
            isLoadingDropdowns = false;
        }
    }

    function fillSelect(id, data, valKey, labelKey) {
        const sel = document.getElementById(id);
        if (!sel) return;
        while (sel.options.length > 1) sel.remove(1);
        data.forEach(d => {
            const opt = document.createElement('option');
            opt.value       = d[valKey];
            opt.textContent = d[labelKey];
            sel.appendChild(opt);
        });
    }

    // ========== LOAD ORDERS TABLE ==========
    async function loadOrders(page = 1) {
        currentPage = page;
        const search   = document.getElementById('search-input').value.trim();
        const statusId = document.getElementById('filter-status').value;
        const tbody    = document.getElementById('orders-tbody');
        tbody.innerHTML = '<tr><td colspan="9" class="loading-text">Memuat…</td></tr>';

        try {
            const res = await api.getWithParams('/orders', { page, limit: 15, search, order_status_id: statusId });

            if (!res?.success) {
                tbody.innerHTML = '<tr><td colspan="9" class="text-center text-muted">Gagal memuat pesanan</td></tr>';
                return;
            }

            if (!res.data.length) { renderEmptyTable('orders-tbody', 9); return; }

            const offset = (res.pagination.page - 1) * res.pagination.limit;
            tbody.innerHTML = res.data.map((o, i) => `
                <tr>
                    <td class="text-muted">${offset + i + 1}</td>
                    <td><strong>${o.order_number}</strong></td>
                    <td>${o.supplier_name}</td>
                    <td>${o.warehouse_name}</td>
                    <td>${fmt.date(o.delivery_start_date)}</td>
                    <td>${fmt.date(o.delivery_end_date)}</td>
                    <td>${fmt.orderStatusBadge(o.status_name)}</td>
                    <td>${o.created_by}</td>
                    <td>
                        <div class="flex gap-sm">
                            <button class="btn btn-ghost btn-sm btn-detail" data-id="${o.order_id}">Lihat</button>
                            ${canManage && o.order_status_id === 1 ? `
                                <button class="btn btn-danger btn-sm btn-del" data-id="${o.order_id}">Hapus</button>
                            ` : ''}
                        </div>
                    </td>
                </tr>
            `).join('');

            document.querySelectorAll('.btn-detail').forEach(btn =>
                btn.addEventListener('click', () => openDetail(btn.dataset.id))
            );
            document.querySelectorAll('.btn-del').forEach(btn =>
                btn.addEventListener('click', () => deleteOrder(btn.dataset.id))
            );

            renderPagination('orders-pagination', res.pagination, loadOrders);
        } catch (err) {
            tbody.innerHTML = '<tr><td colspan="9" class="text-center text-muted">Terjadi kesalahan saat memuat pesanan</td></tr>';
        }
    }

    // ========== DELETE ORDER ==========
    async function deleteOrder(id) {
        if (!confirmAction('Hapus pesanan ini? Tindakan ini tidak dapat dibatalkan.')) return;
        const res = await api.delete(`/orders/${id}`);
        if (res?.success) { toast.success('Pesanan berhasil dihapus'); loadOrders(currentPage); }
        else toast.error(res?.message || 'Gagal menghapus pesanan');
    }

    // ========== DETAIL MODAL ==========
    async function openDetail(id) {
        document.getElementById('detail-modal').classList.add('open');
        document.getElementById('detail-body').innerHTML = '<p class="loading-text">Memuat…</p>';
        document.getElementById('detail-footer').innerHTML = '';

        try {
            const res = await api.get(`/orders/${id}`);
            if (!res?.success) {
                document.getElementById('detail-body').innerHTML = '<p class="text-center text-muted">Gagal memuat detail pesanan</p>';
                return;
            }

            const o = res.data;
            document.getElementById('detail-modal-title').textContent = `Pesanan: ${o.order_number}`;

            document.getElementById('detail-body').innerHTML = `
                <div class="form-row" style="margin-bottom:1rem;">
                    <div><label class="form-label">Supplier</label><p>${o.supplier_name}</p></div>
                    <div><label class="form-label">Gudang</label><p>${o.warehouse_name}</p></div>
                    <div><label class="form-label">Status</label><p>${fmt.orderStatusBadge(o.status_name)}</p></div>
                </div>
                <div class="form-row" style="margin-bottom:1rem;">
                    <div><label class="form-label">Mulai Pengiriman</label><p>${fmt.date(o.delivery_start_date)}</p></div>
                    <div><label class="form-label">Selesai Pengiriman</label><p>${fmt.date(o.delivery_end_date)}</p></div>
                    <div><label class="form-label">Dibuat Oleh</label><p>${o.created_by}</p></div>
                </div>
                <div class="form-row" style="margin-bottom:1rem;">
                    <div><label class="form-label">Penyetuju</label><p>${o.approved_by || '–'}</p></div>
                </div>
                <hr class="divider" />
                <strong style="font-size:0.85rem;display:block;margin-bottom:0.75rem;">Baris Pesanan</strong>
                <div class="table-wrapper">
                    <table>
                        <thead>
                            <tr>
                                <th>Barang</th>
                                <th class="text-right">Dipesan</th>
                                <th class="text-right">Diterima</th>
                                <th class="text-right">Dibatalkan</th>
                                <th>Terakhir Diterima</th>
                                ${o.order_status_id === 3 && canManage ? '<th>Aksi</th>' : ''}
                            </tr>
                        </thead>
                        <tbody>
                            ${(o.details || []).map(d => `
                                <tr>
                                    <td>${d.item_name}</td>
                                    <td class="text-right">${fmt.number(d.qty_ordered)}</td>
                                    <td class="text-right">${fmt.number(d.qty_received  || 0)}</td>
                                    <td class="text-right">${fmt.number(d.qty_cancelled || 0)}</td>
                                    <td>${fmt.datetime(d.last_receive_dttm)}</td>
                                    ${o.order_status_id === 3 && canManage ? `
                                        <td>
                                            <button class="btn btn-ghost btn-sm btn-receive-item"
                                                data-detail-id="${d.order_detail_id}"
                                                data-order-id="${o.order_id}"
                                                data-item="${d.item_name}"
                                                data-ordered="${d.qty_ordered}"
                                                data-received="${d.qty_received || 0}">
                                                Terima
                                            </button>
                                        </td>
                                    ` : ''}
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            `;

            document.querySelectorAll('.btn-receive-item').forEach(btn => {
                btn.addEventListener('click', () => openReceiveModal(
                    btn.dataset.detailId,
                    btn.dataset.orderId,
                    btn.dataset.item,
                    btn.dataset.ordered,
                    btn.dataset.received
                ));
            });

            // Tombol aksi di footer
            const footer = document.getElementById('detail-footer');
            footer.innerHTML = '';

            if (o.order_status_id === 1 && canManage) {
                footer.innerHTML += `<button class="btn btn-primary" id="btn-intransit">Tandai Dalam Perjalanan</button>`;
            }
            if (o.order_status_id === 2 && canManage) {
                footer.innerHTML += `<button class="btn btn-warning" id="btn-start-receive">Mulai Penerimaan</button>`;
            }
            if (o.order_status_id === 3 && canManage) {
                footer.innerHTML += `<button class="btn btn-success" id="btn-verify">Verifikasi Penerimaan</button>`;
            }

            document.getElementById('btn-intransit')?.addEventListener('click', () => updateStatus(o.order_id, 2));
            document.getElementById('btn-start-receive')?.addEventListener('click', () => updateStatus(o.order_id, 3));
            document.getElementById('btn-verify')?.addEventListener('click', () => verifyOrder(o.order_id));

        } catch (err) {
            document.getElementById('detail-body').innerHTML = '<p class="text-center text-muted">Terjadi kesalahan saat memuat detail pesanan</p>';
        }
    }

    // ========== RECEIVE ITEM MODAL ==========
    function openReceiveModal(detailId, orderId, itemName, qtyOrdered, qtyReceived) {
        const remaining = parseFloat(qtyOrdered) - parseFloat(qtyReceived);

        const existing = document.getElementById('receive-modal');
        if (existing) existing.remove();

        const modal = document.createElement('div');
        modal.id        = 'receive-modal';
        modal.className = 'modal-overlay open';
        modal.innerHTML = `
            <div class="modal" style="max-width:400px;">
                <div class="modal-header">
                    <span class="modal-title">Terima Barang</span>
                    <button class="modal-close" id="receive-close">✕</button>
                </div>
                <div class="modal-body">
                    <p><strong>${itemName}</strong></p>
                    <p class="text-muted" style="font-size:0.85rem;">Dipesan: ${fmt.number(qtyOrdered)} | Sudah diterima: ${fmt.number(qtyReceived)} | Sisa: ${fmt.number(remaining)}</p>
                    <div class="form-group" style="margin-top:1rem;">
                        <label class="form-label">Jumlah Diterima *</label>
                        <input type="number" id="receive-qty" class="form-control"
                            step="0.01" min="0.01" max="${remaining}" placeholder="0" />
                    </div>
                </div>
                <div class="modal-footer">
                    <button class="btn btn-ghost" id="receive-cancel">Batal</button>
                    <button class="btn btn-primary" id="receive-save">Simpan</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);

        document.getElementById('receive-close').addEventListener('click',  () => modal.remove());
        document.getElementById('receive-cancel').addEventListener('click', () => modal.remove());
        document.getElementById('receive-save').addEventListener('click',   async () => {
            const qty = parseFloat(document.getElementById('receive-qty').value);
            if (!qty || qty <= 0) { toast.warning('Masukkan jumlah yang valid'); return; }
            if (qty > remaining)  { toast.warning(`Jumlah tidak boleh melebihi sisa (${remaining})`); return; }

            const res = await api.post(`/orders/${orderId}/receive`, {
                order_detail_id: detailId,
                qty_received:    qty
            });

            if (res?.success) {
                toast.success(`${qty} ${itemName} berhasil diterima`);
                modal.remove();
                openDetail(orderId);
            } else {
                toast.error(res?.message || 'Gagal menerima barang');
            }
        });
    }

    async function updateStatus(orderId, statusId) {
        const res = await api.patch(`/orders/${orderId}/status`, { order_status_id: statusId });
        if (res?.success) {
            toast.success('Status pesanan berhasil diperbarui');
            document.getElementById('detail-modal').classList.remove('open');
            loadOrders(currentPage);
        } else {
            toast.error(res?.message || 'Gagal memperbarui status pesanan');
        }
    }

    async function verifyOrder(orderId) {
        const res = await api.patch(`/orders/${orderId}/verify`);
        if (res?.success) {
            toast.success('Pesanan berhasil diverifikasi');
            document.getElementById('detail-modal').classList.remove('open');
            loadOrders(currentPage);
        } else {
            toast.error(res?.message || 'Gagal memverifikasi pesanan');
        }
    }

    // ========== CREATE ORDER ==========
    function openCreate() {
        document.getElementById('create-modal').classList.add('open');
    }

    function closeCreate() {
        document.getElementById('create-modal').classList.remove('open');
        document.getElementById('order-lines-container').innerHTML = '';
        document.getElementById('order-lines-info').style.display = 'block';
        lineCount = 0;
        document.getElementById('create-form').reset();
    }

    function addLine() {
        if (!allItems?.length) {
            toast.error('Tidak ada barang aktif. Tambahkan barang terlebih dahulu.');
            return;
        }

        lineCount++;
        const lineId = `line-${lineCount}`;
        const div    = document.createElement('div');
        div.id        = lineId;
        div.className = 'form-row';
        div.style.marginBottom = '0.5rem';
        div.innerHTML = `
            <div class="form-group" style="flex:2;">
                <select class="form-control line-item" required>
                    <option value="">Pilih barang…</option>
                    ${allItems.map(i => `
                        <option value="${i.item_id}">${i.item_name} — ${fmt.truncate(i.description || '', 30)}</option>
                    `).join('')}
                </select>
            </div>
            <div class="form-group">
                <input type="number" class="form-control line-qty" placeholder="Qty" step="0.01" min="0.01" required />
            </div>
            <div style="display:flex;align-items:center;padding-top:0.25rem;">
                <button type="button" class="btn btn-danger btn-sm"
                    onclick="document.getElementById('${lineId}').remove(); updateLineVisibility();">✕</button>
            </div>
        `;
        document.getElementById('order-lines-container').appendChild(div);
        updateLineVisibility();
    }

    function updateLineVisibility() {
        const lines = document.getElementById('order-lines-container').querySelectorAll('.form-row');
        document.getElementById('order-lines-info').style.display = lines.length === 0 ? 'block' : 'none';
    }

    async function createOrder() {
        const lines   = document.querySelectorAll('#order-lines-container .form-row');
        const details = [];
        let valid     = true;

        lines.forEach(line => {
            const item_id = line.querySelector('.line-item').value;
            const qty     = parseFloat(line.querySelector('.line-qty').value);
            if (!item_id || !qty || qty <= 0) { valid = false; return; }
            details.push({ item_id: parseInt(item_id), qty_ordered: qty });
        });

        if (!valid || !details.length) {
            toast.error('Lengkapi semua item pesanan dengan barang dan jumlah yang valid');
            return;
        }

        const approvalVal = document.getElementById('f-approval_id').value;
        const approval_id = approvalVal ? parseInt(approvalVal) : null;

        const payload = {
            supplier_id:         parseInt(document.getElementById('f-supplier_id').value)  || null,
            warehouse_id:        parseInt(document.getElementById('f-warehouse_id').value) || null,
            approval_id,
            delivery_start_date: document.getElementById('f-delivery_start').value,
            delivery_end_date:   document.getElementById('f-delivery_end').value,
            details,
        };

        if (!payload.supplier_id || !payload.warehouse_id || !payload.approval_id ||
            !payload.delivery_start_date || !payload.delivery_end_date) {
            toast.error('Lengkapi semua field yang diperlukan termasuk Penyetuju');
            return;
        }

        if (payload.delivery_end_date < payload.delivery_start_date) {
            toast.error('Tanggal selesai tidak boleh sebelum tanggal mulai');
            return;
        }

        const saveBtn = document.getElementById('create-save');
        saveBtn.disabled    = true;
        saveBtn.textContent = 'Menyimpan…';

        try {
            const res = await api.post('/orders', payload);
            if (res?.success) {
                toast.success(`Pesanan ${res.data?.order_number} berhasil dibuat`);
                closeCreate();
                loadOrders(1);
            } else {
                toast.error(res?.message || 'Gagal membuat pesanan');
            }
        } catch (err) {
            toast.error('Terjadi kesalahan saat membuat pesanan');
        } finally {
            saveBtn.disabled    = false;
            saveBtn.textContent = 'Buat Pesanan';
        }
    }

    // ========== SEMBUNYIKAN btn-add UNTUK STAFF ==========
    if (!canManage) {
        const btnAdd = document.getElementById('btn-add');
        if (btnAdd) btnAdd.style.display = 'none';
    }

    // ========== EVENT LISTENERS ==========
    document.getElementById('btn-add').addEventListener('click', openCreate);
    document.getElementById('create-close').addEventListener('click', closeCreate);
    document.getElementById('create-cancel').addEventListener('click', closeCreate);
    document.getElementById('create-save').addEventListener('click', createOrder);
    document.getElementById('btn-add-line').addEventListener('click', addLine);
    document.getElementById('detail-close').addEventListener('click', () => {
        document.getElementById('detail-modal').classList.remove('open');
    });
    document.getElementById('create-modal').addEventListener('click', e => {
        if (e.target === document.getElementById('create-modal')) closeCreate();
    });
    document.getElementById('detail-modal').addEventListener('click', e => {
        if (e.target === document.getElementById('detail-modal')) {
            document.getElementById('detail-modal').classList.remove('open');
        }
    });

    let searchTimer;
    document.getElementById('search-input').addEventListener('input', () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => loadOrders(1), 400);
    });
    document.getElementById('filter-status').addEventListener('change', () => loadOrders(1));

    // ========== INIT ==========
    await loadStatuses();
    await loadDropdowns();
    await loadOrders();
})();