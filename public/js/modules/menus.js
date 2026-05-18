/**
 * modules/menus.js — Menu management (khusus Admin)
 * Untuk assign menu/submenu ke role melalui UI.
 * Implementasi detail dapat dikembangkan sesuai kebutuhan.
 */
(async () => {
    async function loadMenus() {
        const res = await api.get('/menus');
        if (!res?.success) { toast.error('Failed to load menus'); return; }
        // Render menu tree
        const container = document.getElementById('menu-tree');
        if (!container) return;
        container.innerHTML = res.data.map(m => `
            <div class="card" style="margin-bottom:0.75rem;">
                <div class="card-header">
                    <span class="card-title">${m.menu_name}</span>
                    <span class="badge badge-info">${m.menu_link}</span>
                </div>
                ${m.submenus.length ? `
                <ul style="padding:0.75rem 1.25rem;list-style:none;">
                    ${m.submenus.map(s => `
                        <li style="padding:0.35rem 0;border-bottom:1px solid var(--border);font-size:0.85rem;">
                            <span>${s.submenu_name}</span>
                            <span class="text-muted" style="margin-left:0.5rem;">${s.submenu_link}</span>
                        </li>
                    `).join('')}
                </ul>` : ''}
            </div>
        `).join('');
    }

    await loadMenus();
})();