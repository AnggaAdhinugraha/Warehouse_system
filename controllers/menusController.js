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

        if (!id) {
            return response.badRequest(res, 'ID wajib diisi');
        }

        const menu = await db.query(
            'SELECT * FROM menus WHERE menu_id = ?',
            [id]
        );

        if (menu.length === 0) {
            return response.notFound(res, 'Menu tidak ditemukan');
        }

        const submenus = await db.query(
            'SELECT * FROM submenus WHERE menu_id = ? ORDER BY submenu_sequence ASC',
            [id]
        );

        return response.success(res, {
            ...menu[0],
            submenus
        });
    } catch (err) { next(err); }
};

const getByRole = async (req, res, next) => {
    try {
        const roleId = req.user.role_id;

        const menus = await db.query(
            `SELECT m.* FROM menus m
             JOIN role_menus rm ON m.menu_id = rm.menu_id
             WHERE rm.role_id = ? AND m.is_active = 1
             ORDER BY m.menu_sequence ASC`,
            [roleId]
        );

        const submenus = await db.query(
            `SELECT s.* FROM submenus s
             JOIN role_submenus rs ON s.submenu_id = rs.submenu_id
             WHERE rs.role_id = ? AND s.is_active = 1
             ORDER BY s.submenu_sequence ASC`,
            [roleId]
        );

        const result = menus
            .map(m => ({
                ...m,
                submenus: submenus.filter(s => s.menu_id === m.menu_id),
            }))
            .filter(m => !(m.menu_name === 'Master Data' && m.submenus.length === 0));

        return response.success(res, result);
    } catch (err) { next(err); }
};

const create = async (req, res, next) => {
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

        if (!id) {
            return response.badRequest(res, 'ID wajib diisi');
        }

        // Cek apakah menu ada
        const menu = await db.query(
            'SELECT menu_id FROM menus WHERE menu_id = ?',
            [id]
        );

        if (menu.length === 0) {
            return response.notFound(res, 'Menu tidak ditemukan');
        }

        // Buat query pembaruan secara dinamis
        const updates = [];
        const values = [];

        if (menu_sequence !== undefined) {
            updates.push('menu_sequence = ?');
            values.push(menu_sequence);
        }
        if (menu_name !== undefined) {
            updates.push('menu_name = ?');
            values.push(menu_name);
        }
        if (menu_icon !== undefined) {
            updates.push('menu_icon = ?');
            values.push(menu_icon || null);
        }
        if (menu_link !== undefined) {
            updates.push('menu_link = ?');
            values.push(menu_link || '#');
        }
        if (is_submenu !== undefined) {
            updates.push('is_submenu = ?');
            values.push(is_submenu);
        }
        if (is_active !== undefined) {
            updates.push('is_active = ?');
            values.push(is_active);
        }

        if (updates.length === 0) {
            return response.badRequest(res, 'Tidak ada field yang diperbarui');
        }

        values.push(id);

        await db.query(
            `UPDATE menus SET ${updates.join(', ')} WHERE menu_id = ?`,
            values
        );

        return response.success(res, {}, 'Menu berhasil diperbarui');
    } catch (err) { next(err); }
};

const remove = async (req, res, next) => {
    try {
        const { id } = req.params;

        if (!id) {
            return response.badRequest(res, 'ID wajib diisi');
        }

        // Cek apakah menu ada
        const menu = await db.query(
            'SELECT menu_id FROM menus WHERE menu_id = ?',
            [id]
        );

        if (menu.length === 0) {
            return response.notFound(res, 'Menu tidak ditemukan');
        }

        // Hapus submenu terkait terlebih dahulu (foreign key constraint)
        await db.query(
            'DELETE FROM submenus WHERE menu_id = ?',
            [id]
        );

        // Hapus dari role_menus
        await db.query(
            'DELETE FROM role_menus WHERE menu_id = ?',
            [id]
        );

        // Hapus menu
        await db.query(
            'DELETE FROM menus WHERE menu_id = ?',
            [id]
        );

        return response.success(res, {}, 'Menu berhasil dihapus');
    } catch (err) { next(err); }
};

const createMenu = async (req, res, next) => {
    try {
        const { menu_sequence, menu_name, menu_icon, menu_link, is_submenu } = req.body;
        if (!menu_sequence || !menu_name) {
            return response.badRequest(res, 'Urutan dan nama menu wajib diisi');
        }

        const result = await db.query(
            'INSERT INTO menus (menu_sequence, menu_name, menu_icon, menu_link, is_submenu) VALUES (?, ?, ?, ?, ?)',
            [menu_sequence, menu_name, menu_icon || null, menu_link || '#', is_submenu ?? 0]
        );

        return response.created(res, { menu_id: result.insertId }, 'Menu berhasil ditambahkan');
    } catch (err) { next(err); }
};

const createSubmenu = async (req, res, next) => {
    try {
        const { menu_id, submenu_sequence, submenu_name, submenu_icon, submenu_link } = req.body;
        if (!menu_id || !submenu_sequence || !submenu_name) {
            return response.badRequest(res, 'ID menu, urutan, dan nama submenu wajib diisi');
        }

        const result = await db.query(
            'INSERT INTO submenus (menu_id, submenu_sequence, submenu_name, submenu_icon, submenu_link) VALUES (?, ?, ?, ?, ?)',
            [menu_id, submenu_sequence, submenu_name, submenu_icon || null, submenu_link || '#']
        );

        return response.created(res, { submenu_id: result.insertId }, 'Submenu berhasil ditambahkan');
    } catch (err) { next(err); }
};

const assignRoleMenu = async (req, res, next) => {
    try {
        const { role_id, menu_ids, submenu_ids } = req.body;
        if (!role_id) return response.badRequest(res, 'ID role wajib diisi');

        await db.query('DELETE FROM role_menus WHERE role_id = ?', [role_id]);
        await db.query('DELETE FROM role_submenus WHERE role_id = ?', [role_id]);

        if (menu_ids?.length) {
            const menuValues = menu_ids.map(id => [role_id, id]);
            await db.query('INSERT INTO role_menus (role_id, menu_id) VALUES ?', [menuValues]);
        }

        if (submenu_ids?.length) {
            const subValues = submenu_ids.map(id => [role_id, id]);
            await db.query('INSERT INTO role_submenus (role_id, submenu_id) VALUES ?', [subValues]);
        }

        return response.success(res, null, 'Hak akses menu berhasil disimpan');
    } catch (err) { next(err); }
};

module.exports = { 
    getAll, 
    getById, 
    getByRole, 
    create, 
    update,
    remove,
    createMenu, 
    createSubmenu, 
    assignRoleMenu 
};