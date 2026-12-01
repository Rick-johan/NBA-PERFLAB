const { computeAveragePra } = require('../praCalculator');

/**
 * Règle 2 : Historique des confrontations directes (H2H)
 * Évalue la performance historique du joueur ou du match face à l'adversaire.
 */
function evaluateH2HRule({ h2hLogs = [], match, opponentName, line, direction, weights }) {
  const config = weights.rules.h2h;

  // Si on dispose de logs directs du joueur contre cet adversaire
  if (h2hLogs && h2hLogs.length >= config.minGamesRequired) {
    const avgH2H = computeAveragePra(h2hLogs);
    const praDiff = direction === 'OVER' ? avgH2H - line : line - avgH2H;
    let delta = praDiff * config.h2hDeltaFactor;
    delta = Math.max(-config.maxImpact, Math.min(config.maxImpact, delta));

    return {
      score: Number(delta.toFixed(1)),
      confidenceDelta: Number(delta.toFixed(1)),
      reason: `Historique H2H direct (${avgH2H} PRA de moyenne sur ${h2hLogs.length} face-à-face)`,
      tag: Math.abs(delta) > 5 ? 'H2H_ADVANTAGE' : null
    };
  }

  // Analyse contextuelle des derniers face-à-face d'équipe si pas de logs individuels H2H
  if (match && match.h2h && match.h2h.length > 0) {
    const totalAvg = match.h2h.reduce((sum, g) => sum + (g.totalPoints || 220), 0) / match.h2h.length;
    let delta = 0;
    if (totalAvg > 230 && direction === 'OVER') delta = 3.0;
    if (totalAvg < 215 && direction === 'UNDER') delta = 3.0;

    return {
      score: Number(delta.toFixed(1)),
      confidenceDelta: Number(delta.toFixed(1)),
      reason: `Rythme des 5 derniers H2H : ${totalAvg.toFixed(0)} pts/match en moyenne`,
      tag: null
    };
  }

  return {
    score: 0,
    confidenceDelta: 0,
    reason: 'Historique H2H neutre.',
    tag: null
  };
}

module.exports = evaluateH2HRule;
