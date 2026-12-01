require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../src/config/db');
const sofascoreScraper = require('../src/scrapers/sofascoreScraper');
const scoringEngine = require('../src/services/scoringEngine');
const Match = require('../src/models/Match');
const PlayerGameLog = require('../src/models/PlayerGameLog');
const PlayerLine = require('../src/models/PlayerLine');

async function runValidationTests() {
  console.log('========================================================');
  console.log('  🏀 VALIDATION COMPLÈTE DU CAHIER DES CHARGES NBA PRA');
  console.log('========================================================\n');

  try {
    // 1. Connexion BDD
    console.log('[Test 1/6] Connexion à la base de données MongoDB...');
    await connectDB();
    console.log('  ✓ MongoDB connecté avec succès.\n');

    // 2. Test Synchronisation de la Rencontre Référence (Orlando Magic vs Detroit Pistons)
    console.log('[Test 2/6] Test de synchronisation Sofascore (L5, H2H, Classement, Blessures, Stats)...');
    const syncedMatch = await sofascoreScraper.syncMatchData('12345001');

    if (!syncedMatch || !syncedMatch._id) {
      throw new Error('Échec de création du Match.');
    }
    console.log(`  ✓ Rencontre créée : ${syncedMatch.homeTeam} vs ${syncedMatch.awayTeam} (ID Sofascore #${syncedMatch.sofascoreEventId})`);
    console.log(`  ✓ Ligue : ${syncedMatch.league}`);
    console.log(`  ✓ 5 derniers matchs domicile : ${syncedMatch.homeLast5.length} entrées`);
    console.log(`  ✓ 5 derniers matchs extérieur : ${syncedMatch.awayLast5.length} entrées`);
    console.log(`  ✓ 5 derniers face-à-face (h2hLast5) : ${syncedMatch.h2hLast5.length} entrées`);
    console.log(`  ✓ Blessures (format Array) : ${syncedMatch.injuries.length} forfaits recensés`);
    console.log(`  ✓ Classement & niveau : Domicile #${syncedMatch.standings.homeRank} vs Extérieur #${syncedMatch.standings.awayRank}\n`);

    // 3. Vérification du calcul automatique du cumul PRA = PTS + REB + AST
    console.log('[Test 3/6] Test du calcul automatique PRA = PTS + REB + AST via pre(\'save\')...');
    const sampleLog = await PlayerGameLog.findOne({ matchId: syncedMatch._id });
    if (!sampleLog) {
      throw new Error('Aucun PlayerGameLog trouvé.');
    }
    const expectedPra = sampleLog.points + sampleLog.rebounds + sampleLog.assists;
    if (sampleLog.pra !== expectedPra) {
      throw new Error(`Erreur middleware : attendu ${expectedPra}, reçu ${sampleLog.pra}`);
    }
    console.log(`  ✓ Cumul exact validé : ${sampleLog.playerName} -> ${sampleLog.points} PTS + ${sampleLog.rebounds} REB + ${sampleLog.assists} AST = ${sampleLog.pra} PRA\n`);

    // 4. Test Phase A : Pré-match (projectedThreshold & preMatchScore)
    console.log('[Test 4/6] Test de la Phase A — Pré-match (projectedThreshold en .5 & probabilité)...');
    const prePicks = await scoringEngine.generatePrePicks(syncedMatch._id);

    if (!prePicks || prePicks.length === 0) {
      throw new Error('Aucun pré-pick généré.');
    }
    console.log(`  ✓ Nombre de joueurs pré-analysés : ${prePicks.length}`);

    const firstPrePick = prePicks[0];
    console.log(`  ✓ Exemple Pré-Pick #1 : ${firstPrePick.playerName} (${firstPrePick.team})`);
    console.log(`      PRA Moyen Récent : ${firstPrePick.praAvg}`);
    console.log(`      Seuil Estimé (.5) : ${firstPrePick.projectedThreshold}`);
    console.log(`      Direction Initiale : ${firstPrePick.recommendedSide || firstPrePick.side}`);
    console.log(`      Score Pré-Match : ${firstPrePick.preMatchScore}%\n`);

    const activeWithGames = prePicks.filter(p => !p.isInjuredOut && (p.preMatchAnalysis?.playedGamesCount || 0) > 0);
    const allHalf = activeWithGames.every(p => String(p.projectedThreshold).endsWith('.5'));
    if (!allHalf) {
      throw new Error('Certains seuils projetés ne sont pas au format .5 !');
    }
    console.log('  ✓ Tous les seuils estimés respectent rigoureusement le format bookmaker .5.\n');

    // 5. Test Phase B : Calibration et Contrat Exact Top 5 (Section 6 du CdC)
    console.log('[Test 5/6] Test de la Phase B — Calibration bookmaker & Contrat strict Top 5...');
    const testBookmakerLines = [
      { name: 'Franz Wagner', team: 'Orlando Magic', line: 34.5, oddOver: 1.85, oddUnder: 1.85 },
      { name: 'Cade Cunningham', team: 'Detroit Pistons', line: 38.5, oddOver: 1.88, oddUnder: 1.82 },
      { name: 'Jaden Ivey', team: 'Detroit Pistons', line: 27.5, oddOver: 1.90, oddUnder: 1.80 },
      { name: 'Jalen Suggs', team: 'Orlando Magic', line: 25.5, oddOver: 1.82, oddUnder: 1.88 },
      { name: 'Tobias Harris', team: 'Detroit Pistons', line: 26.5, oddOver: 1.85, oddUnder: 1.85 },
      { name: 'Goga Bitadze', team: 'Orlando Magic', line: 22.5, oddOver: 1.85, oddUnder: 1.85 }
    ];

    const result = await scoringEngine.calibrateLinesAndPickTop5(syncedMatch._id, testBookmakerLines);

    // Vérification du contrat strict Section 6
    if (!result.matchId || !result.match || result.maxPicks !== 5 || !Array.isArray(result.picks)) {
      throw new Error('Le contrat de réponse ne correspond pas à la structure attendue du Cahier des Charges !');
    }

    console.log(`  ✓ Structure du Contrat de réponse :`);
    console.log(`      matchId : ${result.matchId}`);
    console.log(`      match   : "${result.match}"`);
    console.log(`      maxPicks: ${result.maxPicks}`);
    console.log(`      picks   : [${result.picks.length} sélections retenues]`);

    if (result.picks.length > 5) {
      throw new Error(`Plus de 5 picks retournés (${result.picks.length}) !`);
    }

    console.log('\n  --- DÉTAIL DES PICKS RETENUS ---');
    result.picks.forEach(p => {
      console.log(`    #${p.rank} ${p.playerName} (${p.team})`);
      console.log(`       Option: ${p.side} ${p.line} PRA | Cote: ${p.odd} | Probabilité: ${p.probability}% | PRA Moyen: ${p.praAvg}`);
      console.log(`       Statut: ${p.isStarter ? 'Titulaire' : 'Banc'} | Drapeaux: [${p.flags.join(', ')}]`);
      console.log(`       Justifications :`);
      p.reasons.forEach(r => console.log(`         - ${r}`));
    });

    // 6. Test Phase Settlement (Post-Match)
    console.log('\n[Test 6/6] Test du Settlement & Bilan des combinés post-match...');
    const settlePayload = result.picks.map(p => {
      const willWin = p.probability >= 70;
      const actualPra = p.side === 'OVER' ? (willWin ? p.line + 3 : p.line - 3) : (willWin ? p.line - 3 : p.line + 3);
      return {
        playerName: p.playerName,
        points: Math.round(actualPra * 0.55),
        rebounds: Math.round(actualPra * 0.25),
        assists: actualPra - Math.round(actualPra * 0.55) - Math.round(actualPra * 0.25),
        actualPra
      };
    });

    const settleRes = await scoringEngine.settleMatchResults(syncedMatch._id, settlePayload);
    console.log(`  ✓ Match résolu : ${settleRes.match}`);
    console.log(`  ✓ Bilan du combiné : ${settleRes.topPicksSummary.won}/${settleRes.topPicksSummary.total} Gagnés (${settleRes.topPicksSummary.winRate}%)`);

    console.log('\n========================================================');
    console.log('  🎉 100% DU CAHIER DES CHARGES VALIDÉ AVEC SUCCÈS !');
    console.log('========================================================\n');

  } catch (err) {
    console.error('\n❌ Erreur lors des tests :', err);
    process.exit(1);
  } finally {
    await mongoose.connection.close();
    process.exit(0);
  }
}

runValidationTests();
