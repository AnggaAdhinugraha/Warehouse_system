const db            = require('../database/db');
const response      = require('../helpers/response');
const ExcelExporter = require('../helpers/excelExport');
const PDFGenerator  = require('../helpers/reportPDF');

// ========== HELPER: Terjemahan stock_status ==========

function translateStockStatus(status) {
    const map = {
        'NORMAL':       'Normal',
        'BELOW_MIN':    'Di Bawah Batas Minimum',
        'OUT_OF_STOCK': 'Stok Habis',
        'OVERSTOCK':    'Kelebihan Stok',
        'AT_MAX':       'Batas Maksimal',
    };
    return map[status] || status;
}

// ========== HELPER: Terjemahan order status ==========

function translateOrderStatus(status) {
    const map = {
        'Open':               'Terbuka',
        'InTransit':          'Dalam Perjalanan',
        'Receiving Started':  'Penerimaan Dimulai',
        'Receiving Verified': 'Penerimaan Terverifikasi',
        'Cancelled':          'Dibatalkan',
    };
    return map[status] || status;
}

// ========== HELPER: Terjemahan stock out status ==========

function translateStockOutStatus(status) {
    const map = {
        'PENDING':    'Menunggu Persetujuan',
        'APPROVED':   'Disetujui',
        'IN_TRANSIT': 'Dalam Perjalanan',
        'DELIVERED':  'Sudah Diterima',
        'CANCELLED':  'Dibatalkan',
        'REJECTED':   'Ditolak',
    };
    return map[status] || status;
}

// ========== HELPER: Format mata uang Rupiah ==========

function formatRupiah(value) {
    const num = parseFloat(value) || 0;
    return 'Rp ' + num.toLocaleString('id-ID');
}

// ========== DATA QUERIES ==========

const getInventoryData = async () => {
    return await db.query(`
        SELECT i.item_id, i.item_name, i.description, i.status,
               i.min_stock, i.max_stock, i.unit_cost, i.unit_retail,
               inv.on_hand_qty, inv.on_ordered_qty,
               s.supplier_name,
               CASE
                   WHEN inv.on_hand_qty <= 0           THEN 'OUT_OF_STOCK'
                   WHEN inv.on_hand_qty < i.min_stock  THEN 'BELOW_MIN'
                   WHEN inv.on_hand_qty > i.max_stock  THEN 'OVERSTOCK'
                   WHEN inv.on_hand_qty = i.max_stock  THEN 'AT_MAX'
                   ELSE 'NORMAL'
               END AS stock_status
        FROM items i
        JOIN inventory inv ON i.item_id = inv.item_id
        JOIN suppliers s   ON i.supplier_id = s.supplier_id
        WHERE i.status != 'C'
        ORDER BY stock_status ASC, i.item_name ASC
    `);
};

const getOrderSummaryData = async (date_from, date_to, warehouse_id) => {
    const whereParts = [];
    const values     = [];
    if (date_from)    { whereParts.push('DATE(o.created_at) >= ?'); values.push(date_from); }
    if (date_to)      { whereParts.push('DATE(o.created_at) <= ?'); values.push(date_to); }
    if (warehouse_id) { whereParts.push('o.warehouse_id = ?');      values.push(warehouse_id); }
    const where = whereParts.length ? `WHERE ${whereParts.join(' AND ')}` : '';

    return await db.query(`
        SELECT os.status_name,
               COUNT(o.order_id)        AS total_orders,
               SUM(od.qty_ordered)      AS total_qty_ordered,
               SUM(od.qty_received)     AS total_qty_received,
               SUM(od.qty_cancelled)    AS total_qty_cancelled
        FROM orders o
        JOIN order_statuses os     ON o.order_status_id = os.order_status_id
        LEFT JOIN order_details od ON o.order_id        = od.order_id
        ${where}
        GROUP BY os.order_status_id, os.status_name
        ORDER BY os.order_status_id ASC
    `, values);
};

