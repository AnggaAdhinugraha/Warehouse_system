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
        tbody.innerHTML = '<tr><td colspan="10" class="loading-text">Memuat…</td></tr>';

        const res = await api.getWithParams('/inventory', { page, limit: 15, search });
        if (!res?.success) {
            tbody.innerHTML = '<tr><td colspan="10" class="text-center text-muted">Gagal memuat data</td></tr>';
            return;
        }

        if (!res.data.length) {
            renderEmptyTable('inventory-tbody', 10);
            return;
        }

        const offset = (res.pagination.page - 1) * res.pagination.limit;

        tbody.innerHTML = res.data.map((inv, i) => {
            const qty      = parseFloat(inv.on_hand_qty);
            const minStock = parseFloat(inv.min_stock);
            const maxStock = parseFloat(inv.max_stock);

            let stockClass = '';
            if (qty <= minStock)      stockClass = 'text-danger';
            else if (qty >= maxStock) stockClass = 'text-warning';

            return `
            <tr>
                <td class="text-muted">${offset + i + 1}</td>
                <td><strong>${inv.item_name}</strong></td>
                <td>${fmt.truncate(inv.description)}</td>
                <td class="text-right ${stockClass}"><strong>${fmt.number(inv.on_hand_qty)}</strong></td>
                <td class="text-right">${inv.on_ordered_qty != null ? fmt.number(inv.on_ordered_qty) : '<span class="text-muted">—</span>'}</td>
                <td class="text-right">${fmt.number(inv.min_stock)}</td>
                <td class="text-right">${fmt.number(inv.max_stock)}</td>
                <td>${fmt.statusBadge(inv.status)}</td>
                <td class="text-muted">${inv.last_updated_at ? fmt.datetime(inv.last_updated_at) : '<span class="text-muted">Belum diperbarui</span>'}</td>
                <td>
                    ${canManage ? `
                    <div class="flex gap-sm">
                        <button class="btn btn-ghost btn-sm btn-adj"
                            data-id="${inv.item_id}"
                            data-name="${inv.item_name}"
                            data-qty="${inv.on_hand_qty}">
                            Sesuaikan
                        </button>
                    </div>` : '—'}
                </td>
            </tr>`;
        }).join('');

        document.querySelectorAll('.btn-adj').forEach(btn => {
            btn.addEventListener('click', () => openAdjustModal(
                btn.dataset.id,
                btn.dataset.name,
                btn.dataset.qty
            ));
        });

        renderPagination('inventory-pagination', res.pagination, loadInventory);
    }

    // ---- Modal helpers ----
    function openAdjustModal(itemId, itemName, currentQty) {
        document.getElementById('adj-item_id').value     = itemId;
        document.getElementById('adj-item_name').value   = itemName;
        document.getElementById('adj-current_qty').value = fmt.number(currentQty);
        document.getElementById('adj-on_hand_qty').value = '';
        document.getElementById('adjust-modal').classList.add('open');
        document.getElementById('adj-on_hand_qty').focus();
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

        // ✅ Kirim sebagai nilai absolut (SET), bukan delta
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