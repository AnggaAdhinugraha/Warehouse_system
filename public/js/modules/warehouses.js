/**
 * modules/warehouses.js
 * Warehouse Management
 */
(async () => {
    let currentPage = 1;
    const canManage = Auth.hasRole('ADMIN', 'MGR');

    async function load(page = 1) {
        currentPage = page;
        const search = document.getElementById('search-input').value.trim();
        const status = document.getElementById('filter-status').value;
        const tbody  = document.getElementById('data-tbody');
        tbody.innerHTML = '<tr><td colspan="10" class="loading-text">Memuat…</td></tr>';

        const res = await api.getWithParams('/warehouses', { page, limit: 15, search, status });
        if (!res?.success) { tbody.innerHTML = '<tr><td colspan="10" class="text-center text-muted">Gagal memuat data</td></tr>'; return; }
        if (!res.data.length) { renderEmptyTable('data-tbody', 10); return; }

        const offset = (res.pagination.page - 1) * res.pagination.limit;
        tbody.innerHTML = res.data.map((w, i) => `
            <tr>
                <td class="text-muted">${offset + i + 1}</td>
                <td><strong>${w.warehouse_code}</strong></td>
                <td>${w.warehouse_name}</td>
                <td>${w.email || '–'}</td>
                <td>${w.phone_number || '–'}</td>
                <td>${w.city || '–'}</td>
                <td>${fmt.statusBadge(w.status)}</td>
                <td class="text-muted">${fmt.datetime(w.created_at)}</td>
                <td class="text-muted">${w.updated_at ? fmt.datetime(w.updated_at) : '—'}</td>
                <td>
                    <div class="flex gap-sm">
                        ${canManage ? `<button class="btn btn-ghost btn-sm btn-edit" data-id="${w.warehouse_id}">Edit</button>` : '–'}
                        ${canManage ? `<button class="btn btn-danger btn-sm btn-del" data-id="${w.warehouse_id}">Hapus</button>` : ''}
                    </div>
                </td>
            </tr>`).join('');

        document.querySelectorAll('.btn-edit').forEach(btn => btn.addEventListener('click', () => openEdit(btn.dataset.id)));
        document.querySelectorAll('.btn-del').forEach(btn => btn.addEventListener('click', () => hapus(btn.dataset.id)));
        renderPagination('data-pagination', res.pagination, load);
    }

    function openModal(t) { document.getElementById('modal-title').textContent = t; document.getElementById('data-modal').classList.add('open'); }
    function closeModal() { document.getElementById('data-modal').classList.remove('open'); clearForm(); }
    function clearForm() {
        ['f-id','f-code','f-name','f-email','f-phone','f-city','f-regency','f-address'].forEach(id => document.getElementById(id).value = '');
        document.getElementById('f-status').value = 'A';
    }

    async function openEdit(id) {
        const res = await api.get(`/warehouses/${id}`);
        if (!res?.success) { toast.error('Gagal memuat data gudang'); return; }
        const d = res.data;
        document.getElementById('f-id').value      = d.warehouse_id;
        document.getElementById('f-code').value    = d.warehouse_code;
        document.getElementById('f-name').value    = d.warehouse_name;
        document.getElementById('f-email').value   = d.email || '';
        document.getElementById('f-phone').value   = d.phone_number || '';
        document.getElementById('f-city').value    = d.city || '';
        document.getElementById('f-regency').value = d.regency || '';
        document.getElementById('f-address').value = d.address || '';
        document.getElementById('f-status').value  = d.status;
        openModal('Edit Gudang');
    }

    async function hapus(id) {
        if (!confirm('Hapus gudang ini? Tindakan tidak dapat dibatalkan.')) return;
        const res = await api.delete(`/warehouses/${id}`);
        if (res?.success) { toast.success('Gudang berhasil dihapus'); load(currentPage); }
        else toast.error(res?.message || 'Gagal menghapus gudang');
    }

    async function save() {
        const id = document.getElementById('f-id').value;
        const payload = {
            warehouse_code: document.getElementById('f-code').value.trim(),
            warehouse_name: document.getElementById('f-name').value.trim(),
            email:          document.getElementById('f-email').value.trim(),
            phone_number:   document.getElementById('f-phone').value.trim(),
            city:           document.getElementById('f-city').value.trim(),
            regency:        document.getElementById('f-regency').value.trim(),
            address:        document.getElementById('f-address').value.trim(),
            status:         document.getElementById('f-status').value,
        };

        // Validasi saat TAMBAH — semua kolom wajib diisi
        if (!id) {
            if (!payload.warehouse_code)  { toast.warning('Kode gudang wajib diisi');   return; }
            if (!payload.warehouse_name)  { toast.warning('Nama gudang wajib diisi');   return; }
            if (!payload.email)           { toast.warning('Email wajib diisi');          return; }
            if (!payload.phone_number)    { toast.warning('Nomor telepon wajib diisi'); return; }
            if (!payload.city)            { toast.warning('Kota wajib diisi');           return; }
            if (!payload.regency)         { toast.warning('Kabupaten wajib diisi');      return; }
            if (!payload.address)         { toast.warning('Alamat wajib diisi');         return; }
        } else {
            // Validasi saat EDIT — minimal kode dan nama tetap wajib
            if (!payload.warehouse_code || !payload.warehouse_name) {
                toast.warning('Kode dan Nama wajib diisi');
                return;
            }
        }

        const res = id ? await api.put(`/warehouses/${id}`, payload) : await api.post('/warehouses', payload);
        if (res?.success) { toast.success(id ? 'Gudang berhasil diperbarui' : 'Gudang berhasil ditambahkan'); closeModal(); load(currentPage); }
        else toast.error(res?.message || 'Gagal menyimpan gudang');
    }

    // Sembunyikan tombol Tambah untuk STAFF
    const btnAdd = document.getElementById('btn-add');
    if (!canManage) btnAdd.style.display = 'none';

    btnAdd.addEventListener('click', () => openModal('Tambah Gudang'));
    document.getElementById('modal-close').addEventListener('click', closeModal);
    document.getElementById('btn-cancel').addEventListener('click', closeModal);
    document.getElementById('btn-save').addEventListener('click', save);
    document.getElementById('data-modal').addEventListener('click', e => {
        if (e.target === document.getElementById('data-modal')) closeModal();
    });

    let t;
    document.getElementById('search-input').addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => load(1), 400); });
    document.getElementById('filter-status').addEventListener('change', () => load(1));

    await load();
})();