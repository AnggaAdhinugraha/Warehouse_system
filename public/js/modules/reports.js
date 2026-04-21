/**
 * modules/reports.js
 */
(async () => {

    // ---- Tab switching ----
    const tabs = document.querySelectorAll('.tab-btn');
    tabs.forEach(btn => {
        btn.addEventListener('click', () => {
            tabs.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            const tab = btn.dataset.tab;
            document.getElementById('tab-inventory').style.display     = tab === 'inventory'     ? '' : 'none';
            document.getElementById('tab-order-summary').style.display = tab === 'order-summary' ? '' : 'none';
            document.getElementById('tab-order-detail').style.display  = tab === 'order-detail'  ? '' : 'none';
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

    // ---- Inventory Summary ----
    async function loadInventory() {
        const tbody = document.getElementById('inv-report-tbody');
        tbody.innerHTML = '<tr><td colspan="8" class="loading-text">Memuat…</td></tr>';

        const res = await api.get('/reports/inventory-summary');
        if (!res?.success) {
            tbody.innerHTML = '<tr><td colspan="8" class="text-center text-muted">Gagal memuat data</td></tr>';
            return;
        }
        if (!res.data.length) { renderEmptyTable('inv-report-tbody', 8); return; }

        tbody.innerHTML = res.data.map(r => `
            <tr>
                <td><strong>${r.item_name}</strong><br><small class="text-muted">${fmt.truncate(r.description, 30)}</small></td>
                <td>${r.supplier_name}</td>
                <td class="text-right"><strong>${fmt.number(r.on_hand_qty)}</strong></td>
                <td class="text-right">${fmt.number(r.on_ordered_qty || 0)}</td>
                <td class="text-right">${fmt.number(r.min_stock)}</td>
                <td class="text-right">${fmt.number(r.max_stock)}</td>
                <td class="text-right">${fmt.currency(r.unit_cost)}</td>
                <td>${fmt.stockStatusBadge(r.stock_status)}</td>
            </tr>
        `).join('');
    }

    // ---- Order Summary ----
    async function loadOrderSummary() {
        const tbody     = document.getElementById('os-tbody');
        const date_from = document.getElementById('os-from').value;
        const date_to   = document.getElementById('os-to').value;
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

    // ---- Order Detail ----
    async function loadOrderDetail() {
        const tbody     = document.getElementById('od-tbody');
        const date_from = document.getElementById('od-from').value;
        const date_to   = document.getElementById('od-to').value;
        tbody.innerHTML = '<tr><td colspan="9" class="loading-text">Memuat…</td></tr>';

        const res = await api.getWithParams('/reports/order-detail', { date_from, date_to });
        if (!res?.success) {
            tbody.innerHTML = '<tr><td colspan="9" class="text-center text-muted">Gagal memuat data</td></tr>';
            return;
        }
        if (!res.data.length) { renderEmptyTable('od-tbody', 9); return; }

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
                <td class="text-muted">${fmt.datetime(r.last_receive_dttm)}</td>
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

    // ---- Events ----
    document.getElementById('btn-refresh-inv').addEventListener('click', loadInventory);
    document.getElementById('btn-os-search').addEventListener('click', loadOrderSummary);
    document.getElementById('btn-od-search').addEventListener('click', loadOrderDetail);

    // ---- Init ----
    await loadInventory();
})();