// controllers/stockOutController.js
const db       = require('../database/db');
const response = require('../helpers/response');
const { getPagination, buildWhereClause } = require('../helpers/pagination');

const generateOutNumber = async (conn) => {
    const now    = new Date();
    const year   = String(now.getFullYear()).slice(2);
    const month  = String(now.getMonth() + 1).padStart(2, '0');
    const day    = String(now.getDate()).padStart(2, '0');
    const prefix = `SO${year}${month}${day}`;

    const [rows] = await conn.execute(
        `SELECT out_number FROM stock_out
         WHERE out_number LIKE ?
         ORDER BY out_number DESC
         LIMIT 1`,
        [`${prefix}%`]
    );

    let sequence = 1;
    if (rows.length > 0) {
        const lastNum = parseInt(rows[0].out_number.slice(-4));
        if (!isNaN(lastNum)) sequence = lastNum + 1;
    }

    return `${prefix}${String(sequence).padStart(4, '0')}`;
};

const getAll = async (req, res, next) => {
    try {
        const { page, limit, offset } = getPagination(req.query);
        const { status, search }      = req.query;

        const { clause, values } = buildWhereClause(
            { 'so.status': status },
            search,
            ['so.out_number', 'i.item_name', 'st.store_name']
        );

        const countRows = await db.query(
            `SELECT COUNT(*) as total
             FROM stock_out so
             JOIN items i         ON so.item_id  = i.item_id
             LEFT JOIN stores st  ON so.store_id = st.store_id
             ${clause}`,
            values
        );
        const total = countRows[0]?.total || 0;

        const rows = await db.query(
            `SELECT
                so.stock_out_id, so.out_number, so.item_id, so.store_id,
                so.qty_out, so.notes, so.status, so.created_id, so.approval_id,
                so.approved_id, so.approved_at, so.cancel_reason,
                so.delivered_at,
                so.created_at, so.last_updated_at,
                i.item_name, i.unit_cost, i.unit_retail,
                COALESCE(st.store_name, '(Toko dihapus)') AS store_name,
                COALESCE(st.store_code, '—')              AS store_code,
                uc.full_name   AS created_by,
                rc.role_name   AS created_role,
                uap.full_name  AS approver,
                rap.role_name  AS approver_role,
                ua.full_name   AS approved_by,
                ra.role_name   AS approved_role
             FROM stock_out so
             JOIN items   i  ON so.item_id    = i.item_id
             LEFT JOIN stores  st ON so.store_id   = st.store_id
             JOIN users   uc ON so.created_id = uc.user_id
             LEFT JOIN roles  rc  ON uc.role_id       = rc.role_id
             LEFT JOIN users  uap ON so.approval_id   = uap.user_id
             LEFT JOIN roles  rap ON uap.role_id      = rap.role_id
             LEFT JOIN users  ua  ON so.approved_id   = ua.user_id
             LEFT JOIN roles  ra  ON ua.role_id       = ra.role_id
             ${clause}
             ORDER BY so.created_at DESC
             LIMIT ? OFFSET ?`,
            [...values, limit, offset]
        );

        return response.paginated(res, rows, total, page, limit);
    } catch (err) { next(err); }
};

const getById = async (req, res, next) => {
    try {
        const { id } = req.params;

        if (!id) return response.badRequest(res, 'ID wajib diisi');

        const rows = await db.query(
            `SELECT
                so.stock_out_id, so.out_number, so.item_id, so.store_id,
                so.qty_out, so.notes, so.status, so.created_id, so.approval_id,
                so.approved_id, so.approved_at, so.cancel_reason,
                so.delivered_at,
                so.created_at, so.last_updated_at,
                i.item_name, i.description AS item_description,
                i.unit_cost, i.unit_retail, i.min_stock, i.max_stock,
                COALESCE(st.store_name, '(Toko dihapus)') AS store_name,
                COALESCE(st.store_code, '—')              AS store_code,
                COALESCE(st.city, '—')                    AS store_city,
                uc.full_name   AS created_by,
                rc.role_name   AS created_role,
                uap.full_name  AS approver,
                rap.role_name  AS approver_role,
                ua.full_name   AS approved_by,
                ra.role_name   AS approved_role
             FROM stock_out so
             JOIN items   i  ON so.item_id    = i.item_id
             LEFT JOIN stores  st ON so.store_id   = st.store_id
             JOIN users   uc ON so.created_id = uc.user_id
             LEFT JOIN roles  rc  ON uc.role_id       = rc.role_id
             LEFT JOIN users  uap ON so.approval_id   = uap.user_id
             LEFT JOIN roles  rap ON uap.role_id      = rap.role_id
             LEFT JOIN users  ua  ON so.approved_id   = ua.user_id
             LEFT JOIN roles  ra  ON ua.role_id       = ra.role_id
             WHERE so.stock_out_id = ?`,
            [id]
        );

        if (rows.length === 0) return response.notFound(res, 'Data pengeluaran tidak ditemukan');
        return response.success(res, rows[0]);
    } catch (err) { next(err); }
};

