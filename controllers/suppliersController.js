const db       = require('../database/db');
const response = require('../helpers/response');
const { getPagination, buildWhereClause } = require('../helpers/pagination');

const getAll = async (req, res, next) => {
    try {
        const { page, limit, offset } = getPagination(req.query);
        const { is_active, search } = req.query;

        const { clause, values } = buildWhereClause(
            { 's.is_active': is_active },
            search,
            ['s.supplier_code', 's.supplier_name', 's.city']
        );

        const countRows = await db.query(
            `SELECT COUNT(*) as total FROM suppliers s ${clause}`, values
        );
        const total = countRows[0]?.total || 0;

        const rows = await db.query(
            `SELECT s.*, uc.full_name AS created_by, uu.full_name AS updated_by
             FROM suppliers s
             JOIN users uc      ON s.created_id = uc.user_id
             LEFT JOIN users uu ON s.updated_id = uu.user_id
             ${clause}
             ORDER BY s.supplier_name ASC
             LIMIT ? OFFSET ?`,
            [...values, parseInt(limit), parseInt(offset)]
        );

        return response.paginated(res, rows, total, page, limit);
    } catch (err) { next(err); }
};

const getById = async (req, res, next) => {
    try {
        const rows = await db.query(
            `SELECT s.*, uc.full_name AS created_by, uu.full_name AS updated_by
             FROM suppliers s
             JOIN users uc      ON s.created_id = uc.user_id
             LEFT JOIN users uu ON s.updated_id = uu.user_id
             WHERE s.supplier_id = ?`,
            [req.params.id]
        );
        if (rows.length === 0) return response.notFound(res, 'Supplier tidak ditemukan');
        return response.success(res, rows[0]);
    } catch (err) { next(err); }
};

