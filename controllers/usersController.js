// controllers/usersController.js
const bcrypt   = require('bcrypt');
const db       = require('../database/db');
const response = require('../helpers/response');
const { getPagination, buildWhereClause } = require('../helpers/pagination');

const getAll = async (req, res, next) => {
    try {
        const { page, limit, offset } = getPagination(req.query);
        const { is_active, role_id, search } = req.query;

        const { clause, values } = buildWhereClause(
            { 'u.is_active': is_active, 'u.role_id': role_id },
            search,
            ['u.user_name', 'u.full_name']
        );

        const countRows = await db.query(
            `SELECT COUNT(*) as total FROM users u ${clause}`, values
        );
        const total = countRows[0].total;

        const rows = await db.query(
            `SELECT u.user_id, u.user_name, u.full_name, u.is_active,
                    u.must_change_password, u.is_login,
                    u.role_id, r.role_code, r.role_name,
                    r.is_active AS role_is_active,
                    u.created_at, u.updated_at
             FROM users u
             JOIN roles r ON u.role_id = r.role_id
             ${clause}
             ORDER BY u.full_name ASC
             LIMIT ? OFFSET ?`,
            [...values, limit, offset]
        );

        return response.paginated(res, rows, total, page, limit);
    } catch (err) { next(err); }
};

const getById = async (req, res, next) => {
    try {
        const rows = await db.query(
            `SELECT u.user_id, u.user_name, u.full_name, u.is_active,
                    u.must_change_password, u.is_login,
                    u.role_id, r.role_code, r.role_name,
                    r.is_active AS role_is_active
             FROM users u
             JOIN roles r ON u.role_id = r.role_id
             WHERE u.user_id = ?`,
            [req.params.id]
        );

        if (rows.length === 0) return response.notFound(res, 'Pengguna tidak ditemukan');
        return response.success(res, rows[0]);
    } catch (err) { next(err); }
};

const create = async (req, res, next) => {
    try {
        const { user_name, full_name, password, role_id, is_active } = req.body;

        if (!user_name || !full_name || !password || !role_id) {
            return response.badRequest(res, 'user_name, full_name, password, and role_id are required');
        }

        if (password.length < 6) {
            return response.badRequest(res, 'Password harus terdiri dari 6 karakter');
        }

        const existing = await db.query(
            'SELECT user_id FROM users WHERE user_name = ?', [user_name]
        );
        if (existing.length > 0) {
            return response.conflict(res, 'Username sudah ada');
        }

        const role = await db.query(
            'SELECT role_id FROM roles WHERE role_id = ?', [role_id]
        );
        if (role.length === 0) {
            return response.badRequest(res, 'Invalid role_id');
        }

        const hashed = await bcrypt.hash(password, 10);

        const result = await db.query(
            `INSERT INTO users
             (user_name, full_name, password, role_id, is_active, must_change_password)
             VALUES (?, ?, ?, ?, ?, 1)`,
            [user_name, full_name, hashed, role_id, is_active ?? 1]
        );

        return response.created(res, { user_id: result.insertId }, 'Pengguna telah dibuat. Mereka harus mengubah kata sandi saat login pertama kali');
    } catch (err) { next(err); }
};

const update = async (req, res, next) => {
    try {
        const { user_name, full_name, role_id, is_active } = req.body;

        const rows = await db.query(
            'SELECT user_id FROM users WHERE user_id = ?', [req.params.id]
        );
        if (rows.length === 0) return response.notFound(res, 'User tidak ditemukan');

        if (user_name) {
            const existUser = await db.query(
                'SELECT user_id FROM users WHERE user_name = ? AND user_id != ?',
                [user_name, req.params.id]
            );
            if (existUser.length > 0) {
                return response.conflict(res, 'Username sudah digunakan');
            }
        }

        if (role_id) {
            const role = await db.query(
                'SELECT role_id FROM roles WHERE role_id = ?', [role_id]
            );
            if (role.length === 0) return response.badRequest(res, 'ID role tidak valid');
        }

        await db.query(
            `UPDATE users
             SET user_name = COALESCE(?, user_name),
                 full_name = COALESCE(?, full_name),
                 role_id   = COALESCE(?, role_id),
                 is_active = COALESCE(?, is_active)
             WHERE user_id = ?`,
            [user_name, full_name, role_id, is_active, req.params.id]
        );

        return response.success(res, null, 'Berhasil memperbarui user');
    } catch (err) { next(err); }
};

const resetPassword = async (req, res, next) => {
    try {
        const { new_password } = req.body;

        if (!new_password || new_password.length < 6) {
            return response.badRequest(res, 'Password baru harus terdiri dari minimal 6 karakter');
        }

        const rows = await db.query(
            'SELECT user_id FROM users WHERE user_id = ?', [req.params.id]
        );
        if (rows.length === 0) return response.notFound(res, 'User not found');

        const hashed = await bcrypt.hash(new_password, 10);

        await db.query(
            `UPDATE users
             SET password = ?, must_change_password = 1, is_login = 0
             WHERE user_id = ?`,
            [hashed, req.params.id]
        );

        return response.success(res, null, 'Kata sandi berhasil direset. Pengguna harus masuk kembali!');
    } catch (err) { next(err); }
};

