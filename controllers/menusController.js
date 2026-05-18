// controllers/menusController.js
const db       = require('../database/db');
const response = require('../helpers/response');

const getAll = async (req, res, next) => {
    try {
        const menus = await db.query(
            'SELECT * FROM menus WHERE is_active = 1 ORDER BY menu_sequence ASC'
        );
        const submenus = await db.query(
            'SELECT * FROM submenus WHERE is_active = 1 ORDER BY submenu_sequence ASC'
        );

        const result = menus.map(m => ({
            ...m,
            submenus: submenus.filter(s => s.menu_id === m.menu_id),
        }));

        return response.success(res, result);
    } catch (err) { next(err); }
};

const getById = async (req, res, next) => {
    try {
        const { id } = req.params;

        if (!id) return response.badRequest(res, 'ID wajib diisi');

        const menu = await db.query(
            'SELECT * FROM menus WHERE menu_id = ?', [id]
        );

        if (menu.length === 0) return response.notFound(res, 'Menu tidak ditemukan');

        const submenus = await db.query(
            'SELECT * FROM submenus WHERE menu_id = ? ORDER BY submenu_sequence ASC', [id]
        );

        return response.success(res, { ...menu[0], submenus });
    } catch (err) { next(err); }
};

const getByRole = async (req, res, next) => {
    try {
        const userId   = req.user.user_id;
        const roleId   = req.user.role_id;
        const roleCode = req.user.role_code;

        if (roleCode === 'ADMIN') {
            const menus = await db.query(
                'SELECT * FROM menus WHERE is_active = 1 ORDER BY menu_sequence ASC'
            );
            const submenus = await db.query(
                'SELECT * FROM submenus WHERE is_active = 1 ORDER BY submenu_sequence ASC'
            );
            const result = menus.map(m => ({
                ...m,
                submenus: submenus.filter(s => s.menu_id === m.menu_id),
            }));
            return response.success(res, result);
        }

        const userMenuCheck = await db.query(
            'SELECT COUNT(*) as total FROM user_menus WHERE user_id = ?', [userId]
        );
        const hasUserMenus = userMenuCheck[0].total > 0;

        let menus, submenus;

        if (hasUserMenus) {
            menus = await db.query(
                `SELECT m.* FROM menus m
                 JOIN user_menus um ON m.menu_id = um.menu_id
                 WHERE um.user_id = ? AND m.is_active = 1
                 ORDER BY m.menu_sequence ASC`,
                [userId]
            );
            submenus = await db.query(
                `SELECT s.* FROM submenus s
                 JOIN user_submenus us ON s.submenu_id = us.submenu_id
                 WHERE us.user_id = ? AND s.is_active = 1
                 ORDER BY s.submenu_sequence ASC`,
                [userId]
            );
        } else {
            menus = await db.query(
                `SELECT m.* FROM menus m
                 JOIN role_menus rm ON m.menu_id = rm.menu_id
                 WHERE rm.role_id = ? AND m.is_active = 1
                 ORDER BY m.menu_sequence ASC`,
                [roleId]
            );
            submenus = await db.query(
                `SELECT s.* FROM submenus s
                 JOIN role_submenus rs ON s.submenu_id = rs.submenu_id
                 WHERE rs.role_id = ? AND s.is_active = 1
                 ORDER BY s.submenu_sequence ASC`,
                [roleId]
            );
        }

        if (submenus.length > 0) {
            const existingMenuIds = new Set(menus.map(m => m.menu_id));
            const missingMenuIds  = [...new Set(
                submenus
                    .map(s => s.menu_id)
                    .filter(mid => !existingMenuIds.has(mid))
            )];

            if (missingMenuIds.length > 0) {
                const placeholders = missingMenuIds.map(() => '?').join(', ');
                const missingMenus = await db.query(
                    `SELECT * FROM menus
                     WHERE menu_id IN (${placeholders}) AND is_active = 1
                     ORDER BY menu_sequence ASC`,
                    missingMenuIds
                );
                menus = [...menus, ...missingMenus];
                menus.sort((a, b) => a.menu_sequence - b.menu_sequence);
            }
        }

        const result = menus
            .map(m => ({
                ...m,
                submenus: submenus.filter(s => s.menu_id === m.menu_id),
            }))
            .filter(m => !(m.menu_name === 'Master Data' && m.submenus.length === 0));

        return response.success(res, result);
    } catch (err) { next(err); }
};

// Hapus fungsi create() yang duplikat dengan createMenu()
// Gunakan satu fungsi createMenu() saja yang konsisten dengan is_active = 1
const createMenu = async (req, res, next) => {
    try {
        const { menu_sequence, menu_name, menu_icon, menu_link, is_submenu } = req.body;

        if (!menu_sequence || !menu_name) {
            return response.badRequest(res, 'Urutan dan nama menu wajib diisi');
        }

        const result = await db.query(
            'INSERT INTO menus (menu_sequence, menu_name, menu_icon, menu_link, is_submenu, is_active) VALUES (?, ?, ?, ?, ?, 1)',
            [menu_sequence, menu_name, menu_icon || null, menu_link || '#', is_submenu ?? 0]
        );

        return response.created(res, { menu_id: result.insertId }, 'Menu berhasil ditambahkan');
    } catch (err) { next(err); }
};

