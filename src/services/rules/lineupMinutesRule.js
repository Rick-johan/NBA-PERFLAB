/**
 * Règle 3 : Statut dans le 5 de départ & Tendance de temps de jeu (Lineup & Minutes)
 * Intègre la détection de l'alerte benchDropAlert (titulaire relégué ou perte de temps de jeu).
 */
function evaluateLineupMinutesRule({ player, logs = [], direction, weights }) {
  const config = weights.rules.lineupMinutes;
  const triggerBench = weights.triggers.benchDropAlert;

  const isStarter = player.isStarter !== undefined ? player.isStarter : true;
  const avgMinutes = player.minutesAvg || (logs.length > 0 ? logs.reduce((s, l) => s + (l.minutes || 30), 0) / logs.length : 30);

  let delta = 0;
  let reason = '';
  let tag = null;

  // Calcul de la tendance récente sur les 2 derniers matchs vs les 3 précédents
  let recentMinutesAvg = avgMinutes;
  if (logs.length >= 3) {
    const last2 = (logs[0]?.minutes || avgMinutes) + (logs[1]?.minutes || avgMinutes);
    recentMinutesAvg = last2 / 2;
  }

  const minutesDrop = avgMinutes - recentMinutesAvg;

  // Détection Déclencheur Spécifique : benchDropAlert
  const isBenchDrop = triggerBench.enabled && (!isStarter && avgMinutes > 28) || (minutesDrop >= triggerBench.minutesDropThreshold);

  if (isBenchDrop) {
    tag = triggerBench.alertTag; // 'BENCH_DROP_ALERT'
    if (direction === 'UNDER') {
      delta += triggerBench.underBoost;
      reason = `Alerte banc/temps de jeu : rôle en baisse (-${minutesDrop.toFixed(0)} min récentes), favorable au UNDER.`;
    } else {
      delta += triggerBench.overPenalty;
      reason = `Alerte banc/temps de jeu : rôle en baisse (-${minutesDrop.toFixed(0)} min récentes), pénalité sur OVER.`;
    }
  } else {
    // Évaluation standard de statut
    if (isStarter) {
      if (direction === 'OVER') delta += config.starterBonus;
      else delta -= config.starterBonus * 0.5;
      reason = `Titulaire confirmé (~${avgMinutes.toFixed(0)} min/match).`;
    } else {
      if (direction === 'UNDER') delta += Math.abs(config.benchPenalty);
      else delta += config.benchPenalty;
      reason = `Joueur remplaçant du banc (~${avgMinutes.toFixed(0)} min/match).`;
    }

    // Impact du volume de minutes
    if (avgMinutes >= 35 && direction === 'OVER') {
      delta += 3.0;
      reason += ' Gros temps de jeu régulier (>35 min).';
    }
  }

  const boundedDelta = Math.max(-config.maxImpact, Math.min(config.maxImpact, delta));

  return {
    score: Number(boundedDelta.toFixed(1)),
    confidenceDelta: Number(boundedDelta.toFixed(1)),
    reason,
    tag,
    isBenchDrop
  };
}

module.exports = evaluateLineupMinutesRule;