const create = async (req, res, next) => {
    try {
        const {
            supplier_code, supplier_name, email,
            phone_number, city, regency, address, is_active
        } = req.body;

        // Validasi semua field wajib diisi
        if (!supplier_code || !supplier_code.trim()) {
            return response.badRequest(res, 'Kode supplier wajib diisi');
        }
        if (!supplier_name || !supplier_name.trim()) {
            return response.badRequest(res, 'Nama supplier wajib diisi');
        }
        if (!email || !email.trim()) {
            return response.badRequest(res, 'Email wajib diisi');
        }
        if (!phone_number || !phone_number.trim()) {
            return response.badRequest(res, 'Nomor telepon wajib diisi');
        }
        if (!city || !city.trim()) {
            return response.badRequest(res, 'Kota wajib diisi');
        }
        if (!regency || !regency.trim()) {
            return response.badRequest(res, 'Kabupaten wajib diisi');
        }
        if (!address || !address.trim()) {
            return response.badRequest(res, 'Alamat wajib diisi');
        }

        // Validasi: kode supplier harus angka saja
        if (!/^\d+$/.test(supplier_code.trim())) {
            return response.badRequest(res, 'Kode supplier hanya boleh berisi angka');
        }

        // Validasi: nama supplier hanya boleh huruf dan spasi
        if (!/^[a-zA-Z\s]+$/.test(supplier_name.trim())) {
            return response.badRequest(res, 'Nama supplier hanya boleh berisi huruf dan spasi');
        }

        if (supplier_code.trim().length > 10) {
            return response.badRequest(res, 'Kode supplier maksimal 10 karakter');
        }

        // Validasi: email harus format @gmail.com
        if (!/^[^\s@]+@gmail\.com$/.test(email.trim())) {
            return response.badRequest(res, 'Email harus menggunakan format @gmail.com');
        }

        // Validasi: nomor telepon harus angka saja
        if (!/^\d+$/.test(phone_number.trim())) {
            return response.badRequest(res, 'Nomor telepon hanya boleh berisi angka');
        }

        const existing = await db.query(
            'SELECT supplier_id FROM suppliers WHERE supplier_code = ?',
            [supplier_code.trim()]
        );
        if (existing.length > 0) {
            return response.conflict(res, 'Kode Supplier sudah digunakan');
        }

        const result = await db.query(
            `INSERT INTO suppliers
             (supplier_code, supplier_name, email, phone_number, city, regency, address, is_active, created_id)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                supplier_code.trim(), supplier_name.trim(),
                email.trim(), phone_number.trim(),
                city.trim(), regency.trim(),
                address.trim(), is_active ?? 1,
                req.user.user_id
            ]
        );

        return response.created(res, { supplier_id: result.insertId }, 'Supplier berhasil ditambahkan');
    } catch (err) { next(err); }
};

// FIX: Gunakan COALESCE agar kolom tidak dikosongkan jika field tidak dikirim
const update = async (req, res, next) => {
    try {
        const {
            supplier_code, supplier_name, email,
            phone_number, city, regency, address, is_active
        } = req.body;

        const rows = await db.query(
            'SELECT supplier_id FROM suppliers WHERE supplier_id = ?',
            [req.params.id]
        );
        if (rows.length === 0) return response.notFound(res, 'Supplier tidak ditemukan');

        // Validasi: kode supplier harus angka saja (jika dikirim)
        if (supplier_code && !/^\d+$/.test(supplier_code.trim())) {
            return response.badRequest(res, 'Kode supplier hanya boleh berisi angka');
        }

        // Validasi: nama supplier hanya boleh huruf dan spasi (jika dikirim)
        if (supplier_name && !/^[a-zA-Z\s]+$/.test(supplier_name.trim())) {
            return response.badRequest(res, 'Nama supplier hanya boleh berisi huruf dan spasi');
        }

        if (supplier_code && supplier_code.trim().length > 10) {
            return response.badRequest(res, 'Kode supplier maksimal 10 karakter');
        }

        // Validasi: email harus format @gmail.com (jika dikirim)
        if (email && !/^[^\s@]+@gmail\.com$/.test(email.trim())) {
            return response.badRequest(res, 'Email harus menggunakan format @gmail.com');
        }

        // Validasi: nomor telepon harus angka saja (jika dikirim)
        if (phone_number && !/^\d+$/.test(phone_number.trim())) {
            return response.badRequest(res, 'Nomor telepon hanya boleh berisi angka');
        }

        if (supplier_code) {
            const existing = await db.query(
                'SELECT supplier_id FROM suppliers WHERE supplier_code = ? AND supplier_id != ?',
                [supplier_code.trim(), req.params.id]
            );
            if (existing.length > 0) {
                return response.conflict(res, 'Kode supplier sudah digunakan');
            }
        }

        await db.query(
            `UPDATE suppliers
             SET supplier_code = COALESCE(?, supplier_code),
                 supplier_name = COALESCE(?, supplier_name),
                 email         = COALESCE(?, email),
                 phone_number  = COALESCE(?, phone_number),
                 city          = COALESCE(?, city),
                 regency       = COALESCE(?, regency),
                 address       = COALESCE(?, address),
                 is_active     = COALESCE(?, is_active),
                 updated_id    = ?
             WHERE supplier_id = ?`,
            [
                supplier_code?.trim() || null,
                supplier_name?.trim() || null,
                email?.trim()         || null,
                phone_number?.trim()  || null,
                city?.trim()          || null,
                regency?.trim()       || null,
                address?.trim()       || null,
                is_active             ?? null,
                req.user.user_id,
                req.params.id
            ]
        );

        return response.success(res, null, 'Supplier berhasil diperbarui');
    } catch (err) { next(err); }
};

const remove = async (req, res, next) => {
    try {
        const { id } = req.params;

        if (!id) return response.badRequest(res, 'ID is required');

        const rows = await db.query(
            'SELECT supplier_id, supplier_name FROM suppliers WHERE supplier_id = ?', [id]
        );
        if (rows.length === 0) return response.notFound(res, 'Supplier tidak ditemukan');

        const usedInItems = await db.query(
            'SELECT COUNT(*) as total FROM items WHERE supplier_id = ?', [id]
        );
        if (usedInItems[0].total > 0) {
            return response.conflict(res,
                `Supplier "${rows[0].supplier_name}" masih digunakan oleh ${usedInItems[0].total} barang, tidak dapat dihapus`
            );
        }

        const usedInOrders = await db.query(
            'SELECT COUNT(*) as total FROM orders WHERE supplier_id = ?', [id]
        );
        if (usedInOrders[0].total > 0) {
            return response.conflict(res,
                `Supplier "${rows[0].supplier_name}" masih memiliki ${usedInOrders[0].total} pesanan, tidak dapat dihapus`
            );
        }

        await db.query('DELETE FROM suppliers WHERE supplier_id = ?', [id]);

        return response.success(res, null, `Supplier "${rows[0].supplier_name}" berhasil dihapus`);
    } catch (err) { next(err); }
};

module.exports = { getAll, getById, create, update, remove };