const db = require('../database/db'); // Mengimpor modul koneksi database
const response = require('../helpers/response'); // Mengimpor helper untuk format respons API
const { getPagination, buildWhereClause } = require('../helpers/pagination'); // Mengimpor helper paginasi dan pembuatan klausa WHERE

/**
 * GET ALL INVENTORY
 */
const getAll = async (req, res, next) => {
    try {
        const { page, limit, offset } = getPagination(req.query); // Mengambil parameter paginasi dari query string
        const { search } = req.query; // Mengambil parameter pencarian dari query string

        const { clause, values } = buildWhereClause(
            {}, // Tidak ada filter tambahan
            search, // Kata kunci pencarian
            ['i.item_name', 'i.description'] // Kolom yang dicari
        );

        // Menggabungkan klausa WHERE dengan kondisi status barang bukan 'C' (Closed/Ditutup)
        const extraWhere = clause
            ? `${clause} AND i.status != 'C'`
            : `WHERE i.status != 'C'`;

        // Menghitung total data inventaris yang sesuai filter untuk keperluan paginasi
        const countResult = await db.query(
            `SELECT COUNT(*) as total
             FROM inventory inv
             JOIN items i ON inv.item_id = i.item_id
             ${extraWhere}`,
            values
        );

        const total = countResult[0]?.total || 0; // Mengambil nilai total, default 0 jika tidak ada data

        // Mengambil data inventaris beserta informasi barang dengan paginasi
        // IFNULL digunakan agar nilai NULL dari database dikembalikan sebagai 0
        // ORDER BY item_name ASC untuk mengurutkan hasil secara alfabetis
        // LIMIT dan OFFSET digunakan untuk membatasi data sesuai halaman yang diminta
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

        return response.paginated(res, rows, total, page, limit); // Mengembalikan respons dengan format data terpaginasi
    } catch (err) {
        next(err); // Meneruskan error ke middleware penanganan error
    }
};

/**
 * GET INVENTORY BY ID
 */
const getById = async (req, res, next) => {
    try {
        const { id } = req.params; // Mengambil ID inventaris dari parameter URL

        if (!id) return response.badRequest(res, 'ID is required'); // Validasi: ID wajib ada

        // Mengambil data inventaris beserta informasi barang berdasarkan ID inventaris
        // IFNULL digunakan agar nilai NULL dari database dikembalikan sebagai 0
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

        if (rows.length === 0) return response.notFound(res, 'Data inventaris tidak ditemukan'); // Jika data tidak ditemukan, kembalikan 404
        return response.success(res, rows[0]); // Mengembalikan data inventaris yang ditemukan
    } catch (err) {
        next(err); // Meneruskan error ke middleware penanganan error
    }
};

/**
 * GET INVENTORY BY ITEM ID
 */
const getByItemId = async (req, res, next) => {
    try {
        const { itemId } = req.params; // Mengambil ID barang dari parameter URL

        if (!itemId) return response.badRequest(res, 'itemId is required'); // Validasi: itemId wajib ada

        // Mengambil data inventaris beserta informasi barang berdasarkan ID barang
        // IFNULL digunakan agar nilai NULL dari database dikembalikan sebagai 0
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

        if (rows.length === 0) return response.notFound(res, 'Data inventaris tidak ditemukan'); // Jika data tidak ditemukan, kembalikan 404
        return response.success(res, rows[0]); // Mengembalikan data inventaris yang ditemukan
    } catch (err) {
        next(err); // Meneruskan error ke middleware penanganan error
    }
};

/**
 * CREATE INVENTORY
 */
const create = async (req, res, next) => {
    try {
        let { item_id, on_hand_qty, on_ordered_qty } = req.body; // Mengambil data dari body request

        if (!item_id) return response.badRequest(res, 'item_id wajib diisi'); // Validasi: item_id wajib ada

        // Mengkonversi tipe data input ke format yang sesuai
        item_id        = parseInt(item_id);
        on_hand_qty    = parseFloat(on_hand_qty)    || 0; // Default 0 jika tidak diisi
        on_ordered_qty = parseFloat(on_ordered_qty) || 0; // Default 0 jika tidak diisi

        if (isNaN(item_id)) return response.badRequest(res, 'item_id tidak valid'); // Validasi: item_id harus angka

        // Memeriksa apakah barang dengan item_id tersebut ada di database
        const itemRows = await db.query(
            'SELECT status, item_name FROM items WHERE item_id = ?', [item_id]
        );
        if (itemRows.length === 0)      return response.notFound(res, 'Barang tidak ditemukan'); // Barang tidak ditemukan
        if (itemRows[0].status === 'C') return response.badRequest(res, `Barang "${itemRows[0].item_name}" sudah ditutup`); // Barang berstatus Closed tidak bisa dibuat inventarisnya
        if (itemRows[0].status === 'I') return response.badRequest(res, `Barang "${itemRows[0].item_name}" tidak aktif`); // Barang berstatus Inactive tidak bisa dibuat inventarisnya

        // Memeriksa apakah inventaris untuk barang ini sudah pernah dibuat sebelumnya
        const existingRows = await db.query(
            'SELECT inventory_id FROM inventory WHERE item_id = ?', [item_id]
        );
        if (existingRows.length > 0) {
            return response.badRequest(res, `Inventaris untuk barang "${itemRows[0].item_name}" sudah ada`); // Mencegah duplikasi inventaris untuk barang yang sama
        }

        // Menyimpan data inventaris baru ke database
        const result = await db.query(
            `INSERT INTO inventory (item_id, on_hand_qty, on_ordered_qty, created_at, last_updated_at)
             VALUES (?, ?, ?, NOW(), NOW())`,
            [item_id, on_hand_qty, on_ordered_qty]
        );

        return response.created(res, { inventory_id: result.insertId }, `Inventaris untuk "${itemRows[0].item_name}" berhasil dibuat`); // Mengembalikan respons sukses dengan ID inventaris yang baru dibuat
    } catch (err) {
        next(err); // Meneruskan error ke middleware penanganan error
    }
};