const getOrderDetailData = async (date_from, date_to, supplier_id, warehouse_id) => {
    const whereParts = [];
    const values     = [];
    if (date_from)    { whereParts.push('DATE(o.created_at) >= ?'); values.push(date_from); }
    if (date_to)      { whereParts.push('DATE(o.created_at) <= ?'); values.push(date_to); }
    if (supplier_id)  { whereParts.push('o.supplier_id = ?');       values.push(supplier_id); }
    if (warehouse_id) { whereParts.push('o.warehouse_id = ?');      values.push(warehouse_id); }
    const where = whereParts.length ? `WHERE ${whereParts.join(' AND ')}` : '';

    return await db.query(`
        SELECT o.order_number, o.delivery_start_date, o.delivery_end_date,
               s.supplier_name, w.warehouse_name, os.status_name,
               i.item_name, i.description,
               od.qty_ordered, od.qty_received, od.qty_cancelled,
               od.reason_cancelled, od.last_receive_dttm,
               ur.full_name  AS received_by,
               rr.role_name  AS received_role
        FROM orders o
        JOIN order_details od  ON o.order_id         = od.order_id
        JOIN items i           ON od.item_id          = i.item_id
        JOIN suppliers s       ON o.supplier_id       = s.supplier_id
        JOIN warehouses w      ON o.warehouse_id      = w.warehouse_id
        JOIN order_statuses os ON o.order_status_id   = os.order_status_id
        LEFT JOIN users ur     ON od.received_id      = ur.user_id
        LEFT JOIN roles rr     ON ur.role_id          = rr.role_id
        ${where}
        ORDER BY o.created_at DESC, o.order_number, i.item_name
    `, values);
};

const getStockOutData = async (date_from, date_to, store_id) => {
    const whereParts = [];
    const values     = [];
    if (date_from) { whereParts.push('DATE(so.created_at) >= ?'); values.push(date_from); }
    if (date_to)   { whereParts.push('DATE(so.created_at) <= ?'); values.push(date_to); }
    if (store_id)  { whereParts.push('so.store_id = ?');          values.push(store_id); }
    const where = whereParts.length ? `WHERE ${whereParts.join(' AND ')}` : '';

    return await db.query(`
        SELECT
            so.out_number,
            so.qty_out,
            so.notes,
            so.status,
            so.approved_at,
            so.delivered_at,
            so.cancel_reason,
            so.created_at,
            i.item_name,
            i.unit_cost,
            i.unit_retail,
            st.store_name,
            st.store_code,
            uc.full_name   AS created_by,
            rc.role_name   AS created_role,
            ua.full_name   AS approved_by,
            ra.role_name   AS approved_role,
            uap.full_name  AS received_by,
            rap.role_name  AS received_role
        FROM stock_out so
        JOIN items   i    ON so.item_id     = i.item_id
        JOIN stores  st   ON so.store_id    = st.store_id
        JOIN users   uc   ON so.created_id  = uc.user_id
        LEFT JOIN roles  rc  ON uc.role_id       = rc.role_id
        LEFT JOIN users  ua  ON so.approved_id   = ua.user_id
        LEFT JOIN roles  ra  ON ua.role_id       = ra.role_id
        LEFT JOIN users  uap ON so.approval_id   = uap.user_id
        LEFT JOIN roles  rap ON uap.role_id      = rap.role_id
        ${where}
        ORDER BY so.created_at DESC
    `, values);
};

// ========== API ENDPOINTS ==========

const inventorySummary = async (req, res, next) => {
    try {
        const rows = await getInventoryData();
        return response.success(res, rows);
    } catch (err) { next(err); }
};

const orderSummary = async (req, res, next) => {
    try {
        const { date_from, date_to, warehouse_id } = req.query;
        const rows = await getOrderSummaryData(date_from, date_to, warehouse_id);
        return response.success(res, rows);
    } catch (err) { next(err); }
};

const orderDetail = async (req, res, next) => {
    try {
        const { date_from, date_to, supplier_id, warehouse_id } = req.query;
        const rows = await getOrderDetailData(date_from, date_to, supplier_id, warehouse_id);
        return response.success(res, rows);
    } catch (err) { next(err); }
};

const stockOutReport = async (req, res, next) => {
    try {
        const { date_from, date_to, store_id } = req.query;
        const rows = await getStockOutData(date_from, date_to, store_id);
        return response.success(res, rows);
    } catch (err) { next(err); }
};

