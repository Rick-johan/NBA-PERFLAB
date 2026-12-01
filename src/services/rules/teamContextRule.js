/**
 * Règle 4 : Contexte collectif, blessures et risque de Blowout (Team Context)
 * Intègre la détection de :
 * - injuryBoost : redistribution de volume/minutes suite aux forfaits de coéquipiers
 * - blowoutRisk : écart élevé réduisant les minutes des stars dans le 4e quart-temps
 */
function evaluateTeamContextRule({ player, match, direction, weights }) {
  const config = weights.rules.teamContext;
  const triggerInjury = weights.triggers.injuryBoost;
  const triggerBlowout = weights.triggers.blowoutRisk;

  let delta = 0;
  const reasons = [];
  const tags = [];

  const isHome = match.homeTeam && (match.homeTeam.name === player.team || match.homeTeam.shortName === player.team);
  const teamInjuries = isHome ? match.injuries?.home || [] : match.injuries?.away || [];

  // --- 1. DÉCLENCHEUR : INJURY BOOST ---
  let injuryBoostDetected = false;
  if (triggerInjury.enabled && teamInjuries.length > 0) {
    const outPlayers = teamInjuries.filter(inj => /out|doubtful/i.test(inj.status));
    if (outPlayers.length > 0) {
      injuryBoostDetected = true;
      tags.push(triggerInjury.alertTag); // 'INJURY_BOOST'

      const absentNames = outPlayers.map(p => p.playerName).join(', ');
      if (direction === 'OVER') {
        delta += triggerInjury.confidenceBoost;
        reasons.push(`Boost d'usage : absence(s) majeure(s) dans l'effectif (${absentNames}), volume offensif accru.`);
      } else {
        delta -= triggerInjury.confidenceBoost * 0.5;
        reasons.push(`Attention : effectif diminué (${absentNames}), risque de charge offensive accrue.`);
      }
    }
  }

  // --- 2. DÉCLENCHEUR : BLOWOUT RISK ---
  let blowoutRiskDetected = false;
  const standings = match.standings || {};
  const rankDiff = standings.rankDiff || Math.abs((match.homeTeam?.rank || 0) - (match.awayTeam?.rank || 0));
  const isStarter = player.isStarter !== undefined ? player.isStarter : true;

  if (triggerBlowout.enabled && (standings.blowoutRiskDetected || rankDiff >= triggerBlowout.rankDiffThreshold)) {
    blowoutRiskDetected = true;
    tags.push(triggerBlowout.alertTag); // 'BLOWOUT_RISK'

    if (isStarter) {
      if (direction === 'OVER') {
        delta += triggerBlowout.overPenalty; // Décote sur OVER des stars
        reasons.push(`Risque de blowout (écart ${rankDiff} places) : repos probable des titulaires si match plié au Q4.`);
      } else {
        delta += triggerBlowout.underBoost; // Opportunité UNDER
        reasons.push(`Risque de blowout (écart ${rankDiff} places) : favorise le UNDER des titulaires si garbage time.`);
      }
    }
  }

  // --- 3. RYTHME GLOBAL (PACE) ---
  const homePpg = match.homeTeam?.ppgScored || 115;
  const awayPpg = match.awayTeam?.ppgScored || 115;
  const totalPpg = homePpg + awayPpg;

  if (totalPpg >= 235 && direction === 'OVER') {
    delta += 2.5;
    reasons.push(`Match à fort tempo projeté (~${totalPpg.toFixed(0)} pts cumulés).`);
  } else if (totalPpg <= 218 && direction === 'UNDER') {
    delta += 2.5;
    reasons.push(`Match à tempo défensif/lent (~${totalPpg.toFixed(0)} pts cumulés).`);
  }

  const boundedDelta = Math.max(-config.maxImpact, Math.min(config.maxImpact, delta));

  return {
    score: Number(boundedDelta.toFixed(1)),
    confidenceDelta: Number(boundedDelta.toFixed(1)),
    reason: reasons.length > 0 ? reasons.join(' | ') : 'Contexte d\'équipe neutre.',
    tags,
    injuryBoostDetected,
    blowoutRiskDetected
  };
}

module.exports = evaluateTeamContextRule;
