const express = require('express');
const router = express.Router();
const matchController = require('../controllers/matchController');

// Routes de listing et découverte
router.get('/', matchController.getAllMatches);
router.get('/daily', matchController.getDailyFixtures);
router.get('/history', matchController.getHistory);
router.post('/betclic-coupon', matchController.createBetclicCoupon);

// Endpoints principaux spécifiés par le Cahier des Charges
router.post('/sync', matchController.syncMatch);
router.get('/:id/pre-picks', matchController.getPrePicks);
router.post('/:id/lines', matchController.saveLines);
router.delete('/:id/lines', matchController.resetLines);
router.get('/:id/betclic-lines', matchController.getBetclicLines);
router.post('/:id/top5', matchController.getTop5);
router.get('/:id/top5', matchController.getTop5);
router.post('/:id/settle', matchController.settleMatch);
router.get('/:id/live-results', matchController.getLiveResults);

// Route de détail individuel
router.get('/:id', matchController.getMatchById);

module.exports = router;