const dashboard = async (req, res, next) => {
    try {
        const r1 = await db.query("SELECT COUNT(*) AS total_items FROM items WHERE status = 'A'");
        const r2 = await db.query("SELECT COUNT(*) AS total_suppliers FROM suppliers WHERE is_active = 1");
        const r3 = await db.query("SELECT COUNT(*) AS total_warehouses FROM warehouses WHERE status = 'A'");
        const r4 = await db.query("SELECT COUNT(*) AS open_orders FROM orders WHERE order_status_id = 1");
        const r5 = await db.query(`
            SELECT COUNT(*) AS below_min
            FROM inventory inv
            JOIN items i ON inv.item_id = i.item_id
            WHERE inv.on_hand_qty < i.min_stock AND i.status = 'A'
        `);

        return response.success(res, {
            total_items:           r1[0].total_items,
            total_suppliers:       r2[0].total_suppliers,
            total_warehouses:      r3[0].total_warehouses,
            open_orders:           r4[0].open_orders,
            items_below_min_stock: r5[0].below_min,
        });
    } catch (err) { next(err); }
};

// ========== EXPORT INVENTORY ==========

const exportInventoryExcel = async (req, res, next) => {
    try {
        const rows = await getInventoryData();

        const columns = [
            { header: 'Nama Barang',    key: 'item_name',      width: 25 },
            { header: 'Deskripsi',      key: 'description',    width: 35 },
            { header: 'Supplier',       key: 'supplier_name',  width: 25 },
            { header: 'Stok Tersedia',  key: 'on_hand_qty',    width: 15 },
            { header: 'Dalam Pesanan',  key: 'on_ordered_qty', width: 15 },
            { header: 'Min Stok',       key: 'min_stock',      width: 12 },
            { header: 'Max Stok',       key: 'max_stock',      width: 12 },
            { header: 'Harga Modal',    key: 'unit_cost',      width: 18 },
            { header: 'Harga Jual',     key: 'unit_retail',    width: 18 },
            { header: 'Status Stok',    key: 'stock_status',   width: 25 },
        ];

        const data = rows.map(r => ({
            item_name:      r.item_name,
            description:    r.description    || '–',
            supplier_name:  r.supplier_name,
            on_hand_qty:    parseFloat(r.on_hand_qty)    || 0,
            on_ordered_qty: parseFloat(r.on_ordered_qty) || 0,
            min_stock:      parseFloat(r.min_stock)      || 0,
            max_stock:      parseFloat(r.max_stock)      || 0,
            unit_cost:      formatRupiah(r.unit_cost),
            unit_retail:    formatRupiah(r.unit_retail),
            stock_status:   translateStockStatus(r.stock_status),
        }));

        const buffer = await ExcelExporter.generateExcel(
            data, columns, 'Inventaris', 'Laporan Ringkasan Inventaris'
        );

        const filename = `laporan-inventaris-${new Date().toISOString().slice(0,10)}.xlsx`;
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send(buffer);
    } catch (err) { next(err); }
};

const exportInventoryPdf = async (req, res, next) => {
    try {
        const rows = await getInventoryData();

        const headers = [
            { label: 'Nama Barang',   property: 'item_name',      width: 100 },
            { label: 'Deskripsi',     property: 'description',    width: 110 },
            { label: 'Supplier',      property: 'supplier_name',  width: 90  },
            { label: 'Stok Tersedia', property: 'on_hand_qty',    width: 55  },
            { label: 'Dlm Pesanan',   property: 'on_ordered_qty', width: 55  },
            { label: 'Min Stok',      property: 'min_stock',      width: 48  },
            { label: 'Max Stok',      property: 'max_stock',      width: 48  },
            { label: 'Harga Modal',   property: 'unit_cost',      width: 75  },
            { label: 'Harga Jual',    property: 'unit_retail',    width: 75  },
            { label: 'Status Stok',   property: 'stock_status',   width: 100 },
        ];

        const data = rows.map(r => ({
            item_name:      r.item_name,
            description:    r.description     || '–',
            supplier_name:  r.supplier_name,
            on_hand_qty:    String(parseFloat(r.on_hand_qty)    || 0),
            on_ordered_qty: String(parseFloat(r.on_ordered_qty) || 0),
            min_stock:      String(parseFloat(r.min_stock)      || 0),
            max_stock:      String(parseFloat(r.max_stock)      || 0),
            unit_cost:      formatRupiah(r.unit_cost),
            unit_retail:    formatRupiah(r.unit_retail),
            stock_status:   translateStockStatus(r.stock_status),
        }));

        const buffer = await PDFGenerator.generatePDF(
            data, headers, 'Laporan Ringkasan Inventaris', { layout: 'landscape' }
        );

        const filename = `laporan-inventaris-${new Date().toISOString().slice(0,10)}.pdf`;
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send(buffer);
    } catch (err) { next(err); }
};

