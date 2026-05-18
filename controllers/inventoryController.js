// controllers/inventoryController.js
const db = require('../database/db');
const response = require('../helpers/response');
const { getPagination, buildWhereClause } = require('../helpers/pagination');

/**
 * GET ALL INVENTORY
 */
const getAll = async (req, res, next) => {
    try {
        const { page, limit, offset } = getPagination(req.query);
        const { search } = req.query;

        const { clause, values } = buildWhereClause(
            {},
            search,
            ['i.item_name', 'i.description']
        );

        const extraWhere = clause
            ? `${clause} AND i.status != 'C'`
            : `WHERE i.status != 'C'`;

        const countResult = await db.query(
            `SELECT COUNT(*) as total
             FROM inventory inv
             JOIN items i ON inv.item_id = i.item_id
             ${extraWhere}`,
            values
        );

        const total = countResult[0]?.total || 0;

        const rows = await db.query(
            `SELECT
                inv.inventory_id,
                inv.item_id,
                IFNULL(inv.on_hand_qty, 0)    AS on_hand_qty,
                IFNULL(inv.on_ordered_qty, 0) AS on_ordered_qty,
                inv.last_updated_at,
                i.item_name,
                i.description,
                i.status,
                i.min_stock,
                i.max_stock,
                i.unit_cost,
                i.unit_retail
             FROM inventory inv
             JOIN items i ON inv.item_id = i.item_id
             ${extraWhere}
             ORDER BY i.item_name ASC
             LIMIT ? OFFSET ?`,
            [...values, limit, offset]
        );

        return response.paginated(res, rows, total, page, limit);
    } catch (err) {
        next(err);
    }
};

/**
 * GET INVENTORY BY ID
 */
const getById = async (req, res, next) => {
    try {
        const { id } = req.params;

        if (!id) return response.badRequest(res, 'ID is required');

        const rows = await db.query(
            `SELECT
                inv.inventory_id,
                inv.item_id,
                IFNULL(inv.on_hand_qty, 0)    AS on_hand_qty,
                IFNULL(inv.on_ordered_qty, 0) AS on_ordered_qty,
                inv.last_updated_at,
                i.item_name,
                i.description,
                i.status,
                i.min_stock,
                i.max_stock,
                i.unit_cost,
                i.unit_retail
             FROM inventory inv
             JOIN items i ON inv.item_id = i.item_id
             WHERE inv.inventory_id = ?`,
            [id]
        );

        if (rows.length === 0) return response.notFound(res, 'Data inventaris tidak ditemukan');
        return response.success(res, rows[0]);
    } catch (err) {
        next(err);
    }
};

/**
 * GET INVENTORY BY ITEM ID
 */
const getByItemId = async (req, res, next) => {
    try {
        const { itemId } = req.params;

        if (!itemId) return response.badRequest(res, 'itemId is required');

        const rows = await db.query(
            `SELECT
                inv.inventory_id,
                inv.item_id,
                IFNULL(inv.on_hand_qty, 0)    AS on_hand_qty,
                IFNULL(inv.on_ordered_qty, 0) AS on_ordered_qty,
                inv.last_updated_at,
                i.item_name,
                i.description,
                i.status,
                i.min_stock,
                i.max_stock,
                i.unit_cost,
                i.unit_retail
             FROM inventory inv
             JOIN items i ON inv.item_id = i.item_id
             WHERE inv.item_id = ?`,
            [itemId]
        );

        if (rows.length === 0) return response.notFound(res, 'Data inventaris tidak ditemukan');
        return response.success(res, rows[0]);
    } catch (err) {
        next(err);
    }
};

/**
 * CREATE INVENTORY
 */
