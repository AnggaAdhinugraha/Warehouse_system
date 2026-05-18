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
        tbody.innerHTML = '<tr><td colspan="12" class="loading-text">Loading…</td></tr>';

        const res = await api.getWithParams('/suppliers', { page, limit: 15, search, is_active });
        if (!res?.success) { tbody.innerHTML = '<tr><td colspan="12" class="text-center text-muted">Failed to load</td></tr>'; return; }
        if (!res.data.length) { renderEmptyTable('data-tbody', 12); return; }

        const offset = (res.pagination.page - 1) * res.pagination.limit;
        tbody.innerHTML = res.data.map((s, i) => `
            <tr>
                <td class="text-muted">${offset + i + 1}</td>
                <td><strong>${s.supplier_code}</strong></td>
                <td>${s.supplier_name}</td>
                <td>${s.email || '–'}</td>
                <td>${s.phone_number || '–'}</td>
                <td>${s.city || '–'}</td>
                <td>${s.regency || '–'}</td>
                <td>${s.address || '–'}</td>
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
        clearErrors();
    }

    function clearForm() {
        ['f-id','f-code','f-name','f-email','f-phone','f-city','f-regency','f-address']
            .forEach(id => document.getElementById(id).value = '');
        document.getElementById('f-active').value = '1';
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
            showError('f-code', 'Kode supplier wajib diisi');
            valid = false;
        } else if (!/^\d+$/.test(code)) {
            showError('f-code', 'Kode supplier hanya boleh berisi angka');
            valid = false;
        } else if (code.length > 10) {
            showError('f-code', 'Kode supplier maksimal 10 karakter');
            valid = false;
        }

        if (!name) {
            showError('f-name', 'Nama supplier wajib diisi');
            valid = false;
        } else if (!/^[a-zA-Z\s]+$/.test(name)) {
            showError('f-name', 'Nama supplier hanya boleh berisi huruf dan spasi');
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
        const id     = document.getElementById('f-id').value;
        const isEdit = !!id;

        if (!validateForm(isEdit)) return;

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

        const res = isEdit
            ? await api.put(`/suppliers/${id}`, payload)
            : await api.post('/suppliers', payload);

        if (res?.success) {
            toast.success(isEdit ? 'Supplier berhasil diperbarui' : 'Supplier berhasil ditambahkan');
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
            showError('f-code', 'Kode supplier hanya boleh berisi angka');
        }
    });

    document.getElementById('f-name').addEventListener('input', function () {
        const val = this.value.trim();
        clearErrors();
        if (val && !/^[a-zA-Z\s]+$/.test(val)) {
            showError('f-name', 'Nama supplier hanya boleh berisi huruf dan spasi');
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