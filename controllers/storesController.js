const db       = require('../database/db');
const response = require('../helpers/response');
const { getPagination, buildWhereClause } = require('../helpers/pagination');

const ALLOWED_STATUS = ['A', 'C'];

const getAll = async (req, res, next) => {
    try {
        const { page, limit, offset } = getPagination(req.query);
        const { status, search } = req.query;

        const { clause, values } = buildWhereClause(
            { 's.status': status },
            search,
            ['s.store_code', 's.store_name', 's.city']
        );

        const countRows = await db.query(
            `SELECT COUNT(*) as total FROM stores s ${clause}`, values
        );
        const total = countRows[0].total;

        const rows = await db.query(
            `SELECT s.*, uc.full_name AS created_by, uu.full_name AS updated_by
             FROM stores s
             JOIN users uc      ON s.created_id = uc.user_id
             LEFT JOIN users uu ON s.updated_id = uu.user_id
             ${clause}
             ORDER BY s.store_name ASC
             LIMIT ? OFFSET ?`,
            [...values, limit, offset]
        );

        return response.paginated(res, rows, total, page, limit);
    } catch (err) { next(err); }
};

const getById = async (req, res, next) => {
    try {
        const rows = await db.query(
            `SELECT s.*, uc.full_name AS created_by, uu.full_name AS updated_by
             FROM stores s
             JOIN users uc      ON s.created_id = uc.user_id
             LEFT JOIN users uu ON s.updated_id = uu.user_id
             WHERE s.store_id = ?`,
            [req.params.id]
        );
        if (rows.length === 0) return response.notFound(res, 'Toko tidak ditemukan');
        return response.success(res, rows[0]);
    } catch (err) { next(err); }
};

const create = async (req, res, next) => {
    try {
        const { store_code, store_name, email, phone_number, city, regency, address } = req.body;

        // Validasi semua kolom wajib diisi saat tambah toko baru
        if (!store_code)    return response.badRequest(res, 'Kode toko wajib diisi');
        if (!store_name)    return response.badRequest(res, 'Nama toko wajib diisi');
        if (!email)         return response.badRequest(res, 'Email wajib diisi');
        if (!phone_number)  return response.badRequest(res, 'Nomor telepon wajib diisi');
        if (!city)          return response.badRequest(res, 'Kota wajib diisi');
        if (!regency)       return response.badRequest(res, 'Kabupaten wajib diisi');
        if (!address)       return response.badRequest(res, 'Alamat wajib diisi');

        if (store_code.trim().length > 5) {
            return response.badRequest(res, 'Kode toko maksimal 5 karakter');
        }

        const existCode = await db.query(
            'SELECT store_id FROM stores WHERE store_code = ?',
            [store_code.trim()]
        );
        if (existCode.length > 0) {
            return response.conflict(res, 'Kode toko sudah ada');
        }

        const existName = await db.query(
            'SELECT store_id FROM stores WHERE store_name = ?',
            [store_name.trim()]
        );
        if (existName.length > 0) {
            return response.conflict(res, 'Kode toko sudah ada');
        }

        const result = await db.query(
            `INSERT INTO stores
             (store_code, store_name, email, phone_number, city, regency, address, created_id)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                store_code.trim(), store_name.trim(),
                email, phone_number,
                city, regency,
                address, req.user.user_id
            ]
        );

        return response.created(res, { store_id: result.insertId }, 'Toko berhasil dibuat');
    } catch (err) { next(err); }
};

const update = async (req, res, next) => {
    try {
        const { store_code, store_name, email, phone_number, city, regency, address, status } = req.body;

        const rows = await db.query(
            'SELECT store_id FROM stores WHERE store_id = ?',
            [req.params.id]
        );
        if (rows.length === 0) return response.notFound(res, 'Toko tidak ditemukan');

        if (status && !ALLOWED_STATUS.includes(status)) {
            return response.badRequest(res, 'Statusnya tidak valid. Allowed: A, C');
        }

        if (store_code && store_code.trim().length > 5) {
            return response.badRequest(res, 'Kode toko maksimal 5 karakter');
        }

        if (store_code) {
            const existCode = await db.query(
                'SELECT store_id FROM stores WHERE store_code = ? AND store_id != ?',
                [store_code.trim(), req.params.id]
            );
            if (existCode.length > 0) {
                return response.conflict(res, 'Kode toko sudah ada');
            }
        }

        if (store_name) {
            const existName = await db.query(
                'SELECT store_id FROM stores WHERE store_name = ? AND store_id != ?',
                [store_name.trim(), req.params.id]
            );
            if (existName.length > 0) {
                return response.conflict(res, 'Kode toko sudah ada');
            }
        }

        await db.query(
            `UPDATE stores
             SET store_code = ?, store_name = ?, email = ?, phone_number = ?,
                 city = ?, regency = ?, address = ?, status = ?, updated_id = ?
             WHERE store_id = ?`,
            [
                store_code?.trim(), store_name?.trim(),
                email || null, phone_number || null,
                city || null, regency || null,
                address || null, status,
                req.user.user_id, req.params.id
            ]
        );

        return response.success(res, null, 'Toko berhasil diperbarui');
    } catch (err) { next(err); }
};

const remove = async (req, res, next) => {
    try {
        const { id } = req.params;

        if (!id) {
            return response.badRequest(res, 'ID diperlukan');
        }

        // Check if store exists
        const rows = await db.query(
            'SELECT store_id FROM stores WHERE store_id = ?',
            [id]
        );

        if (rows.length === 0) {
            return response.notFound(res, 'Toko tidak ditemukan');
        }

        // Delete store
        await db.query(
            'DELETE FROM stores WHERE store_id = ?',
            [id]
        );

        return response.success(res, {}, 'Berhasil menghapus toko');
    } catch (err) { next(err); }
};

module.exports = { getAll, getById, create, update, remove };