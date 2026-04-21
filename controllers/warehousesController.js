const db       = require('../database/db');
const response = require('../helpers/response');
const { getPagination, buildWhereClause } = require('../helpers/pagination');

const ALLOWED_STATUS = ['A', 'C'];

const getAll = async (req, res, next) => {
    try {
        const { page, limit, offset } = getPagination(req.query);
        const { status, search } = req.query;

        const { clause, values } = buildWhereClause(
            { 'w.status': status },
            search,
            ['w.warehouse_code', 'w.warehouse_name', 'w.city']
        );

        const countRows = await db.query(
            `SELECT COUNT(*) as total FROM warehouses w ${clause}`, values
        );
        const total = countRows[0].total;

        const rows = await db.query(
            `SELECT w.*, uc.full_name AS created_by, uu.full_name AS updated_by
             FROM warehouses w
             JOIN users uc      ON w.created_id = uc.user_id
             LEFT JOIN users uu ON w.updated_id = uu.user_id
             ${clause}
             ORDER BY w.warehouse_name ASC
             LIMIT ? OFFSET ?`,
            [...values, limit, offset]
        );

        return response.paginated(res, rows, total, page, limit);
    } catch (err) { next(err); }
};

const getById = async (req, res, next) => {
    try {
        const rows = await db.query(
            `SELECT w.*, uc.full_name AS created_by, uu.full_name AS updated_by
             FROM warehouses w
             JOIN users uc      ON w.created_id = uc.user_id
             LEFT JOIN users uu ON w.updated_id = uu.user_id
             WHERE w.warehouse_id = ?`,
            [req.params.id]
        );
        if (rows.length === 0) return response.notFound(res, 'Gudang tidak ditemukan');
        return response.success(res, rows[0]);
    } catch (err) { next(err); }
};

const create = async (req, res, next) => {
    try {
        const { warehouse_code, warehouse_name, email, phone_number, city, regency, address } = req.body;

        // Validasi semua kolom wajib diisi saat tambah gudang baru
        if (!warehouse_code)  return response.badRequest(res, 'Kode gudang wajib diisi');
        if (!warehouse_name)  return response.badRequest(res, 'Nama gudang wajib diisi');
        if (!email)           return response.badRequest(res, 'Email wajib diisi');
        if (!phone_number)    return response.badRequest(res, 'Nomor telepon wajib diisi');
        if (!city)            return response.badRequest(res, 'Kota wajib diisi');
        if (!regency)         return response.badRequest(res, 'Kabupaten wajib diisi');
        if (!address)         return response.badRequest(res, 'Alamat wajib diisi');

        if (warehouse_code.trim().length > 5) {
            return response.badRequest(res, 'warehouse_code maksimal 5 karakter');
        }

        const existCode = await db.query(
            'SELECT warehouse_id FROM warehouses WHERE warehouse_code = ?',
            [warehouse_code.trim()]
        );
        if (existCode.length > 0) {
            return response.conflict(res, 'Kode gudang sudah ada');
        }

        const result = await db.query(
            `INSERT INTO warehouses
             (warehouse_code, warehouse_name, email, phone_number, city, regency, address, created_id)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                warehouse_code.trim(), warehouse_name.trim(),
                email, phone_number,
                city, regency,
                address, req.user.user_id
            ]
        );

        return response.created(res, { warehouse_id: result.insertId }, 'Gudang berhasil dibuat');
    } catch (err) { next(err); }
};

const update = async (req, res, next) => {
    try {
        const { warehouse_code, warehouse_name, email, phone_number, city, regency, address, status } = req.body;

        const rows = await db.query(
            'SELECT warehouse_id FROM warehouses WHERE warehouse_id = ?',
            [req.params.id]
        );
        if (rows.length === 0) return response.notFound(res, 'Gudang tidak ditemukan');

        if (status && !ALLOWED_STATUS.includes(status)) {
            return response.badRequest(res, 'Invalid status. Allowed: A, C');
        }

        if (warehouse_code && warehouse_code.trim().length > 5) {
            return response.badRequest(res, 'warehouse_code maksimal 5 karakter');
        }

        if (warehouse_code) {
            const existCode = await db.query(
                'SELECT warehouse_id FROM warehouses WHERE warehouse_code = ? AND warehouse_id != ?',
                [warehouse_code.trim(), req.params.id]
            );
            if (existCode.length > 0) {
                return response.conflict(res, 'Kode gudang sudah ada');
            }
        }

        await db.query(
            `UPDATE warehouses
             SET warehouse_code = ?, warehouse_name = ?, email = ?, phone_number = ?,
                 city = ?, regency = ?, address = ?, status = ?, updated_id = ?
             WHERE warehouse_id = ?`,
            [
                warehouse_code?.trim(), warehouse_name?.trim(),
                email || null, phone_number || null,
                city || null, regency || null,
                address || null, status,
                req.user.user_id, req.params.id
            ]
        );

        return response.success(res, null, 'Gudang berhasil diperbarui');
    } catch (err) { next(err); }
};

const remove = async (req, res, next) => {
    try {
        const { id } = req.params;

        if (!id) {
            return response.badRequest(res, 'ID sudah ada');
        }

        // Check if warehouse exists
        const rows = await db.query(
            'SELECT warehouse_id FROM warehouses WHERE warehouse_id = ?',
            [id]
        );

        if (rows.length === 0) {
            return response.notFound(res, 'Gudang tidak ditemukan!');
        }

        // Delete warehouse
        await db.query(
            'DELETE FROM warehouses WHERE warehouse_id = ?',
            [id]
        );

        return response.success(res, {}, 'Berhasil menghapus gudang');
    } catch (err) { next(err); }
};

module.exports = { getAll, getById, create, update, remove };