const remove = async (req, res, next) => {
    try {
        const { id } = req.params;

        if (!id) {
            return response.badRequest(res, 'ID diperlukan');
        }

        const rows = await db.query(
            'SELECT user_id, full_name FROM users WHERE user_id = ?', [id]
        );

        if (rows.length === 0) {
            return response.notFound(res, 'User tidak ditemukan');
        }

        // Cek apakah user masih digunakan sebagai created_id / approval_id di orders
        const usedInOrders = await db.query(
            `SELECT COUNT(*) as total FROM orders
             WHERE created_id = ? OR approval_id = ? OR verified_id = ?`,
            [id, id, id]
        );
        if (parseInt(usedInOrders[0].total) > 0) {
            return response.conflict(res,
                `User "${rows[0].full_name}" masih terhubung dengan ${usedInOrders[0].total} pesanan, tidak dapat dihapus`
            );
        }

        // Cek apakah user masih digunakan di stock_out
        const usedInStockOut = await db.query(
            `SELECT COUNT(*) as total FROM stock_out
             WHERE created_id = ? OR approval_id = ? OR approved_id = ?`,
            [id, id, id]
        );
        if (parseInt(usedInStockOut[0].total) > 0) {
            return response.conflict(res,
                `User "${rows[0].full_name}" masih terhubung dengan ${usedInStockOut[0].total} transaksi pengeluaran barang, tidak dapat dihapus`
            );
        }

        await db.query('DELETE FROM user_menus WHERE user_id = ?', [id]);
        await db.query('DELETE FROM user_submenus WHERE user_id = ?', [id]);
        await db.query('DELETE FROM users WHERE user_id = ?', [id]);

        return response.success(res, {}, 'Berhasil menghapus user');
    } catch (err) { next(err); }
};

const getApprovers = async (req, res, next) => {
    try {
        const rows = await db.query(
            `SELECT u.user_id, u.full_name, r.role_name
             FROM users u
             JOIN roles r ON u.role_id = r.role_id
             WHERE r.role_code IN ('ADMIN', 'MGR')
               AND u.is_active = 1
             ORDER BY u.full_name ASC`
        );
        return response.success(res, rows);
    } catch (err) { next(err); }
};

const getUserMenus = async (req, res, next) => {
    try {
        const { id } = req.params;

        const user = await db.query(
            'SELECT user_id FROM users WHERE user_id = ?', [id]
        );
        if (user.length === 0) return response.notFound(res, 'User tidak ditemukan');

        const menuIds = await db.query(
            'SELECT menu_id FROM user_menus WHERE user_id = ?', [id]
        );
        const submenuIds = await db.query(
            'SELECT submenu_id FROM user_submenus WHERE user_id = ?', [id]
        );

        return response.success(res, {
            menu_ids:    menuIds.map(r => r.menu_id),
            submenu_ids: submenuIds.map(r => r.submenu_id)
        });
    } catch (err) { next(err); }
};

const assignUserMenus = async (req, res, next) => {
    try {
        const { id } = req.params;
        const { menu_ids, submenu_ids } = req.body;

        // FIX: Validasi + ambil data user cukup SEKALI di awal sebelum transaksi
        // Tidak perlu query ulang di dalam transaksi
        const userRows = await db.query(
            `SELECT u.user_id, u.full_name, r.role_code
             FROM users u
             JOIN roles r ON u.role_id = r.role_id
             WHERE u.user_id = ?`,
            [id]
        );
        if (userRows.length === 0) return response.notFound(res, 'User tidak ditemukan');

        if (userRows[0].role_code === 'ADMIN') {
            return response.forbidden(res, 'Hak akses ADMIN tidak dapat diubah');
        }

        const fullName = userRows[0].full_name;

        const conn = await db.getConnection();
        try {
            await conn.beginTransaction();

            await conn.execute('DELETE FROM user_menus WHERE user_id = ?', [id]);
            await conn.execute('DELETE FROM user_submenus WHERE user_id = ?', [id]);

            if (menu_ids && menu_ids.length > 0) {
                for (const menuId of menu_ids) {
                    await conn.execute(
                        'INSERT INTO user_menus (user_id, menu_id) VALUES (?, ?)',
                        [parseInt(id), parseInt(menuId)]
                    );
                }
            }

            if (submenu_ids && submenu_ids.length > 0) {
                for (const subId of submenu_ids) {
                    await conn.execute(
                        'INSERT INTO user_submenus (user_id, submenu_id) VALUES (?, ?)',
                        [parseInt(id), parseInt(subId)]
                    );
                }
            }

            await conn.commit();

            return response.success(
                res,
                null,
                `Hak akses menu untuk "${fullName}" berhasil disimpan`
            );
        } catch (err) {
            await conn.rollback();
            next(err);
        } finally {
            conn.release();
        }
    } catch (err) { next(err); }
};

module.exports = {
    getAll,
    getById,
    create,
    update,
    resetPassword,
    remove,
    getApprovers,
    getUserMenus,
    assignUserMenus
};