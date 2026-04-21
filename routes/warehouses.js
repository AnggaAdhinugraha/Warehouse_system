const express    = require('express');
const router     = express.Router();
const controller = require('../controllers/warehousesController');
const { authorize } = require('../middleware/rbac');

router.get('/',       controller.getAll);
router.get('/:id',    controller.getById);
router.post('/',      authorize('/warehouses', true), controller.create);
router.put('/:id',    authorize('/warehouses', true), controller.update);
router.delete('/:id', authorize('/warehouses', true), controller.remove);

module.exports = router;