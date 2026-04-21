const db       = require('../database/db');
const response = require('../helpers/response');
const { getPagination, buildWhereClause } = require('../helpers/pagination');

// HELPER: Generate unique order_detail_id
const generateDetailId = () => {
    const ts  = BigInt(Date.now()) * BigInt(1000);
    const rnd = BigInt(Math.floor(Math.random() * 1000));
    return (ts + rnd).toString();
};

// HELPER: Validate item 
const validateItem = async (conn, itemId) => {
    const [items] = await conn.execute(
        "SELECT item_id, item_name, status FROM items WHERE item_id = ?",
        [itemId]
    );
    if (items.length === 0) throw new Error(`Item ID ${itemId} tidak ditemukan`);
    if (items[0].status !== 'A') throw new Error(`Item "${items[0].item_name}" tidak aktif`);
    return items[0];
};

// HELPER: Validate supplier
const validateSupplier = async (conn, supplierId) => {
    const [suppliers] = await conn.execute(
        'SELECT supplier_id, supplier_name, is_active FROM suppliers WHERE supplier_id = ?',
        [supplierId]
    );
    if (suppliers.length === 0) throw new Error('Supplier tidak ditemukan');
    if (suppliers[0].is_active !== 1) throw new Error(`Supplier "${suppliers[0].supplier_name}" tidak aktif`);
    return suppliers[0];
};

// HELPER: Validate warehouse 
const validateWarehouse = async (conn, warehouseId) => {
    const [warehouses] = await conn.execute(
        "SELECT warehouse_id, warehouse_name, status FROM warehouses WHERE warehouse_id = ?",
        [warehouseId]
    );
    if (warehouses.length === 0) throw new Error('Gudang tidak ditemukan');
    if (warehouses[0].status !== 'A') throw new Error(`Gudang "${warehouses[0].warehouse_name}" tidak aktif`);
    return warehouses[0];
};

// HELPER: Validate user 
const validateUser = async (conn, userId, userType = 'User') => {
    const [users] = await conn.execute(
        'SELECT user_id, full_name, is_active FROM users WHERE user_id = ?',
        [userId]
    );
    if (users.length === 0) throw new Error(`${userType} dengan ID ${userId} tidak ditemukan`);
    if (users[0].is_active !== 1) throw new Error(`${userType} "${users[0].full_name}" tidak aktif`);
    return users[0];
};

// HELPER: Auto-generate order number (10 char: YYMMDDXXXX) 
const generateOrderNumber = async (conn) => {
    const today      = new Date();
    const year       = today.getFullYear().toString().slice(-2);
    const month      = String(today.getMonth() + 1).padStart(2, '0');
    const day        = String(today.getDate()).padStart(2, '0');
    const datePrefix = `${year}${month}${day}`;

    const [rows] = await conn.execute(
        `SELECT order_number FROM orders WHERE order_number LIKE ? ORDER BY order_number DESC`,
        [`${datePrefix}%`]
    );

    let maxSeq = 0;
    for (const row of rows) {
        const seq = parseInt(row.order_number.slice(-4), 10);
        if (!isNaN(seq) && seq > maxSeq) maxSeq = seq;
    }

    const newOrderNumber = `${datePrefix}${String(maxSeq + 1).padStart(4, '0')}`;
    if (newOrderNumber.length > 10) throw new Error('Generated order number exceeds 10 characters limit');
    return newOrderNumber;
};

// GET ALL 
const getAll = async (req, res, next) => {
    try {
        const { page, limit, offset } = getPagination(req.query);
        const { order_status_id, warehouse_id, supplier_id, search } = req.query;

        const { clause, values } = buildWhereClause(
            { 'o.order_status_id': order_status_id, 'o.warehouse_id': warehouse_id, 'o.supplier_id': supplier_id },
            search,
            ['o.order_number']
        );

        const countRows = await db.query(
            `SELECT COUNT(*) as total FROM orders o ${clause}`,
            values
        );
        const total = countRows[0]?.total || 0;

        const rows = await db.query(
            `SELECT o.*, os.status_name, w.warehouse_name, s.supplier_name,
                    uc.full_name AS created_by, ua.full_name AS approved_by
             FROM orders o
             JOIN order_statuses os ON o.order_status_id = os.order_status_id
             JOIN warehouses w      ON o.warehouse_id    = w.warehouse_id
             JOIN suppliers s       ON o.supplier_id     = s.supplier_id
             JOIN users uc          ON o.created_id      = uc.user_id
             LEFT JOIN users ua     ON o.approval_id     = ua.user_id
             ${clause}
             ORDER BY o.created_at DESC
             LIMIT ? OFFSET ?`,
            [...values, parseInt(limit), parseInt(offset)]
        );

        return response.paginated(res, rows, total, page, limit);
    } catch (err) {
        next(err);
    }
};

