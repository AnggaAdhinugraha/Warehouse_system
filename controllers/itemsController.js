// controllers/itemsController.js
const db       = require('../database/db');
const response = require('../helpers/response');

const MAX_STOCK = 5000;

// GET /items
exports.getAll = async (req, res, next) => {
    try {
        const page   = parseInt(req.query.page)  || 1;
        const limit  = parseInt(req.query.limit) || 15;
        const search = req.query.search?.trim()  || '';
        const status = req.query.status          || '';
        const offset = (page - 1) * limit;

        let whereClauses = [];
        let params       = [];

        if (search) {
            whereClauses.push('(i.item_name LIKE ? OR i.description LIKE ?)');
            params.push(`%${search}%`, `%${search}%`);
        }
        if (status) {
            whereClauses.push('i.status = ?');
            params.push(status);
        }

        const where = whereClauses.length ? 'WHERE ' + whereClauses.join(' AND ') : '';

        const countRows = await db.query(
            `SELECT COUNT(*) as total FROM items i ${where}`, params
        );
        const total = parseInt(countRows[0].total);

        const rows = await db.query(
            `SELECT i.*, s.supplier_name,
                    COALESCE(inv.on_hand_qty, 0) as on_hand_qty
             FROM items i
             LEFT JOIN suppliers s   ON i.supplier_id = s.supplier_id
             LEFT JOIN inventory inv ON i.item_id     = inv.item_id
             ${where}
             ORDER BY i.item_name
             LIMIT ? OFFSET ?`,
            [...params, limit, offset]
        );

        return response.paginated(res, rows, total, page, limit, 'Barang berhasil diambil');
    } catch (error) {
        next(error);
    }
};

// GET /items/low-stock
exports.getLowStock = async (req, res, next) => {
    try {
        const rows = await db.query(`
            SELECT
                i.*,
                s.supplier_name,
                COALESCE(inv.on_hand_qty, 0) AS on_hand_qty,
                CASE
                    WHEN COALESCE(inv.on_hand_qty, 0) = 0           THEN 'OUT_OF_STOCK'
                    WHEN COALESCE(inv.on_hand_qty, 0) < i.min_stock THEN 'BELOW_MIN'
                    ELSE 'NORMAL'
                END AS stock_status
            FROM items i
            LEFT JOIN suppliers s   ON i.supplier_id = s.supplier_id
            LEFT JOIN inventory inv ON i.item_id     = inv.item_id
            WHERE COALESCE(inv.on_hand_qty, 0) < i.min_stock
            ORDER BY COALESCE(inv.on_hand_qty, 0) ASC
            LIMIT 10
        `);

        return response.success(res, rows, 'Barang dengan stok rendah berhasil diambil kembali');
    } catch (error) {
        next(error);
    }
};

// GET /items/:id
exports.getById = async (req, res, next) => {
    try {
        const { id } = req.params;

        const rows = await db.query(
            `SELECT i.*, s.supplier_name
             FROM items i
             LEFT JOIN suppliers s ON i.supplier_id = s.supplier_id
             WHERE i.item_id = ?`,
            [id]
        );

        if (rows.length === 0) return response.notFound(res, 'Item tidak ditemukan');
        return response.success(res, rows[0], 'Barang berhasil diambil');
    } catch (error) {
        next(error);
    }
};

