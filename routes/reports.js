const express    = require('express');
const router     = express.Router();
const controller = require('../controllers/reportsController');

// Semua role (ADMIN, MGR, STAFF) bisa akses laporan — tanpa authorize
router.get('/dashboard',                  controller.dashboard);
router.get('/inventory-summary',          controller.inventorySummary);
router.get('/order-summary',              controller.orderSummary);
router.get('/order-detail',               controller.orderDetail);
router.get('/stock-out-report',           controller.stockOutReport);      

// Export endpoints — semua role bisa export
router.get('/export/inventory-excel',     controller.exportInventoryExcel);
router.get('/export/inventory-pdf',       controller.exportInventoryPdf);
router.get('/export/order-summary-excel', controller.exportOrderSummaryExcel);
router.get('/export/order-summary-pdf',   controller.exportOrderSummaryPdf);
router.get('/export/order-detail-excel',  controller.exportOrderDetailExcel);
router.get('/export/order-detail-pdf',    controller.exportOrderDetailPdf);
router.get('/export/stock-out-excel',     controller.exportStockOutExcel);     
router.get('/export/stock-out-pdf',       controller.exportStockOutPdf);       

module.exports = router;