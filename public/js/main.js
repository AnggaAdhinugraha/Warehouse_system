/**
 * Main Application - /public/js/main.js
 */

const SIDEBAR_MENUS = [
    { href: '/index.html',            icon: '🏠', label: 'Dashboard' },
    { href: '/pages/items.html',      icon: '📦', label: 'Barang' },
    { href: '/pages/inventory.html',  icon: '📊', label: 'Inventori' },
    { href: '/pages/orders.html',     icon: '🚚', label: 'Pesanan' },
    { href: '/pages/suppliers.html',  icon: '🏭', label: 'Supplier' },
    { href: '/pages/stores.html',     icon: '🏪', label: 'Toko' },
    { href: '/pages/warehouses.html', icon: '🏗️', label: 'Gudang' },
    //Menu Pengguna hanya tampil untuk ADMIN & MGR (dikontrol di renderSidebarMenu)
    { href: '/pages/users.html',      icon: '👥', label: 'Pengguna', roles: ['ADMIN', 'MGR'] },
    { href: '/pages/reports.html',    icon: '📈', label: 'Laporan' },
];

// SVG ikon logout (panah keluar)
const LOGOUT_ICON = `
    <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"
        viewBox="0 0 24 24" fill="none" stroke="currentColor"
        stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
        <polyline points="16 17 21 12 16 7"/>
        <line x1="21" y1="12" x2="9" y2="12"/>
    </svg>
`;

class WarehouseApp {
    constructor() {
        this.currentUser = null;
        this.isAuthenticated = false;
    }

    async init() {
        console.log('[WarehouseApp] Starting initialization...');
        try {
            const isAuth = await this.checkAuthentication();
            if (!isAuth) return;

            this.updateUserInterface();
            this.renderSidebarMenu();
            this.setActiveMenuByCurrentPage();
            this.setupLogoutButton();
            this.triggerPageInit();

            console.log('[WarehouseApp] ✓ Initialization complete');
        } catch (error) {
            console.error('[WarehouseApp] Fatal error:', error);
            window.location.href = '/login.html';
        }
    }

    async checkAuthentication() {
        try {
            console.log('[Auth] Checking session...');

            const response = await fetch('/api/auth/me', {
                method: 'GET',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' }
            });

            if (!response.ok) {
                console.log('[Auth] Session invalid - HTTP', response.status);
                window.location.href = '/login.html';
                return false;
            }

            const result = await response.json();

            if (!result.success || !result.data) {
                console.log('[Auth] Invalid API response');
                window.location.href = '/login.html';
                return false;
            }

            if (result.data.must_change_password) {
                const currentPage = window.location.pathname;
                if (!currentPage.includes('change-password')) {
                    console.log('[Auth] Must change password - redirecting');
                    window.location.href = '/change-password.html';
                    return false;
                }
            }

            this.currentUser = result.data;
            this.isAuthenticated = true;
            Auth.saveUser(result.data);

            console.log('[Auth] ✓ Authenticated as:', this.currentUser.user_name);
            return true;

        } catch (error) {
            console.error('[Auth] Connection error:', error);
            window.location.href = '/login.html';
            return false;
        }
    }

    // Render user chip + logout icon SVG secara dinamis
    updateUserInterface() {
        try {
            const user = this.currentUser;

            // Update avatar
            const avatarEl = document.getElementById('user-avatar');
            if (avatarEl) {
                avatarEl.textContent = (user.full_name || user.user_name || 'U')
                    .charAt(0).toUpperCase();
            }

            // Update nama
            const fullNameEl = document.getElementById('user-full-name');
            if (fullNameEl) {
                fullNameEl.textContent = user.full_name || user.user_name || 'User';
            }

            // Update role
            const roleEl = document.getElementById('user-role');
            if (roleEl) {
                roleEl.textContent = user.role_name || user.role_code || 'User';
            }

            // Inject SVG logout icon ke tombol logout
            const logoutBtn = document.getElementById('btn-logout');
            if (logoutBtn) {
                logoutBtn.innerHTML = LOGOUT_ICON;
                logoutBtn.title     = 'Keluar';
            }

            console.log('[UI] ✓ User interface updated');
        } catch (error) {
            console.error('[UI] Error updating interface:', error);
        }
    }

