const response = require('../../helpers/response');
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
        return response.badRequest(res, 'on_hand_qty harus nomor');
    }

    // NILAI YANG DIURAIKAN
    req.body.item_id = id;
    req.body.on_hand_qty = qty;

    next();
};

module.exports = {
    validateAdjust
};