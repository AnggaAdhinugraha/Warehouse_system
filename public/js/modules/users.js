/**
 * public/js/modules/users.js
 * Logika halaman Manajemen User — ADMIN & MGR
 *
 * Aturan akses:
 *   - ADMIN & MGR : bisa melihat, menambah, mengedit, reset password, dan menghapus user
 *   - Role lain   : hanya bisa melihat daftar user (read-only), tanpa tombol aksi apapun
 */
(async () => {
    let currentPage = 1;

    const adminShortcuts = document.getElementById('admin-shortcuts');
    if (adminShortcuts) adminShortcuts.style.display = 'none';

    // canCRUD dikunci hanya ADMIN dan MGR, tidak mengikuti akses halaman
    const isAdmin   = Auth.hasRole('ADMIN');
    const isManager = Auth.hasRole('MGR');
    const canCRUD   = isAdmin || isManager;

    // Sembunyikan tombol Tambah User sejak awal jika tidak punya hak CRUD
    // agar tidak bergantung pada loadUsers() yang bisa saja belum terpanggil
    document.getElementById('btn-add-user').style.display = canCRUD ? '' : 'none';

    await loadRoleOptions();
    await loadUsers(1);

    async function loadRoleOptions() {
        const res = await api.get('/users/roles');
        if (!res?.success) return;

        const roles = res.data;

        const filterRole = document.getElementById('filter-role');
        filterRole.innerHTML = '<option value="">Semua Role</option>';
        roles.forEach(r => {
            const opt = document.createElement('option');
            opt.value       = r.role_id;
            opt.textContent = r.role_name;
            filterRole.appendChild(opt);
        });

        const userRole = document.getElementById('user-role_id');
        userRole.innerHTML = '<option value="">— Pilih Role —</option>';
        roles.forEach(r => {
            const opt = document.createElement('option');
            opt.value       = r.role_id;
            opt.textContent = `${r.role_name} (${r.role_code})`;
            userRole.appendChild(opt);
        });
    }

    async function loadUsers(page = 1) {
        currentPage = page;
        const search   = document.getElementById('search-input').value.trim();
        const isActive = document.getElementById('filter-active').value;
        const roleId   = document.getElementById('filter-role').value;
        const tbody    = document.getElementById('users-tbody');

        tbody.innerHTML = '<tr><td colspan="9" class="loading-text">Memuat…</td></tr>';

        const params = { page, limit: 15, search };
        if (isActive !== '') params.is_active = isActive;
        if (roleId)          params.role_id   = roleId;

        const res = await api.getWithParams('/users', params);

        if (!res?.success) {
            tbody.innerHTML = '<tr><td colspan="9" class="text-center text-muted">Gagal memuat data</td></tr>';
            return;
        }

        if (!res.data || res.data.length === 0) {
            tbody.innerHTML = '<tr><td colspan="9" class="text-center text-muted">Tidak ada user ditemukan</td></tr>';
            renderPagination('users-pagination', res.pagination, loadUsers);
            return;
        }

        const offset   = (res.pagination.page - 1) * res.pagination.limit;
        const myUserId = Auth.getUser()?.user_id;

        tbody.innerHTML = res.data.map((user, i) => {
            const isEffectivelyActive = user.is_active === 1 && user.role_is_active === 1;

            const statusBadge = isEffectivelyActive
                ? '<span style="background:#d1fae5;color:#065f46;padding:.2rem .6rem;border-radius:12px;font-size:.75rem;font-weight:600;">Aktif</span>'
                : '<span style="background:#fee2e2;color:#991b1b;padding:.2rem .6rem;border-radius:12px;font-size:.75rem;font-weight:600;">Non-aktif</span>';

            // ADMIN tidak bisa dihapus oleh admin manapun
            const isTargetAdmin = user.role_code === 'ADMIN';
            const isSelf        = parseInt(user.user_id) === parseInt(myUserId);
            const canDelete     = canCRUD && !isTargetAdmin && !isSelf;

            return `
            <tr>
                <td class="text-muted">${offset + i + 1}</td>
                <td><code class="username-badge">${user.user_name}</code></td>
                <td><strong>${user.full_name}</strong></td>
                <td>
                    <span style="background:#dbeafe;color:#1d4ed8;padding:.2rem .6rem;border-radius:12px;font-size:.75rem;font-weight:600;">
                        ${user.role_name}
                    </span>
                </td>
                <td>${statusBadge}</td>
                <td>${user.is_login
                    ? '<span style="color:#10b981;font-size:.85rem;">● Online</span>'
                    : '<span style="color:#9ca3af;font-size:.85rem;">○ Offline</span>'
                }</td>
                <td class="text-muted">${user.created_at ? fmt.date(user.created_at) : '—'}</td>
                <td class="text-muted">${user.updated_at ? fmt.date(user.updated_at) : '—'}</td>
                <td>
                    <div class="flex gap-sm">
                        ${canCRUD ? `
                        <button class="btn btn-ghost btn-sm btn-edit-user"
                            data-id="${user.user_id}"
                            data-username="${user.user_name}"
                            data-fullname="${user.full_name}"
                            data-role="${user.role_id}"
                            data-active="${user.is_active}">
                            ✏ Edit
                        </button>
                        <button class="btn btn-ghost btn-sm btn-reset-pw"
                            data-id="${user.user_id}"
                            data-username="${user.user_name}"
                            style="color:#f59e0b;">
                            🔑 Reset PW
                        </button>
                        ${canDelete ? `
                        <button class="btn btn-ghost btn-sm btn-delete-user"
                            data-id="${user.user_id}"
                            data-name="${user.full_name}"
                            style="color:#ef4444;">
                            🗑 Hapus
                        </button>` : '<span style="color:#9ca3af;font-size:.8rem;">—</span>'}
                        ` : '<span style="color:#9ca3af;font-size:.8rem;">—</span>'}
                    </div>
                </td>
            </tr>
        `;
        }).join('');

        tbody.querySelectorAll('.btn-edit-user').forEach(btn => {
            btn.addEventListener('click', () => openEditModal(
                btn.dataset.id, btn.dataset.username,
                btn.dataset.fullname, btn.dataset.role, btn.dataset.active
            ));
        });
        tbody.querySelectorAll('.btn-reset-pw').forEach(btn => {
            btn.addEventListener('click', () => openResetModal(btn.dataset.id, btn.dataset.username));
        });
        tbody.querySelectorAll('.btn-delete-user').forEach(btn => {
            btn.addEventListener('click', () => openDeleteUserModal(btn.dataset.id, btn.dataset.name));
        });

        renderPagination('users-pagination', res.pagination, loadUsers);
    }

    function openAddModal() {
        document.getElementById('user-modal-title').textContent = 'Tambah User Baru';
        document.getElementById('user-id').value        = '';
        document.getElementById('user-username').value  = '';
        document.getElementById('user-fullname').value  = '';
        document.getElementById('user-role_id').value   = '';
        document.getElementById('user-password').value  = '';
        document.getElementById('user-is_active').value = '1';
        document.getElementById('user-username').disabled = false;
        document.getElementById('password-group').style.display = '';
        document.getElementById('user-modal').classList.add('open');
        document.getElementById('user-username').focus();
    }

    function openEditModal(id, username, fullname, roleId, isActive) {
        document.getElementById('user-modal-title').textContent  = 'Edit User';
        document.getElementById('user-id').value         = id;
        document.getElementById('user-username').value   = username;
        document.getElementById('user-fullname').value   = fullname;
        document.getElementById('user-role_id').value    = roleId;
        document.getElementById('user-is_active').value  = isActive;
        document.getElementById('password-group').style.display = 'none';
        document.getElementById('user-modal').classList.add('open');
        document.getElementById('user-fullname').focus();
    }

    function closeUserModal() {
        document.getElementById('user-modal').classList.remove('open');
    }

    async function saveUser() {
        const id       = document.getElementById('user-id').value;
        const username = document.getElementById('user-username').value.trim();
        const fullname = document.getElementById('user-fullname').value.trim();
        const roleId   = document.getElementById('user-role_id').value;
        const password = document.getElementById('user-password').value;
        const isActive = document.getElementById('user-is_active').value;

        if (!username) { toast.warning('Username wajib diisi'); return; }
        if (!fullname) { toast.warning('Nama lengkap wajib diisi'); return; }
        if (!roleId)   { toast.warning('Pilih role terlebih dahulu'); return; }
        if (!id && (!password || password.length < 6)) {
            toast.warning('Password minimal 6 karakter'); return;
        }

        const btn = document.getElementById('user-btn-save');
        btn.disabled    = true;
        btn.textContent = 'Menyimpan…';

        let res;
        if (id) {
            res = await api.put(`/users/${id}`, {
                user_name: username,
                full_name: fullname,
                role_id:   parseInt(roleId),
                is_active: parseInt(isActive)
            });
        } else {
            res = await api.post('/users', {
                user_name: username,
                full_name: fullname,
                password:  password,
                role_id:   parseInt(roleId),
                is_active: parseInt(isActive)
            });
        }

        btn.disabled    = false;
        btn.textContent = 'Simpan';

        if (res?.success) {
            toast.success(res.message || (id ? 'User berhasil diperbarui' : 'User berhasil ditambahkan'));
            closeUserModal();
            await loadUsers(currentPage);
        } else {
            toast.error(res?.message || 'Gagal menyimpan user');
        }
    }

    async function openAssignMenuModal(userId, userName) {
        document.getElementById('assign-user-id').value          = userId;
        document.getElementById('assign-user-name').textContent  = userName;
        document.getElementById('assign-user-menu-list').innerHTML = '<div class="loading-text">Memuat daftar menu…</div>';
        document.getElementById('assign-user-modal').classList.add('open');

        const [allMenusRes, userMenusRes] = await Promise.all([
            api.get('/roles/menus'),
            api.get(`/users/${userId}/menus`)
        ]);

        if (!allMenusRes?.success || !userMenusRes?.success) {
            document.getElementById('assign-user-menu-list').innerHTML =
                '<p style="color:#ef4444;">Gagal memuat data menu</p>';
            return;
        }

        const { menus, submenus }    = allMenusRes.data;
        const assignedMenuIds        = userMenusRes.data.menu_ids    || [];
        const assignedSubmenuIds     = userMenusRes.data.submenu_ids || [];

        let html = '';
        menus.forEach(menu => {
            const menuChecked  = assignedMenuIds.includes(menu.menu_id) ? 'checked' : '';
            const menuSubmenus = submenus.filter(s => s.menu_id === menu.menu_id);

            html += `
                <div class="assign-menu-item">
                    <label class="assign-menu-label">
                        <input type="checkbox" class="user-menu-check assign-check-menu"
                            value="${menu.menu_id}" ${menuChecked} />
                        <span>${menu.menu_name}</span>
                        <span class="assign-menu-path">${menu.menu_link || ''}</span>
                    </label>
            `;

            if (menuSubmenus.length > 0) {
                html += `<div class="assign-submenu-list">`;
                menuSubmenus.forEach(sub => {
                    const subChecked = assignedSubmenuIds.includes(sub.submenu_id) ? 'checked' : '';
                    html += `
                        <label class="assign-submenu-label">
                            <input type="checkbox" class="user-submenu-check assign-check-submenu"
                                value="${sub.submenu_id}" ${subChecked} />
                            <span>${sub.submenu_name}</span>
                            <span class="assign-submenu-path">${sub.submenu_link || ''}</span>
                        </label>
                    `;
                });
                html += `</div>`;
            }

            html += `</div>`;
        });

        document.getElementById('assign-user-menu-list').innerHTML =
            html || '<p class="text-muted">Tidak ada menu tersedia</p>';

        document.querySelectorAll('.user-submenu-check').forEach(subCheck => {
            subCheck.addEventListener('change', function () {
                if (this.checked) {
                    const submenuId = parseInt(this.value);
                    const sub       = submenus.find(s => s.submenu_id === submenuId);
                    if (sub) {
                        const menuCheck = document.querySelector(`.user-menu-check[value="${sub.menu_id}"]`);
                        if (menuCheck) menuCheck.checked = true;
                    }
                }
            });
        });
    }

    function closeAssignMenuModal() {
        document.getElementById('assign-user-modal').classList.remove('open');
    }

    async function saveAssignUserMenu() {
        const userId     = document.getElementById('assign-user-id').value;
        const menuIds    = [...document.querySelectorAll('.user-menu-check:checked')].map(el => parseInt(el.value));
        const submenuIds = [...document.querySelectorAll('.user-submenu-check:checked')].map(el => parseInt(el.value));

        const btn = document.getElementById('assign-user-btn-save');
        btn.disabled    = true;
        btn.textContent = 'Menyimpan…';

        const res = await api.put(`/users/${userId}/menus`, { menu_ids: menuIds, submenu_ids: submenuIds });

        btn.disabled    = false;
        btn.textContent = 'Simpan Hak Akses';

        if (res?.success) {
            toast.success(res.message || 'Hak akses berhasil disimpan');
            closeAssignMenuModal();
        } else {
            toast.error(res?.message || 'Gagal menyimpan hak akses');
        }
    }

    function openResetModal(id, username) {
        document.getElementById('reset-user-id').value          = id;
        document.getElementById('reset-username').textContent   = username;
        document.getElementById('reset-password').value         = '';
        document.getElementById('reset-modal').classList.add('open');
        document.getElementById('reset-password').focus();
    }

    function closeResetModal() {
        document.getElementById('reset-modal').classList.remove('open');
    }

    async function saveResetPassword() {
        const id       = document.getElementById('reset-user-id').value;
        const password = document.getElementById('reset-password').value;

        if (!password || password.length < 6) {
            toast.warning('Password minimal 6 karakter'); return;
        }

        const btn = document.getElementById('reset-btn-save');
        btn.disabled    = true;
        btn.textContent = 'Mereset…';

        const res = await api.post(`/users/${id}/reset-password`, { new_password: password });

        btn.disabled    = false;
        btn.textContent = 'Reset Password';

        if (res?.success) {
            toast.success(res.message || 'Password berhasil direset');
            closeResetModal();
        } else {
            toast.error(res?.message || 'Gagal mereset password');
        }
    }

    function openDeleteUserModal(id, name) {
        document.getElementById('delete-user-id').value              = id;
        document.getElementById('delete-user-name').textContent      = name;
        document.getElementById('delete-user-modal').classList.add('open');
    }

    function closeDeleteUserModal() {
        document.getElementById('delete-user-modal').classList.remove('open');
    }

    async function confirmDeleteUser() {
        const id  = document.getElementById('delete-user-id').value;
        const btn = document.getElementById('delete-user-btn-confirm');

        btn.disabled    = true;
        btn.textContent = 'Menghapus…';

        const res = await api.delete(`/users/${id}`);

        btn.disabled    = false;
        btn.textContent = 'Hapus User';

        if (res?.success) {
            toast.success(res.message || 'User berhasil dihapus');
            closeDeleteUserModal();
            await loadUsers(currentPage);
        } else {
            toast.error(res?.message || 'Gagal menghapus user');
        }
    }

    document.getElementById('btn-add-user').addEventListener('click', openAddModal);

    document.getElementById('user-btn-save').addEventListener('click', saveUser);
    document.getElementById('user-btn-cancel').addEventListener('click', closeUserModal);
    document.getElementById('user-modal-close').addEventListener('click', closeUserModal);
    document.getElementById('user-modal').addEventListener('click', (e) => {
        if (e.target === document.getElementById('user-modal')) closeUserModal();
    });

    document.getElementById('assign-user-btn-save').addEventListener('click', saveAssignUserMenu);
    document.getElementById('assign-user-btn-cancel').addEventListener('click', closeAssignMenuModal);
    document.getElementById('assign-user-modal-close').addEventListener('click', closeAssignMenuModal);
    document.getElementById('assign-user-modal').addEventListener('click', (e) => {
        if (e.target === document.getElementById('assign-user-modal')) closeAssignMenuModal();
    });

    document.getElementById('reset-btn-save').addEventListener('click', saveResetPassword);
    document.getElementById('reset-btn-cancel').addEventListener('click', closeResetModal);
    document.getElementById('reset-modal-close').addEventListener('click', closeResetModal);
    document.getElementById('reset-modal').addEventListener('click', (e) => {
        if (e.target === document.getElementById('reset-modal')) closeResetModal();
    });

    document.getElementById('delete-user-btn-confirm').addEventListener('click', confirmDeleteUser);
    document.getElementById('delete-user-btn-cancel').addEventListener('click', closeDeleteUserModal);
    document.getElementById('delete-user-modal-close').addEventListener('click', closeDeleteUserModal);
    document.getElementById('delete-user-modal').addEventListener('click', (e) => {
        if (e.target === document.getElementById('delete-user-modal')) closeDeleteUserModal();
    });

    document.getElementById('filter-active').addEventListener('change', () => loadUsers(1));
    document.getElementById('filter-role').addEventListener('change',   () => loadUsers(1));

    let searchTimer;
    document.getElementById('search-input').addEventListener('input', () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => loadUsers(1), 400);
    });

})();