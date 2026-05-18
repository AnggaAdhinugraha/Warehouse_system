const response = require('../../helpers/response');

// Tambahkan batas maksimum qty yang wajar untuk stok gudang
const MAX_QTY = 1_000_000;

const validateAdjust = (req, res, next) => {
    let { item_id, on_hand_qty } = req.body;

    // VALIDASI ITEM ID
    if (item_id === undefined || item_id === null || item_id === '') {
        return response.badRequest(res, 'ID barang wajib diisi!');
    }

    const id = parseInt(item_id);

    if (isNaN(id) || id <= 0) {
        return response.badRequest(res, 'ID barang harus berupa bilangan bulat positif yang valid!');
    }

    // VALIDASI QTY
    if (on_hand_qty === undefined || on_hand_qty === null || on_hand_qty === '') {
        return response.badRequest(res, 'on_hand_qty diperlukan!');
    }

    const qty = parseFloat(on_hand_qty);

    if (isNaN(qty)) {
        return response.badRequest(res, 'on_hand_qty harus berupa angka');
    }

    // Blokir nilai negatif — stok tidak boleh minus
    if (qty < 0) {
        return response.badRequest(res, 'on_hand_qty tidak boleh bernilai negatif');
    }

    // Blokir nilai ekstrem yang tidak wajar
    if (qty > MAX_QTY) {
        return response.badRequest(res, `on_hand_qty tidak boleh melebihi ${MAX_QTY.toLocaleString()}`);
    }

    req.body.item_id     = id;
    req.body.on_hand_qty = qty;

    next();
};

module.exports = {
    validateAdjust
};