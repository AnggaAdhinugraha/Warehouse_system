const express    = require('express');
const router     = express.Router();
const controller = require('../controllers/ordersController');
const { authorize } = require('../middleware/rbac');

router.get('/statuses',        controller.getStatuses);                        // ✅ tambah
router.get('/',                controller.getAll);
router.get('/:id',             controller.getById);
router.post('/',               authorize('/orders', false), controller.create);
router.patch('/:id/status',    authorize('/orders', false), controller.updateStatus); // ✅ tambah
router.patch('/:id/verify',    authorize('/orders', false), controller.verify);      // ✅ tambah
router.post('/:id/receive',    authorize('/orders', false), controller.receiveItem); // ✅ tambah
router.put('/:id',             authorize('/orders', false), controller.update);
router.delete('/:id',          authorize('/orders', false), controller.remove);

module.exports = router;