const create = async (req, res, next) => {
    try {
        let { item_id, on_hand_qty, on_ordered_qty } = req.body;

        if (!item_id) return response.badRequest(res, 'item_id wajib diisi');

        item_id        = parseInt(item_id);
        on_hand_qty    = parseFloat(on_hand_qty)    || 0;
        on_ordered_qty = parseFloat(on_ordered_qty) || 0;

        if (isNaN(item_id)) return response.badRequest(res, 'item_id tidak valid');

        const itemRows = await db.query(
            'SELECT status, item_name FROM items WHERE item_id = ?', [item_id]
        );
        if (itemRows.length === 0)      return response.notFound(res, 'Barang tidak ditemukan');
        if (itemRows[0].status === 'C') return response.badRequest(res, `Barang "${itemRows[0].item_name}" sudah ditutup`);
        if (itemRows[0].status === 'I') return response.badRequest(res, `Barang "${itemRows[0].item_name}" tidak aktif`);

        const existingRows = await db.query(
            'SELECT inventory_id FROM inventory WHERE item_id = ?', [item_id]
        );
        if (existingRows.length > 0) {
            return response.badRequest(res, `Inventaris untuk barang "${itemRows[0].item_name}" sudah ada`);
        }

        const result = await db.query(
            `INSERT INTO inventory (item_id, on_hand_qty, on_ordered_qty, created_at, last_updated_at)
             VALUES (?, ?, ?, NOW(), NOW())`,
            [item_id, on_hand_qty, on_ordered_qty]
        );

        return response.created(res, { inventory_id: result.insertId }, `Inventaris untuk "${itemRows[0].item_name}" berhasil dibuat`);
    } catch (err) {
        next(err);
    }
};

/**
 * UPDATE INVENTORY
 */
const update = async (req, res, next) => {
    try {
        const { id } = req.params;
        let { on_hand_qty, on_ordered_qty } = req.body;

        if (!id) return response.badRequest(res, 'ID is required');

        const invRows = await db.query(
            'SELECT item_id FROM inventory WHERE inventory_id = ?', [id]
        );
        if (invRows.length === 0) return response.notFound(res, 'Data inventaris tidak ditemukan');

        const itemRows = await db.query(
            'SELECT status, item_name, max_stock FROM items WHERE item_id = ?', [invRows[0].item_id]
        );
        if (itemRows.length === 0)      return response.notFound(res, 'Barang tidak ditemukan');
        if (itemRows[0].status === 'C') return response.badRequest(res, `Barang "${itemRows[0].item_name}" sudah ditutup`);
        if (itemRows[0].status === 'I') return response.badRequest(res, `Barang "${itemRows[0].item_name}" tidak aktif`);

        const updates = [];
        const values  = [];

        if (on_hand_qty !== undefined) {
            on_hand_qty = parseFloat(on_hand_qty);
            if (isNaN(on_hand_qty)) return response.badRequest(res, 'on_hand_qty tidak valid');
            if (on_hand_qty < 0)    return response.badRequest(res, 'Stok tidak boleh negatif');

            const maxStock = parseFloat(itemRows[0].max_stock);
            if (on_hand_qty > maxStock) {
                return response.badRequest(res,
                    `Stok tersedia (${on_hand_qty}) melebihi jumlah maksimum stok (${maxStock})`
                );
            }

            updates.push('on_hand_qty = ?');
            values.push(on_hand_qty);
        }

        if (on_ordered_qty !== undefined) {
            on_ordered_qty = parseFloat(on_ordered_qty);
            if (isNaN(on_ordered_qty)) return response.badRequest(res, 'on_ordered_qty tidak valid');
            if (on_ordered_qty < 0)    return response.badRequest(res, 'Qty dipesan tidak boleh negatif');
            updates.push('on_ordered_qty = ?');
            values.push(on_ordered_qty);
        }

        if (updates.length === 0) return response.badRequest(res, 'Tidak ada field yang diperbarui');

        updates.push('last_updated_at = NOW()');
        values.push(id);

        await db.query(
            `UPDATE inventory SET ${updates.join(', ')} WHERE inventory_id = ?`,
            values
        );

        return response.success(res, null, `Inventaris "${itemRows[0].item_name}" berhasil diperbarui`);
    } catch (err) {
        next(err);
    }
};

/**
 * DELETE INVENTORY
 */
const remove = async (req, res, next) => {
    try {
        const { id } = req.params;

        if (!id) return response.badRequest(res, 'ID is required');

        const rows = await db.query(
            `SELECT inv.inventory_id, inv.on_hand_qty, i.item_name
             FROM inventory inv
             JOIN items i ON inv.item_id = i.item_id
             WHERE inv.inventory_id = ?`,
            [id]
        );
        if (rows.length === 0) return response.notFound(res, 'Data inventaris tidak ditemukan');

        if (parseFloat(rows[0].on_hand_qty) > 0) {
            return response.conflict(res,
                `Inventaris "${rows[0].item_name}" masih memiliki stok ${rows[0].on_hand_qty}, tidak dapat dihapus`
            );
        }

        await db.query('DELETE FROM inventory WHERE inventory_id = ?', [id]);

        return response.success(res, null, `Inventaris "${rows[0].item_name}" berhasil dihapus`);
    } catch (err) {
        next(err);
    }
};

