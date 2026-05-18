// routes/stockOut.js
// Mendefinisikan semua endpoint API untuk fitur pengeluaran barang

const express    = require('express');
const router     = express.Router();
const controller = require('../controllers/stockOutController');
const { authorize } = require('../middleware/rbac');

// GET /api/stock-out/summary — ringkasan statistik
router.get('/summary', authorize('/stock-out'), controller.getSummary);

// GET /api/stock-out — daftar semua pengeluaran dengan pagination
router.get('/', authorize('/stock-out'), controller.getAll);

// GET /api/stock-out/:id — detail satu transaksi pengeluaran
router.get('/:id', authorize('/stock-out'), controller.getById);

// POST /api/stock-out — buat transaksi pengeluaran baru (STAFF, MGR, ADMIN)
router.post('/', authorize('/stock-out'), controller.create);

// PATCH /api/stock-out/:id/approve — setujui → status langsung IN_TRANSIT (hanya penyetuju ditunjuk)
router.patch('/:id/approve', authorize('/stock-out'), controller.approve);

// PATCH /api/stock-out/:id/reject — tolak oleh penyetuju yang ditunjuk → status REJECTED
router.patch('/:id/reject', authorize('/stock-out'), controller.reject);

// PATCH /api/stock-out/:id/deliver — tandai pengiriman selesai → status DELIVERED
router.patch('/:id/deliver', authorize('/stock-out'), controller.deliver);

// PATCH /api/stock-out/:id/cancel — batalkan pengiriman (hanya PENDING, oleh pembuat)
router.patch('/:id/cancel', authorize('/stock-out'), controller.cancel);

// DELETE /api/stock-out/:id — hapus data pengiriman (hanya DELIVERED)
router.delete('/:id', authorize('/stock-out'), controller.remove);

module.exports = router;