// GET BY ID 
const getById = async (req, res, next) => {
    try {
        const orderId = req.params.id;

        const orders = await db.query(
            `SELECT o.*, os.status_name, w.warehouse_name, s.supplier_name,
                    uc.full_name AS created_by, ua.full_name AS approved_by,
                    uv.full_name AS verified_by
             FROM orders o
             JOIN order_statuses os ON o.order_status_id = os.order_status_id
             JOIN warehouses w      ON o.warehouse_id    = w.warehouse_id
             JOIN suppliers s       ON o.supplier_id     = s.supplier_id
             JOIN users uc          ON o.created_id      = uc.user_id
             LEFT JOIN users ua     ON o.approval_id     = ua.user_id
             LEFT JOIN users uv     ON o.verified_id     = uv.user_id
             WHERE o.order_id = ?`,
            [orderId]
        );

        if (orders.length === 0) return response.notFound(res, `Order ID ${orderId} not found`);

        const details = await db.query(
            `SELECT od.*, i.item_name, i.description, i.unit_cost,
                    ur.full_name AS received_by
             FROM order_details od
             JOIN items i       ON od.item_id     = i.item_id
             LEFT JOIN users ur ON od.received_id = ur.user_id
             WHERE od.order_id = ?
             ORDER BY od.order_detail_id ASC`,
            [orderId]
        );

        return response.success(res, { ...orders[0], details });
    } catch (err) {
        next(err);
    }
};

