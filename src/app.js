require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const cron = require('node-cron');
const connectDB = require('./config/db');
const matchRoutes = require('./routes/matchRoutes');
const sofascoreScraper = require('./scrapers/sofascoreScraper');

const app = express();
const PORT = process.env.PORT || 3000;

// Middlewares
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Servir l'interface web statique (Front-end OCR & Dashboard)
app.use(express.static(path.join(__dirname, '../public')));

// Enregistrement des routes API REST
app.use('/api/matches', matchRoutes);

// Route de santé de l'API
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'NBA PRA Analyzer',
    timestamp: new Date().toISOString()
  });
});

// Planification automatique via node-cron (ex: toutes les 2 heures ou selon CRON_SCHEDULE)
// Rafraîchit les données Sofascore des matchs du jour en arrière-plan sans bloquer Express
const cronSchedule = process.env.CRON_SCHEDULE || '0 */2 * * *';
cron.schedule(cronSchedule, async () => {
  console.log(`[node-cron] Exécution du rafraîchissement programmé des matchs NBA Sofascore...`);
  try {
    const dailyMatches = await sofascoreScraper.getTodaysMatches();
    for (const match of dailyMatches) {
      await sofascoreScraper.syncMatchData(match.sofascoreEventId || match.sofascoreId);
    }
    console.log(`[node-cron] Rafraîchissement automatique terminé avec succès.`);
  } catch (err) {
    console.error(`[node-cron Error] Échec du rafraîchissement programmé :`, err.message);
  }
});

// Démarrage du serveur si exécuté directement
if (require.main === module) {
  connectDB()
    .then(async () => {
      // Pré-synchronisation des 3 rencontres NBA de la nuit au démarrage
      try {
        const dailyMatches = await sofascoreScraper.getTodaysMatches();
        for (const m of dailyMatches) {
          await sofascoreScraper.syncMatchData(m.sofascoreEventId || m.sofascoreId);
        }
        console.log('[Initial Sync] Les 3 rencontres NBA de la nuit sont synchronisées.');
      } catch (e) {
        console.warn('[Initial Sync Warning]', e.message);
      }

      app.listen(PORT, () => {
        console.log(`====================================================`);
        console.log(`  🏀 NBA PRA Analyzer Server démarré sur le port ${PORT}`);
        console.log(`  🌐 Interface Web : http://localhost:${PORT}`);
        console.log(`  📡 API REST      : http://localhost:${PORT}/api/matches`);
        console.log(`====================================================`);
      });
    })
    .catch((err) => {
      console.error('Erreur critique au démarrage du serveur :', err);
      process.exit(1);
    });
}

module.exports = app;
