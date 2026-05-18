/**
 * modules/stores.js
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

        const res = await api.getWithParams('/stores', { page, limit: 15, search, status });
        if (!res?.success) { tbody.innerHTML = '<tr><td colspan="12" class="text-center text-muted">Gagal memuat data</td></tr>'; return; }
        if (!res.data.length) { renderEmptyTable('data-tbody', 12); return; }

        const offset = (res.pagination.page - 1) * res.pagination.limit;
        tbody.innerHTML = res.data.map((s, i) => `
            <tr>
                <td class="text-muted">${offset + i + 1}</td>
                <td><strong>${s.store_code}</strong></td>
                <td>${s.store_name}</td>
                <td>${s.email || '–'}</td>
                <td>${s.phone_number || '–'}</td>
                <td>${s.city || '–'}</td>
                <td>${s.regency || '–'}</td>
                <td>${s.address || '–'}</td>
                <td>${s.status === 'A'
                    ? '<span class="badge badge-success">Aktif</span>'
                    : '<span class="badge badge-danger">Tutup</span>'
                }</td>
                <td class="text-muted">${fmt.datetime(s.created_at)}</td>
                <td class="text-muted">${s.updated_at ? fmt.datetime(s.updated_at) : '—'}</td>
                <td>
                    ${canManage ? `
                    <div class="flex gap-sm">
                        <button class="btn btn-ghost btn-sm btn-edit" data-id="${s.store_id}">Edit</button>
                        <button class="btn btn-danger btn-sm btn-del" data-id="${s.store_id}">Hapus</button>
                    </div>` : '—'}
                </td>
            </tr>`).join('');

        document.querySelectorAll('.btn-edit').forEach(btn =>
            btn.addEventListener('click', () => openEdit(btn.dataset.id))
        );
        document.querySelectorAll('.btn-del').forEach(btn =>
            btn.addEventListener('click', () => deleteStore(btn.dataset.id))
        );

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
            showError('f-code', 'Kode toko wajib diisi');
            valid = false;
        } else if (!/^\d+$/.test(code)) {
            showError('f-code', 'Kode toko hanya boleh berisi angka');
            valid = false;
        } else if (code.length > 5) {
            showError('f-code', 'Kode toko maksimal 5 karakter');
            valid = false;
        }

        if (!name) {
            showError('f-name', 'Nama toko wajib diisi');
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
        const res = await api.get(`/stores/${id}`);
        if (!res?.success) { toast.error('Gagal memuat data toko'); return; }
        const d = res.data;
        document.getElementById('f-id').value      = d.store_id;
        document.getElementById('f-code').value    = d.store_code;
        document.getElementById('f-name').value    = d.store_name;
        document.getElementById('f-email').value   = d.email || '';
        document.getElementById('f-phone').value   = d.phone_number || '';
        document.getElementById('f-city').value    = d.city || '';
        document.getElementById('f-regency').value = d.regency || '';
        document.getElementById('f-address').value = d.address || '';
        document.getElementById('f-status').value  = d.status;
        openModal('Edit Toko');
    }

    async function deleteStore(id) {
        if (!confirmAction('Hapus toko ini? Tindakan ini tidak dapat dibatalkan.')) return;
        const res = await api.delete(`/stores/${id}`);
        if (res?.success) { toast.success('Toko berhasil dihapus'); load(currentPage); }
        else toast.error(res?.message || 'Gagal menghapus toko');
    }

    async function save() {
        const id     = document.getElementById('f-id').value;
        const isEdit = !!id;

        if (!validateForm(isEdit)) return;

        const payload = {
            store_code:   document.getElementById('f-code').value.trim(),
            store_name:   document.getElementById('f-name').value.trim(),
            email:        document.getElementById('f-email').value.trim(),
            phone_number: document.getElementById('f-phone').value.trim(),
            city:         document.getElementById('f-city').value.trim(),
            regency:      document.getElementById('f-regency').value.trim(),
            address:      document.getElementById('f-address').value.trim(),
            status:       document.getElementById('f-status').value,
        };

        const res = id ? await api.put(`/stores/${id}`, payload) : await api.post('/stores', payload);
        if (res?.success) {
            toast.success(id ? 'Toko berhasil diperbarui' : 'Toko berhasil ditambahkan');
            closeModal();
            load(currentPage);
        } else {
            toast.error(res?.message || 'Gagal menyimpan');
        }
    }

    document.getElementById('f-code').addEventListener('input', function () {
        const val = this.value.trim();
        clearErrors();
        if (val && !/^\d+$/.test(val)) {
            showError('f-code', 'Kode toko hanya boleh berisi angka');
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
    if (btnAdd && !canManage) btnAdd.style.display = 'none';

    document.getElementById('btn-add').addEventListener('click', () => openModal('Tambah Toko'));
    document.getElementById('modal-close').addEventListener('click', closeModal);
    document.getElementById('btn-cancel').addEventListener('click', closeModal);
    document.getElementById('btn-save').addEventListener('click', save);
    document.getElementById('data-modal').addEventListener('click', e => {
        if (e.target === document.getElementById('data-modal')) closeModal();
    });

    let t;
    document.getElementById('search-input').addEventListener('input', () => {
        clearTimeout(t); t = setTimeout(() => load(1), 400);
    });
    document.getElementById('filter-status').addEventListener('change', () => load(1));

    await load();
})();