// ========== EXPORT ORDER SUMMARY ==========

const exportOrderSummaryExcel = async (req, res, next) => {
    try {
        const { date_from, date_to, warehouse_id } = req.query;
        const rows = await getOrderSummaryData(date_from, date_to, warehouse_id);

        const columns = [
            { header: 'Status',           key: 'status_name',         width: 28 },
            { header: 'Total Pesanan',     key: 'total_orders',        width: 15 },
            { header: 'Jumlah Dipesan',    key: 'total_qty_ordered',   width: 16 },
            { header: 'Jumlah Diterima',   key: 'total_qty_received',  width: 16 },
            { header: 'Jumlah Dibatalkan', key: 'total_qty_cancelled', width: 18 },
        ];

        const data = rows.map(r => ({
            status_name:         translateOrderStatus(r.status_name),
            total_orders:        parseInt(r.total_orders)          || 0,
            total_qty_ordered:   parseFloat(r.total_qty_ordered)   || 0,
            total_qty_received:  parseFloat(r.total_qty_received)  || 0,
            total_qty_cancelled: parseFloat(r.total_qty_cancelled) || 0,
        }));

        const buffer = await ExcelExporter.generateExcel(
            data, columns, 'Ringkasan Pesanan', 'Laporan Ringkasan Pesanan'
        );

        const filename = `laporan-ringkasan-pesanan-${new Date().toISOString().slice(0,10)}.xlsx`;
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send(buffer);
    } catch (err) { next(err); }
};

const exportOrderSummaryPdf = async (req, res, next) => {
    try {
        const { date_from, date_to, warehouse_id } = req.query;
        const rows = await getOrderSummaryData(date_from, date_to, warehouse_id);

        const headers = [
            { label: 'Status',           property: 'status_name',         width: 140 },
            { label: 'Total Pesanan',     property: 'total_orders',        width: 80  },
            { label: 'Jumlah Dipesan',    property: 'total_qty_ordered',   width: 90  },
            { label: 'Jumlah Diterima',   property: 'total_qty_received',  width: 90  },
            { label: 'Jumlah Dibatalkan', property: 'total_qty_cancelled', width: 90  },
        ];

        const data = rows.map(r => ({
            status_name:         translateOrderStatus(r.status_name),
            total_orders:        String(parseInt(r.total_orders)          || 0),
            total_qty_ordered:   String(parseFloat(r.total_qty_ordered)   || 0),
            total_qty_received:  String(parseFloat(r.total_qty_received)  || 0),
            total_qty_cancelled: String(parseFloat(r.total_qty_cancelled) || 0),
        }));

        const buffer = await PDFGenerator.generatePDF(
            data, headers, 'Laporan Ringkasan Pesanan', { layout: 'landscape' }
        );

        const filename = `laporan-ringkasan-pesanan-${new Date().toISOString().slice(0,10)}.pdf`;
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send(buffer);
    } catch (err) { next(err); }
};

// ========== EXPORT ORDER DETAIL ==========

const exportOrderDetailExcel = async (req, res, next) => {
    try {
        const { date_from, date_to, supplier_id, warehouse_id } = req.query;
        const rows = await getOrderDetailData(date_from, date_to, supplier_id, warehouse_id);

        const columns = [
            { header: 'No Pesanan',        key: 'order_number',      width: 18 },
            { header: 'Nama Supplier',      key: 'supplier_name',     width: 25 },
            { header: 'Gudang',             key: 'warehouse_name',    width: 22 },
            { header: 'Nama Barang',        key: 'item_name',         width: 25 },
            { header: 'Dipesan',            key: 'qty_ordered',       width: 12 },
            { header: 'Diterima',           key: 'qty_received',      width: 12 },
            { header: 'Dibatalkan',         key: 'qty_cancelled',     width: 12 },
            { header: 'Status',             key: 'status_name',       width: 28 },
            { header: 'Diterima Oleh',      key: 'received_by',       width: 22 },
            { header: 'Role Penerima',      key: 'received_role',     width: 22 },
            { header: 'Terakhir Diterima',  key: 'last_receive_dttm', width: 24 },
        ];

        const data = rows.map(r => ({
            order_number:      r.order_number,
            supplier_name:     r.supplier_name,
            warehouse_name:    r.warehouse_name,
            item_name:         r.item_name,
            qty_ordered:       parseFloat(r.qty_ordered)   || 0,
            qty_received:      parseFloat(r.qty_received)  || 0,
            qty_cancelled:     parseFloat(r.qty_cancelled) || 0,
            status_name:       translateOrderStatus(r.status_name),
            received_by:       r.received_by   || '–',
            received_role:     r.received_role || '–',
            last_receive_dttm: r.last_receive_dttm
                ? new Date(r.last_receive_dttm).toLocaleString('id-ID')
                : '–',
        }));

        const buffer = await ExcelExporter.generateExcel(
            data, columns, 'Detail Pesanan', 'Laporan Detail Pesanan'
        );

        const filename = `laporan-detail-pesanan-${new Date().toISOString().slice(0,10)}.xlsx`;
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send(buffer);
    } catch (err) { next(err); }
};