/**
 * ADJUST INVENTORY — SET nilai absolut stok
 *
 * Aturan validasi:
 * - on_hand_qty baru tidak boleh negatif
 * - on_hand_qty baru tidak boleh melebihi max_stock
 * - Jika ada pesanan aktif (on_ordered_qty > 0):
 *     on_hand_qty_baru + on_ordered_qty tidak boleh melebihi max_stock
 *     (karena saat pesanan diterima, stok akan bertambah sebesar on_ordered_qty
 *      dan bisa melampaui batas maksimum)
 */
const adjust = async (req, res, next) => {
    try {
        let { item_id, on_hand_qty } = req.body;

        if (item_id === undefined || on_hand_qty === undefined) {
            return response.badRequest(res, 'item_id dan on_hand_qty wajib diisi');
        }

        item_id     = parseInt(item_id);
        on_hand_qty = parseFloat(on_hand_qty);

        if (isNaN(item_id) || isNaN(on_hand_qty)) {
            return response.badRequest(res, 'item_id atau on_hand_qty tidak valid');
        }
        if (on_hand_qty < 0) {
            return response.badRequest(res, 'Stok tidak boleh negatif');
        }

        const itemRows = await db.query(
            'SELECT status, item_name, max_stock FROM items WHERE item_id = ?', [item_id]
        );
        if (itemRows.length === 0)      return response.notFound(res, 'Barang tidak ditemukan');
        if (itemRows[0].status === 'C') return response.badRequest(res, `Barang "${itemRows[0].item_name}" sudah ditutup`);
        if (itemRows[0].status === 'I') return response.badRequest(res, `Barang "${itemRows[0].item_name}" tidak aktif`);

        const maxStock = parseFloat(itemRows[0].max_stock);
        if (on_hand_qty > maxStock) {
            return response.badRequest(res,
                `Stok tersedia (${on_hand_qty}) melebihi jumlah maksimum stok (${maxStock})`
            );
        }

        const invRows = await db.query(
            'SELECT inventory_id, on_hand_qty, on_ordered_qty FROM inventory WHERE item_id = ?', [item_id]
        );
        if (invRows.length === 0) return response.notFound(res, 'Data inventaris tidak ditemukan');

        const onOrderedQty = parseFloat(invRows[0].on_ordered_qty) || 0;

        // Jika ada pesanan aktif, pastikan stok baru + stok dipesan tidak melebihi max_stock
        // karena saat pesanan diterima, on_hand_qty akan bertambah sebesar on_ordered_qty
        if (onOrderedQty > 0) {
            const projectedTotal = on_hand_qty + onOrderedQty;
            if (projectedTotal > maxStock) {
                return response.badRequest(res,
                    `Stok "${itemRows[0].item_name}" tidak dapat disesuaikan ke ${on_hand_qty} — ` +
                    `terdapat pesanan aktif sebesar ${onOrderedQty} unit. ` +
                    `Jika pesanan diterima, total stok akan menjadi ${projectedTotal} dan melebihi batas maksimum (${maxStock}). ` +
                    `Stok baru maksimal yang diizinkan: ${maxStock - onOrderedQty}.`
                );
            }
        }

        const oldQty = parseFloat(invRows[0].on_hand_qty);

        await db.query(
            `UPDATE inventory SET on_hand_qty = ?, last_updated_at = NOW() WHERE item_id = ?`,
            [on_hand_qty, item_id]
        );

        return response.success(res, {
            item_id,
            item_name:  itemRows[0].item_name,
            old_qty:    oldQty,
            new_qty:    on_hand_qty,
            difference: on_hand_qty - oldQty
        }, `Stok "${itemRows[0].item_name}" berhasil disesuaikan dari ${oldQty} menjadi ${on_hand_qty}`);
    } catch (err) {
        next(err);
    }
};

module.exports = {
    getAll,
    getById,
    getByItemId,
    create,
    update,
    remove,
    adjust
};