const create = async (req, res, next) => {
    let { item_id, store_id, qty_out, notes, approval_id } = req.body;
    const created_id = req.user.user_id;

    if (!item_id || !store_id || !qty_out || !approval_id) {
        return response.badRequest(res, 'item_id, store_id, qty_out, dan approval_id wajib diisi');
    }

    item_id     = parseInt(item_id);
    store_id    = parseInt(store_id);
    qty_out     = parseFloat(qty_out);
    approval_id = parseInt(approval_id);

    if (isNaN(item_id) || isNaN(store_id) || isNaN(qty_out) || isNaN(approval_id)) {
        return response.badRequest(res, 'item_id, store_id, qty_out, atau approval_id tidak valid');
    }
    if (qty_out <= 0) {
        return response.badRequest(res, 'Jumlah barang yang dikeluarkan harus lebih dari 0');
    }

    // Validasi: penyetuju tidak boleh sama dengan pembuat
    if (approval_id === parseInt(created_id)) {
        return response.badRequest(res, 'Penyetuju tidak boleh sama dengan pembuat pengiriman');
    }

    // Validasi referensi sebelum masuk transaksi (tidak bergantung stok — aman tanpa FOR UPDATE)
    const itemRows = await db.query(
        'SELECT item_id, item_name, status FROM items WHERE item_id = ?', [item_id]
    );
    if (itemRows.length === 0) return response.notFound(res, 'Barang tidak ditemukan');
    if (itemRows[0].status !== 'A') {
        return response.badRequest(res, `Barang "${itemRows[0].item_name}" tidak aktif atau sudah ditutup`);
    }

    const storeRows = await db.query(
        'SELECT store_id, store_name, status FROM stores WHERE store_id = ?', [store_id]
    );
    if (storeRows.length === 0) return response.notFound(res, 'Toko tidak ditemukan');
    if (storeRows[0].status !== 'A') {
        return response.badRequest(res, `Toko "${storeRows[0].store_name}" tidak aktif`);
    }

    const approverRows = await db.query(
        `SELECT u.user_id, u.full_name, u.is_active, r.role_code
         FROM users u
         JOIN roles r ON u.role_id = r.role_id
         WHERE u.user_id = ?`,
        [approval_id]
    );
    if (approverRows.length === 0) return response.notFound(res, 'Penyetuju tidak ditemukan');
    if (approverRows[0].is_active !== 1) {
        return response.badRequest(res, `Penyetuju "${approverRows[0].full_name}" tidak aktif`);
    }
    if (!['ADMIN', 'MGR'].includes(approverRows[0].role_code)) {
        return response.badRequest(res,
            `Pengguna "${approverRows[0].full_name}" bukan ADMIN atau MGR, tidak dapat menjadi penyetuju`
        );
    }

    // Validasi stok dilakukan DI DALAM transaksi dengan FOR UPDATE
    // agar tidak ada race condition jika dua request masuk bersamaan
    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();

        // Kunci baris inventory agar request concurrent tidak bisa lolos validasi stok bersamaan
        const [invRows] = await conn.execute(
            'SELECT inventory_id, on_hand_qty FROM inventory WHERE item_id = ? FOR UPDATE',
            [item_id]
        );
        if (!invRows || invRows.length === 0) {
            await conn.rollback();
            return response.notFound(res, 'Inventaris untuk barang ini tidak ditemukan');
        }

        const currentQty = parseFloat(invRows[0].on_hand_qty);
        if (qty_out > currentQty) {
            await conn.rollback();
            return response.badRequest(res,
                `Stok tidak cukup. Stok tersedia: ${currentQty}, jumlah diminta: ${qty_out}`
            );
        }

        const out_number = await generateOutNumber(conn);

        await conn.execute(
            `INSERT INTO stock_out
             (out_number, item_id, store_id, qty_out, notes, status, created_id, approval_id, created_at, last_updated_at)
             VALUES (?, ?, ?, ?, ?, 'PENDING', ?, ?, NOW(), NOW())`,
            [out_number, item_id, store_id, qty_out, notes || null, created_id, approval_id]
        );

        await conn.commit();

        return response.created(res, {
            out_number
        }, `Pengeluaran barang "${itemRows[0].item_name}" berhasil dibuat dengan nomor ${out_number}`);

    } catch (err) {
        await conn.rollback();
        next(err);
    } finally {
        conn.release();
    }
};

