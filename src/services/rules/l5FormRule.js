const { computeAveragePra, computeHitRate } = require('../praCalculator');

/**
 * Règle 1 : Forme sur les 5 derniers matchs (L5)
 * Évalue le taux de réussite historique face au seuil et le différentiel de PRA.
 */
function evaluateL5FormRule({ logs = [], line, direction, weights }) {
  const config = weights.rules.l5Form;
  if (!logs || logs.length === 0) {
    return {
      score: 0,
      confidenceDelta: 0,
      reason: 'Pas d\'historique récent L5 disponible.',
      tag: null
    };
  }

  const avgL5 = computeAveragePra(logs);
  const { hitCount, total, rate } = computeHitRate(logs, line, direction);

  let delta = 0;
  let tag = null;

  // Calcul du delta de confiance basé sur le hit rate
  // Taux neutre à 50% (2.5/5)
  const rateDelta = (rate - 0.5) * config.weight;

  // Calcul du delta d'écart de points PRA
  const praDiff = direction === 'OVER' ? avgL5 - line : line - avgL5;
  const praBonus = Math.max(-10, Math.min(10, praDiff * config.praDeltaFactor));

  delta = rateDelta + praBonus;

  // Détection de séries chaudes ou froides
  if (rate >= config.hitRateThresholdHigh) {
    tag = direction === 'OVER' ? 'HOT_FORM' : 'COLD_FORM';
  } else if (rate <= config.hitRateThresholdLow) {
    tag = direction === 'OVER' ? 'COLD_FORM' : 'HOT_FORM';
  }

  // Clamping de l'impact selon la configuration
  const boundedDelta = Math.max(-config.maxImpact, Math.min(config.maxImpact, delta));

  const reason = `${hitCount}/${total} matchs passés en ${direction} (Moyenne L5: ${avgL5} PRA vs ligne ${line})`;

  return {
    score: Number(boundedDelta.toFixed(1)),
    confidenceDelta: Number(boundedDelta.toFixed(1)),
    reason,
    tag,
    details: { avgL5, hitCount, total, rate }
  };
}

module.exports = evaluateL5FormRule;
