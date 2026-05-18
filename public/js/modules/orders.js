/**
 * modules/orders.js
 * Purchase Orders Management — dengan fitur approval penyetuju
 */
(async () => {
    let currentPage = 1;
    let lineCount   = 0;
    let allItems    = [];
    let isLoadingDropdowns = false;

    const canManage   = Auth.hasRole('ADMIN', 'MGR');
    const currentUser = Auth.getUser();
    const currentUserId = currentUser?.user_id;

    // ============================================================
    // STATUS MAPS
    // ============================================================
    const statusMap = {
        'Open':               'Terbuka',
        'InTransit':          'Dalam Perjalanan',
        'Receiving Started':  'Penerimaan Dimulai',
        'Receiving Verified': 'Terverifikasi',
        'Cancelled':          'Dibatalkan',
        'Rejected':           'Ditolak',
    };

    // Badge approval_status
    function approvalStatusBadge(status) {
        const map = {
            'PENDING':  '<span class="badge badge-warning">⏳ Menunggu Persetujuan</span>',
            'APPROVED': '<span class="badge badge-success">✓ Disetujui</span>',
            'REJECTED': '<span class="badge badge-danger">✕ Ditolak</span>',
        };
        return map[status] || `<span class="badge badge-secondary">${status || '–'}</span>`;
    }

    // ============================================================
    // LOAD STATUSES (filter dropdown)
    // ============================================================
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

    // ============================================================
    // LOAD DROPDOWNS (supplier, warehouse, approver, items)
    // ============================================================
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

            const selApprover = document.getElementById('f-approval_id');
            if (selApprover) {
                while (selApprover.options.length > 1) selApprover.remove(1);
                (approversRes?.data || [])
                    .filter(u => parseInt(u.user_id) !== parseInt(currentUserId))
                    .forEach(u => {
                        const opt = document.createElement('option');
                        opt.value       = u.user_id;
                        opt.textContent = `${u.full_name} — ${u.role_name}`;
                        selApprover.appendChild(opt);
                    });
            }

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

    // ============================================================
    // HELPER: render nama + role sebagai dua baris kecil
    // ============================================================
    function renderNameRole(name, role) {
        if (!name) return '–';
        if (!role) return name;
        return `${name}<br><small class="text-muted" style="font-size:0.75rem;">${role}</small>`;
    }

    // ============================================================
    // HELPER: render kolom Barang (nama) dan Jumlah (qty) — terpisah
    // ============================================================
    const PREVIEW_COUNT = 2;

    function renderItemsName(orderId, itemsData) {
        if (!itemsData || itemsData.length === 0) {
            return `<span class="text-muted" style="font-size:0.8rem;">–</span>`;
        }

        const preview  = itemsData.slice(0, PREVIEW_COUNT);
        const overflow = itemsData.slice(PREVIEW_COUNT);
        const overflowNameId = `items-name-overflow-${orderId}`;

        let html = `<div style="min-width:120px;">`;
        preview.forEach(item => {
            html += `<div style="font-size:0.82rem;padding:0.18rem 0;line-height:1.4;
                white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:160px;"
                title="${item.item_name}">${item.item_name}</div>`;
        });

        if (overflow.length > 0) {
            html += `<div id="${overflowNameId}" style="display:none;">`;
            overflow.forEach(item => {
                html += `<div style="font-size:0.82rem;padding:0.18rem 0;line-height:1.4;
                    white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:160px;"
                    title="${item.item_name}">${item.item_name}</div>`;
            });
            html += `</div>
                <button type="button"
                    class="btn-toggle-items"
                    data-name-id="${overflowNameId}"
                    data-qty-id="items-qty-overflow-${orderId}"
                    data-count="${overflow.length}"
                    style="background:none;border:none;padding:0.1rem 0;cursor:pointer;
                        color:var(--color-primary,#3b82f6);font-size:0.74rem;font-weight:500;
                        text-decoration:underline;text-underline-offset:2px;">
                    +${overflow.length} lainnya
                </button>`;
        }

        html += `</div>`;
        return html;
    }

    function renderItemsQty(orderId, itemsData) {
        if (!itemsData || itemsData.length === 0) {
            return `<span class="text-muted" style="font-size:0.8rem;">–</span>`;
        }

        const preview  = itemsData.slice(0, PREVIEW_COUNT);
        const overflow = itemsData.slice(PREVIEW_COUNT);
        const overflowQtyId = `items-qty-overflow-${orderId}`;

        let html = `<div style="min-width:60px;text-align:right;">`;
        preview.forEach(item => {
            html += `<div style="font-size:0.82rem;padding:0.18rem 0;line-height:1.4;
                font-weight:600;">${fmt.number(item.qty_ordered)}</div>`;
        });

        if (overflow.length > 0) {
            html += `<div id="${overflowQtyId}" style="display:none;">`;
            overflow.forEach(item => {
                html += `<div style="font-size:0.82rem;padding:0.18rem 0;line-height:1.4;
                    font-weight:600;">${fmt.number(item.qty_ordered)}</div>`;
            });
            html += `</div>
                <div style="height:1.5rem;"></div>`;
        }

        html += `</div>`;
        return html;
    }

    const orderItemsCache = {};

    // ============================================================
    // FETCH & RENDER ITEMS UNTUK SATU BARIS TABEL (2 sel terpisah)
    // ============================================================
    async function loadRowItems(orderId, nameCell, qtyCell) {
        if (orderItemsCache[orderId] !== undefined) {
            nameCell.innerHTML = renderItemsName(orderId, orderItemsCache[orderId]);
            qtyCell.innerHTML  = renderItemsQty(orderId, orderItemsCache[orderId]);
            bindToggleButtons(nameCell);
            return;
        }

        try {
            const res = await api.get(`/orders/${orderId}/items`);
            const items = res?.success ? (res.data || []) : [];
            orderItemsCache[orderId] = items;
            nameCell.innerHTML = renderItemsName(orderId, items);
            qtyCell.innerHTML  = renderItemsQty(orderId, items);
            bindToggleButtons(nameCell);
        } catch {
            nameCell.innerHTML = `<span class="text-muted" style="font-size:0.78rem;">–</span>`;
            qtyCell.innerHTML  = `<span class="text-muted" style="font-size:0.78rem;">–</span>`;
        }
    }

    function bindToggleButtons(container) {
        container.querySelectorAll('.btn-toggle-items').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const nameOverflow = document.getElementById(btn.dataset.nameId);
                const qtyOverflow  = document.getElementById(btn.dataset.qtyId);
                if (!nameOverflow) return;
                const isHidden = nameOverflow.style.display === 'none';
                nameOverflow.style.display = isHidden ? 'block' : 'none';
                if (qtyOverflow) qtyOverflow.style.display = isHidden ? 'block' : 'none';
                btn.textContent = isHidden
                    ? 'Sembunyikan'
                    : `+${btn.dataset.count} lainnya`;
            });
        });
    }

    // ============================================================
    // LOAD ORDERS TABLE
    // ============================================================
    async function loadOrders(page = 1) {
        currentPage = page;
        const search   = document.getElementById('search-input').value.trim();
        const statusId = document.getElementById('filter-status').value;
        const tbody    = document.getElementById('orders-tbody');
        tbody.innerHTML = '<tr><td colspan="13" class="loading-text">Memuat…</td></tr>';

        try {
            const res = await api.getWithParams('/orders', { page, limit: 15, search, order_status_id: statusId });

            if (!res?.success) {
                tbody.innerHTML = '<tr><td colspan="13" class="text-center text-muted">Gagal memuat pesanan</td></tr>';
                return;
            }

            if (!res.data.length) { renderEmptyTable('orders-tbody', 13); return; }

            const offset = (res.pagination.page - 1) * res.pagination.limit;

            tbody.innerHTML = res.data.map((o, i) => {
                const isDesignatedApprover = canManage &&
                    parseInt(o.approval_id) === parseInt(currentUserId);

                // Tombol hapus muncul untuk:
                // - Status Open (1) yang belum disetujui
                // - Status Receiving Verified (4)
                // - Status Rejected (6)
                const canDelete = canManage && (
                    (o.order_status_id === 1 && o.approval_status !== 'APPROVED') ||
                    o.order_status_id === 4 ||
                    o.order_status_id === 6
                );

                return `
                <tr>
                    <td class="text-muted">${offset + i + 1}</td>
                    <td><strong>${o.order_number}</strong></td>
                    <td>${o.supplier_name}</td>
                    <td>${o.warehouse_name}</td>
                    <td class="order-items-name-cell" data-order-id="${o.order_id}">
                        <span class="text-muted" style="font-size:0.78rem;">Memuat…</span>
                    </td>
                    <td class="order-items-qty-cell text-right" data-order-id="${o.order_id}">
                        <span class="text-muted" style="font-size:0.78rem;">…</span>
                    </td>
                    <td>${fmt.date(o.delivery_start_date)}</td>
                    <td>${fmt.date(o.delivery_end_date)}</td>
                    <td>${fmt.orderStatusBadge(o.status_name)}</td>
                    <td>${approvalStatusBadge(o.approval_status)}</td>
                    <td>${renderNameRole(o.approver_name, o.approver_role)}</td>
                    <td>${renderNameRole(o.created_by, o.created_role)}</td>
                    <td>
                        <div class="flex gap-sm">
                            <button class="btn btn-ghost btn-sm btn-detail"
                                data-id="${o.order_id}">🔍 Detail</button>
                            ${isDesignatedApprover && o.approval_status === 'PENDING' && o.order_status_id === 1 ? `
                                <button class="btn btn-success btn-sm btn-approve-order"
                                    data-id="${o.order_id}"
                                    data-num="${o.order_number}">
                                    ✓ Setujui
                                </button>
                                <button class="btn btn-danger btn-sm btn-reject-order"
                                    data-id="${o.order_id}"
                                    data-num="${o.order_number}">
                                    ✕ Tolak
                                </button>
                            ` : ''}
                            ${canDelete ? `
                                <button class="btn btn-danger btn-sm btn-del"
                                    data-id="${o.order_id}">🗑 Hapus</button>
                            ` : ''}
                        </div>
                    </td>
                </tr>`;
            }).join('');

            document.querySelectorAll('.btn-detail').forEach(btn =>
                btn.addEventListener('click', () => openDetail(btn.dataset.id))
            );
            document.querySelectorAll('.btn-approve-order').forEach(btn =>
                btn.addEventListener('click', () => approveOrder(btn.dataset.id, btn.dataset.num))
            );
            document.querySelectorAll('.btn-reject-order').forEach(btn =>
                btn.addEventListener('click', () => openRejectModal(btn.dataset.id, btn.dataset.num))
            );
            document.querySelectorAll('.btn-del').forEach(btn =>
                btn.addEventListener('click', () => deleteOrder(btn.dataset.id))
            );

            document.querySelectorAll('.order-items-name-cell').forEach(nameCell => {
                const orderId = nameCell.dataset.orderId;
                const qtyCell = document.querySelector(`.order-items-qty-cell[data-order-id="${orderId}"]`);
                loadRowItems(orderId, nameCell, qtyCell);
            });

            renderPagination('orders-pagination', res.pagination, loadOrders);
        } catch (err) {
            tbody.innerHTML = '<tr><td colspan="13" class="text-center text-muted">Terjadi kesalahan saat memuat pesanan</td></tr>';
        }
    }

    // ============================================================
    // DELETE ORDER
    // ============================================================
    async function deleteOrder(id) {
        if (!confirmAction('Hapus pesanan ini? Tindakan ini tidak dapat dibatalkan.')) return;
        const res = await api.delete(`/orders/${id}`);
        if (res?.success) {
            delete orderItemsCache[id];
            toast.success('Pesanan berhasil dihapus');
            loadOrders(currentPage);
        }
        else toast.error(res?.message || 'Gagal menghapus pesanan');
    }

    // ============================================================
    // APPROVE ORDER
    // ============================================================
    async function approveOrder(orderId, orderNumber) {
        if (!confirmAction(`Setujui pesanan ${orderNumber}?\nSetelah disetujui, status akan otomatis berubah menjadi Dalam Perjalanan.`)) return;

        const res = await api.patch(`/orders/${orderId}/approve`, {});
        if (res?.success) {
            toast.success(res.message || `Pesanan ${orderNumber} berhasil disetujui`);
            loadOrders(currentPage);
        } else {
            toast.error(res?.message || 'Gagal menyetujui pesanan');
        }
    }

    // ============================================================
    // REJECT ORDER — modal dengan input alasan
    // ============================================================
    function openRejectModal(orderId, orderNumber) {
        const existing = document.getElementById('reject-modal');
        if (existing) existing.remove();

        const modal = document.createElement('div');
        modal.id        = 'reject-modal';
        modal.className = 'modal-overlay open';
        modal.innerHTML = `
            <div class="modal" style="max-width:440px;">
                <div class="modal-header">
                    <span class="modal-title">Tolak Pesanan</span>
                    <button class="modal-close" id="reject-close">✕</button>
                </div>
                <div class="modal-body">
                    <p style="margin-bottom:0.75rem;">
                        Anda akan menolak pesanan <strong>${orderNumber}</strong>.
                    </p>
                    <div class="form-group">
                        <label class="form-label">Alasan Penolakan *</label>
                        <textarea id="reject-reason" class="form-control" rows="3"
                            placeholder="Masukkan alasan penolakan…"></textarea>
                    </div>
                </div>
                <div class="modal-footer">
                    <button class="btn btn-ghost" id="reject-cancel">Batal</button>
                    <button class="btn btn-danger" id="reject-confirm">Tolak Pesanan</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);

        const closeModal = () => modal.remove();

        document.getElementById('reject-close').addEventListener('click', closeModal);
        document.getElementById('reject-cancel').addEventListener('click', closeModal);
        modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });

        document.getElementById('reject-confirm').addEventListener('click', async () => {
            const reason = document.getElementById('reject-reason').value.trim();
            if (!reason) { toast.warning('Alasan penolakan wajib diisi'); return; }

            const btn       = document.getElementById('reject-confirm');
            btn.disabled    = true;
            btn.textContent = 'Menolak…';

            const res = await api.patch(`/orders/${orderId}/reject`, { reject_reason: reason });

            btn.disabled    = false;
            btn.textContent = 'Tolak Pesanan';

            if (res?.success) {
                toast.success(res.message || `Pesanan ${orderNumber} telah ditolak`);
                closeModal();
                loadOrders(currentPage);
            } else {
                toast.error(res?.message || 'Gagal menolak pesanan');
            }
        });
    }

    // ============================================================
    // OPEN DETAIL MODAL
    // ============================================================
    async function openDetail(id) {
        document.getElementById('detail-modal').classList.add('open');
        document.getElementById('detail-body').innerHTML = '<p class="loading-text">Memuat…</p>';
        document.getElementById('detail-footer').innerHTML = '';

        try {
            const res = await api.get(`/orders/${id}`);
            if (!res?.success) {
                document.getElementById('detail-body').innerHTML =
                    '<p class="text-center text-muted">Gagal memuat detail pesanan</p>';
                return;
            }

            const o = res.data;
            document.getElementById('detail-modal-title').textContent = `Pesanan: ${o.order_number}`;

            const isDesignatedApprover = canManage &&
                parseInt(o.approval_id) === parseInt(currentUserId);

            document.getElementById('detail-body').innerHTML = `
                <div class="form-row" style="margin-bottom:1rem;">
                    <div><label class="form-label">Supplier</label><p>${o.supplier_name}</p></div>
                    <div><label class="form-label">Gudang</label><p>${o.warehouse_name}</p></div>
                    <div><label class="form-label">Status Pesanan</label><p>${fmt.orderStatusBadge(o.status_name)}</p></div>
                </div>
                <div class="form-row" style="margin-bottom:1rem;">
                    <div><label class="form-label">Mulai Pengiriman</label><p>${fmt.date(o.delivery_start_date)}</p></div>
                    <div><label class="form-label">Selesai Pengiriman</label><p>${fmt.date(o.delivery_end_date)}</p></div>
                    <div>
                        <label class="form-label">Dibuat Oleh</label>
                        <p>${o.created_by || '–'}${o.created_role ? `<br><small class="text-muted">${o.created_role}</small>` : ''}</p>
                    </div>
                </div>
                <div class="form-row" style="margin-bottom:1rem;">
                    <div>
                        <label class="form-label">Penyetuju</label>
                        <p>${o.approver_name || '–'}${o.approver_role ? `<br><small class="text-muted">${o.approver_role}</small>` : ''}</p>
                    </div>
                    <div>
                        <label class="form-label">Status Persetujuan</label>
                        <p>${approvalStatusBadge(o.approval_status)}</p>
                    </div>
                    <div>
                        <label class="form-label">Diproses Oleh</label>
                        <p>${o.approved_by_name || '–'}${o.approved_by_role ? `<br><small class="text-muted">${o.approved_by_role}</small>` : ''}</p>
                    </div>
                </div>
                ${o.approved_at ? `
                <div class="form-row" style="margin-bottom:1rem;">
                    <div>
                        <label class="form-label">Tanggal Diproses</label>
                        <p>${fmt.datetime(o.approved_at)}</p>
                    </div>
                </div>` : ''}
                ${o.approval_status === 'REJECTED' && o.reject_reason ? `
                <div style="background:#fee2e2;border:1px solid #fecaca;border-radius:8px;padding:0.75rem 1rem;margin-bottom:1rem;">
                    <label class="form-label" style="color:#991b1b;">Alasan Penolakan</label>
                    <p style="color:#991b1b;margin:0;">${o.reject_reason}</p>
                </div>` : ''}
                <hr class="divider" />
                <strong style="font-size:0.85rem;display:block;margin-bottom:0.75rem;">Daftar Barang Dipesan</strong>
                <div class="table-wrapper">
                    <table>
                        <thead>
                            <tr>
                                <th>Barang</th>
                                <th class="text-right">Stok Tersedia</th>
                                <th class="text-right">Dipesan</th>
                                <th class="text-right">Diterima</th>
                                <th>Terakhir Diterima</th>
                                ${o.order_status_id === 3 && canManage ? '<th>Aksi</th>' : ''}
                            </tr>
                        </thead>
                        <tbody>
                            ${(o.details || []).map(d => `
                                <tr>
                                    <td><strong>${d.item_name}</strong>
                                        ${d.description ? `<br><small class="text-muted">${fmt.truncate(d.description, 30)}</small>` : ''}
                                    </td>
                                    <td class="text-right">
                                        <span class="${parseFloat(d.on_hand_qty) <= 0 ? 'text-danger' : ''}">${fmt.number(d.on_hand_qty || 0)}</span>
                                    </td>
                                    <td class="text-right"><strong>${fmt.number(d.qty_ordered)}</strong></td>
                                    <td class="text-right">${fmt.number(d.qty_received || 0)}</td>
                                    <td class="text-muted">${fmt.datetime(d.last_receive_dttm)}</td>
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

            // ---- Footer buttons ----
            const footer = document.getElementById('detail-footer');
            footer.innerHTML = '';

            if (isDesignatedApprover && o.approval_status === 'PENDING' && o.order_status_id === 1) {
                footer.innerHTML += `
                    <button class="btn btn-success" id="detail-btn-approve">✓ Setujui Pesanan</button>
                    <button class="btn btn-danger"  id="detail-btn-reject">✕ Tolak Pesanan</button>
                `;
            }

            if (o.order_status_id === 2 && canManage && o.approval_status === 'APPROVED') {
                footer.innerHTML += `<button class="btn btn-warning" id="btn-start-receive">Mulai Penerimaan</button>`;
            }
            if (o.order_status_id === 3 && canManage) {
                footer.innerHTML += `<button class="btn btn-primary" id="btn-verify">Verifikasi Penerimaan</button>`;
            }

            // Tombol hapus di footer detail — muncul untuk status Verified (4) dan Rejected (6)
            if ((o.order_status_id === 4 || o.order_status_id === 6) && canManage) {
                footer.innerHTML += `
                    <button class="btn btn-danger" id="detail-btn-delete">🗑 Hapus Pesanan</button>
                `;
            }

            document.getElementById('detail-btn-approve')?.addEventListener('click', async () => {
                if (!confirmAction(`Setujui pesanan ${o.order_number}?\nStatus akan otomatis berubah menjadi Dalam Perjalanan.`)) return;
                const r = await api.patch(`/orders/${o.order_id}/approve`, {});
                if (r?.success) {
                    toast.success(r.message || 'Pesanan berhasil disetujui');
                    document.getElementById('detail-modal').classList.remove('open');
                    loadOrders(currentPage);
                } else {
                    toast.error(r?.message || 'Gagal menyetujui pesanan');
                }
            });

            document.getElementById('detail-btn-reject')?.addEventListener('click', () => {
                document.getElementById('detail-modal').classList.remove('open');
                openRejectModal(o.order_id, o.order_number);
            });

            document.getElementById('btn-start-receive')?.addEventListener('click',
                () => updateStatus(o.order_id, 3)
            );
            document.getElementById('btn-verify')?.addEventListener('click',
                () => verifyOrder(o.order_id)
            );

            document.getElementById('detail-btn-delete')?.addEventListener('click', async () => {
                if (!confirmAction(`Hapus pesanan ${o.order_number}?\nTindakan ini tidak dapat dibatalkan.`)) return;
                const r = await api.delete(`/orders/${o.order_id}`);
                if (r?.success) {
                    delete orderItemsCache[o.order_id];
                    toast.success('Pesanan berhasil dihapus');
                    document.getElementById('detail-modal').classList.remove('open');
                    loadOrders(currentPage);
                } else {
                    toast.error(r?.message || 'Gagal menghapus pesanan');
                }
            });

        } catch (err) {
            document.getElementById('detail-body').innerHTML =
                '<p class="text-center text-muted">Terjadi kesalahan saat memuat detail pesanan</p>';
        }
    }

    // ============================================================
    // RECEIVE ITEM MODAL
    // ============================================================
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
                    <p class="text-muted" style="font-size:0.85rem;">
                        Dipesan: ${fmt.number(qtyOrdered)} &nbsp;|&nbsp;
                        Sudah diterima: ${fmt.number(qtyReceived)} &nbsp;|&nbsp;
                        Sisa: ${fmt.number(remaining)}
                    </p>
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

        document.getElementById('receive-save').addEventListener('click', async () => {
            const qty = parseFloat(document.getElementById('receive-qty').value);
            if (!qty || qty <= 0) { toast.warning('Masukkan jumlah yang valid'); return; }
            if (qty > remaining)  { toast.warning(`Jumlah tidak boleh melebihi sisa (${remaining})`); return; }

            const res = await api.post(`/orders/${orderId}/receive`, {
                order_detail_id: detailId,
                qty_received:    qty
            });

            if (res?.success) {
                delete orderItemsCache[orderId];
                toast.success(`${qty} ${itemName} berhasil diterima`);
                modal.remove();
                openDetail(orderId);
            } else {
                toast.error(res?.message || 'Gagal menerima barang');
            }
        });
    }

    // ============================================================
    // UPDATE STATUS (untuk status 3, 4, 5)
    // ============================================================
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

    // ============================================================
    // CREATE ORDER MODAL
    // ============================================================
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

    // ============================================================
    // VALIDASI STOK ITEM
    // ============================================================
    function checkItemStock(itemId, qtyOrdered = null) {
        const item = allItems.find(i => String(i.item_id) === String(itemId));
        if (!item) return null;

        const onHand    = parseFloat(item.on_hand_qty ?? 0);
        const maxStock  = parseFloat(item.max_stock   ?? 0);
        const remaining = maxStock - onHand;

        if (onHand >= maxStock) {
            return `"${item.item_name}" tidak dapat dipesan — stok tersedia (${fmt.number(onHand)}) sudah mencapai batas maksimum (${fmt.number(maxStock)}).`;
        }

        if (qtyOrdered !== null && qtyOrdered > remaining) {
            return `Jumlah pesanan (${fmt.number(qtyOrdered)}) melebihi sisa kapasitas "${item.item_name}" — sisa: ${fmt.number(remaining)} (maks: ${fmt.number(maxStock)}, tersedia: ${fmt.number(onHand)}).`;
        }

        return null;
    }

    // ============================================================
    // TAMBAH BARIS PESANAN — dengan info stok
    // ============================================================
    function addLine() {
        if (!allItems?.length) {
            toast.error('Tidak ada barang aktif. Tambahkan barang terlebih dahulu.');
            return;
        }

        lineCount++;
        const lineId = `line-${lineCount}`;
        const div    = document.createElement('div');
        div.id        = lineId;
        div.className = 'order-line-row';
        div.style.cssText = 'display:grid;grid-template-columns:2fr 1fr auto;gap:0.5rem;margin-bottom:0.5rem;align-items:start;';

        div.innerHTML = `
            <div class="form-group" style="margin-bottom:0;">
                <select class="form-control line-item" required>
                    <option value="">— Pilih Barang —</option>
                    ${allItems.map(i => {
                        const onHand   = parseFloat(i.on_hand_qty ?? 0);
                        const maxStock = parseFloat(i.max_stock   ?? 0);
                        const sisa     = maxStock - onHand;
                        const disabled = onHand >= maxStock ? 'disabled' : '';
                        return `<option value="${i.item_id}" ${disabled}
                            data-onhand="${onHand}"
                            data-max="${maxStock}"
                            data-sisa="${sisa}">
                            ${i.item_name}${disabled ? ' (Stok Penuh)' : ''}
                        </option>`;
                    }).join('')}
                </select>
                <div class="line-stock-info" style="font-size:0.78rem;color:#6b7280;margin-top:0.25rem;min-height:1rem;"></div>
            </div>
            <div class="form-group" style="margin-bottom:0;">
                <input type="number" class="form-control line-qty"
                    placeholder="Qty" step="1" min="1" required />
            </div>
            <div style="display:flex;align-items:center;padding-top:0.25rem;">
                <button type="button" class="btn btn-danger btn-sm"
                    onclick="document.getElementById('${lineId}').remove(); updateLineVisibility();">✕</button>
            </div>
        `;

        document.getElementById('order-lines-container').appendChild(div);

        const selectEl    = div.querySelector('.line-item');
        const qtyEl       = div.querySelector('.line-qty');
        const stockInfoEl = div.querySelector('.line-stock-info');

        selectEl.addEventListener('change', function () {
            qtyEl.value = '';

            const opt      = this.options[this.selectedIndex];
            const onHand   = parseFloat(opt.dataset.onhand ?? 0);
            const maxStock = parseFloat(opt.dataset.max    ?? 0);
            const sisa     = parseFloat(opt.dataset.sisa   ?? 0);

            if (!this.value) {
                stockInfoEl.textContent = '';
                return;
            }

            if (onHand >= maxStock) {
                stockInfoEl.innerHTML = `<span style="color:#ef4444;">Stok penuh (${fmt.number(onHand)} / ${fmt.number(maxStock)})</span>`;
                this.value = '';
                return;
            }

            stockInfoEl.innerHTML = `
                Tersedia: <strong>${fmt.number(onHand)}</strong> &nbsp;|&nbsp;
                Maks: <strong>${fmt.number(maxStock)}</strong> &nbsp;|&nbsp;
                Sisa kapasitas: <strong style="color:#10b981;">${fmt.number(sisa)}</strong>
            `;

            const errMsg = checkItemStock(this.value);
            if (errMsg) {
                toast.error(errMsg);
                this.value = '';
                stockInfoEl.textContent = '';
            }
        });

        qtyEl.addEventListener('input', function () {
            const itemId = selectEl.value;
            if (!itemId) {
                toast.warning('Pilih barang terlebih dahulu');
                this.value = '';
                return;
            }

            const qty = parseFloat(this.value);
            if (!qty || qty <= 0) return;

            const errMsg = checkItemStock(itemId, qty);
            if (errMsg) {
                toast.error(errMsg);
                this.value = '';
            }
        });

        updateLineVisibility();
    }

    function updateLineVisibility() {
        const lines = document.getElementById('order-lines-container').querySelectorAll('.order-line-row');
        document.getElementById('order-lines-info').style.display = lines.length === 0 ? 'block' : 'none';
    }

    // ============================================================
    // CREATE ORDER — submit
    // ============================================================
    async function createOrder() {
        const lines   = document.querySelectorAll('#order-lines-container .order-line-row');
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

        const itemIds   = details.map(d => d.item_id);
        const uniqueIds = new Set(itemIds);
        if (uniqueIds.size !== itemIds.length) {
            toast.error('Terdapat barang yang sama dalam daftar pesanan. Gunakan satu baris per barang.');
            return;
        }

        for (const d of details) {
            const errMsg = checkItemStock(d.item_id, d.qty_ordered);
            if (errMsg) { toast.error(errMsg); return; }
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
                toast.success(res.message || `Pesanan ${res.data?.order_number} berhasil dibuat`);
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

    // ============================================================
    // EVENT LISTENERS
    // ============================================================
    const btnAdd = document.getElementById('btn-add');
    if (btnAdd) {
        if (!canManage) {
            btnAdd.style.display = 'none';
        } else {
            btnAdd.addEventListener('click', openCreate);
        }
    }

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

    // ============================================================
    // INIT
    // ============================================================
    await loadStatuses();
    await loadDropdowns();
    await loadOrders();
})();