// Setujui → status langsung IN_TRANSIT, stok dikurangi
const approve = async (req, res, next) => {
    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();

        const { id }      = req.params;
        const approved_id = req.user.user_id;

        if (!id) {
            await conn.rollback();
            return response.badRequest(res, 'ID wajib diisi');
        }

        const [soRows] = await conn.execute(
            'SELECT * FROM stock_out WHERE stock_out_id = ?', [id]
        );

        if (!soRows || soRows.length === 0) {
            await conn.rollback();
            return response.notFound(res, 'Data pengeluaran tidak ditemukan');
        }

        const stockOut = soRows[0];

        if (parseInt(stockOut.approval_id) !== parseInt(approved_id)) {
            await conn.rollback();
            return response.forbidden(res, 'Anda tidak memiliki wewenang untuk menyetujui transaksi ini');
        }

        if (stockOut.status !== 'PENDING') {
            await conn.rollback();
            return response.badRequest(res,
                `Transaksi sudah berstatus ${stockOut.status}, tidak dapat disetujui`
            );
        }

        const [invRows] = await conn.execute(
            'SELECT inventory_id, on_hand_qty FROM inventory WHERE item_id = ? FOR UPDATE',
            [stockOut.item_id]
        );

        if (!invRows || invRows.length === 0) {
            await conn.rollback();
            return response.notFound(res, 'Inventaris tidak ditemukan');
        }

        const currentQty = parseFloat(invRows[0].on_hand_qty);
        const qtyOut     = parseFloat(stockOut.qty_out);

        if (qtyOut > currentQty) {
            await conn.rollback();
            return response.badRequest(res,
                `Stok tidak cukup untuk disetujui. Stok tersedia: ${currentQty}, jumlah keluar: ${qtyOut}`
            );
        }

        // Kurangi stok saat disetujui
        await conn.execute(
            `UPDATE inventory
             SET on_hand_qty = on_hand_qty - ?, last_updated_at = NOW()
             WHERE item_id = ?`,
            [qtyOut, stockOut.item_id]
        );

        // Status langsung IN_TRANSIT setelah disetujui
        await conn.execute(
            `UPDATE stock_out
             SET status = 'IN_TRANSIT', approved_id = ?, approved_at = NOW(), last_updated_at = NOW()
             WHERE stock_out_id = ?`,
            [approved_id, id]
        );

        await conn.commit();

        return response.success(res, null,
            `Pengeluaran ${stockOut.out_number} disetujui. Barang sedang dalam perjalanan ke toko.`
        );
    } catch (err) {
        await conn.rollback();
        next(err);
    } finally {
        conn.release();
    }
};

// Tolak oleh penyetuju yang ditunjuk → status REJECTED, stok tidak berubah
// Menggunakan kolom cancel_reason karena kolom reject_reason tidak ada di tabel
const reject = async (req, res, next) => {
    try {
        const { id }            = req.params;
        const { reject_reason } = req.body;
        const rejected_by       = req.user.user_id;

        if (!id) return response.badRequest(res, 'ID wajib diisi');
        if (!reject_reason || !reject_reason.trim()) {
            return response.badRequest(res, 'Alasan penolakan wajib diisi');
        }

        const rows = await db.query(
            'SELECT stock_out_id, status, out_number, approval_id FROM stock_out WHERE stock_out_id = ?',
            [id]
        );

        if (rows.length === 0) return response.notFound(res, 'Data pengeluaran tidak ditemukan');

        const stockOut = rows[0];

        // Hanya penyetuju yang ditunjuk yang bisa menolak
        if (parseInt(stockOut.approval_id) !== parseInt(rejected_by)) {
            return response.forbidden(res, 'Anda tidak memiliki wewenang untuk menolak transaksi ini');
        }

        if (stockOut.status !== 'PENDING') {
            return response.badRequest(res,
                `Transaksi berstatus ${stockOut.status}, hanya transaksi PENDING yang bisa ditolak`
            );
        }

        await db.query(
            `UPDATE stock_out
             SET status = 'REJECTED', cancel_reason = ?, last_updated_at = NOW()
             WHERE stock_out_id = ?`,
            [reject_reason.trim(), id]
        );

        return response.success(res, null, `Pengeluaran ${stockOut.out_number} berhasil ditolak`);
    } catch (err) { next(err); }
};

