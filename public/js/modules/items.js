/**
 * modules/items.js — Items page logic
 */
(async () => {
    let currentPage = 1;

    async function loadSupplierOptions() {
        const res = await api.getWithParams('/suppliers', { limit: 200, is_active: 1 });
        const sel = document.getElementById('f-supplier_id');
        if (res?.success) {
            res.data.forEach(s => {
                const opt = document.createElement('option');
                opt.value = parseInt(s.supplier_id);
                opt.textContent = s.supplier_name;
                sel.appendChild(opt);
            });
        }
    }

    async function loadItems(page = 1) {
        currentPage = page;
        const search = document.getElementById('search-input').value.trim();
        const status = document.getElementById('filter-status').value;
        const tbody  = document.getElementById('items-tbody');
        tbody.innerHTML = '<tr><td colspan="13" class="loading-text">Memuat…</td></tr>';

        const res = await api.getWithParams('/items', { page, limit: 15, search, status });

        if (!res?.success) {
            tbody.innerHTML = '<tr><td colspan="13" class="text-center text-muted">Gagal memuat data</td></tr>';
            return;
        }
        if (!res.data.length) {
            renderEmptyTable('items-tbody', 13);
            return;
        }

        const canManage = Auth.hasRole('ADMIN', 'MGR');
        const offset    = (parseInt(res.pagination.page) - 1) * parseInt(res.pagination.limit);

        tbody.innerHTML = res.data.map((item, i) => `
            <tr>
                <td class="text-muted">${offset + i + 1}</td>
                <td><strong>${item.item_name}</strong></td>
                <td>${fmt.truncate(item.description)}</td>
                <td>${item.supplier_name || '-'}</td>
                <td class="text-right">${fmt.currency(parseInt(item.unit_cost))}</td>
                <td class="text-right">${fmt.currency(parseInt(item.unit_retail))}</td>
                <td class="text-right">${fmt.number(parseInt(item.min_stock))}</td>
                <td class="text-right">${fmt.number(parseInt(item.max_stock))}</td>
                <td class="text-right"><strong>${fmt.number(parseInt(item.on_hand_qty || 0))}</strong></td>
                <td>${fmt.statusBadge(item.status)}</td>
                <td class="text-muted">${fmt.datetime(item.created_at)}</td>
                <td class="text-muted">${item.updated_at ? fmt.datetime(item.updated_at) : '—'}</td>
                <td>
                    ${canManage ? `
                    <div class="flex gap-sm">
                        <button class="btn btn-ghost btn-sm btn-edit" data-id="${item.item_id}">Edit</button>
                        <button class="btn btn-danger btn-sm btn-del" data-id="${item.item_id}">Hapus</button>
                    </div>` : '—'}
                </td>
            </tr>
        `).join('');

        document.querySelectorAll('.btn-edit').forEach(btn => {
            btn.addEventListener('click', () => openEdit(btn.dataset.id));
        });
        document.querySelectorAll('.btn-del').forEach(btn => {
            btn.addEventListener('click', () => deleteItem(btn.dataset.id));
        });

        renderPagination('items-pagination', res.pagination, loadItems);
    }

    function openModal(title, isEdit = false) {
        document.getElementById('modal-title').textContent = title;
        const initialStockRow = document.getElementById('initial-stock-row');
        if (initialStockRow) {
            initialStockRow.style.display = isEdit ? 'none' : '';
        }
        document.getElementById('item-modal').classList.add('open');
    }

    function closeModal() {
        document.getElementById('item-modal').classList.remove('open');
        clearForm();
    }

    function clearForm() {
        ['item-id', 'f-item_name', 'f-description', 'f-std_qty',
         'f-min_stock', 'f-max_stock', 'f-unit_cost', 'f-unit_retail']
            .forEach(id => {
                const el = document.getElementById(id);
                if (el) el.value = '';
            });
        document.getElementById('f-status').value = 'A';
        document.getElementById('f-supplier_id').value = '';
        const initialStock = document.getElementById('f-initial_stock');
        if (initialStock) initialStock.value = '0';
    }

    async function openEdit(id) {
        const res = await api.get(`/items/${id}`);
        if (!res?.success) { toast.error('Gagal memuat data barang'); return; }

        const d = res.data;
        document.getElementById('item-id').value       = parseInt(d.item_id);
        document.getElementById('f-item_name').value   = d.item_name;
        document.getElementById('f-description').value = d.description;
        document.getElementById('f-status').value      = d.status;
        document.getElementById('f-supplier_id').value = parseInt(d.supplier_id);
        document.getElementById('f-std_qty').value     = parseInt(d.std_qty);
        document.getElementById('f-min_stock').value   = parseInt(d.min_stock);
        document.getElementById('f-max_stock').value   = parseInt(d.max_stock);
        document.getElementById('f-unit_cost').value   = parseInt(d.unit_cost);
        document.getElementById('f-unit_retail').value = parseInt(d.unit_retail);

        openModal('Edit Barang', true);
    }

    async function deleteItem(id) {
        if (!confirmAction('Hapus barang ini secara permanen? Tindakan ini tidak dapat dibatalkan.')) return;
        const res = await api.delete(`/items/${id}`);
        if (res?.success) {
            toast.success(res.message || 'Barang berhasil dihapus');
            loadItems(currentPage);
        } else {
            toast.error(res?.message || 'Gagal menghapus barang');
        }
    }

    async function saveItem() {
        const id = document.getElementById('item-id').value;

        const payload = {
            item_name:   document.getElementById('f-item_name').value.trim(),
            description: document.getElementById('f-description').value.trim(),
            status:      document.getElementById('f-status').value,
            supplier_id: parseInt(document.getElementById('f-supplier_id').value),
            std_qty:     parseInt(document.getElementById('f-std_qty').value) || 1,
            min_stock:   parseInt(document.getElementById('f-min_stock').value) || 0,
            max_stock:   parseInt(document.getElementById('f-max_stock').value),
            unit_cost:   parseInt(document.getElementById('f-unit_cost').value),
            unit_retail: parseInt(document.getElementById('f-unit_retail').value),
        };

        if (!id) {
            payload.initial_stock = parseInt(document.getElementById('f-initial_stock').value) || 0;
        }

        if (!payload.item_name || !payload.description || !payload.supplier_id || !payload.max_stock) {
            toast.warning('Mohon lengkapi semua field yang diperlukan');
            return;
        }
        if (!payload.std_qty || payload.std_qty < 1) {
            toast.warning('Qty standar order harus diisi minimal 1');
            return;
        }

        const res = id
            ? await api.put(`/items/${id}`, payload)
            : await api.post('/items', payload);

        if (res?.success) {
            toast.success(id ? 'Barang berhasil diperbarui' : 'Barang berhasil ditambahkan');
            closeModal();
            loadItems(currentPage);
        } else {
            toast.error(res?.message || 'Gagal menyimpan');
        }
    }

    const btnAdd = document.getElementById('btn-add');
    if (btnAdd && !Auth.hasRole('ADMIN', 'MGR')) btnAdd.style.display = 'none';

    document.getElementById('btn-add').addEventListener('click', () => openModal('Tambah Barang', false));
    document.getElementById('modal-close').addEventListener('click', closeModal);
    document.getElementById('btn-cancel').addEventListener('click', closeModal);
    document.getElementById('btn-save').addEventListener('click', saveItem);

    let searchTimer;
    document.getElementById('search-input').addEventListener('input', () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => loadItems(1), 400);
    });
    document.getElementById('filter-status').addEventListener('change', () => loadItems(1));
    document.getElementById('item-modal').addEventListener('click', (e) => {
        if (e.target === document.getElementById('item-modal')) closeModal();
    });

    await loadSupplierOptions();
    await loadItems();
})();