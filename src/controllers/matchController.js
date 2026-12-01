const Match = require('../models/Match');
const PlayerLine = require('../models/PlayerLine');
const sofascoreScraper = require('../scrapers/sofascoreScraper');
const betclicScraper = require('../scrapers/betclicScraper');
const scoringEngine = require('../services/scoringEngine');

/**
 * GET /api/matches
 * Liste tous les matchs NBA enregistrés en base
 */
async function getAllMatches(req, res) {
  try {
    const matches = await Match.find().sort({ matchDate: -1, date: -1 });
    return res.json({
      success: true,
      count: matches.length,
      data: matches
    });
  } catch (err) {
    console.error('[Controller Error] getAllMatches :', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * GET /api/matches/daily
 * Renvoie les rencontres NBA du jour disponibles
 */
async function getDailyFixtures(req, res) {
  try {
    const fixtures = await sofascoreScraper.getTodaysMatches();
    return res.json({
      success: true,
      count: fixtures.length,
      data: fixtures
    });
  } catch (err) {
    console.error('[Controller Error] getDailyFixtures :', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * GET /api/matches/:id
 * Récupère le détail d'une rencontre NBA
 */
async function getMatchById(req, res) {
  try {
    const match = await Match.findById(req.params.id);
    if (!match) {
      return res.status(404).json({ success: false, error: 'Match introuvable.' });
    }
    const lines = await PlayerLine.find({ matchId: match._id }).sort({ rank: 1, probability: -1, preMatchScore: -1 });
    return res.json({
      success: true,
      data: {
        match,
        lines
      }
    });
  } catch (err) {
    console.error('[Controller Error] getMatchById :', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * POST /api/matches/sync
 * Entrée : { sofascoreEventId } (ou URL / sofascoreId).
 * Scrape les 5 derniers matchs des 2 équipes, les 5 H2H, le classement, les blessures et les stats joueurs.
 */
async function syncMatch(req, res) {
  try {
    const sofascoreEventId = req.body.sofascoreEventId || req.body.sofascoreId || req.query.sofascoreEventId || '12345001';
    const match = await sofascoreScraper.syncMatchData(sofascoreEventId);

    let prePicks;
    if (match.statusPhase === 'lines-calibrated' || match.statusPhase === 'settled') {
      prePicks = await PlayerLine.find({ matchId: match._id }).sort({ preMatchScore: -1 });
    } else {
      // Génération automatique immédiate des pré-picks de la Phase A
      prePicks = await scoringEngine.generatePrePicks(match._id);
    }

    return res.json({
      success: true,
      message: `Rencontre NBA #${match.sofascoreEventId} (${match.homeTeam} vs ${match.awayTeam}) synchronisée avec succès.`,
      matchId: String(match._id),
      data: {
        match,
        prePicksCount: prePicks.length,
        prePicks: prePicks.slice(0, 10)
      }
    });
  } catch (err) {
    console.error('[Controller Error] syncMatch :', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * GET /api/matches/:id/pre-picks
 * Calcule le PRA, détecte les changements de statut/blessures et génère la liste pré-match avec seuil estimé (projectedThreshold) et %
 */
async function getPrePicks(req, res) {
  try {
    const prePicks = await scoringEngine.generatePrePicks(req.params.id);
    return res.json({
      success: true,
      phase: 'Phase A — Pré-match',
      count: prePicks.length,
      data: prePicks
    });
  } catch (err) {
    console.error('[Controller Error] getPrePicks :', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * POST /api/matches/:id/lines
 * Entrée : { players: [{ name, team, line, oddOver, oddUnder }] }
 * Enregistre les seuils et cotes du bookmaker sur la rencontre
 */
async function saveLines(req, res) {
  try {
    const matchId = req.params.id;
    const linesInput = req.body.players || req.body.lines || req.body;

    if (!Array.isArray(linesInput) || linesInput.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Veuillez fournir un tableau de lignes au format { players: [{ name, team, line, oddOver, oddUnder }] }.'
      });
    }

    const result = await scoringEngine.calibrateLinesAndPickTop5(matchId, linesInput);

    return res.json({
      success: true,
      message: `${linesInput.length} ligne(s) bookmaker enregistrée(s) avec succès.`,
      phase: 'Phase B — Calibration avec seuils & cotes',
      data: result
    });
  } catch (err) {
    console.error('[Controller Error] saveLines :', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * DELETE /api/matches/:id/lines
 * Réinitialise la calibration (capture, cotes, top5) d'un match pour repartir à zéro
 */
async function resetLines(req, res) {
  try {
    const result = await scoringEngine.resetMatchCalibration(req.params.id);
    return res.json({
      success: true,
      message: 'Calibration et picks réinitialisés pour ce match.',
      data: result
    });
  } catch (err) {
    console.error('[Controller Error] resetLines :', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * GET /api/matches/:id/betclic-lines
 * Récupère automatiquement les lignes & cotes PRA depuis Betclic.ci pour ce match
 */
async function getBetclicLines(req, res) {
  try {
    const match = await Match.findById(req.params.id);
    if (!match) {
      return res.status(404).json({ success: false, error: 'Match introuvable.' });
    }
    const result = await betclicScraper.fetchBetclicMatchPraLines(match.homeTeam, match.awayTeam);
    return res.json({ success: true, ...result });
  } catch (err) {
    console.error('[Controller Error] getBetclicLines :', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * POST /api/matches/betclic-coupon
 * Génère un lien de coupon partagé Betclic.ci à partir d'une liste de joueurs
 */
async function createBetclicCoupon(req, res) {
  try {
    const items = req.body.items || req.body.selections || [];
    const result = await betclicScraper.buildBetclicShareLink(items);
    return res.json(result);
  } catch (err) {
    console.error('[Controller Error] createBetclicCoupon :', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * POST /api/matches/:id/top5
 * Évalue les joueurs avec les données Sofascore + lignes/cotes, applique les règles et pondérations,
 * trie par pourcentage décroissant et retourne au maximum 5 picks (toutes équipes confondues).
 * Sortie STRICTEMENT conforme au contrat du Cahier des Charges Section 6.
 */
async function getTop5(req, res) {
  try {
    const matchId = req.params.id;
    const optionalLines = req.body.players || req.body.lines || [];

    const result = await scoringEngine.calibrateLinesAndPickTop5(matchId, optionalLines);

    // Contrat strict conforme au CdC Section 6
    return res.json({
      matchId: result.matchId,
      match: result.match,
      maxPicks: result.maxPicks,
      picks: result.picks,
      others: result.others || []
    });
  } catch (err) {
    console.error('[Controller Error] getTop5 :', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * POST /api/matches/:id/settle
 * Met à jour actualPra et outcome (won / lost) après la rencontre
 */
async function settleMatch(req, res) {
  try {
    const matchId = req.params.id;
    const playerResults = req.body.results || req.body.players || req.body;

    if (!Array.isArray(playerResults) || playerResults.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Veuillez fournir la liste des résultats au format [{ playerName, points, rebounds, assists, actualPra }].'
      });
    }

    const result = await scoringEngine.settleMatchResults(matchId, playerResults);

    return res.json({
      success: true,
      phase: 'Post-Match & Settlement',
      data: result
    });
  } catch (err) {
    console.error('[Controller Error] settleMatch :', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * GET /api/matches/:id/live-results
 * Récupère en temps réel les stats live (PTS, REB, AST, PRA) des joueurs retenus
 */
async function getLiveResults(req, res) {
  try {
    const match = await Match.findById(req.params.id);
    if (!match) {
      return res.status(404).json({ success: false, error: 'Match introuvable.' });
    }

    const { normalizePlayerName, arePlayerNamesMatching } = require('../utils/nameNormalizer');
    const picks = await PlayerLine.find({ matchId: match._id, isTopPick: true }).sort({ rank: 1 });
    const live = await sofascoreScraper.fetchLiveGameBoxscore(match.homeTeam, match.awayTeam, match.matchDate);

    const liveItems = [];
    const resultsToSettle = [];

    for (const pick of picks) {
      const norm = pick.normalizedName || normalizePlayerName(pick.playerName);
      let stat = live.players?.[norm];
      if (!stat && live.players) {
        const key = Object.keys(live.players).find(k => arePlayerNamesMatching(k, norm));
        if (key) stat = live.players[key];
      }

      const pts = stat ? stat.points : 0;
      const reb = stat ? stat.rebounds : 0;
      const ast = stat ? stat.assists : 0;
      const actualPra = stat ? stat.pra : 0;
      const side = pick.side || pick.recommendedSide;
      const isDnp = !stat || Boolean(stat.didNotPlay) || (stat.minutes === 0 && actualPra === 0);
      const injMatch = (match.injuries || []).find(inj => arePlayerNamesMatching(inj.playerName, pick.playerName));
      const dnpReason = stat?.dnpReason || injMatch?.reason || injMatch?.status || "N'a pas joué (DNP)";

      let status = 'pending';
      if (live.state === 'post') {
        if (isDnp) {
          status = 'void';
          resultsToSettle.push({ playerName: pick.playerName, didNotPlay: true, dnpReason });
        } else {
          const isWon = (side === 'OVER' && actualPra > pick.line) || (side === 'UNDER' && actualPra < pick.line);
          status = actualPra === pick.line ? 'void' : (isWon ? 'won' : 'lost');
          resultsToSettle.push({ playerName: pick.playerName, points: pts, rebounds: reb, assists: ast, actualPra });
        }
      } else if (live.state === 'in') {
        if (side === 'OVER') {
          status = actualPra > pick.line ? 'live_won' : 'live_ongoing';
        } else {
          status = actualPra > pick.line ? 'live_lost' : 'live_ongoing';
        }
      }

      liveItems.push({
        playerName: pick.playerName,
        team: pick.team,
        side,
        line: pick.line,
        odd: pick.odd,
        minutes: stat ? stat.minutes : 0,
        points: pts,
        rebounds: reb,
        assists: ast,
        actualPra: (live.state === 'post' && isDnp) ? null : actualPra,
        didNotPlay: live.state === 'post' ? isDnp : false,
        dnpReason: (live.state === 'post' && isDnp) ? dnpReason : null,
        status
      });
    }

    // Auto-settlement si le match est terminé
    if (live.state === 'post' && resultsToSettle.length > 0) {
      await scoringEngine.settleMatchResults(match._id, resultsToSettle);
    }

    return res.json({
      success: true,
      game: {
        state: live.state,
        detail: live.detail,
        homeTeam: live.homeTeam || match.homeTeam,
        awayTeam: live.awayTeam || match.awayTeam,
        homeScore: live.homeScore,
        awayScore: live.awayScore
      },
      items: liveItems
    });
  } catch (err) {
    console.error('[Controller Error] getLiveResults :', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

/**
 * GET /api/matches/history
 * Renvoie l'historique de tous les anciens matchs validés (avec leurs picks & résultats)
 */
async function getHistory(req, res) {
  try {
    const { normalizePlayerName, arePlayerNamesMatching } = require('../utils/nameNormalizer');
    const matches = await Match.find({
      statusPhase: { $in: ['lines-calibrated', 'settled'] }
    }).sort({ matchDate: -1, updatedAt: -1 });

    const history = [];
    for (const m of matches) {
      let allLines = await PlayerLine.find({ matchId: m._id, line: { $ne: null } })
        .sort({ isTopPick: -1, rank: 1, probability: -1 });
      let picks = allLines.filter(p => p.isTopPick);
      if (picks.length === 0) continue;

      let liveGame = null;
      const matchStartMs = m.matchDate ? new Date(m.matchDate).getTime() : 0;
      const hasStarted = !matchStartMs || Date.now() >= matchStartMs - 5 * 60 * 1000;
      const needsSync =
        hasStarted && (
          m.statusPhase !== 'settled' ||
          allLines.some(p => !p.outcome || p.outcome === 'pending' || (p.actualPra === 0 && !p.didNotPlay && p.outcome !== 'void'))
        );

      if (needsSync) {
        try {
          const live = await sofascoreScraper.fetchLiveGameBoxscore(m.homeTeam, m.awayTeam, m.matchDate);
          if (live && live.found && (live.state === 'post' || live.state === 'in')) {
            const resultsToSettle = [];
            const liveByPickId = new Map();

            for (const pick of allLines) {
              const norm = pick.normalizedName || normalizePlayerName(pick.playerName);
              let stat = live.players?.[norm];
              if (!stat && live.players) {
                const key = Object.keys(live.players).find(k => arePlayerNamesMatching(k, norm));
                if (key) stat = live.players[key];
              }
              const pts = stat ? stat.points : 0;
              const reb = stat ? stat.rebounds : 0;
              const ast = stat ? stat.assists : 0;
              const actualPra = stat ? stat.pra : 0;
              const side = pick.side || pick.recommendedSide;
              const isDnp = !stat || Boolean(stat.didNotPlay) || (stat.minutes === 0 && actualPra === 0);
              const injMatch = (m.injuries || []).find(inj => arePlayerNamesMatching(inj.playerName, pick.playerName));
              const dnpReason = stat?.dnpReason || injMatch?.reason || injMatch?.status || "N'a pas joué (DNP)";

              if (live.state === 'post') {
                if (isDnp) {
                  resultsToSettle.push({ playerName: pick.playerName, didNotPlay: true, dnpReason });
                } else {
                  resultsToSettle.push({ playerName: pick.playerName, points: pts, rebounds: reb, assists: ast, actualPra });
                }
              } else {
                let liveOutcome = 'live_ongoing';
                if (side === 'OVER') liveOutcome = actualPra > pick.line ? 'live_won' : 'live_ongoing';
                else if (side === 'UNDER') liveOutcome = actualPra > pick.line ? 'live_lost' : 'live_ongoing';
                liveByPickId.set(String(pick._id), { actualPra, outcome: liveOutcome });
              }
            }

            if (live.state === 'post' && resultsToSettle.length > 0) {
              await scoringEngine.settleMatchResults(m._id, resultsToSettle);
              m.statusPhase = 'settled';
              allLines = await PlayerLine.find({ matchId: m._id, line: { $ne: null } })
                .sort({ isTopPick: -1, rank: 1, probability: -1 });
              picks = allLines.filter(p => p.isTopPick);
            } else if (live.state === 'in') {
              liveGame = {
                state: 'in',
                detail: live.detail,
                homeScore: live.homeScore,
                awayScore: live.awayScore
              };
              allLines = allLines.map(p => {
                const lv = liveByPickId.get(String(p._id));
                const obj = p.toObject();
                if (lv) {
                  obj.actualPra = lv.actualPra;
                  obj.outcome = lv.outcome;
                }
                return obj;
              });
              picks = allLines.filter(p => p.isTopPick);
            }
          }
        } catch (syncErr) {
          console.warn(`[History Live Sync] ${m.homeTeam} vs ${m.awayTeam}:`, syncErr.message);
        }
      }

      const otherLines = allLines.filter(p => !p.isTopPick);
      const wonCount = picks.filter(p => p.outcome === 'won').length;
      const lostCount = picks.filter(p => p.outcome === 'lost').length;
      const settledCount = wonCount + lostCount;

      const mapLine = p => ({
        rank: p.rank,
        playerName: p.playerName,
        team: p.team,
        side: p.side || p.recommendedSide,
        line: p.line,
        odd: p.odd,
        probability: p.probability,
        actualPra: p.actualPra,
        didNotPlay: Boolean(p.didNotPlay),
        dnpReason: p.dnpReason || null,
        reasons: Array.isArray(p.reasons) ? p.reasons : [],
        flags: Array.isArray(p.flags) ? p.flags : [],
        outcome: p.outcome || 'pending'
      });

      history.push({
        matchId: String(m._id),
        sofascoreEventId: m.sofascoreEventId,
        homeTeam: m.homeTeam,
        awayTeam: m.awayTeam,
        matchDate: m.matchDate,
        statusPhase: m.statusPhase,
        liveGame,
        summary: {
          total: picks.length,
          won: wonCount,
          lost: lostCount,
          winRate: settledCount > 0 ? Math.round((wonCount / settledCount) * 100) : null
        },
        picks: picks.map(mapLine),
        otherLines: otherLines.map(mapLine)
      });
    }

    return res.json({
      success: true,
      count: history.length,
      data: history
    });
  } catch (err) {
    console.error('[Controller Error] getHistory :', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

module.exports = {
  getAllMatches,
  getDailyFixtures,
  getHistory,
  getMatchById,
  syncMatch,
  getPrePicks,
  saveLines,
  resetLines,
  getBetclicLines,
  createBetclicCoupon,
  getTop5,
  settleMatch,
  getLiveResults
};
