const mongoose = require('mongoose');
const { normalizePlayerName } = require('../utils/nameNormalizer');

const PlayerGameLogSchema = new mongoose.Schema(
  {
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
    opponent: {
      type: String,
      default: ''
    },
    sofascoreEventId: {
      type: String,
      index: true
    },
    matchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Match'
    },
    matchDate: {
      type: Date,
      required: true,
      index: true
    },
    isStarter: {
      type: Boolean,
      default: false
    },
    didNotPlay: {
      type: Boolean,
      default: false
    },
    dnpReason: {
      type: String,
      default: ''
    },
    minutes: {
      type: Number,
      default: 0
    },
    points: {
      type: Number,
      default: 0
    },
    rebounds: {
      type: Number,
      default: 0
    },
    assists: {
      type: Number,
      default: 0
    },
    // Calcul automatique PRA = PTS + REB + AST
    pra: {
      type: Number,
      default: 0
    }
  },
  {
    timestamps: true
  }
);

// Middleware Mongoose pour le calcul automatique du PRA et la normalisation du nom
function computePraAndNormalize(next) {
  if (this.playerName) {
    this.normalizedName = normalizePlayerName(this.playerName);
  }
  const pts = Number(this.points) || 0;
  const reb = Number(this.rebounds) || 0;
  const ast = Number(this.assists) || 0;
  this.pra = pts + reb + ast;
  if (typeof next === 'function') next();
}

PlayerGameLogSchema.pre('validate', computePraAndNormalize);
PlayerGameLogSchema.pre('save', computePraAndNormalize);

module.exports = mongoose.model('PlayerGameLog', PlayerGameLogSchema);
