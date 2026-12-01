const mongoose = require('mongoose');

const connectDB = async () => {
  const mongoURI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/nba_pra';
  
  try {
    const conn = await mongoose.connect(mongoURI, {
      serverSelectionTimeoutMS: 5000,
    });
    console.log(`[Database] MongoDB connecté avec succès : ${conn.connection.host}/${conn.connection.name}`);
    return conn;
  } catch (error) {
    console.error(`[Database Error] Échec de connexion MongoDB (${mongoURI}) :`, error.message);
    throw error;
  }
};

mongoose.connection.on('disconnected', () => {
  console.warn('[Database] Déconnexion de MongoDB.');
});

mongoose.connection.on('error', (err) => {
  console.error('[Database] Erreur de connexion Mongoose :', err);
});

module.exports = connectDB;