/**
 * UPDATE INVENTORY
 */
const update = async (req, res, next) => {
    try {
        const { id } = req.params; // Mengambil ID inventaris dari parameter URL
        let { on_hand_qty, on_ordered_qty } = req.body; // Mengambil data yang akan diperbarui dari body request

        if (!id) return response.badRequest(res, 'ID is required'); // Validasi: ID wajib ada

        // Memeriksa apakah inventaris dengan ID tersebut ada
        const invRows = await db.query(
            'SELECT item_id FROM inventory WHERE inventory_id = ?', [id]
        );
        if (invRows.length === 0) return response.notFound(res, 'Data inventaris tidak ditemukan'); // Inventaris tidak ditemukan

        // Ambil data barang beserta max_stock untuk keperluan validasi
        const itemRows = await db.query(
            'SELECT status, item_name, max_stock FROM items WHERE item_id = ?', [invRows[0].item_id]
        );
        if (itemRows.length === 0)      return response.notFound(res, 'Barang tidak ditemukan'); // Barang tidak ditemukan
        if (itemRows[0].status === 'C') return response.badRequest(res, `Barang "${itemRows[0].item_name}" sudah ditutup`); // Barang berstatus Closed tidak bisa diperbarui inventarisnya
        if (itemRows[0].status === 'I') return response.badRequest(res, `Barang "${itemRows[0].item_name}" tidak aktif`); // Barang berstatus Inactive tidak bisa diperbarui inventarisnya

        const updates = []; // Array untuk menampung kolom-kolom yang akan diperbarui
        const values  = []; // Array untuk menampung nilai-nilai yang akan diperbarui

        if (on_hand_qty !== undefined) { // Hanya diperbarui jika field ini dikirimkan
            on_hand_qty = parseFloat(on_hand_qty);
            if (isNaN(on_hand_qty)) return response.badRequest(res, 'on_hand_qty tidak valid'); // Validasi: harus angka
            if (on_hand_qty < 0)    return response.badRequest(res, 'Stok tidak boleh negatif'); // Validasi: stok tidak boleh negatif

            // Validasi: stok tersedia tidak boleh melebihi stok maksimum
            const maxStock = parseFloat(itemRows[0].max_stock);
            if (on_hand_qty > maxStock) {
                return response.badRequest(res,
                    `Stok tersedia (${on_hand_qty}) melebihi jumlah maksimum stok (${maxStock})`
                );
            }

            updates.push('on_hand_qty = ?'); // Menambahkan kolom on_hand_qty ke daftar update
            values.push(on_hand_qty); // Menambahkan nilai on_hand_qty ke daftar nilai
        }

        if (on_ordered_qty !== undefined) { // Hanya diperbarui jika field ini dikirimkan
            on_ordered_qty = parseFloat(on_ordered_qty);
            if (isNaN(on_ordered_qty)) return response.badRequest(res, 'on_ordered_qty tidak valid'); // Validasi: harus angka
            if (on_ordered_qty < 0)    return response.badRequest(res, 'Qty dipesan tidak boleh negatif'); // Validasi: qty dipesan tidak boleh negatif
            updates.push('on_ordered_qty = ?'); // Menambahkan kolom on_ordered_qty ke daftar update
            values.push(on_ordered_qty); // Menambahkan nilai on_ordered_qty ke daftar nilai
        }

        if (updates.length === 0) return response.badRequest(res, 'Tidak ada field yang diperbarui'); // Validasi: minimal satu field harus diperbarui

        updates.push('last_updated_at = NOW()'); // Selalu memperbarui timestamp terakhir diubah
        values.push(id); // Menambahkan ID inventaris sebagai kondisi WHERE

        // Menjalankan query UPDATE dengan kolom dan nilai yang sudah dikumpulkan
        await db.query(
            `UPDATE inventory SET ${updates.join(', ')} WHERE inventory_id = ?`,
            values
        );

        return response.success(res, null, `Inventaris "${itemRows[0].item_name}" berhasil diperbarui`); // Mengembalikan respons sukses
    } catch (err) {
        next(err); // Meneruskan error ke middleware penanganan error
    }
};

/**
 * DELETE INVENTORY
 */
