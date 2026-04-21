const db = require('../database/db'); // Mengimpor modul koneksi database
const response = require('../helpers/response'); // Mengimpor helper untuk format respons API

// GET /items — Mengambil semua data barang dengan fitur pencarian, filter status, dan paginasi
exports.getAll = async (req, res, next) => {
    try {
        const page   = parseInt(req.query.page)  || 1;  // Nomor halaman saat ini, default halaman 1
        const limit  = parseInt(req.query.limit) || 15; // Jumlah data per halaman, default 15
        const search = req.query.search?.trim()  || ''; // Kata kunci pencarian, default string kosong
        const status = req.query.status          || ''; // Filter berdasarkan status barang, default semua status
        const offset = (page - 1) * limit;              // Menghitung posisi data awal untuk query paginasi

        let whereClauses = []; // Array untuk menampung kondisi WHERE yang akan digabungkan
        let params       = []; // Array untuk menampung nilai parameter query secara berurutan

        if (search) {
            whereClauses.push('(i.item_name LIKE ? OR i.description LIKE ?)'); // Menambahkan kondisi pencarian pada nama dan deskripsi barang
            params.push(`%${search}%`, `%${search}%`); // Menambahkan nilai pencarian untuk kedua kolom
        }
        if (status) {
            whereClauses.push('i.status = ?'); // Menambahkan kondisi filter berdasarkan status barang
            params.push(status); // Menambahkan nilai status ke parameter query
        }

        const where = whereClauses.length ? 'WHERE ' + whereClauses.join(' AND ') : ''; // Menggabungkan semua kondisi WHERE, kosong jika tidak ada filter

        // Menghitung total data barang yang sesuai filter untuk keperluan paginasi
        const countRows = await db.query(
            `SELECT COUNT(*) as total FROM items i ${where}`, params
        );
        const total = parseInt(countRows[0].total); // Mengambil nilai total sebagai integer

        // Mengambil data barang beserta nama supplier dan stok tersedia, diurutkan dan dibatasi sesuai paginasi
        // JOIN inventory untuk ambil on_hand_qty
        const rows = await db.query(
            `SELECT i.*, s.supplier_name,
                    COALESCE(inv.on_hand_qty, 0) as on_hand_qty
             FROM items i
             LEFT JOIN suppliers s ON i.supplier_id = s.supplier_id
             LEFT JOIN inventory inv ON i.item_id = inv.item_id
             ${where}
             ORDER BY i.item_name
             LIMIT ? OFFSET ?`,
            [...params, limit, offset]
        );

        return response.paginated(res, rows, total, page, limit, 'Barang berhasil diambil'); // Mengembalikan respons dengan format data terpaginasi
    } catch (error) {
        next(error); // Meneruskan error ke middleware penanganan error
    }
};

// GET /items/low-stock — Mengambil daftar barang yang stoknya di bawah batas minimum
exports.getLowStock = async (req, res, next) => {
    try {
        // Ambil item dengan stok di bawah minimum
        const rows = await db.query(`
            SELECT 
                i.*,
                s.supplier_name,
                CASE 
                    WHEN i.on_hand_qty = 0 THEN 'OUT_OF_STOCK' -- Stok habis
                    WHEN i.on_hand_qty < i.min_stock THEN 'BELOW_MIN' -- Stok di bawah minimum
                    ELSE 'NORMAL' -- Stok normal
                END as stock_status
            FROM items i
            LEFT JOIN suppliers s ON i.supplier_id = s.supplier_id
            WHERE i.on_hand_qty < i.min_stock
            ORDER BY i.on_hand_qty ASC
            LIMIT 10
        `);

        return response.success(res, rows, 'Barang dengan stok rendah berhasil diambil kembali'); // Mengembalikan respons sukses beserta data barang stok rendah
    } catch (error) {
        next(error); // Meneruskan error ke middleware penanganan error
    }
};

