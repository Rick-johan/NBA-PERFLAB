const mongoose = require('mongoose');
const { normalizePlayerName } = require('../utils/nameNormalizer');

const PlayerLineSchema = new mongoose.Schema(
  {
    matchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Match',
      required: true,
      index: true
    },
    sofascoreEventId: {
      type: String,
      index: true
    },
    playerName: {
      type: String,
      required: true,
      index: true
    },
    normalizedName: {
      type: String,
      index: true
    },
    team: {
      type: String,
      required: true
    },
    isStarter: {
      type: Boolean,
      default: false
    },
    minutesAvg: {
      type: Number,
      default: 0
    },
    praAvg: {
      type: Number,
      default: 0
    },
    injuryStatus: {
      type: String,
      default: ''
    },
    injuryReason: {
      type: String,
      default: ''
    },
    isInjuredOut: {
      type: Boolean,
      default: false
    },

    // --- PHASE A : Analyse pré-match & seuil estimé ---
    projectedThreshold: {
      type: Number,
      default: 0 // Seuil estimé en .5 (ex: 23.5)
    },
    preMatchScore: {
      type: Number,
      default: 50.0 // Pourcentage initial en Phase A (0-100%)
    },
    preMatchDirection: {
      type: String,
      enum: ['OVER', 'UNDER'],
      default: 'OVER'
    },
    preMatchAnalysis: {
      recentFormPra: [mongoose.Schema.Types.Mixed], // Nombres PRA ou 'B' (Blessé/Absent)
      hitCountVsProjected: Number,
      totalGames: Number,
      playedGamesCount: Number,
      benchDropDetected: Boolean,
      injuryBoostApplied: Boolean,
      blowoutRiskApplied: Boolean
    },

    // --- PHASE B : Calibration avec seuils & cotes bookmaker ---
    line: {
      type: Number,
      default: null // Seuil réel bookmaker en .5 (ex: 23.5)
    },
    oddOver: {
      type: Number,
      default: null // Cote OVER
    },
    oddUnder: {
      type: Number,
      default: null // Cote UNDER
    },
    recommendedSide: {
      type: String,
      enum: ['OVER', 'UNDER', 'SKIP', null],
      default: null
    },
    // Alias side
    side: {
      type: String,
      enum: ['OVER', 'UNDER', null],
      default: null
    },
    odd: {
      type: Number,
      default: null
    },
    probability: {
      type: Number,
      default: null // Pourcentage final de confiance en Phase B (0-100%)
    },
    flags: [
      {
        type: String // Ex: ["BENCH_DROP", "INJURY_BOOST", "BLOWOUT_RISK", "HOT_FORM", "VALUE_ODD"]
      }
    ],
    reasons: [
      {
        type: String // Explications courtes en français (Array of strings conforme au CdC)
      }
    ],
    isTopPick: {
      type: Boolean,
      default: false,
      index: true
    },
    rank: {
      type: Number,
      default: null // 1 à 5
    },

    // Compatibilité rétroactive
    calibratedPercentage: Number,
    calibratedDirection: String,
    pickRank: Number,
    tags: [String],
    justification: String,
    ruleBreakdown: Object,

    // --- PHASE POST-MATCH & SETTLEMENT ---
    actualPoints: {
      type: Number,
      default: null
    },
    actualRebounds: {
      type: Number,
      default: null
    },
    actualAssists: {
      type: Number,
      default: null
    },
    actualPra: {
      type: Number,
      default: null // Calculé : PTS + REB + AST
    },
    outcome: {
      type: String,
      enum: ['pending', 'won', 'lost', 'void'],
      default: 'pending'
    },
    didNotPlay: {
      type: Boolean,
      default: false
    },
    dnpReason: {
      type: String,
      default: null
    },
    settledAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true
  }
);

// Middleware Mongoose : normalisation, calcul automatique actualPra et résolution de l'outcome
function handlePlayerLinePreSave(next) {
  if (this.playerName) {
    this.normalizedName = normalizePlayerName(this.playerName);
  }

  // Synchronisation des alias
  if (this.recommendedSide && !this.side) {
    this.side = this.recommendedSide;
  } else if (this.side && !this.recommendedSide) {
    this.recommendedSide = this.side;
  }

  if (this.probability != null && this.calibratedPercentage == null) {
    this.calibratedPercentage = this.probability;
  } else if (this.calibratedPercentage != null && this.probability == null) {
    this.probability = this.calibratedPercentage;
  }

  if (this.rank != null && this.pickRank == null) {
    this.pickRank = this.rank;
  } else if (this.pickRank != null && this.rank == null) {
    this.rank = this.pickRank;
  }

  if (this.flags && this.flags.length > 0 && (!this.tags || this.tags.length === 0)) {
    this.tags = this.flags;
  } else if (this.tags && this.tags.length > 0 && (!this.flags || this.flags.length === 0)) {
    this.flags = this.tags;
  }

  if (this.reasons && this.reasons.length > 0 && !this.justification) {
    this.justification = this.reasons.join(' | ');
  }

  if (this.didNotPlay) {
    this.actualPoints = null;
    this.actualRebounds = null;
    this.actualAssists = null;
    this.actualPra = null;
    this.outcome = 'void';
    if (!this.settledAt) {
      this.settledAt = new Date();
    }
    return;
  }

  // Calcul automatique du PRA réel
  if (this.actualPoints !== null || this.actualRebounds !== null || this.actualAssists !== null) {
    const pts = Number(this.actualPoints) || 0;
    const reb = Number(this.actualRebounds) || 0;
    const ast = Number(this.actualAssists) || 0;
    this.actualPra = pts + reb + ast;
  }

  // Résolution automatique du résultat (won / lost / void)
  const targetSide = this.recommendedSide || this.side || this.calibratedDirection;
  if (this.actualPra !== null && this.line !== null && targetSide) {
    if (this.actualPra === this.line) {
      this.outcome = 'void';
    } else if (targetSide === 'OVER') {
      this.outcome = this.actualPra > this.line ? 'won' : 'lost';
    } else if (targetSide === 'UNDER') {
      this.outcome = this.actualPra < this.line ? 'won' : 'lost';
    }
    if (!this.settledAt) {
      this.settledAt = new Date();
    }
  }

  if (typeof next === 'function') next();
}

PlayerLineSchema.pre('validate', handlePlayerLinePreSave);
PlayerLineSchema.pre('save', handlePlayerLinePreSave);

module.exports = mongoose.model('PlayerLine', PlayerLineSchema);