const remove = async (req, res, next) => {
    try {
        const { id } = req.params; // Mengambil ID inventaris dari parameter URL

        if (!id) return response.badRequest(res, 'ID is required'); // Validasi: ID wajib ada

        // Mengambil data inventaris beserta nama barang untuk keperluan validasi dan pesan respons
        const rows = await db.query(
            `SELECT inv.inventory_id, inv.on_hand_qty, i.item_name
             FROM inventory inv
             JOIN items i ON inv.item_id = i.item_id
             WHERE inv.inventory_id = ?`,
            [id]
        );
        if (rows.length === 0) return response.notFound(res, 'Data inventaris tidak ditemukan'); // Inventaris tidak ditemukan

        // Tidak bisa hapus jika masih ada stok tersedia
        if (parseFloat(rows[0].on_hand_qty) > 0) {
            return response.conflict(res,
                `Inventaris "${rows[0].item_name}" masih memiliki stok ${rows[0].on_hand_qty}, tidak dapat dihapus`
            ); // Mencegah penghapusan inventaris yang masih memiliki stok
        }

        await db.query('DELETE FROM inventory WHERE inventory_id = ?', [id]); // Menghapus data inventaris dari database

        return response.success(res, null, `Inventaris "${rows[0].item_name}" berhasil dihapus`); // Mengembalikan respons sukses
    } catch (err) {
        next(err); // Meneruskan error ke middleware penanganan error
    }
};

/**
 * ADJUST INVENTORY — SET nilai absolut stok
 * Digunakan untuk menyesuaikan stok secara langsung (bukan delta/selisih).
 */
const adjust = async (req, res, next) => {
    try {
        let { item_id, on_hand_qty } = req.body; // Mengambil data dari body request

        // Validasi: kedua field wajib ada
        if (item_id === undefined || on_hand_qty === undefined) {
            return response.badRequest(res, 'item_id dan on_hand_qty wajib diisi');
        }

        // Mengkonversi tipe data input ke format yang sesuai
        item_id     = parseInt(item_id);
        on_hand_qty = parseFloat(on_hand_qty);

        if (isNaN(item_id) || isNaN(on_hand_qty)) {
            return response.badRequest(res, 'item_id atau on_hand_qty tidak valid'); // Validasi: kedua nilai harus angka
        }
        if (on_hand_qty < 0) {
            return response.badRequest(res, 'Stok tidak boleh negatif'); // Validasi: stok tidak boleh negatif
        }

        // Ambil data barang beserta max_stock untuk keperluan validasi
        const itemRows = await db.query(
            'SELECT status, item_name, max_stock FROM items WHERE item_id = ?', [item_id]
        );
        if (itemRows.length === 0)      return response.notFound(res, 'Barang tidak ditemukan'); // Barang tidak ditemukan
        if (itemRows[0].status === 'C') return response.badRequest(res, `Barang "${itemRows[0].item_name}" sudah ditutup`); // Barang berstatus Closed tidak bisa disesuaikan stoknya
        if (itemRows[0].status === 'I') return response.badRequest(res, `Barang "${itemRows[0].item_name}" tidak aktif`); // Barang berstatus Inactive tidak bisa disesuaikan stoknya

        // Validasi: stok tersedia tidak boleh melebihi stok maksimum
        const maxStock = parseFloat(itemRows[0].max_stock);
        if (on_hand_qty > maxStock) {
            return response.badRequest(res,
                `Stok tersedia (${on_hand_qty}) melebihi jumlah maksimum stok (${maxStock})`
            );
        }

        // Memeriksa apakah inventaris untuk barang ini ada
        const invRows = await db.query(
            'SELECT inventory_id, on_hand_qty FROM inventory WHERE item_id = ?', [item_id]
        );
        if (invRows.length === 0) return response.notFound(res, 'Data inventaris tidak ditemukan'); // Inventaris tidak ditemukan

        const oldQty = parseFloat(invRows[0].on_hand_qty); // Menyimpan nilai stok lama untuk perbandingan

        // Langsung mengganti nilai stok (bukan penambahan/pengurangan) dan memperbarui timestamp
        await db.query(
            `UPDATE inventory SET on_hand_qty = ?, last_updated_at = NOW() WHERE item_id = ?`,
            [on_hand_qty, item_id]
        );

        // Mengembalikan respons sukses beserta detail perubahan stok
        return response.success(res, {
            item_id,
            item_name:  itemRows[0].item_name,
            old_qty:    oldQty,              // Stok sebelum penyesuaian
            new_qty:    on_hand_qty,          // Stok setelah penyesuaian
            difference: on_hand_qty - oldQty // Selisih perubahan stok (positif = bertambah, negatif = berkurang)
        }, `Stok "${itemRows[0].item_name}" berhasil disesuaikan dari ${oldQty} menjadi ${on_hand_qty}`);
    } catch (err) {
        next(err); // Meneruskan error ke middleware penanganan error
    }
};

// Mengekspor semua fungsi controller agar dapat digunakan oleh router
module.exports = {
    getAll,
    getById,
    getByItemId,
    create,
    update,
    remove,
    adjust
};