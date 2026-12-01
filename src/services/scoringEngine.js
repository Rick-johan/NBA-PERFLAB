const Match = require('../models/Match');
const PlayerGameLog = require('../models/PlayerGameLog');
const PlayerLine = require('../models/PlayerLine');
const weights = require('../config/weights');
const { normalizePlayerName, arePlayerNamesMatching } = require('../utils/nameNormalizer');
const { computeProjectedThreshold, computeAveragePra, computeMedianPra } = require('./praCalculator');

// Importation modulaire des 5 règles
const evaluateL5FormRule = require('./rules/l5FormRule');
const evaluateH2HRule = require('./rules/h2hRule');
const evaluateLineupMinutesRule = require('./rules/lineupMinutesRule');
const evaluateTeamContextRule = require('./rules/teamContextRule');
const evaluateOddsValueRule = require('./rules/oddsValueRule');

/**
 * Vérifie si un joueur figure dans la liste des blessés/absents du match
 */
function getPlayerInjuryInfo(playerName, injuries = []) {
  if (!Array.isArray(injuries) || injuries.length === 0) return null;
  return injuries.find(inj => arePlayerNamesMatching(inj.playerName, playerName)) || null;
}

/**
 * =====================================================================
 * PHASE A : Analyse pré-match & seuil estimé (Pre-Picks)
 * =====================================================================
 */
