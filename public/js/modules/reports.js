/**
 * modules/reports.js
 */
window.pageInit = async () => {

    // ---- Tab switching dengan active highlight ----
    const tabs = document.querySelectorAll('.tab-btn');

    function activateTab(tabName) {
        tabs.forEach(b => b.classList.remove('active'));

        const target = [...tabs].find(b => b.dataset.tab === tabName);
        if (target) target.classList.add('active');

        ['inventory', 'order-summary', 'order-detail', 'stock-out'].forEach(name => {
            const el = document.getElementById('tab-' + name);
            if (el) el.style.display = name === tabName ? '' : 'none';
        });

        history.replaceState(null, '', '#' + tabName);
    }

    tabs.forEach(btn => {
        btn.addEventListener('click', () => {
            activateTab(btn.dataset.tab);
        });
    });

    // ---- Helper: download file dari URL ----
    function downloadFile(url, filename) {
        const a = document.createElement('a');
        a.href     = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    }

    // ---- Helper: build query string ----
    function buildQuery(params) {
        const filtered = Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined);
        if (!filtered.length) return '';
        return '?' + new URLSearchParams(filtered).toString();
    }

    // ════════════════════════════════════════════════════════════════════
    // INVENTORY SUMMARY — 10 kolom
    // ════════════════════════════════════════════════════════════════════
    async function loadInventory() {
        const tbody = document.getElementById('inv-report-tbody');
        tbody.innerHTML = '<tr><td colspan="10" class="loading-text">Memuat…</td></tr>';

        const res = await api.get('/reports/inventory-summary');
        if (!res?.success) {
            tbody.innerHTML = '<tr><td colspan="10" class="text-center text-muted">Gagal memuat data</td></tr>';
            return;
        }
        if (!res.data.length) { renderEmptyTable('inv-report-tbody', 10); return; }

        tbody.innerHTML = res.data.map(r => `
            <tr>
                <td><strong>${r.item_name}</strong></td>
                <td>${fmt.truncate(r.description, 30)}</td>
                <td>${r.supplier_name}</td>
                <td class="text-right"><strong>${fmt.number(r.on_hand_qty)}</strong></td>
                <td class="text-right">${fmt.number(r.on_ordered_qty || 0)}</td>
                <td class="text-right">${fmt.number(r.min_stock)}</td>
                <td class="text-right">${fmt.number(r.max_stock)}</td>
                <td class="text-right">${fmt.currency(r.unit_cost)}</td>
                <td class="text-right">${fmt.currency(r.unit_retail)}</td>
                <td>${fmt.stockStatusBadge(r.stock_status)}</td>
            </tr>
        `).join('');
    }

    // ════════════════════════════════════════════════════════════════════
    // ORDER SUMMARY — 5 kolom
    // ════════════════════════════════════════════════════════════════════
    async function loadOrderSummary() {
        const tbody     = document.getElementById('os-tbody');
        const date_from = document.getElementById('os-from').value;
        const date_to   = document.getElementById('os-to').value;

        if (!date_from || !date_to) {
            tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted">Pilih rentang tanggal dan klik Cari</td></tr>';
            return;
        }

        tbody.innerHTML = '<tr><td colspan="5" class="loading-text">Memuat…</td></tr>';

        const res = await api.getWithParams('/reports/order-summary', { date_from, date_to });
        if (!res?.success) {
            tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted">Gagal memuat data</td></tr>';
            return;
        }
        if (!res.data.length) { renderEmptyTable('os-tbody', 5); return; }

        tbody.innerHTML = res.data.map(r => `
            <tr>
                <td>${fmt.orderStatusBadge(r.status_name)}</td>
                <td class="text-right"><strong>${r.total_orders}</strong></td>
                <td class="text-right">${fmt.number(r.total_qty_ordered   || 0)}</td>
                <td class="text-right">${fmt.number(r.total_qty_received  || 0)}</td>
                <td class="text-right">${fmt.number(r.total_qty_cancelled || 0)}</td>
            </tr>
        `).join('');
    }

    // ════════════════════════════════════════════════════════════════════
    // ORDER DETAIL — 11 kolom
    // ════════════════════════════════════════════════════════════════════
    async function loadOrderDetail() {
        const tbody     = document.getElementById('od-tbody');
        const date_from = document.getElementById('od-from').value;
        const date_to   = document.getElementById('od-to').value;

        if (!date_from || !date_to) {
            tbody.innerHTML = '<tr><td colspan="11" class="text-center text-muted">Pilih rentang tanggal dan klik Cari</td></tr>';
            return;
        }

        tbody.innerHTML = '<tr><td colspan="11" class="loading-text">Memuat…</td></tr>';

        const res = await api.getWithParams('/reports/order-detail', { date_from, date_to });
        if (!res?.success) {
            tbody.innerHTML = '<tr><td colspan="11" class="text-center text-muted">Gagal memuat data</td></tr>';
            return;
        }
        if (!res.data.length) { renderEmptyTable('od-tbody', 11); return; }

        tbody.innerHTML = res.data.map(r => `
            <tr>
                <td><strong>${r.order_number}</strong></td>
                <td>${r.supplier_name}</td>
                <td>${r.warehouse_name}</td>
                <td>${r.item_name}</td>
                <td class="text-right">${fmt.number(r.qty_ordered)}</td>
                <td class="text-right">${fmt.number(r.qty_received  || 0)}</td>
                <td class="text-right">${fmt.number(r.qty_cancelled || 0)}</td>
                <td>${fmt.orderStatusBadge(r.status_name)}</td>
                <td>${r.received_by   || '–'}</td>
                <td>${r.received_role || '–'}</td>
                <td class="text-muted">${fmt.datetime(r.last_receive_dttm)}</td>
            </tr>
        `).join('');
    }

    // ════════════════════════════════════════════════════════════════════
    // STOCK OUT REPORT — 15 kolom (kolom Penerima dihapus)
    // No Transaksi | Nama Barang | Toko | Kode Toko | Jml Keluar
    // Harga Modal | Harga Jual | Status | Dibuat Oleh | Role Pembuat
    // Disetujui Oleh | Role Penyetuju | Tgl Disetujui | Catatan | Tgl Dibuat
    // ════════════════════════════════════════════════════════════════════
    async function loadStockOutReport() {
        const tbody     = document.getElementById('so-report-tbody');
        const date_from = document.getElementById('so-from').value;
        const date_to   = document.getElementById('so-to').value;

        if (!date_from || !date_to) {
            tbody.innerHTML = '<tr><td colspan="15" class="text-center text-muted">Pilih rentang tanggal dan klik Cari</td></tr>';
            return;
        }

        tbody.innerHTML = '<tr><td colspan="15" class="loading-text">Memuat…</td></tr>';

        const params = { date_from, date_to };

        const res = await api.getWithParams('/reports/stock-out-report', params);
        if (!res?.success) {
            tbody.innerHTML = '<tr><td colspan="15" class="text-center text-muted">Gagal memuat data</td></tr>';
            return;
        }
        if (!res.data.length) { renderEmptyTable('so-report-tbody', 15); return; }

        tbody.innerHTML = res.data.map(r => `
            <tr>
                <td><strong>${r.out_number}</strong></td>
                <td>${r.item_name}</td>
                <td>${r.store_name}</td>
                <td>${r.store_code}</td>
                <td class="text-right"><strong>${fmt.number(r.qty_out)}</strong></td>
                <td class="text-right">${fmt.currency(r.unit_cost)}</td>
                <td class="text-right">${fmt.currency(r.unit_retail)}</td>
                <td>${fmt.stockOutStatusBadge(r.status)}</td>
                <td>${r.created_by    || '–'}</td>
                <td>${r.created_role  || '–'}</td>
                <td>${r.approved_by   || '–'}</td>
                <td>${r.approved_role || '–'}</td>
                <td class="text-muted">${fmt.datetime(r.approved_at)}</td>
                <td class="text-muted">${r.notes || '–'}</td>
                <td class="text-muted">${fmt.datetime(r.created_at)}</td>
            </tr>
        `).join('');
    }

    // ---- Export Inventory ----
    document.getElementById('btn-inv-excel').addEventListener('click', () => {
        toast.info('Mengunduh Excel inventaris…');
        downloadFile('/api/reports/export/inventory-excel', `laporan-inventaris-${new Date().toISOString().slice(0,10)}.xlsx`);
    });

    document.getElementById('btn-inv-pdf').addEventListener('click', () => {
        toast.info('Mengunduh PDF inventaris…');
        downloadFile('/api/reports/export/inventory-pdf', `laporan-inventaris-${new Date().toISOString().slice(0,10)}.pdf`);
    });

    // ---- Export Order Summary ----
    document.getElementById('btn-os-excel').addEventListener('click', () => {
        const date_from = document.getElementById('os-from').value;
        const date_to   = document.getElementById('os-to').value;
        toast.info('Mengunduh Excel ringkasan pesanan…');
        downloadFile(
            `/api/reports/export/order-summary-excel${buildQuery({ date_from, date_to })}`,
            `laporan-ringkasan-pesanan-${new Date().toISOString().slice(0,10)}.xlsx`
        );
    });

    document.getElementById('btn-os-pdf').addEventListener('click', () => {
        const date_from = document.getElementById('os-from').value;
        const date_to   = document.getElementById('os-to').value;
        toast.info('Mengunduh PDF ringkasan pesanan…');
        downloadFile(
            `/api/reports/export/order-summary-pdf${buildQuery({ date_from, date_to })}`,
            `laporan-ringkasan-pesanan-${new Date().toISOString().slice(0,10)}.pdf`
        );
    });

    // ---- Export Order Detail ----
    document.getElementById('btn-od-excel').addEventListener('click', () => {
        const date_from = document.getElementById('od-from').value;
        const date_to   = document.getElementById('od-to').value;
        toast.info('Mengunduh Excel detail pesanan…');
        downloadFile(
            `/api/reports/export/order-detail-excel${buildQuery({ date_from, date_to })}`,
            `laporan-detail-pesanan-${new Date().toISOString().slice(0,10)}.xlsx`
        );
    });

    document.getElementById('btn-od-pdf').addEventListener('click', () => {
        const date_from = document.getElementById('od-from').value;
        const date_to   = document.getElementById('od-to').value;
        toast.info('Mengunduh PDF detail pesanan…');
        downloadFile(
            `/api/reports/export/order-detail-pdf${buildQuery({ date_from, date_to })}`,
            `laporan-detail-pesanan-${new Date().toISOString().slice(0,10)}.pdf`
        );
    });

    // ---- Export Stock Out ----
    document.getElementById('btn-so-excel').addEventListener('click', () => {
        const date_from = document.getElementById('so-from').value;
        const date_to   = document.getElementById('so-to').value;
        toast.info('Mengunduh Excel barang keluar…');
        downloadFile(
            `/api/reports/export/stock-out-excel${buildQuery({ date_from, date_to })}`,
            `laporan-barang-keluar-${new Date().toISOString().slice(0,10)}.xlsx`
        );
    });

    document.getElementById('btn-so-pdf').addEventListener('click', () => {
        const date_from = document.getElementById('so-from').value;
        const date_to   = document.getElementById('so-to').value;
        toast.info('Mengunduh PDF barang keluar…');
        downloadFile(
            `/api/reports/export/stock-out-pdf${buildQuery({ date_from, date_to })}`,
            `laporan-barang-keluar-${new Date().toISOString().slice(0,10)}.pdf`
        );
    });

    // ---- Events ----
    document.getElementById('btn-refresh-inv').addEventListener('click', loadInventory);
    document.getElementById('btn-os-search').addEventListener('click', loadOrderSummary);
    document.getElementById('btn-od-search').addEventListener('click', loadOrderDetail);
    document.getElementById('btn-so-search').addEventListener('click', loadStockOutReport);

    // ---- Init: restore tab dari URL hash, lalu load data tab aktif ----
    const hashTab   = window.location.hash.replace('#', '');
    const validTabs = ['inventory', 'order-summary', 'order-detail', 'stock-out'];
    const initTab   = validTabs.includes(hashTab) ? hashTab : 'inventory';

    activateTab(initTab);

    if      (initTab === 'order-summary') await loadOrderSummary();
    else if (initTab === 'order-detail')  await loadOrderDetail();
    else if (initTab === 'stock-out')     await loadStockOutReport();
    else                                  await loadInventory();

};