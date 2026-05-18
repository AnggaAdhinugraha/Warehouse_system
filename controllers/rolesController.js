// controllers/rolesController.js
const db       = require('../database/db');
const response = require('../helpers/response');

const getAll = async (req, res, next) => {
    try {
        const rows = await db.query(
            `SELECT
                r.role_id,
                r.role_code,
                r.role_name,
                r.is_active,
                r.created_at,
                r.updated_at,
                COUNT(u.user_id) AS total_users
             FROM roles r
             LEFT JOIN users u ON u.role_id = r.role_id AND u.is_active = 1
             GROUP BY r.role_id
             ORDER BY r.role_id ASC`
        );
        return response.success(res, rows);
    } catch (err) {
        next(err);
    }
};

const getById = async (req, res, next) => {
    try {
        const { id } = req.params;
        if (!id) return response.badRequest(res, 'ID wajib diisi');

        const roleRows = await db.query(
            'SELECT role_id, role_code, role_name, is_active FROM roles WHERE role_id = ?',
            [id]
        );

        if (roleRows.length === 0) {
            return response.notFound(res, 'Role tidak ditemukan');
        }

        const menuIds = await db.query(
            'SELECT menu_id FROM role_menus WHERE role_id = ?', [id]
        );

        const submenuIds = await db.query(
            'SELECT submenu_id FROM role_submenus WHERE role_id = ?', [id]
        );

        return response.success(res, {
            ...roleRows[0],
            menu_ids:    menuIds.map(r => r.menu_id),
            submenu_ids: submenuIds.map(r => r.submenu_id)
        });
    } catch (err) {
        next(err);
    }
};

const create = async (req, res, next) => {
    try {
        const { role_code, role_name, is_active } = req.body;

        if (!role_code || !role_name) {
            return response.badRequest(res, 'role_code dan role_name wajib diisi');
        }

        const existing = await db.query(
            'SELECT role_id FROM roles WHERE role_code = ?',
            [role_code.toUpperCase()]
        );

        if (existing.length > 0) {
            return response.conflict(res, `Role dengan kode "${role_code}" sudah ada`);
        }

        const result = await db.query(
            `INSERT INTO roles (role_code, role_name, is_active, created_at)
             VALUES (?, ?, ?, NOW())`,
            [role_code.toUpperCase().trim(), role_name.trim(), is_active ?? 1]
        );

        return response.created(
            res,
            { role_id: result.insertId },
            `Role "${role_name}" berhasil ditambahkan`
        );
    } catch (err) {
        next(err);
    }
};

const update = async (req, res, next) => {
    try {
        const { id } = req.params;
        const { role_code, role_name, is_active } = req.body;

        if (!id) {
            return response.badRequest(res, 'ID wajib diisi');
        }

        const rows = await db.query(
            'SELECT role_id, role_code FROM roles WHERE role_id = ?', [id]
        );

        if (rows.length === 0) {
            return response.notFound(res, 'Role tidak ditemukan');
        }

        const currentRole = rows[0];

        if (currentRole.role_code === 'ADMIN') {
            if (role_code !== undefined && role_code.toUpperCase().trim() !== 'ADMIN') {
                return response.forbidden(res, 'Kode role ADMIN tidak boleh diubah');
            }
            if (is_active !== undefined && Number(is_active) !== 1) {
                return response.forbidden(res, 'Role ADMIN tidak boleh dinonaktifkan');
            }
        }

        if (role_code) {
            const existing = await db.query(
                'SELECT role_id FROM roles WHERE role_code = ? AND role_id != ?',
                [role_code.toUpperCase(), id]
            );
            if (existing.length > 0) {
                return response.conflict(res, `Kode role "${role_code}" sudah digunakan`);
            }
        }

        const updates = [];
        const values  = [];

        if (role_code  !== undefined) { updates.push('role_code = ?');  values.push(role_code.toUpperCase().trim()); }
        if (role_name  !== undefined) { updates.push('role_name = ?');  values.push(role_name.trim()); }
        if (is_active  !== undefined) { updates.push('is_active = ?');  values.push(is_active); }

        if (updates.length === 0) {
            return response.badRequest(res, 'Tidak ada field yang diperbarui');
        }

        updates.push('updated_at = NOW()');
        values.push(id);

        await db.query(
            `UPDATE roles SET ${updates.join(', ')} WHERE role_id = ?`,
            values
        );

        return response.success(res, null, 'Role berhasil diperbarui');
    } catch (err) {
        next(err);
    }
};

