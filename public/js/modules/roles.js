/**
 * public/js/modules/roles.js
 * Logika halaman Manajemen Role — hanya bisa diakses ADMIN
 */
(async () => {

    if (!Auth.hasRole('ADMIN')) {
        toast.error('Anda tidak memiliki akses ke halaman ini');
        setTimeout(() => { window.location.href = '/dashboard'; }, 1500);
        return;
    }

    await loadRoles();

    async function loadRoles() {
        const tbody = document.getElementById('roles-tbody');
        tbody.innerHTML = '<tr><td colspan="8" class="loading-text">Memuat…</td></tr>';

        const res = await api.get('/roles');

        if (!res?.success) {
            tbody.innerHTML = '<tr><td colspan="8" class="text-center text-muted">Gagal memuat data role</td></tr>';
            return;
        }

        if (!res.data || res.data.length === 0) {
            tbody.innerHTML = '<tr><td colspan="8" class="text-center text-muted">Belum ada role</td></tr>';
            return;
        }

        tbody.innerHTML = res.data.map((role, i) => `
            <tr>
                <td class="text-muted">${i + 1}</td>
                <td><span class="role-code">${role.role_code}</span></td>
                <td><strong>${role.role_name}</strong></td>
                <td>
                    <span class="badge-user-count">${role.total_users} user</span>
                </td>
                <td>
                    ${role.is_active
                        ? '<span class="badge badge-success">Aktif</span>'
                        : '<span class="badge badge-secondary">Non-aktif</span>'
                    }
                </td>
                <td class="text-muted">${role.created_at ? fmt.date(role.created_at) : '—'}</td>
                <td class="text-muted">${role.updated_at ? fmt.date(role.updated_at) : '—'}</td>
                <td>
                    <div class="flex gap-sm">
                        <button class="btn btn-ghost btn-sm btn-edit-role"
                            data-id="${role.role_id}"
                            data-code="${role.role_code}"
                            data-name="${role.role_name}"
                            data-active="${role.is_active}">
                            ✏ Edit
                        </button>
                        ${role.role_code !== 'ADMIN' ? `
                            <button class="btn btn-primary btn-sm btn-assign-menu"
                                data-id="${role.role_id}"
                                data-name="${role.role_name}"
                                data-code="${role.role_code}">
                                🔑 Hak Akses
                            </button>
                        ` : ''}
                        <button class="btn btn-danger btn-sm btn-delete-role"
                            data-id="${role.role_id}"
                            data-name="${role.role_name}">
                            🗑 Hapus
                        </button>
                    </div>
                </td>
            </tr>
        `).join('');

        tbody.querySelectorAll('.btn-edit-role').forEach(btn => {
            btn.addEventListener('click', () => openEditModal(
                btn.dataset.id, btn.dataset.code, btn.dataset.name, btn.dataset.active
            ));
        });
        tbody.querySelectorAll('.btn-assign-menu').forEach(btn => {
            btn.addEventListener('click', () => openAssignModal(
                btn.dataset.id, btn.dataset.name, btn.dataset.code
            ));
        });
        tbody.querySelectorAll('.btn-delete-role').forEach(btn => {
            btn.addEventListener('click', () => openDeleteModal(btn.dataset.id, btn.dataset.name));
        });
    }

    function openAddModal() {
        document.getElementById('role-modal-title').textContent = 'Tambah Role Baru';
        document.getElementById('role-id').value         = '';
        document.getElementById('role-code').value       = '';
        document.getElementById('role-name').value       = '';
        document.getElementById('role-is_active').value  = '1';
        document.getElementById('role-code').disabled    = false;
        document.getElementById('role-modal').classList.add('open');
        document.getElementById('role-code').focus();
    }

    function openEditModal(id, code, name, isActive) {
        document.getElementById('role-modal-title').textContent = 'Edit Role';
        document.getElementById('role-id').value        = id;
        document.getElementById('role-code').value      = code;
        document.getElementById('role-name').value      = name;
        document.getElementById('role-is_active').value = isActive;
        document.getElementById('role-modal').classList.add('open');
        document.getElementById('role-name').focus();
    }

    function closeRoleModal() {
        document.getElementById('role-modal').classList.remove('open');
    }

    async function saveRole() {
        const id       = document.getElementById('role-id').value;
        const code     = document.getElementById('role-code').value.trim().toUpperCase();
        const name     = document.getElementById('role-name').value.trim();
        const isActive = document.getElementById('role-is_active').value;

        if (!code)  { toast.warning('Kode role wajib diisi'); return; }
        if (!name)  { toast.warning('Nama role wajib diisi'); return; }
        if (code.includes(' ')) { toast.warning('Kode role tidak boleh mengandung spasi'); return; }

        const btn = document.getElementById('role-btn-save');
        btn.disabled    = true;
        btn.textContent = 'Menyimpan…';

        let res;
        if (id) {
            res = await api.put(`/roles/${id}`, { role_code: code, role_name: name, is_active: parseInt(isActive) });
        } else {
            res = await api.post('/roles', { role_code: code, role_name: name, is_active: parseInt(isActive) });
        }

        btn.disabled    = false;
        btn.textContent = 'Simpan';

        if (res?.success) {
            toast.success(res.message || (id ? 'Role berhasil diperbarui' : 'Role berhasil ditambahkan'));
            closeRoleModal();
            await loadRoles();
        } else {
            toast.error(res?.message || 'Gagal menyimpan role');
        }
    }

    async function openAssignModal(roleId, roleName, roleCode) {
        document.getElementById('assign-role-id').value            = roleId;
        document.getElementById('assign-role-name').textContent    = roleName;
        document.getElementById('assign-menu-list').innerHTML      = '<div class="loading-text">Memuat daftar menu…</div>';
        document.getElementById('assign-modal').classList.add('open');

        const [allMenusRes, roleDetailRes] = await Promise.all([
            api.get('/roles/menus'),
            api.get(`/roles/${roleId}`)
        ]);

        if (!allMenusRes?.success || !roleDetailRes?.success) {
            document.getElementById('assign-menu-list').innerHTML =
                '<p class="text-danger">Gagal memuat data menu</p>';
            return;
        }

        const { menus, submenus } = allMenusRes.data;
        const assignedMenuIds     = roleDetailRes.data.menu_ids    || [];
        const assignedSubmenuIds  = roleDetailRes.data.submenu_ids || [];

        const isAdminRole = roleCode === 'ADMIN';

        // Filter submenu:
        // - Semua role non-ADMIN tidak bisa mengakses /roles (manajemen role)
        // - Tapi STAFF (dan role lain) tetap bisa mengakses /users jika diizinkan
        const filteredSubmenus = submenus.filter(s => {
            if (!isAdminRole && s.submenu_link === '/roles') return false;
            return true;
        });

        let html = '';
        menus.forEach(menu => {
            const menuSubmenus = filteredSubmenus.filter(s => s.menu_id === menu.menu_id);

            // Sembunyikan menu grup (#) yang tidak punya submenu setelah filter
            if (menu.menu_link === '#' && menuSubmenus.length === 0) return;

            const menuChecked = assignedMenuIds.includes(menu.menu_id) ? 'checked' : '';

            html += `
                <div class="assign-menu-item">
                    <label class="assign-menu-label">
                        <input type="checkbox" class="menu-check assign-check-menu"
                            value="${menu.menu_id}"
                            data-link="${menu.menu_link || ''}"
                            ${menuChecked} />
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
                            <input type="checkbox" class="submenu-check assign-check-submenu"
                                value="${sub.submenu_id}"
                                data-menu-id="${sub.menu_id}"
                                ${subChecked} />
                            <span>${sub.submenu_name}</span>
                            <span class="assign-submenu-path">${sub.submenu_link || ''}</span>
                        </label>
                    `;
                });
                html += `</div>`;
            }

            html += `</div>`;
        });

        document.getElementById('assign-menu-list').innerHTML =
            html || '<p class="text-muted">Tidak ada menu tersedia</p>';

        function syncParentFromChildren(menuId) {
            const menuCheck    = document.querySelector(`.menu-check[value="${menuId}"]`);
            const childChecks  = document.querySelectorAll(`.submenu-check[data-menu-id="${menuId}"]`);
            if (!menuCheck || childChecks.length === 0) return;
            const allChecked = [...childChecks].every(c => c.checked);
            menuCheck.checked = allChecked;
        }

        function syncChildrenFromParent(menuId, checked) {
            const childChecks = document.querySelectorAll(`.submenu-check[data-menu-id="${menuId}"]`);
            childChecks.forEach(c => { c.checked = checked; });
        }

        document.querySelectorAll('.menu-check').forEach(menuCheck => {
            const menuId      = parseInt(menuCheck.value);
            const childChecks = document.querySelectorAll(`.submenu-check[data-menu-id="${menuId}"]`);
            if (childChecks.length > 0) syncParentFromChildren(menuId);
        });

        document.querySelectorAll('.menu-check').forEach(menuCheck => {
            menuCheck.addEventListener('change', function () {
                const menuId = parseInt(this.value);
                syncChildrenFromParent(menuId, this.checked);
            });
        });

        document.querySelectorAll('.submenu-check').forEach(subCheck => {
            subCheck.addEventListener('change', function () {
                const menuId = parseInt(this.dataset.menuId);
                syncParentFromChildren(menuId);
            });
        });
    }

    function closeAssignModal() {
        document.getElementById('assign-modal').classList.remove('open');
    }

    async function saveAssign() {
        const roleId     = document.getElementById('assign-role-id').value;
        const menuIds    = [...document.querySelectorAll('.menu-check:checked')].map(el => parseInt(el.value));
        const submenuIds = [...document.querySelectorAll('.submenu-check:checked')].map(el => parseInt(el.value));

        const dashboardCheck = document.querySelector('.menu-check[data-link="/dashboard"]');
        if (!dashboardCheck || !dashboardCheck.checked) {
            toast.warning('Menu Dashboard wajib dipilih sebelum menyimpan hak akses!');
            return;
        }

        const btn = document.getElementById('assign-btn-save');
        btn.disabled    = true;
        btn.textContent = 'Menyimpan…';

        const res = await api.put(`/roles/${roleId}/menus`, { menu_ids: menuIds, submenu_ids: submenuIds });

        btn.disabled    = false;
        btn.textContent = 'Simpan Hak Akses';

        if (res?.success) {
            toast.success(res.message || 'Hak akses berhasil disimpan');
            closeAssignModal();
        } else {
            toast.error(res?.message || 'Gagal menyimpan hak akses');
        }
    }

    function openDeleteModal(id, name) {
        document.getElementById('delete-role-id').value          = id;
        document.getElementById('delete-role-name').textContent  = name;
        document.getElementById('delete-role-modal').classList.add('open');
    }

    function closeDeleteModal() {
        document.getElementById('delete-role-modal').classList.remove('open');
    }

    async function confirmDeleteRole() {
        const id  = document.getElementById('delete-role-id').value;
        const btn = document.getElementById('delete-role-btn-confirm');

        btn.disabled    = true;
        btn.textContent = 'Menghapus…';

        const res = await api.delete(`/roles/${id}`);

        btn.disabled    = false;
        btn.textContent = 'Hapus Role';

        if (res?.success) {
            toast.success(res.message || 'Role berhasil dihapus');
            closeDeleteModal();
            await loadRoles();
        } else {
            toast.error(res?.message || 'Gagal menghapus role');
        }
    }

    document.getElementById('btn-add-role').addEventListener('click', openAddModal);

    document.getElementById('role-btn-save').addEventListener('click', saveRole);
    document.getElementById('role-btn-cancel').addEventListener('click', closeRoleModal);
    document.getElementById('role-modal-close').addEventListener('click', closeRoleModal);
    document.getElementById('role-modal').addEventListener('click', (e) => {
        if (e.target === document.getElementById('role-modal')) closeRoleModal();
    });

    document.getElementById('role-code').addEventListener('input', function () {
        this.value = this.value.toUpperCase().replace(/\s/g, '');
    });

    document.getElementById('assign-btn-save').addEventListener('click', saveAssign);
    document.getElementById('assign-btn-cancel').addEventListener('click', closeAssignModal);
    document.getElementById('assign-modal-close').addEventListener('click', closeAssignModal);
    document.getElementById('assign-modal').addEventListener('click', (e) => {
        if (e.target === document.getElementById('assign-modal')) closeAssignModal();
    });

    document.getElementById('delete-role-btn-confirm').addEventListener('click', confirmDeleteRole);
    document.getElementById('delete-role-btn-cancel').addEventListener('click', closeDeleteModal);
    document.getElementById('delete-role-modal-close').addEventListener('click', closeDeleteModal);
    document.getElementById('delete-role-modal').addEventListener('click', (e) => {
        if (e.target === document.getElementById('delete-role-modal')) closeDeleteModal();
    });

})();