    renderSidebarMenu() {
        try {
            const menuEl = document.getElementById('sidebar-menu');
            if (!menuEl) return;

            // Ambil role_code user yang sedang login
            const userRoleCode = this.currentUser?.role_code || '';

            // Filter menu: tampilkan hanya jika tidak ada roles restriction,
            // atau role user ada di dalam array roles menu tersebut
            const visibleMenus = SIDEBAR_MENUS.filter(menu => {
                if (!menu.roles) return true;
                return menu.roles.includes(userRoleCode);
            });

            menuEl.innerHTML = visibleMenus.map(menu => `
                <li class="menu-item">
                    <a href="${menu.href}" class="menu-link">
                        <span>${menu.icon}</span>
                        <span>${menu.label}</span>
                    </a>
                </li>
            `).join('');

            console.log('[Nav] ✓ Sidebar menu rendered');
        } catch (error) {
            console.error('[Nav] Error rendering sidebar:', error);
        }
    }

    setActiveMenuByCurrentPage() {
        try {
            const currentPath = window.location.pathname;

            document.querySelectorAll('.menu-link').forEach(link => {
                link.classList.remove('active');
                const href = link.getAttribute('href');
                if (this.isMenuMatch(currentPath, href)) {
                    link.classList.add('active');
                    console.log('[Menu] ✓ Active:', href);
                }
            });
        } catch (error) {
            console.error('[Menu] Error setting active menu:', error);
        }
    }

    isMenuMatch(currentPath, menuHref) {
        if (!menuHref || menuHref === '#') return false;

        const normalize = (p) => p
            .replace(/\.html$/, '')
            .replace(/\/$/, '')
            .toLowerCase() || '/';

        const current = normalize(currentPath);
        const menu    = normalize(menuHref);

        if (current === menu) return true;

        if (menu === '/index' || menu === '') {
            return current === '/' || current === '/index';
        }

        return current === menu;
    }

    setupLogoutButton() {
        try {
            const logoutBtn = document.getElementById('btn-logout');
            if (logoutBtn) {
                logoutBtn.addEventListener('click', async (e) => {
                    e.preventDefault();
                    await this.logout();
                });
                console.log('[Logout] ✓ Button setup');
            }
        } catch (error) {
            console.error('[Logout] Error:', error);
        }
    }

    async logout() {
        try {
            await fetch('/api/auth/logout', {
                method: 'POST',
                credentials: 'include',
                headers: { 'Content-Type': 'application/json' }
            });
        } catch (e) {
            console.error('[Logout] API error:', e);
        } finally {
            Auth.clearUser();
            window.location.href = '/login.html';
        }
    }

    triggerPageInit() {
        if (typeof window.pageInit === 'function') {
            console.log('[PageInit] Triggering...');
            Promise.resolve(window.pageInit()).catch(err => {
                console.error('[PageInit] Non-fatal error:', err);
            });
        }
    }

    getUser()           { return this.currentUser; }
    hasPermission(perm) { return this.currentUser?.permissions?.includes(perm) ?? false; }
}

// Helper global: render empty table
function renderEmptyTable(tbodyId, colspan) {
    const el = document.getElementById(tbodyId);
    if (el) el.innerHTML = `<tr><td colspan="${colspan}" class="text-center text-muted">Tidak ada data</td></tr>`;
}

// Helper global: confirm dialog
function confirmAction(message) {
    return window.confirm(message || 'Apakah Anda yakin?');
}

// Helper global: render pagination
function renderPagination(containerId, pagination, onPageChange) {
    const el = document.getElementById(containerId);
    if (!el || !pagination) return;

    const { page, totalPages } = pagination;
    if (totalPages <= 1) {
        el.innerHTML = '';
        return;
    }

    const pages = [];

    pages.push(`
        <button class="btn btn-ghost btn-sm ${page <= 1 ? 'disabled' : ''}"
            ${page <= 1 ? 'disabled' : ''}
            onclick="(${onPageChange})(${page - 1})">
            ← Prev
        </button>
    `);

    for (let i = 1; i <= totalPages; i++) {
        if (i === 1 || i === totalPages || (i >= page - 1 && i <= page + 1)) {
            pages.push(`
                <button class="btn btn-sm ${i === page ? 'btn-primary' : 'btn-ghost'}"
                    onclick="(${onPageChange})(${i})">
                    ${i}
                </button>
            `);
        } else if (i === page - 2 || i === page + 2) {
            pages.push(`<span class="text-muted" style="padding:0 4px">…</span>`);
        }
    }

    pages.push(`
        <button class="btn btn-ghost btn-sm ${page >= totalPages ? 'disabled' : ''}"
            ${page >= totalPages ? 'disabled' : ''}
            onclick="(${onPageChange})(${page + 1})">
            Next →
        </button>
    `);

    el.innerHTML = `<div class="pagination">${pages.join('')}</div>`;
}

// Init app
const app = new WarehouseApp();

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => app.init());
} else {
    app.init();
}

window.warehouseApp = app;