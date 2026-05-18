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
        tbody.innerHTML = '<tr><td colspan="12" class="loading-text">Memuat…</td></tr>';

        const res = await api.getWithParams('/warehouses', { page, limit: 15, search, status });
        if (!res?.success) { tbody.innerHTML = '<tr><td colspan="12" class="text-center text-muted">Gagal memuat data</td></tr>'; return; }
        if (!res.data.length) { renderEmptyTable('data-tbody', 12); return; }

        const offset = (res.pagination.page - 1) * res.pagination.limit;
        tbody.innerHTML = res.data.map((w, i) => `
            <tr>
                <td class="text-muted">${offset + i + 1}</td>
                <td><strong>${w.warehouse_code}</strong></td>
                <td>${w.warehouse_name}</td>
                <td>${w.email || '–'}</td>
                <td>${w.phone_number || '–'}</td>
                <td>${w.city || '–'}</td>
                <td>${w.regency || '–'}</td>
                <td>${w.address || '–'}</td>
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

    function openModal(t) {
        document.getElementById('modal-title').textContent = t;
        document.getElementById('data-modal').classList.add('open');
    }

    function closeModal() {
        document.getElementById('data-modal').classList.remove('open');
        clearForm();
        clearErrors();
    }

    function clearForm() {
        ['f-id','f-code','f-name','f-email','f-phone','f-city','f-regency','f-address']
            .forEach(id => document.getElementById(id).value = '');
        document.getElementById('f-status').value = 'A';
    }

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

    function validateForm(isEdit = false) {
        clearErrors();
        let valid = true;

        const code    = document.getElementById('f-code').value.trim();
        const name    = document.getElementById('f-name').value.trim();
        const email   = document.getElementById('f-email').value.trim();
        const phone   = document.getElementById('f-phone').value.trim();
        const city    = document.getElementById('f-city').value.trim();
        const regency = document.getElementById('f-regency').value.trim();
        const address = document.getElementById('f-address').value.trim();

        if (!code) {
            showError('f-code', 'Kode gudang wajib diisi');
            valid = false;
        } else if (!/^\d+$/.test(code)) {
            showError('f-code', 'Kode gudang hanya boleh berisi angka');
            valid = false;
        } else if (code.length > 5) {
            showError('f-code', 'Kode gudang maksimal 5 karakter');
            valid = false;
        }

        if (!name) {
            showError('f-name', 'Nama gudang wajib diisi');
            valid = false;
        }

        if (!email) {
            showError('f-email', 'Email wajib diisi');
            valid = false;
        } else if (!/^[^\s@]+@gmail\.com$/.test(email)) {
            showError('f-email', 'Email harus menggunakan format @gmail.com');
            valid = false;
        }

        if (!phone) {
            showError('f-phone', 'Nomor telepon wajib diisi');
            valid = false;
        } else if (!/^\d+$/.test(phone)) {
            showError('f-phone', 'Nomor telepon hanya boleh berisi angka');
            valid = false;
        }

        if (!city) {
            showError('f-city', 'Kota wajib diisi');
            valid = false;
        }

        if (!regency) {
            showError('f-regency', 'Kabupaten wajib diisi');
            valid = false;
        }

        if (!address) {
            showError('f-address', 'Alamat wajib diisi');
            valid = false;
        }

        return valid;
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
        const id     = document.getElementById('f-id').value;
        const isEdit = !!id;

        if (!validateForm(isEdit)) return;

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

        const res = id ? await api.put(`/warehouses/${id}`, payload) : await api.post('/warehouses', payload);
        if (res?.success) {
            toast.success(id ? 'Gudang berhasil diperbarui' : 'Gudang berhasil ditambahkan');
            closeModal();
            load(currentPage);
        } else {
            toast.error(res?.message || 'Gagal menyimpan gudang');
        }
    }

    document.getElementById('f-code').addEventListener('input', function () {
        const val = this.value.trim();
        clearErrors();
        if (val && !/^\d+$/.test(val)) {
            showError('f-code', 'Kode gudang hanya boleh berisi angka');
        }
    });

    document.getElementById('f-phone').addEventListener('input', function () {
        const val = this.value.trim();
        clearErrors();
        if (val && !/^\d+$/.test(val)) {
            showError('f-phone', 'Nomor telepon hanya boleh berisi angka');
        }
    });

    document.getElementById('f-email').addEventListener('input', function () {
        const val = this.value.trim();
        clearErrors();
        if (val && !/^[^\s@]+@gmail\.com$/.test(val)) {
            showError('f-email', 'Email harus menggunakan format @gmail.com');
        }
    });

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