const remove = async (req, res, next) => {
    try {
        const { id } = req.params;

        if (!id) {
            return response.badRequest(res, 'ID wajib diisi');
        }

        const rows = await db.query(
            'SELECT role_id, role_name, role_code FROM roles WHERE role_id = ?', [id]
        );

        if (rows.length === 0) {
            return response.notFound(res, 'Role tidak ditemukan');
        }

        const role = rows[0];

        if (role.role_code === 'ADMIN') {
            return response.forbidden(res, 'Role ADMIN tidak boleh dihapus');
        }

        const userRows = await db.query(
            'SELECT user_id FROM users WHERE role_id = ? AND is_active = 1 LIMIT 1', [id]
        );

        if (userRows.length > 0) {
            return response.conflict(res, `Role "${role.role_name}" masih digunakan`);
        }

        await db.query('DELETE FROM role_menus    WHERE role_id = ?', [id]);
        await db.query('DELETE FROM role_submenus WHERE role_id = ?', [id]);
        await db.query('DELETE FROM roles         WHERE role_id = ?', [id]);

        return response.success(res, null, `Role "${role.role_name}" berhasil dihapus`);
    } catch (err) {
        next(err);
    }
};

// Bungkus assignMenus dalam transaksi agar DELETE + INSERT bersifat atomik
// Jika satu INSERT gagal, data lama tidak hilang
const assignMenus = async (req, res, next) => {
    const conn = await db.getConnection();
    try {
        const { id } = req.params;
        const { menu_ids, submenu_ids } = req.body;

        if (!id) {
            return response.badRequest(res, 'ID role wajib diisi');
        }

        const roleRows = await db.query(
            'SELECT role_id, role_name FROM roles WHERE role_id = ?', [id]
        );

        if (roleRows.length === 0) {
            return response.notFound(res, 'Role tidak ditemukan');
        }

        await conn.beginTransaction();

        await conn.execute('DELETE FROM role_menus    WHERE role_id = ?', [id]);
        await conn.execute('DELETE FROM role_submenus WHERE role_id = ?', [id]);

        if (menu_ids && menu_ids.length > 0) {
            for (const menuId of menu_ids) {
                await conn.execute(
                    'INSERT INTO role_menus (role_id, menu_id) VALUES (?, ?)',
                    [parseInt(id), parseInt(menuId)]
                );
            }
        }

        if (submenu_ids && submenu_ids.length > 0) {
            for (const subId of submenu_ids) {
                await conn.execute(
                    'INSERT INTO role_submenus (role_id, submenu_id) VALUES (?, ?)',
                    [parseInt(id), parseInt(subId)]
                );
            }
        }

        await conn.commit();

        return response.success(
            res,
            null,
            `Hak akses menu untuk role "${roleRows[0].role_name}" berhasil disimpan`
        );
    } catch (err) {
        await conn.rollback();
        next(err);
    } finally {
        conn.release();
    }
};

const getAllMenus = async (req, res, next) => {
    try {
        const menus = await db.query(
            `SELECT menu_id, menu_name, menu_link, menu_icon, is_submenu
             FROM menus
             WHERE is_active = 1
             ORDER BY menu_sequence ASC`
        );

        const submenus = await db.query(
            `SELECT s.submenu_id, s.menu_id, s.submenu_name, s.submenu_link,
                    m.menu_name AS parent_menu
             FROM submenus s
             JOIN menus m ON s.menu_id = m.menu_id
             WHERE s.is_active = 1
             ORDER BY s.submenu_sequence ASC`
        );

        return response.success(res, { menus, submenus });
    } catch (err) {
        next(err);
    }
};

module.exports = {
    getAll,
    getById,
    create,
    update,
    remove,
    assignMenus,
    getAllMenus
};