/**
 * modules/inventory.js — Inventory page logic
 */
(async () => {
    let currentPage = 1;
    const canManage = Auth.hasRole('ADMIN', 'MGR');

    // Tampilkan tombol Sesuaikan Stok hanya untuk ADMIN & MGR
    if (canManage) {
        document.getElementById('btn-adjust').style.display = '';
    }

    // ---- Load & Render ----
    async function loadInventory(page = 1) {
        currentPage = page;
        const search = document.getElementById('search-input').value.trim();
        const tbody  = document.getElementById('inventory-tbody');
        tbody.innerHTML = '<tr><td colspan="11" class="loading-text">Memuat…</td></tr>';

        const res = await api.getWithParams('/inventory', { page, limit: 15, search });
        if (!res?.success) {
            tbody.innerHTML = '<tr><td colspan="11" class="text-center text-muted">Gagal memuat data</td></tr>';
            return;
        }

        if (!res.data.length) {
            renderEmptyTable('inventory-tbody', 11);
            return;
        }

        const offset = (res.pagination.page - 1) * res.pagination.limit;

        tbody.innerHTML = res.data.map((inv, i) => {
            const stockStatus    = fmt.stockStatus(inv.on_hand_qty, inv.min_stock, inv.max_stock);
            const onOrderedQty   = parseFloat(inv.on_ordered_qty) || 0;
            const maxStock       = parseFloat(inv.max_stock)      || 0;
            const onHandQty      = parseFloat(inv.on_hand_qty)    || 0;

            // Tombol Sesuaikan dinonaktifkan hanya jika:
            // stok tersedia + stok dipesan sudah mencapai atau melebihi max_stock
            // (artinya tidak ada ruang lagi untuk menyesuaikan ke nilai yang lebih tinggi,
            //  dan nilai saat ini sudah tidak bisa dinaikkan)
            const projectedTotal    = onHandQty + onOrderedQty;
            const maxAllowed        = maxStock - onOrderedQty;
            const isFullyBlocked    = onOrderedQty > 0 && maxAllowed <= 0;

            // Tooltip informatif jika ada pesanan aktif
            let adjustTitle = 'Sesuaikan stok';
            if (onOrderedQty > 0 && !isFullyBlocked) {
                adjustTitle = `Ada pesanan aktif ${fmt.number(onOrderedQty)} unit — stok baru maksimal: ${fmt.number(maxAllowed)}`;
            } else if (isFullyBlocked) {
                adjustTitle = `Tidak dapat disesuaikan — pesanan aktif (${fmt.number(onOrderedQty)}) sudah memenuhi kapasitas maksimum (${fmt.number(maxStock)})`;
            }

            const adjustDisabled = isFullyBlocked ? 'disabled' : '';
            const adjustStyle    = isFullyBlocked ? 'opacity:0.45;cursor:not-allowed;' : '';

            return `
            <tr>
                <td class="text-muted">${offset + i + 1}</td>
                <td><strong>${inv.item_name}</strong></td>
                <td>${fmt.truncate(inv.description)}</td>
                <td class="text-right"><strong>${fmt.number(inv.on_hand_qty)}</strong></td>
                <td class="text-right">${inv.on_ordered_qty != null ? fmt.number(inv.on_ordered_qty) : '<span class="text-muted">—</span>'}</td>
                <td class="text-right">${fmt.number(inv.min_stock)}</td>
                <td class="text-right">${fmt.number(inv.max_stock)}</td>
                <td>${fmt.statusBadge(inv.status)}</td>
                <td>${fmt.stockStatusBadge(stockStatus)}</td>
                <td class="text-muted">${inv.last_updated_at ? fmt.datetime(inv.last_updated_at) : '<span class="text-muted">Belum diperbarui</span>'}</td>
                <td>
                    ${canManage ? `
                    <div class="flex gap-sm">
                        <button class="btn btn-ghost btn-sm btn-adj"
                            data-id="${inv.item_id}"
                            data-name="${inv.item_name}"
                            data-qty="${inv.on_hand_qty}"
                            data-ordered="${onOrderedQty}"
                            data-max="${maxStock}"
                            data-max-allowed="${maxAllowed}"
                            ${adjustDisabled}
                            style="${adjustStyle}"
                            title="${adjustTitle}">
                            Sesuaikan
                        </button>
                    </div>` : '—'}
                </td>
            </tr>`;
        }).join('');

        document.querySelectorAll('.btn-adj').forEach(btn => {
            btn.addEventListener('click', () => {
                if (btn.disabled) return;
                openAdjustModal(
                    btn.dataset.id,
                    btn.dataset.name,
                    btn.dataset.qty,
                    btn.dataset.ordered,
                    btn.dataset.max,
                    btn.dataset.maxAllowed
                );
            });
        });

        renderPagination('inventory-pagination', res.pagination, loadInventory);
    }

    // ---- Modal helpers ----
    function openAdjustModal(itemId, itemName, currentQty, onOrderedQty, maxStock, maxAllowed) {
        const ordered     = parseFloat(onOrderedQty) || 0;
        const maxAllowedF = parseFloat(maxAllowed);
        const maxStockF   = parseFloat(maxStock);

        document.getElementById('adj-item_id').value     = itemId;
        document.getElementById('adj-item_name').value   = itemName;
        document.getElementById('adj-current_qty').value = fmt.number(currentQty);
        document.getElementById('adj-on_hand_qty').value = '';

        // Tampilkan info peringatan pesanan aktif di dalam modal
        const infoEl = document.getElementById('adj-order-info');
        if (infoEl) {
            if (ordered > 0) {
                infoEl.style.display = 'block';
                infoEl.innerHTML = `
                    ⚠️ Terdapat pesanan aktif sebesar <strong>${fmt.number(ordered)}</strong> unit.<br>
                    Stok baru yang diizinkan: <strong>0 – ${fmt.number(maxAllowedF)}</strong>
                    (maks: ${fmt.number(maxStockF)} − dipesan: ${fmt.number(ordered)})
                `;
            } else {
                infoEl.style.display = 'none';
                infoEl.innerHTML = '';
            }
        }

        // Set max attribute pada input agar browser membatasi juga
        const qtyInput = document.getElementById('adj-on_hand_qty');
        qtyInput.max = maxAllowedF > 0 ? maxAllowedF : maxStockF;

        document.getElementById('adjust-modal').classList.add('open');
        qtyInput.focus();
    }

    function closeModal() {
        document.getElementById('adjust-modal').classList.remove('open');
    }

    async function saveAdjustment() {
        const item_id     = document.getElementById('adj-item_id').value;
        const on_hand_qty = document.getElementById('adj-on_hand_qty').value;

        if (on_hand_qty === '' || isNaN(on_hand_qty) || parseFloat(on_hand_qty) < 0) {
            toast.warning('Masukkan stok baru yang valid (≥ 0)');
            return;
        }

        const res = await api.patch('/inventory/adjust', {
            item_id:     parseInt(item_id),
            on_hand_qty: parseFloat(on_hand_qty),
        });

        if (res?.success) {
            toast.success('Stok berhasil disesuaikan');
            closeModal();
            loadInventory(currentPage);
        } else {
            toast.error(res?.message || 'Gagal menyesuaikan stok');
        }
    }

    // ---- Events ----
    document.getElementById('modal-close').addEventListener('click', closeModal);
    document.getElementById('btn-cancel').addEventListener('click', closeModal);
    document.getElementById('btn-save').addEventListener('click', saveAdjustment);
    document.getElementById('btn-adjust').addEventListener('click', () => {
        toast.info('Klik tombol "Sesuaikan" pada baris barang yang ingin disesuaikan stoknya');
    });
    document.getElementById('adjust-modal').addEventListener('click', (e) => {
        if (e.target === document.getElementById('adjust-modal')) closeModal();
    });

    let searchTimer;
    document.getElementById('search-input').addEventListener('input', () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => loadInventory(1), 400);
    });

    await loadInventory();
})();