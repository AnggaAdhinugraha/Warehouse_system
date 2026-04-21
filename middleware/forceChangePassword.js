const response = require('../helpers/response');
const forceChangePassword = (req, res, next) => {

    // FIX: guard jika req.user belum ada (token tidak dikirim)
    if (!req.user) {
        return response.unauthorized(res, 'Token akses diperlukan');
    }

    if (req.user.must_change_password) {
        return response.forbidden(res, 'Anda harus mengganti password sebelum dapat mengakses halaman ini');
    }

    next();
};

module.exports = { forceChangePassword };