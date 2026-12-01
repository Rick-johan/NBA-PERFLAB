const mongoose = require('mongoose');

async function clean() {
  await mongoose.connect('mongodb://127.0.0.1:27017/nba_pra');
  const Match = require('../src/models/Match');
  const PlayerGameLog = require('../src/models/PlayerGameLog');
  const PlayerLine = require('../src/models/PlayerLine');

  const validIds = ['12345001', '12345002', '12345003'];
  const resM = await Match.deleteMany({ sofascoreEventId: { $nin: validIds } });
  console.log('Suppression des anciens matchs hors programme :', resM.deletedCount);

  const validMatches = await Match.find({ sofascoreEventId: { $in: validIds } });
  const validMIds = validMatches.map(m => m._id);

  const resP = await PlayerGameLog.deleteMany({ matchId: { $nin: validMIds } });
  console.log('Suppression des anciens logs orphelins :', resP.deletedCount);

  const resL = await PlayerLine.deleteMany({ matchId: { $nin: validMIds } });
  console.log('Suppression des anciennes lignes orphelines :', resL.deletedCount);

  const totalMatches = await Match.find({});
  console.log('Matchs restants en base :', totalMatches.map(m => `${m.sofascoreEventId} - ${m.homeTeam} vs ${m.awayTeam}`));

  await mongoose.disconnect();
}

clean().catch(console.error);
