const mongoose = require('mongoose');

const MatchSchema = new mongoose.Schema(
  {
    sofascoreEventId: {
      type: String,
      required: true,
      unique: true,
      index: true
    },
    // Alias pour compatibilité
    sofascoreId: {
      type: String,
      index: true
    },
    league: {
      type: String,
      default: 'NBA'
    },
    homeTeam: {
      type: String,
      required: true
    },
    awayTeam: {
      type: String,
      required: true
    },
    // Données d'équipe détaillées (logo, code, classement, ppg)
    homeTeamMeta: {
      id: { type: String, default: '' },
      code: { type: String, default: '' },
      rank: { type: Number, default: 0 },
      wins: { type: Number, default: 0 },
      losses: { type: Number, default: 0 },
      ppgScored: { type: Number, default: 0 },
      ppgConceded: { type: Number, default: 0 }
    },
    awayTeamMeta: {
      id: { type: String, default: '' },
      code: { type: String, default: '' },
      rank: { type: Number, default: 0 },
      wins: { type: Number, default: 0 },
      losses: { type: Number, default: 0 },
      ppgScored: { type: Number, default: 0 },
      ppgConceded: { type: Number, default: 0 }
    },
    matchDate: {
      type: Date,
      required: true,
      index: true
    },
    date: {
      type: Date
    },
    status: {
      type: String,
      default: 'scheduled',
      enum: ['scheduled', 'finished', 'postponed', 'inprogress', 'notstarted']
    },
    // Classement et niveau des équipes
    standings: {
      homeRank: { type: Number, default: 0 },
      awayRank: { type: Number, default: 0 },
      rankDiff: { type: Number, default: 0 },
      homeRecord: { type: String, default: '' },
      awayRecord: { type: String, default: '' },
      blowoutRisk: { type: Boolean, default: false },
      blowoutReason: { type: String, default: '' }
    },
    // 5 derniers matchs de l'équipe à domicile
    homeLast5: [
      {
        opponent: String,
        scoreTeam: Number,
        scoreOpponent: Number,
        totalPoints: Number,
        won: Boolean,
        date: Date
      }
    ],
    // 5 derniers matchs de l'équipe à l'extérieur
    awayLast5: [
      {
        opponent: String,
        scoreTeam: Number,
        scoreOpponent: Number,
        totalPoints: Number,
        won: Boolean,
        date: Date
      }
    ],
    // 5 derniers face-à-face (H2H)
    h2hLast5: [
      {
        homeScore: Number,
        awayScore: Number,
        totalPoints: Number,
        winner: String,
        date: Date
      }
    ],
    // Alias H2H
    h2h: [
      {
        homeScore: Number,
        awayScore: Number,
        totalPoints: Number,
        winner: String,
        date: Date
      }
    ],
    // Blessés / absents / incertains dans chaque effectif (Format Array plat conforme au CdC)
    injuries: [
      {
        playerName: String,
        team: String,
        status: { type: String, default: 'Out' },
        reason: { type: String, default: 'Blessure' }
      }
    ],
    statusPhase: {
      type: String,
      enum: ['pre-match', 'lines-calibrated', 'settled'],
      default: 'pre-match'
    },
    prePicksCount: {
      type: Number,
      default: 0
    },
    top5Count: {
      type: Number,
      default: 0
    }
  },
  {
    timestamps: true
  }
);

// Synchronisation des alias automatiques
MatchSchema.pre('validate', function (next) {
  if (this.sofascoreEventId && !this.sofascoreId) {
    this.sofascoreId = this.sofascoreEventId;
  } else if (this.sofascoreId && !this.sofascoreEventId) {
    this.sofascoreEventId = this.sofascoreId;
  }
  if (this.matchDate && !this.date) {
    this.date = this.matchDate;
  } else if (this.date && !this.matchDate) {
    this.matchDate = this.date;
  }
  if (this.h2hLast5 && this.h2hLast5.length > 0 && (!this.h2h || this.h2h.length === 0)) {
    this.h2h = this.h2hLast5;
  } else if (this.h2h && this.h2h.length > 0 && (!this.h2hLast5 || this.h2hLast5.length === 0)) {
    this.h2hLast5 = this.h2h;
  }
  if (typeof next === 'function') next();
});

module.exports = mongoose.model('Match', MatchSchema);