const exportOrderDetailPdf = async (req, res, next) => {
    try {
        const { date_from, date_to, supplier_id, warehouse_id } = req.query;
        const rows = await getOrderDetailData(date_from, date_to, supplier_id, warehouse_id);

        const headers = [
            { label: 'No Pesanan',        property: 'order_number',      width: 60  },
            { label: 'Nama Supplier',     property: 'supplier_name',     width: 85  },
            { label: 'Gudang',            property: 'warehouse_name',    width: 75  },
            { label: 'Nama Barang',       property: 'item_name',         width: 85  },
            { label: 'Dipesan',           property: 'qty_ordered',       width: 48  },
            { label: 'Diterima',          property: 'qty_received',      width: 48  },
            { label: 'Dibatalkan',        property: 'qty_cancelled',     width: 52  },
            { label: 'Status',            property: 'status_name',       width: 110 },
            { label: 'Diterima Oleh',     property: 'received_by',       width: 75  },
            { label: 'Role Penerima',     property: 'received_role',     width: 75  },
            { label: 'Terakhir Diterima', property: 'last_receive_dttm', width: 85  },
        ];

        const data = rows.map(r => ({
            order_number:      r.order_number,
            supplier_name:     r.supplier_name,
            warehouse_name:    r.warehouse_name,
            item_name:         r.item_name,
            qty_ordered:       String(parseFloat(r.qty_ordered)   || 0),
            qty_received:      String(parseFloat(r.qty_received)  || 0),
            qty_cancelled:     String(parseFloat(r.qty_cancelled) || 0),
            status_name:       translateOrderStatus(r.status_name),
            received_by:       r.received_by   || '–',
            received_role:     r.received_role || '–',
            last_receive_dttm: r.last_receive_dttm
                ? new Date(r.last_receive_dttm).toLocaleString('id-ID')
                : '–',
        }));

        const buffer = await PDFGenerator.generatePDF(
            data, headers, 'Laporan Detail Pesanan', { layout: 'landscape', pageSize: 'A3' }
        );

        const filename = `laporan-detail-pesanan-${new Date().toISOString().slice(0,10)}.pdf`;
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send(buffer);
    } catch (err) { next(err); }
};

// ========== EXPORT STOCK OUT ==========