async function generatePrePicks(matchId) {
  const match = await Match.findById(matchId);
  if (!match) {
    throw new Error(`Match introuvable avec l'identifiant ${matchId}`);
  }

  // Récupérer tous les game logs associés à cette rencontre
  const allLogs = await PlayerGameLog.find({ matchId: match._id }).sort({ matchDate: -1 });

  // Regrouper les logs par joueur
  const logsByPlayer = {};
  for (const log of allLogs) {
    const key = log.normalizedName || normalizePlayerName(log.playerName);
    if (!logsByPlayer[key]) {
      logsByPlayer[key] = {
        name: log.playerName,
        normalizedName: key,
        team: log.team,
        isStarter: log.isStarter,
        minutesAvg: log.minutes,
        logs: []
      };
    }
    logsByPlayer[key].logs.push(log);
  }

  // Nettoyer d'anciens PlayerLines qui ne figurent plus dans l'effectif actuel du match
  const activeRosterNorms = Object.keys(logsByPlayer);
  await PlayerLine.deleteMany({ matchId: match._id, normalizedName: { $nin: activeRosterNorms } });

  const prePicksResults = [];

  for (const key of activeRosterNorms) {
    const pData = logsByPlayer[key];
    const ownInjury = getPlayerInjuryInfo(pData.name, match.injuries);
    const isOut = Boolean(ownInjury && /out|doubtful|forfait|indisponible/i.test(ownInjury.status));

    // Tous les 5 derniers matchs de l'équipe : nombre PRA si joué, 'B' si blessé / absent
    const playerLogs = pData.logs.slice(0, 5);
    const recentFormPra = playerLogs.map(l => (l.didNotPlay ? 'B' : l.pra));

    // Calculs statistiques STRICTEMENT sur les matchs réellement joués (les 'B' ne faussent pas la moyenne)
    const playedLogs = playerLogs.filter(l => !l.didNotPlay && (l.minutes > 0 || l.pra > 0));
    const avgMinutes = playedLogs.length > 0
      ? playedLogs.reduce((acc, l) => acc + (l.minutes || 0), 0) / playedLogs.length
      : 0;
    const praAvg = computeAveragePra(playedLogs);

    if (isOut || playedLogs.length === 0) {
      const outFlags = [];
      if (isOut) outFlags.push('INJURED_OUT');
      else outFlags.push('NO_RECENT_GAMES');

      const outReasons = isOut
        ? [`🚑 FORFAIT (${ownInjury.status}) : ${ownInjury.reason || 'Blessé'} — Exclu des picks`]
        : [`Aucun match joué sur les 5 dernières rencontres de l'équipe`];

      const outDoc = await PlayerLine.findOneAndUpdate(
        { matchId: match._id, normalizedName: key },
        {
          $set: {
            sofascoreEventId: match.sofascoreEventId,
            playerName: pData.name,
            normalizedName: key,
            team: pData.team,
            isStarter: pData.isStarter,
            minutesAvg: Number(avgMinutes.toFixed(1)),
            praAvg,
            injuryStatus: ownInjury?.status || '',
            injuryReason: ownInjury?.reason || '',
            isInjuredOut: isOut,
            projectedThreshold: playedLogs.length > 0 ? computeProjectedThreshold(playedLogs, {}).projectedThreshold : 0,
            preMatchScore: 0,
            probability: 0,
            recommendedSide: 'UNDER',
            side: 'UNDER',
            flags: outFlags,
            reasons: outReasons,
            preMatchDirection: 'UNDER',
            preMatchAnalysis: {
              recentFormPra,
              hitCountVsProjected: 0,
              totalGames: playerLogs.length,
              playedGamesCount: playedLogs.length,
              benchDropDetected: false,
              injuryBoostApplied: false,
              blowoutRiskApplied: false
            }
          }
        },
        { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
      );
      prePicksResults.push(outDoc);
      continue;
    }

    // Contexte d'ajustement pour joueur actif
    const teamInjuries = (match.injuries || []).filter(inj => inj.team === pData.team);
    const hasKeyInjury = teamInjuries.some(i => /out|doubtful/i.test(i.status));

    const projContext = {
      isStarter: pData.isStarter,
      injuryBoostPra: hasKeyInjury ? weights.triggers.injuryBoost.starterOutPraBoost : 0,
      blowoutMinutesReduction: match.standings?.blowoutRisk,
      benchMinutesPenalty: !pData.isStarter && avgMinutes < 26 ? 2.0 : 0
    };

    const proj = computeProjectedThreshold(playedLogs, projContext);
    const direction = proj.projectedPra >= proj.projectedThreshold ? 'OVER' : 'UNDER';

    const l5Eval = evaluateL5FormRule({ logs: playedLogs, line: proj.projectedThreshold, direction, weights });
    const lineupEval = evaluateLineupMinutesRule({ player: { isStarter: pData.isStarter, minutesAvg: avgMinutes }, logs: playedLogs, direction, weights });
    const teamEval = evaluateTeamContextRule({ player: { team: pData.team, isStarter: pData.isStarter }, match, direction, weights });

    let initialConfidence = weights.global.baseConfidence + l5Eval.confidenceDelta + lineupEval.confidenceDelta + teamEval.confidenceDelta;
    if (ownInjury && /questionable|gtd|incertain/i.test(ownInjury.status)) {
      initialConfidence -= 6;
    }
    if (playedLogs.length < 3) {
      initialConfidence -= 4;
    }
    initialConfidence = Math.max(weights.global.minConfidence, Math.min(weights.global.maxConfidence, initialConfidence));

    const flags = [];
    if (ownInjury && /questionable|gtd|incertain/i.test(ownInjury.status)) flags.push('QUESTIONABLE');
    if (playedLogs.length < 3) flags.push('LOW_SAMPLE');
    if (teamEval.injuryBoostDetected) flags.push('INJURY_BOOST');
    if (lineupEval.isBenchDrop) flags.push('BENCH_DROP');
    if (teamEval.blowoutRiskDetected) flags.push('BLOWOUT_RISK');
    if (l5Eval.tag) flags.push(l5Eval.tag);

    const reasons = [
      `Moyenne PRA sur ${playedLogs.length} match(s) joué(s) : ${praAvg} vs seuil estimé ${proj.projectedThreshold}`,
      ownInjury ? `⚠️ Statut incertain (${ownInjury.status} — ${ownInjury.reason || 'Blessure'})` : null,
      lineupEval.reason,
      teamEval.reason !== 'Contexte d\'équipe neutre.' ? teamEval.reason : null
    ].filter(Boolean);

    const playerLineDoc = await PlayerLine.findOneAndUpdate(
      { matchId: match._id, normalizedName: key },
      {
        $set: {
          sofascoreEventId: match.sofascoreEventId,
          playerName: pData.name,
          normalizedName: key,
          team: pData.team,
          isStarter: pData.isStarter,
          minutesAvg: Number(avgMinutes.toFixed(1)),
          praAvg,
          injuryStatus: ownInjury?.status || '',
          injuryReason: ownInjury?.reason || '',
          isInjuredOut: false,
          projectedThreshold: proj.projectedThreshold,
          preMatchScore: Math.round(initialConfidence),
          preMatchDirection: direction,
          preMatchAnalysis: {
            recentFormPra,
            hitCountVsProjected: l5Eval.details?.hitCount || 0,
            totalGames: playerLogs.length,
            playedGamesCount: playedLogs.length,
            benchDropDetected: lineupEval.isBenchDrop,
            injuryBoostApplied: teamEval.injuryBoostDetected,
            blowoutRiskApplied: teamEval.blowoutRiskDetected
          }
        },
        // Ne JAMAIS écraser side/recommendedSide/probability d'un pari déjà calibré à l'Étape 3
        $setOnInsert: {
          probability: Math.round(initialConfidence),
          recommendedSide: direction,
          side: direction,
          flags,
          reasons
        }
      },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
    );

    prePicksResults.push(playerLineDoc);
  }

  // Tri : actifs par score décroissant, puis blessés/inactifs en bas de tableau
  prePicksResults.sort((a, b) => {
    if (a.isInjuredOut !== b.isInjuredOut) return a.isInjuredOut ? 1 : -1;
    return (b.preMatchScore || 0) - (a.preMatchScore || 0);
  });

  match.prePicksCount = prePicksResults.length;
  await match.save();

  return prePicksResults;
}

/**
 * =====================================================================
 * PHASE B : Croisement avec seuils & cotes bookmaker (Max 5 picks)
 * Format strict conforme au Cahier des Charges Section 6
 * =====================================================================
 */
async function calibrateLinesAndPickTop5(matchId, rawLinesInput = []) {
  const match = await Match.findById(matchId);
  if (!match) {
    throw new Error(`Match introuvable avec l'identifiant ${matchId}`);
  }

  const existingPlayerLines = await PlayerLine.find({ matchId: match._id });
  const allLogs = await PlayerGameLog.find({ matchId: match._id }).sort({ matchDate: -1 });

  const logsByPlayer = {};
  for (const log of allLogs) {
    const key = log.normalizedName || normalizePlayerName(log.playerName);
    if (!logsByPlayer[key]) logsByPlayer[key] = [];
    logsByPlayer[key].push(log);
  }

  // Purger systématiquement les anciens isTopPick du match avant toute nouvelle sélection
  await PlayerLine.updateMany(
    { matchId: match._id },
    { $set: { isTopPick: false, rank: null, pickRank: null } }
  );
  existingPlayerLines.forEach(pl => {
    pl.isTopPick = false;
    pl.rank = null;
    pl.pickRank = null;
  });

  // ===== PHASE B : INTERSECTION STRICTE (Étape 1 ∩ Étape 2) =====
  // À l'étape 3 ne figurent QUE les joueurs qui existent à l'étape 2 (capture)
  // ET qui existent à l'étape 1 (analysés avec logs Sofascore), et qui ne sont pas blessés.

  const eligibleNorms = new Set();

  if (Array.isArray(rawLinesInput) && rawLinesInput.length > 0) {
    for (const input of rawLinesInput) {
      const pName = input.name || input.playerName;
      if (!pName || input.line == null) continue;
      const normInput = normalizePlayerName(pName);

      // Vérifier si le joueur existe déjà dans l'Étape 1 (existingPlayerLines + logsByPlayer)
      const phase1Match = existingPlayerLines.find(
        pl => pl.normalizedName === normInput || arePlayerNamesMatching(pl.playerName, pName)
      );
      const matchedLogKey = Object.keys(logsByPlayer).find(
        lk => lk === normInput || arePlayerNamesMatching(lk, normInput)
      );

      // S'il n'existe PAS à l'étape 1 (aucun log ni pré-analyse), on l'ignore pour l'étape 3
      if (!phase1Match || !matchedLogKey || logsByPlayer[matchedLogKey].length === 0) {
        continue;
      }

      eligibleNorms.add(phase1Match.normalizedName);

      const updateData = {
        line: Number(input.line),
        oddOver: input.oddOver ? Number(input.oddOver) : 1.85,
        oddUnder: input.oddUnder ? Number(input.oddUnder) : 1.85
      };

      const updated = await PlayerLine.findOneAndUpdate(
        { _id: phase1Match._id },
        { $set: updateData },
        { returnDocument: 'after' }
      );

      const idx = existingPlayerLines.findIndex(pl => String(pl._id) === String(phase1Match._id));
      if (idx >= 0 && updated) existingPlayerLines[idx] = updated;
    }
  }

  let linesToCalibrate = [];
  if (Array.isArray(rawLinesInput) && rawLinesInput.length > 0) {
    // Uniquement l'intersection exacte Étape 1 ∩ Étape 2
    linesToCalibrate = existingPlayerLines.filter(pl => eligibleNorms.has(pl.normalizedName));
  } else {
    linesToCalibrate = existingPlayerLines.filter(pl => (logsByPlayer[pl.normalizedName] || []).length > 0);
  }
  const evaluatedPlayers = [];

  for (const pLine of linesToCalibrate) {
    // Exclure les joueurs déclarés FORFAIT (Out / Doubtful) avant d'évaluer le Top 5
    const ownInjury = getPlayerInjuryInfo(pLine.playerName, match.injuries);
    if (ownInjury && /out|doubtful|forfait|indisponible/i.test(ownInjury.status)) {
      continue;
    }

    const currentLine = pLine.line != null ? pLine.line : pLine.projectedThreshold;
    const oddOver = pLine.oddOver || 1.85;
    const oddUnder = pLine.oddUnder || 1.85;

    const normKey = pLine.normalizedName || normalizePlayerName(pLine.playerName);
    const rawLogs = logsByPlayer[normKey] || [];
    const pLogs = rawLogs.filter(l => !l.didNotPlay && (l.minutes > 0 || l.pra > 0));
    if (pLogs.length === 0) continue; // Aucun match joué récemment -> ne pas proposer

    const praAvg = pLine.praAvg || computeAveragePra(pLogs);

    // Évaluation des 2 options : OVER et UNDER
    const evaluateOption = (dir) => {
      const odd = dir === 'OVER' ? oddOver : oddUnder;
      const l5 = evaluateL5FormRule({ logs: pLogs, line: currentLine, direction: dir, weights });
      const h2h = evaluateH2HRule({ h2hLogs: [], match, opponentName: '', line: currentLine, direction: dir, weights });
      const lineup = evaluateLineupMinutesRule({ player: { isStarter: pLine.isStarter, minutesAvg: pLine.minutesAvg }, logs: pLogs, direction: dir, weights });
      const team = evaluateTeamContextRule({ player: { team: pLine.team, isStarter: pLine.isStarter }, match, direction: dir, weights });

      let intermediateConf = weights.global.baseConfidence + l5.confidenceDelta + h2h.confidenceDelta + lineup.confidenceDelta + team.confidenceDelta;
      if (ownInjury && /questionable|gtd|incertain/i.test(ownInjury.status)) {
        intermediateConf -= 6;
      }
      const odds = evaluateOddsValueRule({ oddOver, oddUnder, calculatedConfidence: intermediateConf, direction: dir, weights });

      const finalConf = Math.round(
        Math.max(weights.global.minConfidence, Math.min(weights.global.maxConfidence, intermediateConf + odds.confidenceDelta))
      );

      const flags = [];
      if (ownInjury && /questionable|gtd|incertain/i.test(ownInjury.status)) flags.push('QUESTIONABLE');
      if (team.injuryBoostDetected) flags.push('INJURY_BOOST');
      if (lineup.isBenchDrop) flags.push('BENCH_DROP');
      if (team.blowoutRiskDetected) flags.push('BLOWOUT_RISK');
      if (l5.tag) flags.push(l5.tag);
      if (odds.tag) flags.push(odds.tag);

      const projectedRef = pLine.projectedThreshold || praAvg;
      const praEdge = dir === 'OVER'
        ? Number((praAvg - currentLine).toFixed(1))
        : Number((currentLine - praAvg).toFixed(1));
      const projEdge = dir === 'OVER'
        ? Number((projectedRef - currentLine).toFixed(1))
        : Number((currentLine - projectedRef).toFixed(1));

      // Explications logiques en français (Phase 1 vs Bookmaker Phase 2)
      const reasons = [
        `Comparaison logique : Phase 1 (${projectedRef} PRA, moy. ${praAvg}) vs Bookmaker (${currentLine}) → Écart ${praEdge >= 0 ? '+' : ''}${praEdge} PRA`,
        ownInjury ? `⚠️ Joueur incertain (${ownInjury.status} — ${ownInjury.reason || 'Blessure'})` : null,
        lineup.reason,
        team.injuryBoostDetected ? 'Absence d\'un coéquipier majeur dans l\'effectif' : null,
        team.blowoutRiskDetected ? 'Alerte risque de blowout (temps de jeu surveillé au 4e quart)' : null,
        odds.reason
      ].filter(Boolean);

      return {
        side: dir,
        odd,
        probability: finalConf,
        praEdge,
        projEdge,
        flags: Array.from(new Set(flags)),
        reasons,
        praAvg,
        ruleBreakdown: {
          l5FormScore: l5.score,
          h2hScore: h2h.score,
          lineupMinutesScore: lineup.score,
          teamContextScore: team.score,
          oddsValueScore: odds.score
        }
      };
    };

    const overOpt = evaluateOption('OVER');
    const underOpt = evaluateOption('UNDER');

    const bestOpt = overOpt.probability >= underOpt.probability ? overOpt : underOpt;

    pLine.line = currentLine;
    pLine.oddOver = oddOver;
    pLine.oddUnder = oddUnder;
    pLine.odd = bestOpt.odd;
    pLine.recommendedSide = bestOpt.side;
    pLine.side = bestOpt.side;
    pLine.probability = bestOpt.probability;
    pLine.praAvg = bestOpt.praAvg;
    pLine.flags = bestOpt.flags;
    pLine.reasons = bestOpt.reasons;
    pLine.justification = bestOpt.reasons.join(' | ');
    pLine.ruleBreakdown = bestOpt.ruleBreakdown;
    pLine.isTopPick = false;
    pLine.rank = null;
    pLine._logicalEdge = Math.max(bestOpt.praEdge, bestOpt.projEdge);

    evaluatedPlayers.push(pLine);
  }

  // Filtrage logique : ne retenir que les joueurs ayant un VRAI avantage (pas forcément 5 : 1, 2, 3... jusqu'à 5 max)
  // + Exclusion des pronostics/lignes supérieurs à 30 (maxLineForTopPick)
  const minConf = weights.global.minConfidenceToPick || 68;
  const minEdge = weights.global.minPraEdge || 2.0;
  const maxLine = weights.global.maxLineForTopPick || 30.0;

  const logicalPicks = evaluatedPlayers.filter(p => {
    const hasConfidence = (p.probability || 0) >= minConf;
    const hasEdge = (p._logicalEdge || 0) >= minEdge;
    const withinLineCap = (p.line || 0) <= maxLine;
    return hasConfidence && hasEdge && withinLineCap;
  });

  // Tri par pourcentage / pertinence décroissante
  logicalPicks.sort((a, b) => (b.probability || 0) - (a.probability || 0));

  // Limite stricte : AU MAXIMUM 5 picks par rencontre (peut être 1, 2, 3, 4 ou 5)
  const maxPicks = weights.global.maxPicksPerMatch || 5;
  const top5 = logicalPicks.slice(0, maxPicks);

  for (let i = 0; i < top5.length; i++) {
    top5[i].isTopPick = true;
    top5[i].rank = i + 1;
    top5[i].pickRank = i + 1;
    await top5[i].save();
  }

  const topIds = new Set(top5.map(p => String(p._id)));
  const othersList = [];
  for (const p of evaluatedPlayers) {
    if (!topIds.has(String(p._id))) {
      await p.save();
      othersList.push(p);
    }
  }
  othersList.sort((a, b) => (b.probability || 0) - (a.probability || 0));

  const formatOther = p => {
    const reasons = [];
    if ((p.line || 0) > maxLine) reasons.push(`Ligne > ${maxLine}`);
    if ((p.probability || 0) < minConf) reasons.push(`Confiance < ${minConf}%`);
    if ((p._logicalEdge || 0) < minEdge) reasons.push(`Écart PRA < ${minEdge}`);
    if (reasons.length === 0) reasons.push(`Top ${maxPicks} complet`);

    return {
      playerName: p.playerName,
      team: p.team,
      line: p.line,
      side: p.side || p.recommendedSide,
      odd: p.odd || (p.side === 'OVER' ? p.oddOver : p.oddUnder),
      probability: p.probability,
      praAvg: p.praAvg,
      isStarter: p.isStarter,
      flags: p.flags,
      reasons: p.reasons,
      exclusionReason: reasons.join(' • ')
    };
  };

  match.statusPhase = 'lines-calibrated';
  match.top5Count = top5.length;
  await match.save();

  // Contrat de sortie EXACT conforme à la Section 6 du Cahier des Charges
  return {
    matchId: String(match._id),
    match: `${match.homeTeam} vs ${match.awayTeam}`,
    maxPicks,
    picks: top5.map(p => ({
      rank: p.rank,
      playerName: p.playerName,
      team: p.team,
      line: p.line,
      side: p.side || p.recommendedSide,
      odd: p.odd || (p.side === 'OVER' ? p.oddOver : p.oddUnder),
      probability: p.probability,
      praAvg: p.praAvg,
      isStarter: p.isStarter,
      flags: p.flags,
      reasons: p.reasons
    })),
    others: othersList.map(formatOther),
    // Métadonnées d'accompagnement
    allCalibrated: evaluatedPlayers
  };
}

/**
 * =====================================================================
 * PHASE POST-MATCH : Résolution des résultats réels (Settlement)
 * =====================================================================
 */
async function settleMatchResults(matchId, playerResults = []) {
  const match = await Match.findById(matchId);
  if (!match) {
    throw new Error(`Match introuvable avec l'identifiant ${matchId}`);
  }

  const settledLines = [];

  for (const res of playerResults) {
    const pName = res.name || res.playerName;
    if (!pName) continue;
    const norm = normalizePlayerName(pName);

    const lineDoc = await PlayerLine.findOne({
      matchId: match._id,
      $or: [{ normalizedName: norm }, { playerName: pName }]
    });

    if (lineDoc) {
      if (res.didNotPlay) {
        const inj = getPlayerInjuryInfo(lineDoc.playerName, match.injuries);
        lineDoc.didNotPlay = true;
        lineDoc.dnpReason = res.dnpReason || inj?.reason || inj?.status || "N'a pas joué (DNP)";
        lineDoc.actualPoints = null;
        lineDoc.actualRebounds = null;
        lineDoc.actualAssists = null;
        lineDoc.actualPra = null;
        lineDoc.outcome = 'void';
      } else {
        lineDoc.didNotPlay = false;
        lineDoc.dnpReason = null;
        if (res.points !== undefined) lineDoc.actualPoints = Number(res.points);
        if (res.rebounds !== undefined) lineDoc.actualRebounds = Number(res.rebounds);
        if (res.assists !== undefined) lineDoc.actualAssists = Number(res.assists);
        if (res.actualPra !== undefined) {
          lineDoc.actualPra = Number(res.actualPra);
        } else if (lineDoc.actualPoints !== null && lineDoc.actualRebounds !== null && lineDoc.actualAssists !== null) {
          lineDoc.actualPra = lineDoc.actualPoints + lineDoc.actualRebounds + lineDoc.actualAssists;
        }

        const targetSide = lineDoc.recommendedSide || lineDoc.side;
        if (lineDoc.actualPra !== null && lineDoc.line !== null && targetSide) {
          if (lineDoc.actualPra === lineDoc.line) {
            lineDoc.outcome = 'void';
          } else if (targetSide === 'OVER') {
            lineDoc.outcome = lineDoc.actualPra > lineDoc.line ? 'won' : 'lost';
          } else if (targetSide === 'UNDER') {
            lineDoc.outcome = lineDoc.actualPra < lineDoc.line ? 'won' : 'lost';
          }
        }
      }
      lineDoc.settledAt = new Date();
      await lineDoc.save();
      settledLines.push(lineDoc);
    }
  }

  match.statusPhase = 'settled';
  match.status = 'finished';
  await match.save();

  const topPicks = settledLines.filter(l => l.isTopPick);
  const wonCount = topPicks.filter(l => l.outcome === 'won').length;
  const lostCount = topPicks.filter(l => l.outcome === 'lost').length;
  const voidCount = topPicks.filter(l => l.outcome === 'void').length;

  return {
    matchId: String(match._id),
    match: `${match.homeTeam} vs ${match.awayTeam}`,
    settledCount: settledLines.length,
    topPicksSummary: {
      total: topPicks.length,
      won: wonCount,
      lost: lostCount,
      void: voidCount,
      winRate: topPicks.length > 0 ? Number(((wonCount / topPicks.length) * 100).toFixed(1)) : 0
    },
    settledLines
  };
}

async function resetMatchCalibration(matchId) {
  const match = await Match.findById(matchId);
  if (!match) {
    throw new Error(`Match introuvable avec l'identifiant ${matchId}`);
  }

  await PlayerLine.updateMany(
    { matchId: match._id },
    {
      $set: {
        line: null,
        oddOver: null,
        oddUnder: null,
        odd: null,
        side: null,
        recommendedSide: null,
        finalScore: null,
        probability: null,
        isTopPick: false,
        rank: null,
        pickRank: null,
        actualPoints: null,
        actualRebounds: null,
        actualAssists: null,
        actualPra: null,
        outcome: 'pending',
        settledAt: null
      }
    }
  );

  match.statusPhase = 'pre-picks';
  if (match.status === 'finished') match.status = 'scheduled';
  await match.save();

  return { matchId: String(match._id), statusPhase: match.statusPhase };
}

module.exports = {
  generatePrePicks,
  calibrateLinesAndPickTop5,
  resetMatchCalibration,
  settleMatchResults
};
