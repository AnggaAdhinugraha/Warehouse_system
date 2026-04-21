const bcrypt   = require('bcrypt');
const db       = require('../database/db');
const config   = require('../config/config');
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
                    u.role_id, r.role_code, r.role_name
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

        const hashed = await bcrypt.hash(password, config.bcryptSaltRounds || 10);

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

        // Cek apakah username baru sudah dipakai user lain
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

        const hashed = await bcrypt.hash(new_password, config.bcryptSaltRounds || 10);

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
            return response.badRequest(res, 'ID sudah ada');
        }

        // Check if user exists
        const rows = await db.query(
            'SELECT user_id FROM users WHERE user_id = ?',
            [id]
        );

        if (rows.length === 0) {
            return response.notFound(res, 'User tidak ditemukan');
        }

        // Delete user
        await db.query(
            'DELETE FROM users WHERE user_id = ?',
            [id]
        );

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

module.exports = { getAll, getById, create, update, resetPassword, remove, getApprovers };