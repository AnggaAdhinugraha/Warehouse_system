const express    = require('express');
const router     = express.Router();
const controller = require('../controllers/suppliersController');
const { authorize } = require('../middleware/rbac');

router.get('/',       controller.getAll);
router.get('/:id',    controller.getById);
router.post('/',      authorize('/suppliers', true), controller.create);
router.put('/:id',    authorize('/suppliers', true), controller.update);
router.delete('/:id', authorize('/suppliers', true), controller.remove);

module.exports = router;