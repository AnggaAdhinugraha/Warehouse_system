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

    // Badge status stok inventori
    stockStatusBadge: (status) => {
        const map = {
            'BELOW_MIN':    '<span class="badge badge-warning">⚠ Stok Rendah</span>',
            'OUT_OF_STOCK': '<span class="badge badge-danger">✗ Habis</span>',
            'OVERSTOCK':    '<span class="badge badge-info">↑ Melebihi Maks</span>',
            'NORMAL':       '<span class="badge badge-success">✓ Normal</span>',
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
        };
        return map[statusName] || `<span class="badge badge-secondary">${statusName || '-'}</span>`;
    },
};