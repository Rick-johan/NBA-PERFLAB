/**
 * Règle 5 : Valeur et analyse des cotes bookmaker (Odds Value)
 * Évalue si la cote proposée offre une espérance mathématique positive (Value Bet).
 */
function evaluateOddsValueRule({ oddOver, oddUnder, calculatedConfidence, direction, weights }) {
  const config = weights.rules.oddsValue;
  const odd = direction === 'OVER' ? Number(oddOver) : Number(oddUnder);

  if (!odd || isNaN(odd) || odd <= 1.0) {
    return {
      score: 0,
      confidenceDelta: 0,
      reason: 'Cote bookmaker non renseignée ou neutre.',
      tag: null
    };
  }

  // Probabilité implicite du bookmaker (sans la marge)
  const impliedProb = (1 / odd) * 100;
  const edge = calculatedConfidence - impliedProb;

  let delta = 0;
  let tag = null;
  let reason = '';

  if (edge >= 8.0) {
    delta = Math.min(config.maxImpact, edge * 0.4);
    tag = 'VALUE_ODD';
    reason = `Excellente value bet (Cote ${odd.toFixed(2)} = ${impliedProb.toFixed(1)}% implicite vs ${calculatedConfidence.toFixed(1)}% estimé, Edge +${edge.toFixed(1)}%).`;
  } else if (edge <= -8.0) {
    delta = Math.max(-config.maxImpact, edge * 0.3);
    reason = `Cote peu rémunératrice par rapport au risque (Cote ${odd.toFixed(2)}).`;
  } else {
    reason = `Cote équilibrée (${odd.toFixed(2)}).`;
  }

  const boundedDelta = Math.max(-config.maxImpact, Math.min(config.maxImpact, delta));

  return {
    score: Number(boundedDelta.toFixed(1)),
    confidenceDelta: Number(boundedDelta.toFixed(1)),
    reason,
    tag,
    impliedProb: Number(impliedProb.toFixed(1)),
    edge: Number(edge.toFixed(1))
  };
}

module.exports = evaluateOddsValueRule;
