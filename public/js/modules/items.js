/**
 * modules/items.js — Items page logic
 */
(async () => {
    let currentPage = 1;

    const MAX_STOCK = 5000;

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
        tbody.innerHTML = '<tr><td colspan="14" class="loading-text">Memuat…</td></tr>';

        const res = await api.getWithParams('/items', { page, limit: 15, search, status });

        if (!res?.success) {
            tbody.innerHTML = '<tr><td colspan="14" class="text-center text-muted">Gagal memuat data</td></tr>';
            return;
        }
        if (!res.data.length) {
            renderEmptyTable('items-tbody', 14);
            return;
        }

        const canManage = Auth.hasRole('ADMIN', 'MGR');
        const offset    = (parseInt(res.pagination.page) - 1) * parseInt(res.pagination.limit);

        tbody.innerHTML = res.data.map((item, i) => {
            const stockStatus = fmt.stockStatus(item.on_hand_qty, item.min_stock, item.max_stock);

            return `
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
                <td>${fmt.stockStatusBadge(stockStatus)}</td>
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
            </tr>`;
        }).join('');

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
        clearErrors();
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

    // ============================================================
    // HELPER: Tampilkan & hapus pesan error inline per field
    // ============================================================

    function showError(fieldId, message) {
        const field = document.getElementById(fieldId);
        if (!field) return;
        field.classList.add('input-error');
        let errEl = field.parentElement.querySelector('.field-error-msg');
        if (!errEl) {
            errEl = document.createElement('small');
            errEl.className = 'field-error-msg';
            errEl.style.cssText = 'color:#e74c3c;font-size:0.78rem;margin-top:2px;display:block;';
            field.parentElement.appendChild(errEl);
        }
        errEl.textContent = message;
    }

    function clearErrors() {
        document.querySelectorAll('.input-error').forEach(el => el.classList.remove('input-error'));
        document.querySelectorAll('.field-error-msg').forEach(el => el.remove());
    }

    // ============================================================
    // VALIDASI FORM
    // ============================================================

    function validateForm(isEdit = false) {
        clearErrors();
        let valid = true;

        const itemName    = document.getElementById('f-item_name').value.trim();
        const description = document.getElementById('f-description').value.trim();
        const supplierId  = document.getElementById('f-supplier_id').value;
        const minStock    = document.getElementById('f-min_stock').value.trim();
        const maxStock    = document.getElementById('f-max_stock').value.trim();
        const stdQty      = document.getElementById('f-std_qty').value.trim();
        const unitCost    = document.getElementById('f-unit_cost').value.trim();
        const unitRetail  = document.getElementById('f-unit_retail').value.trim();

        // Nama barang — hanya huruf dan spasi
        if (!itemName) {
            showError('f-item_name', 'Nama barang wajib diisi');
            valid = false;
        } else if (!/^[a-zA-Z\s]+$/.test(itemName)) {
            showError('f-item_name', 'Nama barang hanya boleh berisi huruf dan spasi');
            valid = false;
        }

        // Deskripsi
        if (!description) {
            showError('f-description', 'Deskripsi wajib diisi');
            valid = false;
        }

        // Supplier
        if (!supplierId) {
            showError('f-supplier_id', 'Supplier wajib dipilih');
            valid = false;
        }

        // Min stok — harus angka
        if (minStock === '') {
            showError('f-min_stock', 'Stok minimum wajib diisi');
            valid = false;
        } else if (!/^\d+$/.test(minStock)) {
            showError('f-min_stock', 'Stok minimum harus berupa angka');
            valid = false;
        } else if (parseInt(minStock) > MAX_STOCK) {
            showError('f-min_stock', `Stok minimum tidak boleh melebihi ${MAX_STOCK.toLocaleString('id-ID')}`);
            valid = false;
        }

        // Max stok — harus angka dan tidak melebihi MAX_STOCK
        if (maxStock === '') {
            showError('f-max_stock', 'Stok maksimum wajib diisi');
            valid = false;
        } else if (!/^\d+$/.test(maxStock)) {
            showError('f-max_stock', 'Stok maksimum harus berupa angka');
            valid = false;
        } else if (parseInt(maxStock) > MAX_STOCK) {
            showError('f-max_stock', `Stok maksimum tidak boleh melebihi ${MAX_STOCK.toLocaleString('id-ID')}`);
            valid = false;
        }

        // Validasi min < max (hanya jika keduanya valid)
        if (minStock && maxStock && /^\d+$/.test(minStock) && /^\d+$/.test(maxStock)) {
            if (parseInt(minStock) >= parseInt(maxStock)) {
                showError('f-min_stock', 'Stok minimum harus lebih kecil dari stok maksimum');
                valid = false;
            }
        }

        // Qty standar order — harus angka minimal 1
        if (stdQty === '') {
            showError('f-std_qty', 'Qty standar order wajib diisi');
            valid = false;
        } else if (!/^\d+$/.test(stdQty) || parseInt(stdQty) < 1) {
            showError('f-std_qty', 'Qty standar order harus berupa angka dan minimal 1');
            valid = false;
        }

        // Harga modal — harus angka
        if (unitCost === '') {
            showError('f-unit_cost', 'Harga modal wajib diisi');
            valid = false;
        } else if (!/^\d+$/.test(unitCost)) {
            showError('f-unit_cost', 'Harga modal harus berupa angka');
            valid = false;
        }

        // Harga jual — harus angka
        if (unitRetail === '') {
            showError('f-unit_retail', 'Harga jual wajib diisi');
            valid = false;
        } else if (!/^\d+$/.test(unitRetail)) {
            showError('f-unit_retail', 'Harga jual harus berupa angka');
            valid = false;
        }

        // Validasi harga modal < harga jual (hanya jika keduanya valid)
        if (unitCost && unitRetail && /^\d+$/.test(unitCost) && /^\d+$/.test(unitRetail)) {
            if (parseInt(unitCost) >= parseInt(unitRetail)) {
                showError('f-unit_cost', 'Harga modal harus lebih kecil dari harga jual');
                valid = false;
            }
        }

        // Stok awal — hanya saat tambah baru
        if (!isEdit) {
            const initialStock = document.getElementById('f-initial_stock');
            const initVal      = initialStock ? initialStock.value.trim() : '';
            if (initVal === '') {
                showError('f-initial_stock', 'Stok awal wajib diisi. Masukkan 0 jika belum ada stok');
                valid = false;
            } else if (!/^\d+$/.test(initVal)) {
                showError('f-initial_stock', 'Stok awal harus berupa angka dan tidak boleh negatif');
                valid = false;
            } else if (parseInt(initVal) > MAX_STOCK) {
                showError('f-initial_stock', `Stok awal tidak boleh melebihi ${MAX_STOCK.toLocaleString('id-ID')}`);
                valid = false;
            } else if (maxStock && /^\d+$/.test(maxStock) && parseInt(initVal) > parseInt(maxStock)) {
                showError('f-initial_stock', `Stok awal tidak boleh melebihi stok maksimum (${maxStock})`);
                valid = false;
            }
        }

        return valid;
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
            toast.success(res.message || 'Data Barang berhasil dihapus');
            loadItems(currentPage);
        } else {
            toast.error(res?.message || 'Gagal menghapus data barang');
        }
    }

    async function saveItem() {
        const id     = document.getElementById('item-id').value;
        const isEdit = !!id;

        // Validasi form di frontend sebelum kirim ke server
        if (!validateForm(isEdit)) return;

        const stdQtyRaw = document.getElementById('f-std_qty').value.trim();

        const payload = {
            item_name:   document.getElementById('f-item_name').value.trim(),
            description: document.getElementById('f-description').value.trim(),
            status:      document.getElementById('f-status').value,
            supplier_id: parseInt(document.getElementById('f-supplier_id').value),
            std_qty:     stdQtyRaw !== '' ? parseInt(stdQtyRaw) : null,
            min_stock:   parseInt(document.getElementById('f-min_stock').value) || 0,
            max_stock:   parseInt(document.getElementById('f-max_stock').value),
            unit_cost:   parseInt(document.getElementById('f-unit_cost').value),
            unit_retail: parseInt(document.getElementById('f-unit_retail').value),
        };

        if (!isEdit) {
            const initialStockRaw = document.getElementById('f-initial_stock').value.trim();
            payload.initial_stock = parseInt(initialStockRaw);
        }

        const res = isEdit
            ? await api.put(`/items/${id}`, payload)
            : await api.post('/items', payload);

        if (res?.success) {
            toast.success(isEdit ? 'Data barang berhasil diperbarui !' : 'Data barang berhasil ditambahkan !');
            closeModal();
            loadItems(currentPage);
        } else {
            toast.error(res?.message || 'Gagal menyimpan');
        }
    }

    // ============================================================
    // REAL-TIME VALIDASI SAAT MENGETIK
    // ============================================================

    // Nama barang — hanya huruf dan spasi
    document.getElementById('f-item_name').addEventListener('input', function () {
        const val = this.value.trim();
        const errEl = this.parentElement.querySelector('.field-error-msg');
        this.classList.remove('input-error');
        if (errEl) errEl.remove();
        if (val && !/^[a-zA-Z\s]+$/.test(val)) {
            showError('f-item_name', 'Nama barang hanya boleh berisi huruf dan spasi');
        }
    });

    // Field angka — min, max, std_qty, unit_cost, unit_retail, initial_stock
    ['f-min_stock', 'f-max_stock', 'f-std_qty', 'f-unit_cost', 'f-unit_retail', 'f-initial_stock']
        .forEach(fieldId => {
            const el = document.getElementById(fieldId);
            if (!el) return;
            el.addEventListener('input', function () {
                const val   = this.value.trim();
                const errEl = this.parentElement.querySelector('.field-error-msg');
                this.classList.remove('input-error');
                if (errEl) errEl.remove();
                if (val && !/^\d+$/.test(val)) {
                    showError(fieldId, 'Field ini hanya boleh berisi angka');
                }
            });
        });

    // ============================================================
    // INISIALISASI & EVENT LISTENERS
    // ============================================================

    const btnAdd = document.getElementById('btn-add');
    if (btnAdd) {
        if (!Auth.hasRole('ADMIN', 'MGR')) {
            btnAdd.style.display = 'none';
        } else {
            btnAdd.addEventListener('click', () => openModal('Tambah Barang', false));
        }
    }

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