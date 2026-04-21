(async () => {
    let currentPage = 1;

    // ========== LOAD ROLES FOR DROPDOWN ==========
    async function fillRoleOptions(selectedId = null) {
        const sel = document.getElementById('f-role');

        // Jika sudah terisi (lebih dari 1 option = placeholder), cukup set value
        if (sel.options.length > 1) {
            if (selectedId) sel.value = selectedId;
            return;
        }

        try {
            const res = await api.get('/users/roles');
            if (res?.success && res.data?.length) {
                res.data.forEach(r => {
                    const opt = document.createElement('option');
                    opt.value       = r.role_id;
                    opt.textContent = r.role_name;
                    sel.appendChild(opt);
                });
            } else {
                toast.error('Gagal memuat daftar role');
            }
        } catch (err) {
            console.error('fillRoleOptions error:', err);
            toast.error('Error memuat daftar role');
        }

        if (selectedId) sel.value = selectedId;
    }

    // ========== LOAD TABLE ==========
    async function load(page = 1) {
        currentPage = page;
        const search    = document.getElementById('search-input').value.trim();
        const is_active = document.getElementById('filter-active').value;
        const tbody     = document.getElementById('data-tbody');

        const isAdminOrMgr = Auth.hasRole('ADMIN', 'MGR');

        tbody.innerHTML = '<tr><td colspan="9" class="loading-text">Memuat…</td></tr>';

        const res = await api.getWithParams('/users', { page, limit: 15, search, is_active });
        if (!res?.success) {
            tbody.innerHTML = '<tr><td colspan="9" class="text-center text-muted">Gagal memuat data</td></tr>';
            return;
        }
        if (!res.data.length) { renderEmptyTable('data-tbody', 9); return; }

        const offset = (res.pagination.page - 1) * res.pagination.limit;
        tbody.innerHTML = res.data.map((u, i) => `
            <tr>
                <td class="text-muted">${offset + i + 1}</td>
                <td><strong>${u.user_name}</strong></td>
                <td>${u.full_name}</td>
                <td><span class="badge badge-info">${u.role_name}</span></td>
                <td>
                    ${u.is_active == 1
                        ? '<span class="badge badge-active">Aktif</span>'
                        : '<span class="badge badge-inactive">Nonaktif</span>'}
                </td>
                <td>
                    ${u.is_login
                        ? '<span class="badge badge-primary">Online</span>'
                        : '<span class="badge badge-inactive">Offline</span>'}
                </td>
                <td class="text-muted">${fmt.datetime(u.created_at)}</td>
                <td class="text-muted">${u.updated_at ? fmt.datetime(u.updated_at) : '—'}</td>
                <td>
                    <div class="flex gap-sm">
                        <button class="btn btn-ghost btn-sm btn-edit"  data-id="${u.user_id}">Edit</button>
                        <button class="btn btn-danger btn-sm btn-reset" data-id="${u.user_id}">Reset PW</button>
                        ${isAdminOrMgr
                            ? `<button class="btn btn-danger btn-sm btn-delete" data-id="${u.user_id}" data-name="${u.user_name}">Hapus</button>`
                            : ''}
                    </div>
                </td>
            </tr>`).join('');

        document.querySelectorAll('.btn-edit').forEach(btn =>
            btn.addEventListener('click', () => openEdit(btn.dataset.id)));
        document.querySelectorAll('.btn-reset').forEach(btn =>
            btn.addEventListener('click', () => openReset(btn.dataset.id)));
        document.querySelectorAll('.btn-delete').forEach(btn =>
            btn.addEventListener('click', () => confirmDelete(btn.dataset.id, btn.dataset.name)));

        renderPagination('data-pagination', res.pagination, load);
    }

    // ========== MODAL HELPERS ==========
    function openModal(title, isEdit = false) {
        document.getElementById('modal-title').textContent = title;
        document.getElementById('pw-group').style.display  = isEdit ? 'none' : '';
        document.getElementById('data-modal').classList.add('open');
    }

    function closeModal() {
        document.getElementById('data-modal').classList.remove('open');
        clearForm();
    }

    function clearForm() {
        ['f-id', 'f-username', 'f-fullname', 'f-password'].forEach(id =>
            document.getElementById(id).value = '');
        document.getElementById('f-active').value = '1';
        document.getElementById('f-role').value   = '';
    }

    // ========== EDIT ==========
    async function openEdit(id) {
        const res = await api.get(`/users/${id}`);
        if (!res?.success) { toast.error('Gagal memuat data pengguna'); return; }
        const d = res.data;
        await fillRoleOptions(d.role_id);
        document.getElementById('f-id').value       = d.user_id;
        document.getElementById('f-username').value = d.user_name;
        document.getElementById('f-fullname').value = d.full_name;
        document.getElementById('f-active').value   = String(d.is_active);
        openModal('Edit Pengguna', true);
    }

    // ========== SAVE (CREATE / UPDATE) ==========
    async function save() {
        const id = document.getElementById('f-id').value;

        if (id) {
            // UPDATE — user_name ikut dikirim agar username bisa diperbarui
            const payload = {
                user_name: document.getElementById('f-username').value.trim(),
                full_name: document.getElementById('f-fullname').value.trim(),
                role_id:   parseInt(document.getElementById('f-role').value),
                is_active: parseInt(document.getElementById('f-active').value),
            };
            if (!payload.user_name || !payload.full_name || !payload.role_id) {
                toast.warning('Username, nama lengkap dan role wajib diisi');
                return;
            }
            const res = await api.put(`/users/${id}`, payload);
            if (res?.success) { toast.success('Pengguna berhasil diperbarui'); closeModal(); load(currentPage); }
            else toast.error(res?.message || 'Gagal memperbarui pengguna');
        } else {
            // CREATE
            const payload = {
                user_name: document.getElementById('f-username').value.trim(),
                full_name: document.getElementById('f-fullname').value.trim(),
                password:  document.getElementById('f-password').value,
                role_id:   parseInt(document.getElementById('f-role').value),
                is_active: parseInt(document.getElementById('f-active').value),
            };
            if (!payload.user_name || !payload.full_name || !payload.password || !payload.role_id) {
                toast.warning('Semua field wajib diisi');
                return;
            }
            const res = await api.post('/users', payload);
            if (res?.success) { toast.success('Pengguna berhasil ditambahkan'); closeModal(); load(1); }
            else toast.error(res?.message || 'Gagal menambahkan pengguna');
        }
    }

    // ========== DELETE ==========
    async function confirmDelete(id, name) {
        if (!confirm(`Hapus pengguna "${name}"? Tindakan ini tidak dapat dibatalkan.`)) return;
        const res = await api.delete(`/users/${id}`);
        if (res?.success) { toast.success(`Pengguna "${name}" berhasil dihapus`); load(currentPage); }
        else toast.error(res?.message || 'Gagal menghapus pengguna');
    }

    // ========== RESET PASSWORD ==========
    function openReset(userId) {
        document.getElementById('reset-user-id').value  = userId;
        document.getElementById('f-new-password').value = '';
        document.getElementById('reset-modal').classList.add('open');
    }

    function closeReset() {
        document.getElementById('reset-modal').classList.remove('open');
    }

    async function doReset() {
        const id  = document.getElementById('reset-user-id').value;
        const pwd = document.getElementById('f-new-password').value;
        if (!pwd || pwd.length < 6) {
            toast.warning('Password minimal 6 karakter');
            return;
        }
        const res = await api.post(`/users/${id}/reset-password`, { new_password: pwd });
        if (res?.success) { toast.success('Password berhasil direset'); closeReset(); }
        else toast.error(res?.message || 'Gagal reset password');
    }

    // ========== EVENT LISTENERS ==========
    document.getElementById('btn-add').addEventListener('click', async () => {
        await fillRoleOptions();
        openModal('Tambah Pengguna');
    });
    document.getElementById('modal-close').addEventListener('click', closeModal);
    document.getElementById('btn-cancel').addEventListener('click', closeModal);
    document.getElementById('btn-save').addEventListener('click', save);
    document.getElementById('reset-close').addEventListener('click', closeReset);
    document.getElementById('reset-cancel').addEventListener('click', closeReset);
    document.getElementById('reset-save').addEventListener('click', doReset);

    document.getElementById('data-modal').addEventListener('click', e => {
        if (e.target === document.getElementById('data-modal')) closeModal();
    });
    document.getElementById('reset-modal').addEventListener('click', e => {
        if (e.target === document.getElementById('reset-modal')) closeReset();
    });

    let t;
    document.getElementById('search-input').addEventListener('input', () => {
        clearTimeout(t); t = setTimeout(() => load(1), 400);
    });
    document.getElementById('filter-active').addEventListener('change', () => load(1));

    // ========== INIT ==========
    await load();
})();