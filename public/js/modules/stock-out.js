/**
 * public/js/modules/stock-out.js
 * Logika halaman Pengeluaran Barang
 *
 * Alur status:
 *   PENDING → (Setujui) → IN_TRANSIT → (Tandai Terkirim) → DELIVERED → (Hapus)
 *   PENDING → (Tolak)   → REJECTED   → (Hapus)
 *   PENDING → (Batal)   → CANCELLED  → (Hapus)
 *
 * Aturan tombol:
 *   ✓ Setujui  : hanya penyetuju yang ditunjuk, status PENDING
 *   ✗ Tolak    : hanya penyetuju yang ditunjuk, status PENDING
 *   ✕ Batal    : siapa saja (non-penyetuju), status PENDING
 *   Terkirim: siapa saja, status IN_TRANSIT
 *   Hapus   : siapa saja, status DELIVERED / REJECTED / CANCELLED
 *
 * Pembuat tidak bisa memilih dirinya sendiri sebagai penyetuju.
 *
 * Catatan: kolom reject_reason tidak ada di DB, kedua alasan
 * (tolak & batal) disimpan di kolom cancel_reason.
 */
(async () => {
    let currentPage        = 1;
    let selectedStockOutId = null;

    const canApprove = Auth.hasRole('ADMIN', 'MGR');
    const canCreate  = Auth.hasRole('ADMIN', 'MGR', 'STAFF');

    const currentUser   = Auth.getUser();
    const currentUserId = currentUser?.user_id;

    // ============================================================
    // INISIALISASI AWAL
    // ============================================================

    await loadSummary();
    await loadApproverOptions();
    await loadItemOptions();
    await loadStoreOptions();
    await loadStockOut(1);

    // ============================================================
    // FUNGSI LOAD DATA
    // ============================================================

    async function loadSummary() {
        if (!canApprove) {
            document.getElementById('stats-grid').style.display = 'none';
            return;
        }
        const res = await api.get('/stock-out/summary');
        if (res?.success && res.data) {
            document.getElementById('stat-total').textContent    = res.data.total_transaksi || 0;
            document.getElementById('stat-pending').textContent  = res.data.pending || 0;
            document.getElementById('stat-approved').textContent = res.data.in_transit || 0;
            document.getElementById('stat-qty').textContent      = fmt.number(res.data.total_qty_keluar || 0);
        }
    }

    /**
     * Muat opsi penyetuju.
     * Filter: user yang sedang login TIDAK muncul di daftar penyetuju
     * sehingga pembuat tidak bisa memilih dirinya sendiri.
     */
    async function loadApproverOptions() {
        const res = await api.get('/users/approvers');
        if (!res?.success) return;

        const select = document.getElementById('so-approval_id');
        select.innerHTML = '<option value="">— Pilih Penyetuju —</option>';

        const filtered = (res.data || []).filter(
            user => parseInt(user.user_id) !== parseInt(currentUserId)
        );

        filtered.forEach(user => {
            const opt       = document.createElement('option');
            opt.value       = user.user_id;
            opt.textContent = `${user.full_name} (${user.role_name})`;
            select.appendChild(opt);
        });
    }

    async function loadItemOptions() {
        const res = await api.getWithParams('/inventory', { limit: 100, status: 'A' });
        if (!res?.success) return;

        const select = document.getElementById('so-item_id');
        select.innerHTML = '<option value="">— Pilih Barang —</option>';

        const activeItems = (res.data || []).filter(inv => inv.status === 'A');
        activeItems.forEach(inv => {
            const opt       = document.createElement('option');
            opt.value       = inv.item_id;
            opt.textContent = `${inv.item_name} (Stok: ${fmt.number(inv.on_hand_qty)})`;
            opt.dataset.qty = inv.on_hand_qty;
            select.appendChild(opt);
        });
    }

    async function loadStoreOptions() {
        const res = await api.getWithParams('/stores', { limit: 100 });
        if (!res?.success) return;

        const select = document.getElementById('so-store_id');
        select.innerHTML = '<option value="">— Pilih Toko —</option>';

        const activeStores = (res.data || []).filter(s => s.status === 'A');
        activeStores.forEach(store => {
            const opt       = document.createElement('option');
            opt.value       = store.store_id;
            opt.textContent = `${store.store_name} (${store.store_code})`;
            select.appendChild(opt);
        });
    }

    async function loadStockOut(page = 1) {
        currentPage = page;
        const search = document.getElementById('search-input').value.trim();
        const status = document.getElementById('filter-status').value;
        const tbody  = document.getElementById('stockout-tbody');

        tbody.innerHTML = '<tr><td colspan="10" class="loading-text">Memuat…</td></tr>';

        const params = { page, limit: 15, search };
        if (status) params.status = status;

        const res = await api.getWithParams('/stock-out', params);

        if (!res?.success) {
            tbody.innerHTML = '<tr><td colspan="10" class="text-center text-muted">Gagal memuat data</td></tr>';
            return;
        }

        if (!res.data || res.data.length === 0) {
            tbody.innerHTML = '<tr><td colspan="10" class="text-center text-muted">Belum ada data pengeluaran</td></tr>';
            renderPagination('stockout-pagination', res.pagination, loadStockOut);
            return;
        }

        const offset = (res.pagination.page - 1) * res.pagination.limit;

        tbody.innerHTML = res.data.map((so, i) => {
            // Tombol Setujui & Tolak hanya untuk penyetuju yang ditunjuk
            const isDesignatedApprover = canApprove &&
                parseInt(so.approval_id) === parseInt(currentUserId);

            // Status terminal yang boleh dihapus — sesuai controller:
            // DELIVERED, REJECTED, CANCELLED
            const isDeletable = ['DELIVERED', 'REJECTED', 'CANCELLED'].includes(so.status);

            return `
                <tr>
                    <td class="text-muted">${offset + i + 1}</td>
                    <td><strong>${so.out_number}</strong></td>
                    <td>${so.item_name}</td>
                    <td>${so.store_name}</td>
                    <td class="text-right"><strong>${fmt.number(so.qty_out)}</strong></td>
                    <td>${renderStatusBadge(so.status)}</td>
                    <td>${so.approver ? `<span style="display:flex;flex-direction:column;gap:1px;"><span>${so.approver}</span><small style="color:#9ca3af;font-size:0.75rem;">${so.approver_role || '—'}</small></span>` : '—'}</td>
                    <td>${so.created_by ? `<span style="display:flex;flex-direction:column;gap:1px;"><span>${so.created_by}</span><small style="color:#9ca3af;font-size:0.75rem;">${so.created_role || '—'}</small></span>` : '—'}</td>
                    <td class="text-muted">${so.created_at ? fmt.datetime(so.created_at) : '—'}</td>
                    <td>
                        <div class="flex gap-sm">
                            <button class="btn btn-ghost btn-sm btn-detail"
                                data-id="${so.stock_out_id}">
                                🔍 Detail
                            </button>
                            ${isDesignatedApprover && so.status === 'PENDING' ? `
                            <button class="btn btn-success btn-sm btn-approve"
                                data-id="${so.stock_out_id}"
                                data-num="${so.out_number}">
                                ✓ Setujui
                            </button>
                            <button class="btn btn-danger btn-sm btn-reject"
                                data-id="${so.stock_out_id}"
                                data-num="${so.out_number}">
                                ✕ Tolak
                            </button>` : ''}
                            ${so.status === 'IN_TRANSIT' ? `
                            <button class="btn btn-primary btn-sm btn-deliver"
                                data-id="${so.stock_out_id}"
                                data-num="${so.out_number}">
                                🚚 Terkirim
                            </button>` : ''}
                            ${so.status === 'PENDING' && !isDesignatedApprover ? `
                            <button class="btn btn-danger btn-sm btn-cancel-so-action"
                                data-id="${so.stock_out_id}"
                                data-num="${so.out_number}">
                                ✕ Batal
                            </button>` : ''}
                            ${isDeletable ? `
                            <button class="btn btn-danger btn-sm btn-delete"
                                data-id="${so.stock_out_id}"
                                data-num="${so.out_number}">
                                🗑 Hapus
                            </button>` : ''}
                        </div>
                    </td>
                </tr>
            `;
        }).join('');

        tbody.querySelectorAll('.btn-detail').forEach(btn => {
            btn.addEventListener('click', () => openDetailModal(btn.dataset.id));
        });
        tbody.querySelectorAll('.btn-approve').forEach(btn => {
            btn.addEventListener('click', () => approveStockOut(btn.dataset.id, btn.dataset.num));
        });
        tbody.querySelectorAll('.btn-reject').forEach(btn => {
            btn.addEventListener('click', () => openRejectModal(btn.dataset.id, btn.dataset.num));
        });
        tbody.querySelectorAll('.btn-deliver').forEach(btn => {
            btn.addEventListener('click', () => deliverStockOut(btn.dataset.id, btn.dataset.num));
        });
        tbody.querySelectorAll('.btn-cancel-so-action').forEach(btn => {
            btn.addEventListener('click', () => openCancelModal(btn.dataset.id, btn.dataset.num));
        });
        tbody.querySelectorAll('.btn-delete').forEach(btn => {
            btn.addEventListener('click', () => deleteStockOut(btn.dataset.id, btn.dataset.num));
        });

        renderPagination('stockout-pagination', res.pagination, loadStockOut);
    }

    // ============================================================
    // HELPER: Render Badge Status
    // FIX: Menggunakan inline style agar badge selalu tampil
    // meskipun CSS class badge-* tidak terdefinisi di stylesheet.
    // ============================================================

    function renderStatusBadge(status) {
        // Normalisasi: trim whitespace, uppercase, handle null/undefined
        const normalized = (status || '').toString().trim().toUpperCase();

        const map = {
            'PENDING': {
                label: 'Menunggu',
                style: 'display:inline-block;padding:2px 10px;border-radius:999px;font-size:0.78rem;font-weight:600;background:#f59e0b;color:#fff;'
            },
            'IN_TRANSIT': {
                label: 'Dalam Perjalanan',
                style: 'display:inline-block;padding:2px 10px;border-radius:999px;font-size:0.78rem;font-weight:600;background:#3b82f6;color:#fff;'
            },
            'DELIVERED': {
                label: 'Terkirim',
                style: 'display:inline-block;padding:2px 10px;border-radius:999px;font-size:0.78rem;font-weight:600;background:#22c55e;color:#fff;'
            },
            'REJECTED': {
                label: 'Ditolak',
                style: 'display:inline-block;padding:2px 10px;border-radius:999px;font-size:0.78rem;font-weight:600;background:#ef4444;color:#fff;'
            },
            'CANCELLED': {
                label: 'Dibatalkan',
                style: 'display:inline-block;padding:2px 10px;border-radius:999px;font-size:0.78rem;font-weight:600;background:#6b7280;color:#fff;'
            },
        };

        const config = map[normalized];
        if (config) {
            return `<span style="${config.style}">${config.label}</span>`;
        }

        // Fallback: tampilkan nilai asli agar mudah debug, atau '?' jika kosong/null
        const displayValue = normalized || '?';
        return `<span style="display:inline-block;padding:2px 10px;border-radius:999px;font-size:0.78rem;font-weight:600;background:#6b7280;color:#fff;">${displayValue}</span>`;
    }

    // ============================================================
    // MODAL: BUAT PENGELUARAN BARU
    // ============================================================

    function openCreateModal() {
        document.getElementById('so-approval_id').value = '';
        document.getElementById('so-item_id').value     = '';
        document.getElementById('so-store_id').value    = '';
        document.getElementById('so-qty_out').value     = '';
        document.getElementById('so-notes').value       = '';
        document.getElementById('so-current_qty').value = '';
        document.getElementById('create-modal').classList.add('open');
    }

    function closeCreateModal() {
        document.getElementById('create-modal').classList.remove('open');
    }

    document.getElementById('so-item_id').addEventListener('change', function () {
        const selected  = this.options[this.selectedIndex];
        const qty       = selected?.dataset?.qty;
        const onHandQty = qty ? parseFloat(qty) : 0;

        document.getElementById('so-current_qty').value = qty ? fmt.number(onHandQty) : '';

        // Sesuaikan max input qty_out dengan stok tersedia (tidak melebihi 5000)
        const maxAllowed = Math.min(onHandQty, 5000);
        document.getElementById('so-qty_out').max = maxAllowed;
        document.getElementById('so-qty_out').value = '';
    });

    async function saveStockOut() {
        const approval_id = document.getElementById('so-approval_id').value;
        const item_id     = document.getElementById('so-item_id').value;
        const store_id    = document.getElementById('so-store_id').value;
        const qty_out     = document.getElementById('so-qty_out').value;
        const notes       = document.getElementById('so-notes').value.trim();

        if (!approval_id) { toast.warning('Pilih penyetuju terlebih dahulu'); return; }
        if (!item_id)     { toast.warning('Pilih barang terlebih dahulu'); return; }
        if (!store_id)    { toast.warning('Pilih toko tujuan terlebih dahulu'); return; }
        if (!qty_out || parseFloat(qty_out) <= 0) {
            toast.warning('Jumlah barang harus lebih dari 0');
            return;
        }

        // Validasi tidak melebihi 5000
        if (parseFloat(qty_out) > 5000) {
            toast.warning('Jumlah barang tidak boleh melebihi 5.000');
            return;
        }

        // Validasi tidak melebihi stok tersedia
        const selectedItem  = document.getElementById('so-item_id');
        const selectedOpt   = selectedItem.options[selectedItem.selectedIndex];
        const onHandQty     = selectedOpt?.dataset?.qty ? parseFloat(selectedOpt.dataset.qty) : null;
        if (onHandQty !== null && parseFloat(qty_out) > onHandQty) {
            toast.warning(`Jumlah melebihi stok tersedia (${fmt.number(onHandQty)})`);
            return;
        }

        const btn = document.getElementById('create-btn-save');
        btn.disabled    = true;
        btn.textContent = 'Menyimpan…';

        const res = await api.post('/stock-out', {
            approval_id: parseInt(approval_id),
            item_id:     parseInt(item_id),
            store_id:    parseInt(store_id),
            qty_out:     parseFloat(qty_out),
            notes:       notes || null
        });

        btn.disabled    = false;
        btn.textContent = 'Buat Pengiriman';

        if (res?.success) {
            toast.success(res.message || 'Pengeluaran berhasil dibuat');
            closeCreateModal();
            await loadSummary();
            await loadStockOut(currentPage);
            await loadItemOptions();
        } else {
            toast.error(res?.message || 'Gagal membuat pengeluaran');
        }
    }

    // ============================================================
    // MODAL: DETAIL TRANSAKSI
    // ============================================================

    async function openDetailModal(id) {
        const res = await api.get(`/stock-out/${id}`);
        if (!res?.success) { toast.error('Gagal memuat detail'); return; }

        const so   = res.data;
        const body = document.getElementById('detail-modal-body');
        const foot = document.getElementById('detail-modal-footer');

        body.innerHTML = `
            <table class="detail-table">
                <tr>
                    <td class="detail-label">Nomor</td>
                    <td><strong>${so.out_number}</strong></td>
                </tr>
                <tr>
                    <td class="detail-label">Barang</td>
                    <td>${so.item_name}</td>
                </tr>
                <tr>
                    <td class="detail-label">Toko Tujuan</td>
                    <td>${so.store_name} (${so.store_code})</td>
                </tr>
                <tr>
                    <td class="detail-label">Jumlah Keluar</td>
                    <td><strong>${fmt.number(so.qty_out)}</strong></td>
                </tr>
                <tr>
                    <td class="detail-label">Status</td>
                    <td>${renderStatusBadge(so.status)}</td>
                </tr>
                <tr>
                    <td class="detail-label">Penyetuju</td>
                    <td>${so.approver ? `<span style="display:flex;flex-direction:column;gap:1px;"><span>${so.approver}</span><small style="color:#9ca3af;font-size:0.75rem;">${so.approver_role || '—'}</small></span>` : '—'}</td>
                </tr>
                <tr>
                    <td class="detail-label">Dibuat Oleh</td>
                    <td>${so.created_by ? `<span style="display:flex;flex-direction:column;gap:1px;"><span>${so.created_by}</span><small style="color:#9ca3af;font-size:0.75rem;">${so.created_role || '—'}</small></span>` : '—'}</td>
                </tr>
                <tr>
                    <td class="detail-label">Tanggal Dibuat</td>
                    <td>${so.created_at ? fmt.datetime(so.created_at) : '—'}</td>
                </tr>
                ${so.approved_by ? `
                <tr>
                    <td class="detail-label">Disetujui Oleh</td>
                    <td>${so.approved_by}</td>
                </tr>` : ''}
                ${so.approved_at ? `
                <tr>
                    <td class="detail-label">Tanggal Disetujui</td>
                    <td>${fmt.datetime(so.approved_at)}</td>
                </tr>` : ''}
                ${so.delivered_at ? `
                <tr>
                    <td class="detail-label">Tanggal Terkirim</td>
                    <td>${fmt.datetime(so.delivered_at)}</td>
                </tr>` : ''}
                ${so.cancel_reason && so.status === 'REJECTED' ? `
                <tr>
                    <td class="detail-label">Alasan Tolak</td>
                    <td class="detail-cancel-reason">${so.cancel_reason}</td>
                </tr>` : ''}
                ${so.cancel_reason && so.status === 'CANCELLED' ? `
                <tr>
                    <td class="detail-label">Alasan Batal</td>
                    <td class="detail-cancel-reason">${so.cancel_reason}</td>
                </tr>` : ''}
                ${so.notes ? `
                <tr>
                    <td class="detail-label">Catatan</td>
                    <td>${so.notes}</td>
                </tr>` : ''}
            </table>
        `;

        foot.innerHTML = `<button class="btn btn-ghost" id="detail-btn-close">Tutup</button>`;

        const isDesignatedApprover = canApprove &&
            parseInt(so.approval_id) === parseInt(currentUserId);

        // Tombol Setujui & Tolak — hanya untuk penyetuju yang ditunjuk
        if (isDesignatedApprover && so.status === 'PENDING') {
            foot.innerHTML += `
                <button class="btn btn-success" id="detail-btn-approve">✓ Setujui</button>
                <button class="btn btn-danger"  id="detail-btn-reject">✕ Tolak</button>`;
        }

        // Tombol Batal — untuk non-penyetuju saat PENDING
        if (so.status === 'PENDING' && !isDesignatedApprover) {
            foot.innerHTML += `
                <button class="btn btn-danger" id="detail-btn-cancel">✕ Batalkan</button>`;
        }

        // Tombol Tandai Terkirim — saat IN_TRANSIT
        if (so.status === 'IN_TRANSIT') {
            foot.innerHTML += `
                <button class="btn btn-primary" id="detail-btn-deliver">🚚 Tandai Terkirim</button>`;
        }

        // Tombol Hapus — saat DELIVERED, REJECTED, atau CANCELLED (sesuai controller)
        if (['DELIVERED', 'REJECTED', 'CANCELLED'].includes(so.status)) {
            foot.innerHTML += `
                <button class="btn btn-danger" id="detail-btn-delete">🗑 Hapus</button>`;
        }

        document.getElementById('detail-modal').classList.add('open');

        document.getElementById('detail-btn-close')?.addEventListener('click', closeDetailModal);
        document.getElementById('detail-btn-approve')?.addEventListener('click', () => {
            closeDetailModal();
            approveStockOut(so.stock_out_id, so.out_number);
        });
        document.getElementById('detail-btn-reject')?.addEventListener('click', () => {
            closeDetailModal();
            openRejectModal(so.stock_out_id, so.out_number);
        });
        document.getElementById('detail-btn-cancel')?.addEventListener('click', () => {
            closeDetailModal();
            openCancelModal(so.stock_out_id, so.out_number);
        });
        document.getElementById('detail-btn-deliver')?.addEventListener('click', () => {
            closeDetailModal();
            deliverStockOut(so.stock_out_id, so.out_number);
        });
        document.getElementById('detail-btn-delete')?.addEventListener('click', () => {
            closeDetailModal();
            deleteStockOut(so.stock_out_id, so.out_number);
        });
    }

    function closeDetailModal() {
        document.getElementById('detail-modal').classList.remove('open');
    }

    // ============================================================
    // AKSI: APPROVE → status langsung IN_TRANSIT
    // ============================================================

    async function approveStockOut(id, outNumber) {
        if (!confirm(`Setujui pengeluaran ${outNumber}?\nStok akan dikurangi dan barang berstatus "Dalam Perjalanan".`)) return;

        const res = await api.patch(`/stock-out/${id}/approve`, {});

        if (res?.success) {
            toast.success(res.message || 'Pengeluaran berhasil disetujui');
            await loadSummary();
            await loadStockOut(currentPage);
            await loadItemOptions();
        } else {
            toast.error(res?.message || 'Gagal menyetujui pengeluaran');
        }
    }

    // ============================================================
    // MODAL: TOLAK (REJECT) — hanya penyetuju yang ditunjuk
    // ============================================================

    function openRejectModal(id, outNumber) {
        document.getElementById('reject-id').value               = id;
        document.getElementById('reject-out-number').textContent = outNumber;
        document.getElementById('reject-reason').value           = '';
        document.getElementById('reject-modal').classList.add('open');
    }

    function closeRejectModal() {
        document.getElementById('reject-modal').classList.remove('open');
    }

    async function confirmReject() {
        const id     = document.getElementById('reject-id').value;
        const reason = document.getElementById('reject-reason').value.trim();

        if (!reason) { toast.warning('Alasan penolakan wajib diisi'); return; }

        const btn       = document.getElementById('reject-btn-confirm');
        btn.disabled    = true;
        btn.textContent = 'Menolak…';

        const res = await api.patch(`/stock-out/${id}/reject`, { reject_reason: reason });

        btn.disabled    = false;
        btn.textContent = 'Tolak Transaksi';

        if (res?.success) {
            toast.success(res.message || 'Pengeluaran berhasil ditolak');
            closeRejectModal();
            await loadSummary();
            await loadStockOut(currentPage);
        } else {
            toast.error(res?.message || 'Gagal menolak pengeluaran');
        }
    }

    // ============================================================
    // AKSI: DELIVER → status DELIVERED
    // ============================================================

    async function deliverStockOut(id, outNumber) {
        if (!confirm(`Tandai pengiriman ${outNumber} sebagai TERKIRIM?\nPastikan barang sudah diterima toko tujuan.`)) return;

        const res = await api.patch(`/stock-out/${id}/deliver`, {});

        if (res?.success) {
            toast.success(res.message || 'Pengiriman berhasil ditandai terkirim');
            await loadSummary();
            await loadStockOut(currentPage);
        } else {
            toast.error(res?.message || 'Gagal menandai pengiriman sebagai terkirim');
        }
    }

    // ============================================================
    // AKSI: DELETE — status DELIVERED, REJECTED, atau CANCELLED
    // ============================================================

    async function deleteStockOut(id, outNumber) {
        if (!confirm(`Hapus data pengiriman ${outNumber}?\nTindakan ini tidak dapat dibatalkan.`)) return;

        const res = await api.delete(`/stock-out/${id}`);

        if (res?.success) {
            toast.success(res.message || 'Pengiriman berhasil dihapus');
            await loadSummary();
            await loadStockOut(currentPage);
        } else {
            toast.error(res?.message || 'Gagal menghapus pengiriman');
        }
    }

    // ============================================================
    // MODAL: BATALKAN TRANSAKSI
    // ============================================================

    function openCancelModal(id, outNumber) {
        document.getElementById('cancel-id').value               = id;
        document.getElementById('cancel-out-number').textContent = outNumber;
        document.getElementById('cancel-reason').value           = '';
        document.getElementById('cancel-modal').classList.add('open');
    }

    function closeCancelModal() {
        document.getElementById('cancel-modal').classList.remove('open');
    }

    async function confirmCancel() {
        const id     = document.getElementById('cancel-id').value;
        const reason = document.getElementById('cancel-reason').value.trim();

        if (!reason) { toast.warning('Alasan pembatalan wajib diisi'); return; }

        const btn       = document.getElementById('cancel-btn-confirm');
        btn.disabled    = true;
        btn.textContent = 'Membatalkan…';

        const res = await api.patch(`/stock-out/${id}/cancel`, { cancel_reason: reason });

        btn.disabled    = false;
        btn.textContent = 'Batalkan Transaksi';

        if (res?.success) {
            toast.success(res.message || 'Pengeluaran berhasil dibatalkan');
            closeCancelModal();
            await loadSummary();
            await loadStockOut(currentPage);
        } else {
            toast.error(res?.message || 'Gagal membatalkan pengeluaran');
        }
    }

    // ============================================================
    // EVENT LISTENERS
    // ============================================================

    document.getElementById('btn-add').addEventListener('click', openCreateModal);

    document.getElementById('create-btn-save').addEventListener('click', saveStockOut);
    document.getElementById('create-btn-cancel').addEventListener('click', closeCreateModal);
    document.getElementById('create-modal-close').addEventListener('click', closeCreateModal);
    document.getElementById('create-modal').addEventListener('click', (e) => {
        if (e.target === document.getElementById('create-modal')) closeCreateModal();
    });

    document.getElementById('detail-modal-close').addEventListener('click', closeDetailModal);
    document.getElementById('detail-modal').addEventListener('click', (e) => {
        if (e.target === document.getElementById('detail-modal')) closeDetailModal();
    });

    document.getElementById('reject-modal-close').addEventListener('click', closeRejectModal);
    document.getElementById('reject-btn-close').addEventListener('click', closeRejectModal);
    document.getElementById('reject-btn-confirm').addEventListener('click', confirmReject);
    document.getElementById('reject-modal').addEventListener('click', (e) => {
        if (e.target === document.getElementById('reject-modal')) closeRejectModal();
    });

    document.getElementById('cancel-modal-close').addEventListener('click', closeCancelModal);
    document.getElementById('cancel-btn-close').addEventListener('click', closeCancelModal);
    document.getElementById('cancel-btn-confirm').addEventListener('click', confirmCancel);
    document.getElementById('cancel-modal').addEventListener('click', (e) => {
        if (e.target === document.getElementById('cancel-modal')) closeCancelModal();
    });

    document.getElementById('filter-status').addEventListener('change', () => loadStockOut(1));

    let searchTimer;
    document.getElementById('search-input').addEventListener('input', () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => loadStockOut(1), 400);
    });

})();