// CREATE
const create = async (req, res, next) => {
    const {
        warehouse_id, supplier_id,
        delivery_start_date, delivery_end_date,
        approval_id, details
    } = req.body;

    const userId = req.user?.user_id;

    if (!userId) return response.unauthorized(res, 'Pengguna tidak diautentikasi');

    const requiredFields = ['warehouse_id', 'supplier_id', 'delivery_start_date', 'delivery_end_date', 'approval_id'];
    const missingFields  = requiredFields.filter(field => !req.body[field]);
    if (missingFields.length > 0) {
        return response.badRequest(res, `Field wajib tidak lengkap: ${missingFields.join(', ')}`);
    }

    if (!details || !Array.isArray(details) || details.length === 0) {
        return response.badRequest(res, 'Minimal satu item pesanan diperlukan');
    }

    const startDate = new Date(delivery_start_date);
    const endDate   = new Date(delivery_end_date);
    if (isNaN(startDate.getTime())) return response.badRequest(res, 'Format delivery_start_date tidak valid');
    if (isNaN(endDate.getTime()))   return response.badRequest(res, 'Format delivery_end_date tidak valid');
    if (endDate < startDate)        return response.badRequest(res, 'Tanggal selesai tidak boleh sebelum tanggal mulai');

    for (let i = 0; i < details.length; i++) {
        const d   = details[i];
        const qty = Number(d.qty_ordered);
        if (!d.item_id)             return response.badRequest(res, `Item ID diperlukan untuk baris ke-${i + 1}`);
        if (isNaN(qty) || qty <= 0) return response.badRequest(res, `Qty harus angka positif untuk item ID ${d.item_id}`);
    }

    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();

        await validateSupplier(conn, supplier_id);
        await validateWarehouse(conn, warehouse_id);
        await validateUser(conn, approval_id, 'Approver');

        const order_number = await generateOrderNumber(conn);

        const [orderResult] = await conn.execute(
            `INSERT INTO orders
             (order_number, warehouse_id, supplier_id, delivery_start_date,
              delivery_end_date, order_status_id, created_id, approval_id)
             VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
            [order_number, warehouse_id, supplier_id, delivery_start_date,
             delivery_end_date, userId, approval_id]
        );

        const orderId = orderResult.insertId;

        const insertedDetails = [];
        for (const d of details) {
            const item       = await validateItem(conn, d.item_id);
            const qtyOrdered = Number(d.qty_ordered);

            // ✅ Cek stok saat ini vs max_stock
            const [itemStock] = await conn.execute(
                `SELECT i.max_stock, COALESCE(inv.on_hand_qty, 0) AS on_hand_qty
                 FROM items i
                 LEFT JOIN inventory inv ON i.item_id = inv.item_id
                 WHERE i.item_id = ?`,
                [d.item_id]
            );

            if (itemStock.length > 0) {
                const maxStock   = parseFloat(itemStock[0].max_stock);
                const onHandQty  = parseFloat(itemStock[0].on_hand_qty);

                // ✅ Jika stok sudah >= max_stock, tolak pesanan
                if (onHandQty >= maxStock) {
                    await conn.rollback();
                    return response.badRequest(res,
                        `Barang "${item.item_name}" tidak dapat dipesan karena stok tersedia (${onHandQty}) sudah mencapai atau melebihi stok maksimum (${maxStock})`
                    );
                }
            }

            // Generate order_detail_id manual karena tidak AUTO_INCREMENT
            const orderDetailId = generateDetailId();

            await conn.execute(
                `INSERT INTO order_details
                 (order_detail_id, order_id, item_id, qty_ordered, created_id)
                 VALUES (?, ?, ?, ?, ?)`,
                [orderDetailId, orderId, d.item_id, qtyOrdered, userId]
            );

            await conn.execute(
                `INSERT INTO inventory (item_id, on_hand_qty, on_ordered_qty)
                 VALUES (?, 0, ?)
                 ON DUPLICATE KEY UPDATE
                 on_ordered_qty = COALESCE(on_ordered_qty, 0) + ?`,
                [d.item_id, qtyOrdered, qtyOrdered]
            );

            insertedDetails.push({
                order_detail_id: orderDetailId,
                item_id:         d.item_id,
                item_name:       item.item_name,
                qty_ordered:     qtyOrdered
            });
        }

        await conn.commit();

        return response.created(res,
            { order_id: orderId, order_number, details: insertedDetails },
            `Pesanan ${order_number} berhasil dibuat`
        );

    } catch (err) {
        await conn.rollback();
        next(err);
    } finally {
        conn.release();
    }
};

// UPDATE 
const update = async (req, res, next) => {
    try {
        const { id } = req.params;
        const { warehouse_id, supplier_id, delivery_start_date, delivery_end_date, approval_id } = req.body;
        const userId = req.user?.user_id;

        if (!userId) return response.unauthorized(res, 'User not authenticated');
        if (!id)     return response.badRequest(res, 'Order ID is required');

        const orders = await db.query(
            'SELECT order_id, order_status_id, order_number FROM orders WHERE order_id = ?', [id]
        );
        if (orders.length === 0)             return response.notFound(res, 'Order not found');
        if (orders[0].order_status_id !== 1) return response.badRequest(res, 'Hanya pesanan berstatus Open yang dapat diubah');

        if (delivery_start_date && delivery_end_date) {
            if (new Date(delivery_end_date) < new Date(delivery_start_date)) {
                return response.badRequest(res, 'Tanggal selesai tidak boleh sebelum tanggal mulai');
            }
        }

        const conn = await db.getConnection();
        try {
            await conn.beginTransaction();

            if (supplier_id)  await validateSupplier(conn, supplier_id);
            if (warehouse_id) await validateWarehouse(conn, warehouse_id);
            if (approval_id)  await validateUser(conn, approval_id, 'Approver');

            await conn.execute(
                `UPDATE orders
                 SET warehouse_id        = COALESCE(?, warehouse_id),
                     supplier_id         = COALESCE(?, supplier_id),
                     delivery_start_date = COALESCE(?, delivery_start_date),
                     delivery_end_date   = COALESCE(?, delivery_end_date),
                     approval_id         = COALESCE(?, approval_id),
                     last_updated_id     = ?
                 WHERE order_id = ?`,
                [warehouse_id || null, supplier_id || null,
                 delivery_start_date || null, delivery_end_date || null,
                 approval_id || null, userId, id]
            );

            await conn.commit();
            return response.success(res, { order_id: parseInt(id), order_number: orders[0].order_number }, 'Pesanan berhasil diperbarui');

        } catch (err) {
            await conn.rollback();
            throw err;
        } finally {
            conn.release();
        }
    } catch (err) {
        next(err);
    }
};

// UPDATE STATUS 
const updateStatus = async (req, res, next) => {
    try {
        const newStatusId = parseInt(req.body.order_status_id);
        const orderId     = req.params.id;
        const userId      = req.user?.user_id;

        if (!userId)                            return response.unauthorized(res, 'User not authenticated');
        if (!newStatusId || isNaN(newStatusId)) return response.badRequest(res, 'order_status_id harus berupa angka');

        const orders = await db.query(
            'SELECT order_id, order_status_id, order_number FROM orders WHERE order_id = ?', [orderId]
        );
        if (orders.length === 0) return response.notFound(res, 'Order not found');

        const currentStatus = orders[0].order_status_id;

        if (currentStatus === 4) return response.badRequest(res, 'Pesanan yang sudah diverifikasi tidak dapat diubah');
        if (currentStatus === 5) return response.badRequest(res, 'Pesanan yang sudah dibatalkan tidak dapat diubah');

        const isValid = newStatusId === 5 || newStatusId === currentStatus + 1;
        if (!isValid) return response.badRequest(res, `Transisi status tidak valid dari ${currentStatus} ke ${newStatusId}`);

        await db.query(
            `UPDATE orders SET order_status_id = ?, last_updated_id = ? WHERE order_id = ?`,
            [newStatusId, userId, orderId]
        );

        const messages = { 2: 'Pesanan dalam perjalanan', 3: 'Penerimaan barang dimulai', 4: 'Pesanan diverifikasi', 5: 'Pesanan dibatalkan' };
        return response.success(res, { order_id: parseInt(orderId), order_number: orders[0].order_number }, messages[newStatusId] || 'Status diperbarui');

    } catch (err) {
        next(err);
    }
};

// RECEIVE ITEM 
const receiveItem = async (req, res, next) => {
    const { order_detail_id, qty_received } = req.body;
    const orderId     = req.params.id;
    const userId      = req.user?.user_id;
    const receivedQty = Number(qty_received);

    if (!userId)                              return response.unauthorized(res, 'User not authenticated');
    if (!order_detail_id)                     return response.badRequest(res, 'order_detail_id is required');
    if (isNaN(receivedQty) || receivedQty <= 0) return response.badRequest(res, 'qty_received harus angka positif');

    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();

        const [orders] = await conn.execute(
            'SELECT order_id, order_status_id FROM orders WHERE order_id = ? FOR UPDATE', [orderId]
        );
        if (orders.length === 0) { await conn.rollback(); return response.notFound(res, 'Order not found'); }

        const currentStatus = orders[0].order_status_id;
        if (currentStatus === 1 || currentStatus === 2) {
            await conn.execute(
                'UPDATE orders SET order_status_id = 3, last_updated_id = ? WHERE order_id = ?',
                [userId, orderId]
            );
        } else if (currentStatus !== 3) {
            await conn.rollback();
            return response.badRequest(res, `Tidak dapat menerima barang pada status ${currentStatus}`);
        }

        const [details] = await conn.execute(
            `SELECT od.*, i.item_name FROM order_details od
             JOIN items i ON od.item_id = i.item_id
             WHERE od.order_detail_id = ? AND od.order_id = ? FOR UPDATE`,
            [order_detail_id, orderId]
        );
        if (details.length === 0) { await conn.rollback(); return response.notFound(res, 'Order detail not found'); }

        const detail     = details[0];
        const newTotal   = Number(detail.qty_received || 0) + receivedQty;
        const qtyOrdered = Number(detail.qty_ordered);

        if (newTotal > qtyOrdered) {
            await conn.rollback();
            return response.badRequest(res, `Jumlah diterima (${newTotal}) melebihi qty dipesan (${qtyOrdered})`);
        }

        await conn.execute(
            `UPDATE order_details
             SET qty_received = COALESCE(qty_received, 0) + ?, received_id = ?, last_receive_dttm = NOW()
             WHERE order_detail_id = ?`,
            [receivedQty, userId, order_detail_id]
        );

        await conn.execute(
            `UPDATE inventory
             SET on_hand_qty    = COALESCE(on_hand_qty, 0) + ?,
                 on_ordered_qty = GREATEST(0, COALESCE(on_ordered_qty, 0) - ?)
             WHERE item_id = ?`,
            [receivedQty, receivedQty, detail.item_id]
        );

        await conn.commit();
        return response.success(res, {
            order_detail_id, item_name: detail.item_name,
            qty_received: receivedQty, total_received: newTotal,
            qty_ordered: qtyOrdered, remaining: qtyOrdered - newTotal
        }, `${receivedQty} ${detail.item_name} berhasil diterima`);

    } catch (err) {
        await conn.rollback();
        next(err);
    } finally {
        conn.release();
    }
};

// VERIFY
const verify = async (req, res, next) => {
    try {
        const orderId = req.params.id;
        const userId  = req.user?.user_id;

        if (!userId) return response.unauthorized(res, 'Pengguna tidak diautentikasi');

        const orders = await db.query(
            'SELECT order_id, order_status_id, order_number FROM orders WHERE order_id = ?', [orderId]
        );
        if (orders.length === 0)             return response.notFound(res, 'Order not found');
        if (orders[0].order_status_id !== 3) return response.badRequest(res, 'Hanya pesanan berstatus "Receiving Started" yang dapat diverifikasi');

        const pendingItems = await db.query(
            `SELECT COUNT(*) as pending_count FROM order_details
             WHERE order_id = ? AND (qty_received IS NULL OR qty_received < qty_ordered)`,
            [orderId]
        );
        if (pendingItems[0]?.pending_count > 0) {
            return response.badRequest(res, `Masih ada ${pendingItems[0].pending_count} item yang belum lengkap diterima`);
        }

        await db.query(
            `UPDATE orders SET order_status_id = 4, verified_id = ?, verified_at = NOW(), last_updated_id = ? WHERE order_id = ?`,
            [userId, userId, orderId]
        );

        return response.success(res, { order_id: parseInt(orderId), order_number: orders[0].order_number }, 'Pesanan berhasil diverifikasi');
    } catch (err) {
        next(err);
    }
};

// REMOVE 
const remove = async (req, res, next) => {
    try {
        const { id } = req.params;

        if (!id) return response.badRequest(res, 'Order ID is required');

        const orders = await db.query(
            'SELECT order_id, order_status_id, order_number FROM orders WHERE order_id = ?', [id]
        );
        if (orders.length === 0)             return response.notFound(res, 'Pesanan tidak ditemukan');
        if (orders[0].order_status_id !== 1) return response.badRequest(res, 'Hanya pesanan berstatus Open yang dapat dihapus');

        const conn = await db.getConnection();
        try {
            await conn.beginTransaction();

            const details = await db.query(
                'SELECT item_id, qty_ordered FROM order_details WHERE order_id = ?', [id]
            );

            for (const detail of details) {
                await conn.execute(
                    `UPDATE inventory SET on_ordered_qty = GREATEST(0, COALESCE(on_ordered_qty, 0) - ?) WHERE item_id = ?`,
                    [detail.qty_ordered, detail.item_id]
                );
            }

            await conn.execute('DELETE FROM order_details WHERE order_id = ?', [id]);
            await conn.execute('DELETE FROM orders WHERE order_id = ?', [id]);
            await conn.commit();

            return response.success(res, { order_id: parseInt(id), order_number: orders[0].order_number }, 'Pesanan berhasil dihapus');

        } catch (err) {
            await conn.rollback();
            throw err;
        } finally {
            conn.release();
        }
    } catch (err) {
        next(err);
    }
};

// GET STATUSES
const getStatuses = async (req, res, next) => {
    try {
        const statuses = await db.query(
            'SELECT order_status_id, status_code, status_name FROM order_statuses ORDER BY order_status_id ASC'
        );
        return response.success(res, statuses);
    } catch (err) {
        next(err);
    }
};

// GET ORDER ITEMS
const getOrderItems = async (req, res, next) => {
    try {
        const orderId = req.params.id;
        const items   = await db.query(
            `SELECT od.order_detail_id, od.item_id, i.item_name,
                    od.qty_ordered, od.qty_received,
                    (od.qty_ordered - COALESCE(od.qty_received, 0)) as qty_remaining
             FROM order_details od
             JOIN items i ON od.item_id = i.item_id
             WHERE od.order_id = ?
             ORDER BY od.order_detail_id ASC`,
            [orderId]
        );
        return response.success(res, items);
    } catch (err) {
        next(err);
    }
};

module.exports = {
    getAll,
    getById,
    create,
    update,
    updateStatus,
    receiveItem,
    verify,
    remove,
    getStatuses,
    getOrderItems
};