/**
 * Service de calculs statistiques et projections de PRA (PTS + REB + AST).
 */

/**
 * Calcule le cumul PRA à partir des composantes
 */
function computePra(points = 0, rebounds = 0, assists = 0) {
  return (Number(points) || 0) + (Number(rebounds) || 0) + (Number(assists) || 0);
}

/**
 * Calcule la moyenne arithmétique de PRA sur une série de game logs
 */
function computeAveragePra(logs = []) {
  if (!logs || logs.length === 0) return 0;
  const total = logs.reduce((acc, log) => acc + (log.pra !== undefined ? log.pra : computePra(log.points, log.rebounds, log.assists)), 0);
  return Number((total / logs.length).toFixed(1));
}

/**
 * Calcule la médiane de PRA sur une série de game logs
 */
function computeMedianPra(logs = []) {
  if (!logs || logs.length === 0) return 0;
  const values = logs
    .map(log => (log.pra !== undefined ? log.pra : computePra(log.points, log.rebounds, log.assists)))
    .sort((a, b) => a - b);
  const mid = Math.floor(values.length / 2);
  if (values.length % 2 === 0) {
    return Number(((values[mid - 1] + values[mid]) / 2).toFixed(1));
  }
  return Number(values[mid].toFixed(1));
}

/**
 * Calcule une moyenne pondérée donnant plus de poids aux rencontres les plus récentes (L5)
 * Poids décroissants : [0.35, 0.25, 0.20, 0.12, 0.08]
 */
function computeWeightedRecentPra(logs = []) {
  if (!logs || logs.length === 0) return 0;
  const weights = [0.35, 0.25, 0.20, 0.12, 0.08];
  let weightedSum = 0;
  let totalWeight = 0;

  for (let i = 0; i < Math.min(logs.length, weights.length); i++) {
    const val = logs[i].pra !== undefined ? logs[i].pra : computePra(logs[i].points, logs[i].rebounds, logs[i].assists);
    weightedSum += val * weights[i];
    totalWeight += weights[i];
  }

  if (totalWeight === 0) return 0;
  return Number((weightedSum / totalWeight).toFixed(1));
}

/**
 * Calcule le taux de réussite (hit rate) d'un joueur par rapport à un seuil
 */
function computeHitRate(logs = [], threshold = 0, direction = 'OVER') {
  if (!logs || logs.length === 0) return { hitCount: 0, total: 0, rate: 0 };
  let hits = 0;
  logs.forEach(log => {
    const pra = log.pra !== undefined ? log.pra : computePra(log.points, log.rebounds, log.assists);
    if (direction === 'OVER' && pra > threshold) hits++;
    if (direction === 'UNDER' && pra < threshold) hits++;
  });
  return {
    hitCount: hits,
    total: logs.length,
    rate: Number((hits / logs.length).toFixed(2))
  };
}

/**
 * Calcule le seuil projeté (projectedThreshold) pré-match en format .5
 * Ex: si projectedPra = 23.4 -> 23.5. Si 18.8 -> 18.5 ou 19.5
 */
function formatToHalfLine(val) {
  const rounded = Math.floor(val);
  return rounded + 0.5;
}

/**
 * Estime le PRA projeté et le seuil cible en prenant en compte le contexte
 */
function computeProjectedThreshold(logs = [], context = {}) {
  const weightedPra = computeWeightedRecentPra(logs);
  const medianPra = computeMedianPra(logs);
  const avgPra = computeAveragePra(logs);

  // Combinaison : 50% pondéré récent, 30% médiane, 20% moyenne
  let baseProjected = weightedPra * 0.5 + medianPra * 0.3 + avgPra * 0.2;

  // Ajustement blessure coéquipier (injuryBoost)
  if (context.injuryBoostPra) {
    baseProjected += Number(context.injuryBoostPra);
  }

  // Ajustement risque de blowout (réduction pour starters)
  if (context.blowoutMinutesReduction && context.isStarter) {
    baseProjected = Math.max(5, baseProjected * 0.93);
  }

  // Ajustement temps de jeu si joueur du banc ou perte de minutes
  if (context.benchMinutesPenalty) {
    baseProjected = Math.max(3, baseProjected - Number(context.benchMinutesPenalty));
  }

  const projectedPra = Number(baseProjected.toFixed(1));
  const projectedThreshold = formatToHalfLine(projectedPra);

  return {
    projectedPra,
    projectedThreshold,
    weightedPra,
    medianPra,
    avgPra
  };
}

module.exports = {
  computePra,
  computeAveragePra,
  computeMedianPra,
  computeWeightedRecentPra,
  computeHitRate,
  formatToHalfLine,
  computeProjectedThreshold
};