const update = async (req, res, next) => {
    try {
        const { id } = req.params;
        const { menu_sequence, menu_name, menu_icon, menu_link, is_submenu, is_active } = req.body;

        if (!id) return response.badRequest(res, 'ID wajib diisi');

        const menu = await db.query(
            'SELECT menu_id FROM menus WHERE menu_id = ?', [id]
        );
        if (menu.length === 0) return response.notFound(res, 'Menu tidak ditemukan');

        const updates = [];
        const values  = [];

        if (menu_sequence !== undefined) { updates.push('menu_sequence = ?'); values.push(menu_sequence); }
        if (menu_name     !== undefined) { updates.push('menu_name = ?');     values.push(menu_name); }
        if (menu_icon     !== undefined) { updates.push('menu_icon = ?');     values.push(menu_icon || null); }
        if (menu_link     !== undefined) { updates.push('menu_link = ?');     values.push(menu_link || '#'); }
        if (is_submenu    !== undefined) { updates.push('is_submenu = ?');    values.push(is_submenu); }
        if (is_active     !== undefined) { updates.push('is_active = ?');     values.push(is_active); }

        if (updates.length === 0) return response.badRequest(res, 'Tidak ada field yang diperbarui');

        values.push(id);

        await db.query(
            `UPDATE menus SET ${updates.join(', ')} WHERE menu_id = ?`, values
        );

        return response.success(res, {}, 'Menu berhasil diperbarui');
    } catch (err) { next(err); }
};

const remove = async (req, res, next) => {
    try {
        const { id } = req.params;

        if (!id) return response.badRequest(res, 'ID wajib diisi');

        const menu = await db.query(
            'SELECT menu_id FROM menus WHERE menu_id = ?', [id]
        );
        if (menu.length === 0) return response.notFound(res, 'Menu tidak ditemukan');

        await db.query('DELETE FROM submenus WHERE menu_id = ?', [id]);
        await db.query('DELETE FROM role_menus WHERE menu_id = ?', [id]);
        await db.query('DELETE FROM user_menus WHERE menu_id = ?', [id]);
        await db.query('DELETE FROM menus WHERE menu_id = ?', [id]);

        return response.success(res, {}, 'Menu berhasil dihapus');
    } catch (err) { next(err); }
};

const createSubmenu = async (req, res, next) => {
    try {
        const { menu_id, submenu_sequence, submenu_name, submenu_icon, submenu_link } = req.body;

        if (!menu_id || !submenu_sequence || !submenu_name) {
            return response.badRequest(res, 'ID menu, urutan, dan nama submenu wajib diisi');
        }

        const menuExists = await db.query(
            'SELECT menu_id FROM menus WHERE menu_id = ? AND is_active = 1', [menu_id]
        );
        if (menuExists.length === 0) {
            return response.notFound(res, 'Menu induk tidak ditemukan atau tidak aktif');
        }

        const result = await db.query(
            'INSERT INTO submenus (menu_id, submenu_sequence, submenu_name, submenu_icon, submenu_link) VALUES (?, ?, ?, ?, ?)',
            [menu_id, submenu_sequence, submenu_name, submenu_icon || null, submenu_link || '#']
        );

        return response.created(res, { submenu_id: result.insertId }, 'Submenu berhasil ditambahkan');
    } catch (err) { next(err); }
};

// Bungkus assignRoleMenu dalam transaksi agar DELETE + INSERT bersifat atomik
// Jika INSERT gagal di tengah jalan, data lama tidak hilang
const assignRoleMenu = async (req, res, next) => {
    const conn = await db.getConnection();
    try {
        const { role_id, menu_ids, submenu_ids } = req.body;

        if (!role_id) {
            return response.badRequest(res, 'ID role wajib diisi');
        }

        await conn.beginTransaction();

        await conn.execute('DELETE FROM role_menus WHERE role_id = ?', [role_id]);
        await conn.execute('DELETE FROM role_submenus WHERE role_id = ?', [role_id]);

        if (menu_ids?.length) {
            for (const menuId of menu_ids) {
                await conn.execute(
                    'INSERT INTO role_menus (role_id, menu_id) VALUES (?, ?)',
                    [parseInt(role_id), parseInt(menuId)]
                );
            }
        }

        if (submenu_ids?.length) {
            for (const subId of submenu_ids) {
                await conn.execute(
                    'INSERT INTO role_submenus (role_id, submenu_id) VALUES (?, ?)',
                    [parseInt(role_id), parseInt(subId)]
                );
            }
        }

        await conn.commit();

        return response.success(res, null, 'Hak akses menu berhasil disimpan');
    } catch (err) {
        await conn.rollback();
        next(err);
    } finally {
        conn.release();
    }
};

module.exports = {
    getAll,
    getById,
    getByRole,
    createMenu,   // export createMenu (bukan create) sebagai satu-satunya fungsi buat menu
    update,
    remove,
    createSubmenu,
    assignRoleMenu
};