// Tandai pengiriman selesai diterima toko → DELIVERED
const deliver = async (req, res, next) => {
    try {
        const { id } = req.params;

        if (!id) return response.badRequest(res, 'ID wajib diisi');

        const rows = await db.query(
            'SELECT stock_out_id, status, out_number FROM stock_out WHERE stock_out_id = ?', [id]
        );

        if (rows.length === 0) return response.notFound(res, 'Data pengeluaran tidak ditemukan');

        const stockOut = rows[0];

        if (stockOut.status !== 'IN_TRANSIT') {
            return response.badRequest(res,
                `Transaksi berstatus ${stockOut.status}, hanya transaksi IN_TRANSIT yang bisa ditandai selesai`
            );
        }

        await db.query(
            `UPDATE stock_out
             SET status = 'DELIVERED', delivered_at = NOW(), last_updated_at = NOW()
             WHERE stock_out_id = ?`,
            [id]
        );

        return response.success(res, null, `Pengiriman ${stockOut.out_number} berhasil ditandai sebagai selesai`);
    } catch (err) { next(err); }
};

// Batalkan oleh pembuat — hanya saat PENDING
const cancel = async (req, res, next) => {
    try {
        const { id }            = req.params;
        const { cancel_reason } = req.body;

        if (!id) return response.badRequest(res, 'ID wajib diisi');
        if (!cancel_reason || !cancel_reason.trim()) {
            return response.badRequest(res, 'Alasan pembatalan wajib diisi');
        }

        const rows = await db.query(
            'SELECT stock_out_id, status, out_number FROM stock_out WHERE stock_out_id = ?', [id]
        );

        if (rows.length === 0) return response.notFound(res, 'Data pengeluaran tidak ditemukan');

        const stockOut = rows[0];

        if (stockOut.status !== 'PENDING') {
            return response.badRequest(res,
                `Transaksi berstatus ${stockOut.status}, hanya transaksi PENDING yang bisa dibatalkan`
            );
        }

        await db.query(
            `UPDATE stock_out
             SET status = 'CANCELLED', cancel_reason = ?, last_updated_at = NOW()
             WHERE stock_out_id = ?`,
            [cancel_reason.trim(), id]
        );

        return response.success(res, null, `Pengeluaran ${stockOut.out_number} berhasil dibatalkan`);
    } catch (err) { next(err); }
};

// Hapus data pengiriman — untuk status DELIVERED, REJECTED, dan CANCELLED
const remove = async (req, res, next) => {
    try {
        const { id } = req.params;

        if (!id) return response.badRequest(res, 'ID wajib diisi');

        const rows = await db.query(
            'SELECT stock_out_id, status, out_number FROM stock_out WHERE stock_out_id = ?', [id]
        );

        if (rows.length === 0) return response.notFound(res, 'Data pengeluaran tidak ditemukan');

        const stockOut = rows[0];

        // Izinkan hapus untuk semua status terminal: DELIVERED, REJECTED, CANCELLED
        const deletableStatuses = ['DELIVERED', 'REJECTED', 'CANCELLED'];
        if (!deletableStatuses.includes(stockOut.status)) {
            return response.badRequest(res,
                `Hanya pengiriman berstatus Terkirim, Ditolak, atau Dibatalkan yang dapat dihapus`
            );
        }

        await db.query('DELETE FROM stock_out WHERE stock_out_id = ?', [id]);

        return response.success(res, null, `Pengiriman ${stockOut.out_number} berhasil dihapus`);
    } catch (err) { next(err); }
};

const getSummary = async (req, res, next) => {
    try {
        const rows = await db.query(
            `SELECT
                COUNT(*) AS total_transaksi,
                SUM(CASE WHEN status = 'PENDING'    THEN 1 ELSE 0 END) AS pending,
                SUM(CASE WHEN status = 'IN_TRANSIT' THEN 1 ELSE 0 END) AS in_transit,
                SUM(CASE WHEN status = 'DELIVERED'  THEN 1 ELSE 0 END) AS delivered,
                SUM(CASE WHEN status = 'REJECTED'   THEN 1 ELSE 0 END) AS rejected,
                SUM(CASE WHEN status = 'CANCELLED'  THEN 1 ELSE 0 END) AS cancelled,
                IFNULL(SUM(CASE WHEN status IN ('IN_TRANSIT','DELIVERED') THEN qty_out ELSE 0 END), 0) AS total_qty_keluar
             FROM stock_out`
        );

        return response.success(res, rows[0]);
    } catch (err) { next(err); }
};

module.exports = { getAll, getById, create, approve, reject, deliver, cancel, remove, getSummary };