// GET /items/:id — Mengambil detail satu barang berdasarkan ID
exports.getById = async (req, res, next) => {
    try {
        const { id } = req.params; // Mengambil ID barang dari parameter URL

        // Ambil data item berdasarkan ID
        const rows = await db.query(
            `SELECT i.*, s.supplier_name
             FROM items i
             LEFT JOIN suppliers s ON i.supplier_id = s.supplier_id
             WHERE i.item_id = ?`,
            [id]
        );

        // Jika tidak ditemukan
        if (rows.length === 0) return response.notFound(res, 'Item tidak ditemukan'); // Mengembalikan 404 jika barang tidak ditemukan

        return response.success(res, rows[0], 'Barang berhasil diambil'); // Mengembalikan data barang yang ditemukan
    } catch (error) {
        next(error); // Meneruskan error ke middleware penanganan error
    }
};


// POST /items — Menambahkan barang baru beserta stok awal ke inventory
exports.create = async (req, res, next) => {
    try {
        const {
            item_name, description, supplier_id,
            std_qty, min_stock, max_stock,
            unit_cost, unit_retail, status,
            initial_stock  // ← stok awal saat barang pertama kali ditambahkan
        } = req.body; // Mengambil semua data barang dari body request

        const created_id = parseInt(req.user.user_id); // Mengambil ID pengguna yang sedang login sebagai pembuat data

        // Validasi: stok minimum harus lebih kecil dari stok maksimum
        if (parseInt(min_stock) >= parseInt(max_stock)) {
            return response.badRequest(res, 'Stok minimum harus lebih kecil dari stok maksimum');
        }

        // Validasi: harga modal harus lebih kecil dari harga jual
        if (parseInt(unit_cost) >= parseInt(unit_retail)) {
            return response.badRequest(res, 'Harga modal harus lebih kecil dari harga jual');
        }

        // Validasi: stok awal tidak boleh melebihi stok maksimum
        const stockAwal = parseInt(initial_stock) || 0; // Mengkonversi stok awal ke integer, default 0 jika tidak diisi
        if (stockAwal > parseInt(max_stock)) {
            return response.badRequest(res,
                `Stok tersedia (${stockAwal}) melebihi jumlah maksimum stok (${parseInt(max_stock)})`
            );
        }

        // Menyimpan data barang baru ke tabel items
        const result = await db.query(
            `INSERT INTO items 
                (item_name, description, supplier_id, std_qty, min_stock, max_stock, unit_cost, unit_retail, status, created_id)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                item_name, description, supplier_id,
                parseInt(std_qty),
                parseInt(min_stock) || 0, // Default 0 jika tidak diisi
                parseInt(max_stock),
                parseInt(unit_cost),
                parseInt(unit_retail),
                status || 'A', // Default status 'A' (Active) jika tidak diisi
                created_id
            ]
        );

        const itemId = result.insertId; // Mengambil ID barang yang baru saja dibuat

        // Simpan stok awal ke inventory
        await db.query(
            `INSERT INTO inventory (item_id, on_hand_qty, on_ordered_qty, created_at)
             VALUES (?, ?, 0, NOW())`,
            [itemId, stockAwal]
        );

        return response.created(res, { item_id: itemId }, 'Barang berhasil ditambahkan'); // Mengembalikan respons sukses dengan ID barang yang baru dibuat

    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return response.conflict(res, 'Barang dengan nama tersebut sudah ada'); // Menangani error duplikasi nama barang
        }
        next(error); // Meneruskan error lainnya ke middleware penanganan error
    }
};

// ==========================
// PUT /items/:id — Memperbarui data barang yang sudah ada
// ==========================
exports.update = async (req, res, next) => {
    try {
        const { id } = req.params; // Mengambil ID barang dari parameter URL
        const {
            item_name, description, supplier_id,
            std_qty, min_stock, max_stock,
            unit_cost, unit_retail, status
        } = req.body; // Mengambil data yang akan diperbarui dari body request

        const updated_id = parseInt(req.user.user_id); // Mengambil ID pengguna yang sedang login sebagai pengubah data

        // Validasi: stok minimum harus lebih kecil dari stok maksimum
        if (parseInt(min_stock) >= parseInt(max_stock)) {
            return response.badRequest(res, 'Stok minimum harus lebih kecil dari stok maksimum');
        }

        // Validasi: harga modal harus lebih kecil dari harga jual
        if (parseInt(unit_cost) >= parseInt(unit_retail)) {
            return response.badRequest(res, 'Harga modal harus lebih kecil dari harga jual');
        }

        // Menjalankan query UPDATE untuk memperbarui semua kolom barang berdasarkan ID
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
                item_name, description, supplier_id,
                parseInt(std_qty),
                parseInt(min_stock) || 0, // Default 0 jika tidak diisi
                parseInt(max_stock),
                parseInt(unit_cost),
                parseInt(unit_retail),
                status,
                updated_id,
                id
            ]
        );

        if (result.affectedRows === 0) return response.notFound(res, 'Barang tidak ditemukan'); // Jika tidak ada baris yang terpengaruh, berarti barang tidak ditemukan

        return response.success(res, null, 'Barang berhasil diperbarui'); // Mengembalikan respons sukses

    } catch (error) {
        // Handle duplicate entry
        if (error.code === 'ER_DUP_ENTRY') {
            return response.conflict(res, `Barang dengan nama tersebut sudah ada`); // Menangani error duplikasi nama barang
        }
        next(error); // Meneruskan error lainnya ke middleware penanganan error
    }
};

// ==========================
// DELETE /items/by id — Menghapus barang beserta data inventarisnya
// ==========================
exports.remove = async (req, res, next) => {
    try {
        const { id } = req.params; // Mengambil ID barang dari parameter URL

        // Cek apakah item ada
        const items = await db.query('SELECT * FROM items WHERE item_id = ?', [id]);
        if (items.length === 0) return response.notFound(res, 'Barang tidak ditemukan'); // Mengembalikan 404 jika barang tidak ditemukan

        const item = items[0]; // Menyimpan data barang untuk digunakan pada validasi dan pesan respons

        // Cek stok di inventory
        const inventory = await db.query(
            'SELECT on_hand_qty FROM inventory WHERE item_id = ?', [id]
        );

        // Mencegah penghapusan jika barang masih memiliki stok tersedia
        if (inventory.length > 0 && parseInt(inventory[0].on_hand_qty) > 0) {
            return response.conflict(res,
                `Barang "${item.item_name}" masih memiliki stok sebesar ${parseInt(inventory[0].on_hand_qty)}, tidak dapat dihapus`
            );
        }

        // Cek apakah ada order aktif yang masih menggunakan barang ini
        const activeOrders = await db.query(
            `SELECT COUNT(*) as total 
             FROM order_details od
             JOIN orders o ON od.order_id = o.order_id
             JOIN order_statuses os ON o.order_status_id = os.order_status_id
             WHERE od.item_id = ? AND os.status_code != '50'`, // status_code '50' berarti pesanan sudah selesai
            [id]
        );

        // Mencegah penghapusan jika barang masih terdapat di pesanan yang aktif
        if (parseInt(activeOrders[0].total) > 0) {
            return response.conflict(res,
                `Barang "${item.item_name}" masih terdapat di ${parseInt(activeOrders[0].total)} pesanan aktif, tidak dapat dihapus`
            );
        }

        // Hapus inventory terlebih dahulu sebelum menghapus item (menjaga integritas relasi data)
        await db.query('DELETE FROM inventory WHERE item_id = ?', [id]);

        // Hapus item dari tabel items setelah inventory berhasil dihapus
        await db.query('DELETE FROM items WHERE item_id = ?', [id]);

        return response.success(res, null, `Barang "${item.item_name}" berhasil dihapus`); // Mengembalikan respons sukses
    } catch (error) {
        next(error); // Meneruskan error ke middleware penanganan error
    }
};