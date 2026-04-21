/**
 * modules/suppliers.js
 */
(async () => {
    let currentPage = 1;
    const canManage = Auth.hasRole('ADMIN', 'MGR');

    async function load(page = 1) {
        currentPage = page;
        const search    = document.getElementById('search-input').value.trim();
        const is_active = document.getElementById('filter-active').value;
        const tbody     = document.getElementById('data-tbody');
        tbody.innerHTML = '<tr><td colspan="10" class="loading-text">Loading…</td></tr>';

        const res = await api.getWithParams('/suppliers', { page, limit: 15, search, is_active });
        if (!res?.success) { tbody.innerHTML = '<tr><td colspan="10" class="text-center text-muted">Failed to load</td></tr>'; return; }
        if (!res.data.length) { renderEmptyTable('data-tbody', 10); return; }

        const offset = (res.pagination.page - 1) * res.pagination.limit;
        tbody.innerHTML = res.data.map((s, i) => `
            <tr>
                <td class="text-muted">${offset + i + 1}</td>
                <td><strong>${s.supplier_code}</strong></td>
                <td>${s.supplier_name}</td>
                <td>${s.email || '–'}</td>
                <td>${s.phone_number || '–'}</td>
                <td>${s.city || '–'}</td>
                <td>${s.is_active == 1
                    ? '<span class="badge badge-success">Aktif</span>'
                    : '<span class="badge badge-danger">Tidak Aktif</span>'
                }</td>
                <td class="text-muted">${fmt.datetime(s.created_at)}</td>
                <td class="text-muted">${s.updated_at ? fmt.datetime(s.updated_at) : '—'}</td>
                <td>
                    ${canManage ? `
                    <div class="flex gap-sm">
                        <button class="btn btn-ghost btn-sm btn-edit" data-id="${s.supplier_id}">Edit</button>
                        <button class="btn btn-danger btn-sm btn-del" data-id="${s.supplier_id}">Hapus</button>
                    </div>` : '—'}
                </td>
            </tr>
        `).join('');

        document.querySelectorAll('.btn-edit').forEach(btn =>
            btn.addEventListener('click', () => openEdit(btn.dataset.id))
        );
        document.querySelectorAll('.btn-del').forEach(btn =>
            btn.addEventListener('click', () => deleteSupplier(btn.dataset.id))
        );

        renderPagination('data-pagination', res.pagination, load);
    }

    function openModal(title) {
        document.getElementById('modal-title').textContent = title;
        document.getElementById('data-modal').classList.add('open');
    }

    function closeModal() {
        document.getElementById('data-modal').classList.remove('open');
        clearForm();
    }

    function clearForm() {
        ['f-id','f-code','f-name','f-email','f-phone','f-city','f-regency','f-address']
            .forEach(id => document.getElementById(id).value = '');
        document.getElementById('f-active').value = '1';
    }

    async function openEdit(id) {
        const res = await api.get(`/suppliers/${id}`);
        if (!res?.success) { toast.error('Gagal memuat data'); return; }
        const d = res.data;
        document.getElementById('f-id').value      = d.supplier_id;
        document.getElementById('f-code').value    = d.supplier_code;
        document.getElementById('f-name').value    = d.supplier_name;
        document.getElementById('f-email').value   = d.email || '';
        document.getElementById('f-phone').value   = d.phone_number || '';
        document.getElementById('f-city').value    = d.city || '';
        document.getElementById('f-regency').value = d.regency || '';
        document.getElementById('f-address').value = d.address || '';
        document.getElementById('f-active').value  = String(d.is_active);
        openModal('Edit Supplier');
    }

    async function deleteSupplier(id) {
        if (!confirmAction('Hapus supplier ini? Tindakan ini tidak dapat dibatalkan.')) return;
        const res = await api.delete(`/suppliers/${id}`);
        if (res?.success) { toast.success('Supplier berhasil dihapus'); load(currentPage); }
        else toast.error(res?.message || 'Gagal menghapus');
    }

    async function save() {
        const id = document.getElementById('f-id').value;
        const payload = {
            supplier_code: document.getElementById('f-code').value.trim(),
            supplier_name: document.getElementById('f-name').value.trim(),
            email:         document.getElementById('f-email').value.trim(),
            phone_number:  document.getElementById('f-phone').value.trim(),
            city:          document.getElementById('f-city').value.trim(),
            regency:       document.getElementById('f-regency').value.trim(),
            address:       document.getElementById('f-address').value.trim(),
            is_active:     parseInt(document.getElementById('f-active').value),
        };

        if (!payload.supplier_code || !payload.supplier_name) {
            toast.warning('Kode dan Nama supplier wajib diisi');
            return;
        }

        const res = id ? await api.put(`/suppliers/${id}`, payload) : await api.post('/suppliers', payload);
        if (res?.success) {
            toast.success(id ? 'Supplier berhasil diperbarui' : 'Supplier berhasil ditambahkan');
            closeModal();
            load(currentPage);
        } else {
            toast.error(res?.message || 'Gagal menyimpan');
        }
    }

    // ---- Sembunyikan btn-add untuk STAFF ----
    const btnAdd = document.getElementById('btn-add');
    if (btnAdd && !canManage) btnAdd.style.display = 'none';

    // ---- Events ----
    document.getElementById('btn-add').addEventListener('click', () => openModal('Tambah Supplier'));
    document.getElementById('modal-close').addEventListener('click', closeModal);
    document.getElementById('btn-cancel').addEventListener('click', closeModal);
    document.getElementById('btn-save').addEventListener('click', save);
    document.getElementById('data-modal').addEventListener('click', (e) => {
        if (e.target === document.getElementById('data-modal')) closeModal();
    });

    let t;
    document.getElementById('search-input').addEventListener('input', () => {
        clearTimeout(t); t = setTimeout(() => load(1), 400);
    });
    document.getElementById('filter-active').addEventListener('change', () => load(1));

    await load();
})();