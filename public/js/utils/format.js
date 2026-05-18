const fmt = {
    number: (val) => {
        if (val === null || val === undefined) return '0';
        return parseFloat(val).toLocaleString('id-ID');
    },

    truncate: (str, len = 40) => {
        if (!str) return '-';
        if (str.length <= len) return str;
        return str.substring(0, len) + '...';
    },

    currency: (val) => {
        if (val === null || val === undefined) return 'Rp 0';
        return 'Rp ' + parseFloat(val).toLocaleString('id-ID');
    },

    date: (val) => {
        if (!val) return '-';
        return new Date(val).toLocaleDateString('id-ID');
    },

    datetime: (val) => {
        if (!val) return '-';
        return new Date(val).toLocaleString('id-ID');
    },

    // Badge status barang (A/I/C)
    statusBadge: (status) => {
        const map = {
            'A': '<span class="badge badge-success">Aktif</span>',
            'I': '<span class="badge badge-warning">Tidak Aktif</span>',
            'C': '<span class="badge badge-danger">Ditutup</span>',
        };
        return map[status] || `<span class="badge badge-secondary">${status || '-'}</span>`;
    },

    stockStatus: (onHandQty, minStock, maxStock) => {
        const qty = parseFloat(onHandQty) || 0;
        const min = parseFloat(minStock)  || 0;
        const max = parseFloat(maxStock)  || 0;

        if (qty <= 0)   return 'OUT_OF_STOCK';
        if (qty < min)  return 'BELOW_MIN';
        if (qty > max)  return 'OVERSTOCK';
        if (Math.abs(qty - max) < 0.0001) return 'AT_MAX';
        return 'NORMAL';
    },

    stockStatusBadge: (status) => {
        const map = {
            'BELOW_MIN':    '<span class="badge badge-warning">⚠ Stok Minimum</span>',
            'OUT_OF_STOCK': '<span class="badge badge-danger">✕ Stok Habis</span>',
            'AT_MAX':       '<span class="badge badge-info">= Batas Maks</span>',
            'OVERSTOCK':    '<span class="badge badge-danger">↑ Melebihi Maks</span>',
            'NORMAL':       '<span class="badge badge-success">✓ Tersedia</span>',
        };
        return map[status] || '<span class="badge badge-secondary">-</span>';
    },

    // Badge status pesanan
    orderStatusBadge: (statusName) => {
        const map = {
            'Open':               '<span class="badge badge-secondary">Terbuka</span>',
            'InTransit':          '<span class="badge badge-warning">Dalam Perjalanan</span>',
            'Receiving Started':  '<span class="badge badge-info">Diterima Mulai</span>',
            'Receiving Verified': '<span class="badge badge-success">Terverifikasi</span>',
            'Cancelled':          '<span class="badge badge-danger">Dibatalkan</span>',
            'Rejected':           '<span class="badge badge-danger">Ditolak</span>',
        };
        return map[statusName] || `<span class="badge badge-secondary">${statusName || '-'}</span>`;
    },

    stockOutStatusBadge(status) {
        const map = {
            'PENDING'   : '<span class="badge badge-warning">Menunggu Persetujuan</span>',
            'APPROVED'  : '<span class="badge badge-success">Disetujui</span>',
            'IN_TRANSIT': '<span class="badge badge-info">Dalam Perjalanan</span>',
            'DELIVERED' : '<span class="badge badge-success">Sudah Diterima</span>',
            'CANCELLED' : '<span class="badge badge-danger">Dibatalkan</span>',
            'REJECTED'  : '<span class="badge badge-danger">Ditolak</span>',
        };
        return map[status] ?? `<span class="badge badge-secondary">${status || '-'}</span>`;
    },
};