// POST /items
exports.create = async (req, res, next) => {
    try {
        const {
            item_name, description, supplier_id,
            std_qty, min_stock, max_stock,
            unit_cost, unit_retail, status,
            initial_stock
        } = req.body;

        const created_id = parseInt(req.user.user_id);

        // Validasi nama barang
        if (!item_name || item_name.toString().trim() === '') {
            return response.badRequest(res, 'Nama barang wajib diisi');
        }
        // Validasi: nama barang hanya boleh huruf dan spasi
        if (!/^[a-zA-Z\s]+$/.test(item_name.toString().trim())) {
            return response.badRequest(res, 'Nama barang hanya boleh berisi huruf dan spasi');
        }

        if (!description || description.toString().trim() === '') {
            return response.badRequest(res, 'Deskripsi wajib diisi');
        }
        if (!supplier_id) {
            return response.badRequest(res, 'Supplier wajib dipilih');
        }
        if (min_stock === undefined || min_stock === null || min_stock === '') {
            return response.badRequest(res, 'Stok minimum wajib diisi');
        }
        if (max_stock === undefined || max_stock === null || max_stock === '') {
            return response.badRequest(res, 'Stok maksimum wajib diisi');
        }
        if (unit_cost === undefined || unit_cost === null || unit_cost === '') {
            return response.badRequest(res, 'Harga modal wajib diisi');
        }
        if (unit_retail === undefined || unit_retail === null || unit_retail === '') {
            return response.badRequest(res, 'Harga jual wajib diisi');
        }

        const parsedStdQty     = parseInt(std_qty);
        const parsedMinStock   = parseInt(min_stock);
        const parsedMaxStock   = parseInt(max_stock);
        const parsedUnitCost   = parseInt(unit_cost);
        const parsedUnitRetail = parseInt(unit_retail);

        // std_qty wajib diisi dan minimal 1
        if (!std_qty && std_qty !== 0) {
            return response.badRequest(res, 'Qty standar order wajib diisi');
        }
        if (isNaN(parsedStdQty) || parsedStdQty < 1) {
            return response.badRequest(res, 'Qty standar order harus berupa angka dan minimal 1');
        }

        if (isNaN(parsedMinStock) || isNaN(parsedMaxStock)) {
            return response.badRequest(res, 'Stok minimum dan maksimum harus berupa angka');
        }
        if (isNaN(parsedUnitCost) || isNaN(parsedUnitRetail)) {
            return response.badRequest(res, 'Harga modal dan harga jual harus berupa angka');
        }

        if (parsedMinStock < 0 || parsedMaxStock < 0) {
            return response.badRequest(res, 'Stok minimum dan maksimum tidak boleh negatif');
        }
        if (parsedUnitCost < 0 || parsedUnitRetail < 0) {
            return response.badRequest(res, 'Harga modal dan harga jual tidak boleh negatif');
        }

        // Validasi batas maksimal stok
        if (parsedMinStock > MAX_STOCK) {
            return response.badRequest(res, `Stok minimum tidak boleh melebihi ${MAX_STOCK}`);
        }
        if (parsedMaxStock > MAX_STOCK) {
            return response.badRequest(res, `Stok maksimum tidak boleh melebihi ${MAX_STOCK}`);
        }

        if (parsedMinStock >= parsedMaxStock) {
            return response.badRequest(res, 'Stok minimum harus lebih kecil dari stok maksimum');
        }
        if (parsedUnitCost >= parsedUnitRetail) {
            return response.badRequest(res, 'Harga modal harus lebih kecil dari harga jual');
        }

        // initial_stock wajib diisi
        if (initial_stock === undefined || initial_stock === null || initial_stock === '') {
            return response.badRequest(res, 'Stok awal wajib diisi. Masukkan 0 jika belum ada stok.');
        }

        const stockAwal = parseInt(initial_stock);
        if (isNaN(stockAwal) || stockAwal < 0) {
            return response.badRequest(res, 'Stok awal harus berupa angka dan tidak boleh negatif');
        }

        if (stockAwal > MAX_STOCK) {
            return response.badRequest(res, `Stok awal tidak boleh melebihi ${MAX_STOCK}`);
        }

        if (stockAwal > parsedMaxStock) {
            return response.badRequest(res,
                `Stok tersedia (${stockAwal}) melebihi jumlah maksimum stok (${parsedMaxStock})`
            );
        }

        const result = await db.query(
            `INSERT INTO items
                (item_name, description, supplier_id, std_qty, min_stock, max_stock,
                 unit_cost, unit_retail, status, created_id)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                item_name.toString().trim(), description, supplier_id,
                parsedStdQty, parsedMinStock, parsedMaxStock,
                parsedUnitCost, parsedUnitRetail,
                status || 'A', created_id
            ]
        );

        const itemId = result.insertId;

        await db.query(
            `INSERT INTO inventory (item_id, on_hand_qty, on_ordered_qty, created_at)
             VALUES (?, ?, 0, NOW())`,
            [itemId, stockAwal]
        );

        return response.created(res, { item_id: itemId }, 'Barang berhasil ditambahkan');

    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return response.conflict(res, 'Barang dengan nama tersebut sudah ada');
        }
        next(error);
    }
};

// PUT /items/:id
exports.update = async (req, res, next) => {
    try {
        const { id } = req.params;
        const {
            item_name, description, supplier_id,
            std_qty, min_stock, max_stock,
            unit_cost, unit_retail, status
        } = req.body;

        const updated_id = parseInt(req.user.user_id);

        // Validasi nama barang
        if (!item_name || item_name.toString().trim() === '') {
            return response.badRequest(res, 'Nama barang wajib diisi');
        }
        // Validasi: nama barang hanya boleh huruf dan spasi
        if (!/^[a-zA-Z\s]+$/.test(item_name.toString().trim())) {
            return response.badRequest(res, 'Nama barang hanya boleh berisi huruf dan spasi');
        }

        if (!description || description.toString().trim() === '') {
            return response.badRequest(res, 'Deskripsi wajib diisi');
        }
        if (!supplier_id) {
            return response.badRequest(res, 'Supplier wajib dipilih');
        }
        if (min_stock === undefined || min_stock === null || min_stock === '') {
            return response.badRequest(res, 'Stok minimum wajib diisi');
        }
        if (max_stock === undefined || max_stock === null || max_stock === '') {
            return response.badRequest(res, 'Stok maksimum wajib diisi');
        }
        if (unit_cost === undefined || unit_cost === null || unit_cost === '') {
            return response.badRequest(res, 'Harga modal wajib diisi');
        }
        if (unit_retail === undefined || unit_retail === null || unit_retail === '') {
            return response.badRequest(res, 'Harga jual wajib diisi');
        }

        const parsedStdQty     = parseInt(std_qty);
        const parsedMinStock   = parseInt(min_stock);
        const parsedMaxStock   = parseInt(max_stock);
        const parsedUnitCost   = parseInt(unit_cost);
        const parsedUnitRetail = parseInt(unit_retail);

        // std_qty wajib diisi dan minimal 1
        if (!std_qty && std_qty !== 0) {
            return response.badRequest(res, 'Qty standar order wajib diisi !');
        }
        if (isNaN(parsedStdQty) || parsedStdQty < 1) {
            return response.badRequest(res, 'Qty standar order harus berupa angka dan minimal 1 !');
        }

        if (isNaN(parsedMinStock) || isNaN(parsedMaxStock)) {
            return response.badRequest(res, 'Stok minimum dan maksimum harus berupa angka !');
        }
        if (isNaN(parsedUnitCost) || isNaN(parsedUnitRetail)) {
            return response.badRequest(res, 'Harga modal dan harga jual harus berupa angka !');
        }

        if (parsedMinStock < 0 || parsedMaxStock < 0) {
            return response.badRequest(res, 'Stok minimum dan maksimum tidak boleh negatif !');
        }
        if (parsedUnitCost < 0 || parsedUnitRetail < 0) {
            return response.badRequest(res, 'Harga modal dan harga jual tidak boleh negatif !');
        }

        // Validasi batas maksimal stok
        if (parsedMinStock > MAX_STOCK) {
            return response.badRequest(res, `Stok minimum tidak boleh melebihi ${MAX_STOCK} !`);
        }
        if (parsedMaxStock > MAX_STOCK) {
            return response.badRequest(res, `Stok maksimum tidak boleh melebihi ${MAX_STOCK} !`);
        }

        if (parsedMinStock >= parsedMaxStock) {
            return response.badRequest(res, 'Stok minimum harus lebih kecil dari stok maksimum !');
        }
        if (parsedUnitCost >= parsedUnitRetail) {
            return response.badRequest(res, 'Harga modal harus lebih kecil dari harga jual !');
        }

        // Cek stok tersedia sebelum update max_stock
        const inventory = await db.query(
            'SELECT COALESCE(on_hand_qty, 0) AS on_hand_qty FROM inventory WHERE item_id = ?',
            [id]
        );
        if (inventory.length > 0) {
            const onHandQty = parseFloat(inventory[0].on_hand_qty);
            if (onHandQty > parsedMaxStock) {
                return response.badRequest(res,
                    `Stok maksimum tidak bisa diubah menjadi ${parsedMaxStock} karena stok tersedia saat ini (${onHandQty}) melebihi nilai tersebut. Kurangi stok terlebih dahulu melalui menu inventory !.`
                );
            }
        }

        const result = await db.query(
            `UPDATE items
             SET item_name   = ?,
                 description = ?,
                 supplier_id = ?,
                 std_qty     = ?,
                 min_stock   = ?,
                 max_stock   = ?,
                 unit_cost   = ?,
                 unit_retail = ?,
                 status      = ?,
                 updated_id  = ?
             WHERE item_id = ?`,
            [
                item_name.toString().trim(), description, supplier_id,
                parsedStdQty, parsedMinStock, parsedMaxStock,
                parsedUnitCost, parsedUnitRetail,
                status, updated_id, id
            ]
        );

        if (result.affectedRows === 0) return response.notFound(res, 'Barang tidak ditemukan !');
        return response.success(res, null, 'Barang berhasil diperbarui');

    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return response.conflict(res, 'Barang dengan nama tersebut sudah ada !');
        }
        next(error);
    }
};

// DELETE /items/:id
exports.remove = async (req, res, next) => {
    try {
        const { id } = req.params;

        const items = await db.query('SELECT * FROM items WHERE item_id = ?', [id]);
        if (items.length === 0) return response.notFound(res, 'Barang tidak ditemukan !');

        const item = items[0];

        const inventory = await db.query(
            'SELECT on_hand_qty FROM inventory WHERE item_id = ?', [id]
        );

        if (inventory.length > 0 && parseInt(inventory[0].on_hand_qty) > 0) {
            return response.conflict(res,
                `Barang "${item.item_name}" masih memiliki stok sebesar ${parseInt(inventory[0].on_hand_qty)}, jadi tidak dapat dihapus !`
            );
        }

        const activeOrders = await db.query(
            `SELECT COUNT(*) as total
             FROM order_details od
             JOIN orders o        ON od.order_id       = o.order_id
             JOIN order_statuses os ON o.order_status_id = os.order_status_id
             WHERE od.item_id = ? AND os.status_code != '50'`,
            [id]
        );

        if (parseInt(activeOrders[0].total) > 0) {
            return response.conflict(res,
                `Barang "${item.item_name}" masih terdapat di ${parseInt(activeOrders[0].total)} pesanan aktif, tidak dapat dihapus !`
            );
        }

        await db.query('DELETE FROM inventory WHERE item_id = ?', [id]);
        await db.query('DELETE FROM items WHERE item_id = ?', [id]);

        return response.success(res, null, `Barang "${item.item_name}" berhasil dihapus !`);
    } catch (error) {
        next(error);
    }
};