const express    = require('express');
const router     = express.Router();
const controller = require('../controllers/ordersController');
const { authorize } = require('../middleware/rbac');

router.get('/statuses',          controller.getStatuses);
router.get('/',                  controller.getAll);
router.get('/:id/items',         controller.getOrderItems);
router.get('/:id',               controller.getById);
router.post('/',                 authorize('/orders', false), controller.create);

// Approve & Reject — hanya penyetuju yang ditunjuk yang bisa akses (dicek di controller)
router.patch('/:id/approve',     authorize('/orders', false), controller.approveOrder);
router.patch('/:id/reject',      authorize('/orders', false), controller.rejectOrder);

router.patch('/:id/status',      authorize('/orders', false), controller.updateStatus);
router.patch('/:id/verify',      authorize('/orders', false), controller.verify);
router.post('/:id/receive',      authorize('/orders', false), controller.receiveItem);
router.put('/:id',               authorize('/orders', false), controller.update);
router.delete('/:id',            authorize('/orders', false), controller.remove);

module.exports = router;