const exportStockOutExcel = async (req, res, next) => {
    try {
        const { date_from, date_to, store_id } = req.query;
        const rows = await getStockOutData(date_from, date_to, store_id);

        const columns = [
            { header: 'No Transaksi',   key: 'out_number',    width: 18 },
            { header: 'Nama Barang',    key: 'item_name',     width: 25 },
            { header: 'Toko',           key: 'store_name',    width: 22 },
            { header: 'Kode Toko',      key: 'store_code',    width: 13 },
            { header: 'Jumlah Keluar',  key: 'qty_out',       width: 14 },
            { header: 'Harga Modal',    key: 'unit_cost',     width: 18 },
            { header: 'Harga Jual',     key: 'unit_retail',   width: 18 },
            { header: 'Status',         key: 'status',        width: 25 },
            { header: 'Dibuat Oleh',    key: 'created_by',    width: 22 },
            { header: 'Role Pembuat',   key: 'created_role',  width: 22 },
            { header: 'Disetujui Oleh', key: 'approved_by',   width: 22 },
            { header: 'Role Penyetuju', key: 'approved_role', width: 22 },
            { header: 'Tgl Disetujui',  key: 'approved_at',   width: 24 },
            { header: 'Catatan',        key: 'notes',         width: 28 },
            { header: 'Tgl Dibuat',     key: 'created_at',    width: 24 },
        ];

        const data = rows.map(r => ({
            out_number:    r.out_number,
            item_name:     r.item_name,
            store_name:    r.store_name,
            store_code:    r.store_code,
            qty_out:       parseFloat(r.qty_out)     || 0,
            unit_cost:     formatRupiah(r.unit_cost),
            unit_retail:   formatRupiah(r.unit_retail),
            status:        translateStockOutStatus(r.status),
            created_by:    r.created_by    || '–',
            created_role:  r.created_role  || '–',
            approved_by:   r.approved_by   || '–',
            approved_role: r.approved_role || '–',
            approved_at:   r.approved_at
                ? new Date(r.approved_at).toLocaleString('id-ID')
                : '–',
            notes:         r.notes || '–',
            created_at:    r.created_at
                ? new Date(r.created_at).toLocaleString('id-ID')
                : '–',
        }));

        const buffer = await ExcelExporter.generateExcel(
            data, columns, 'Barang Keluar', 'Laporan Pengeluaran Barang'
        );

        const filename = `laporan-barang-keluar-${new Date().toISOString().slice(0,10)}.xlsx`;
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send(buffer);
    } catch (err) { next(err); }
};

const exportStockOutPdf = async (req, res, next) => {
    try {
        const { date_from, date_to, store_id } = req.query;
        const rows = await getStockOutData(date_from, date_to, store_id);

        const headers = [
            { label: 'No Transaksi',   property: 'out_number',    width: 65  },
            { label: 'Nama Barang',    property: 'item_name',     width: 80  },
            { label: 'Toko',           property: 'store_name',    width: 65  },
            { label: 'Kode Toko',      property: 'store_code',    width: 45  },
            { label: 'Jml Keluar',     property: 'qty_out',       width: 42  },
            { label: 'Harga Modal',    property: 'unit_cost',     width: 65  },
            { label: 'Harga Jual',     property: 'unit_retail',   width: 65  },
            { label: 'Status',         property: 'status',        width: 90  },
            { label: 'Dibuat Oleh',    property: 'created_by',    width: 65  },
            { label: 'Role Pembuat',   property: 'created_role',  width: 65  },
            { label: 'Disetujui Oleh', property: 'approved_by',   width: 65  },
            { label: 'Role Penyetuju', property: 'approved_role', width: 65  },
            { label: 'Tgl Disetujui',  property: 'approved_at',   width: 75  },
            { label: 'Catatan',        property: 'notes',         width: 75  },
            { label: 'Tgl Dibuat',     property: 'created_at',    width: 75  },
        ];

        const data = rows.map(r => ({
            out_number:    r.out_number,
            item_name:     r.item_name,
            store_name:    r.store_name,
            store_code:    r.store_code,
            qty_out:       String(parseFloat(r.qty_out)     || 0),
            unit_cost:     formatRupiah(r.unit_cost),
            unit_retail:   formatRupiah(r.unit_retail),
            status:        translateStockOutStatus(r.status),
            created_by:    r.created_by    || '–',
            created_role:  r.created_role  || '–',
            approved_by:   r.approved_by   || '–',
            approved_role: r.approved_role || '–',
            approved_at:   r.approved_at
                ? new Date(r.approved_at).toLocaleString('id-ID')
                : '–',
            notes:         r.notes || '–',
            created_at:    r.created_at
                ? new Date(r.created_at).toLocaleString('id-ID')
                : '–',
        }));

        const buffer = await PDFGenerator.generatePDF(
            data, headers, 'Laporan Pengeluaran Barang', { layout: 'landscape', pageSize: 'A3' }
        );

        const filename = `laporan-barang-keluar-${new Date().toISOString().slice(0,10)}.pdf`;
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send(buffer);
    } catch (err) { next(err); }
};

module.exports = {
    dashboard,
    inventorySummary,
    orderSummary,
    orderDetail,
    stockOutReport,
    exportInventoryExcel,
    exportInventoryPdf,
    exportOrderSummaryExcel,
    exportOrderSummaryPdf,
    exportOrderDetailExcel,
    exportOrderDetailPdf,
    exportStockOutExcel,
    exportStockOutPdf,
};