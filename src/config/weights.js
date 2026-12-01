/**
 * Configuration modulaire des poids et paramètres du moteur de scoring PRA.
 * Permet d'ajuster l'influence de chaque règle sans toucher à la logique métier.
 */
module.exports = {
  // Paramètres globaux de calibration
  global: {
    baseConfidence: 50.0, // Pourcentage de base neutre
    minConfidence: 15.0,  // Plafond minimum de confiance (%)
    maxConfidence: 94.0,  // Plafond maximum de confiance (%)
    maxPicksPerMatch: 5,  // Nombre maximum de picks retenus par match (1 à 5 selon logique)
    minConfidenceToPick: 68.0, // Seuil logique strict : ne retenir que les vrais écarts (souvent 1 à 3 picks)
    minPraEdge: 2.0,      // Écart minimum de 2.0 PRA (prédiction Phase 1 vs ligne bookmaker)
    maxLineForTopPick: 30.0, // Exclure du Top les lignes/pronostics supérieurs à 30 (ex: 30.5+)
    defaultLineMargin: 0.5 // Marge de sécurité autour des lignes .5
  },

  // Poids et multiplicateurs des règles principales
  rules: {
    // Règle 1 : Forme récente sur les 5 derniers matchs (L5)
    l5Form: {
      weight: 25.0,            // Poids maximal relatif
      hitRateThresholdHigh: 0.8, // 4/5 ou 5/5 au-dessus du seuil -> fort boost
      hitRateThresholdLow: 0.2,  // 0/5 ou 1/5 -> fort signal UNDER
      praDeltaFactor: 1.8,     // Multiplicateur pour l'écart (Moyenne L5 - Seuil)
      maxImpact: 22.0          // Impact maximum en points de pourcentage
    },

    // Règle 2 : Historique des confrontations directes (H2H)
    h2h: {
      weight: 15.0,            // Poids maximal relatif
      minGamesRequired: 1,     // Minimum de confrontations requises pour s'appliquer
      h2hDeltaFactor: 1.2,     // Multiplicateur pour l'écart (Moyenne H2H - Seuil)
      maxImpact: 14.0          // Impact maximum en points de pourcentage
    },

    // Règle 3 : Statut du joueur et tendance de temps de jeu (Lineup & Minutes)
    lineupMinutes: {
      weight: 20.0,            // Poids maximal relatif
      starterBonus: 5.0,       // Bonus si confirmé titulaire
      benchPenalty: -4.0,      // Pénalité de base pour joueur du banc
      minuteTrendThreshold: 3.0, // Écart significatif de minutes récentes
      minuteMultiplier: 0.8,   // Impact par tranche de minute gagnée/perdue
      maxImpact: 18.0          // Impact maximum en points de pourcentage
    },

    // Règle 4 : Contexte collectif de match (Rythme, Classement, Défense adverse)
    teamContext: {
      weight: 15.0,            // Poids maximal relatif
      paceMultiplier: 0.5,     // Ajustement selon le total de points moyen du match
      defenseRankFactor: 0.4,  // Ajustement si l'adversaire est une passoire ou un verrou
      maxImpact: 14.0          // Impact maximum en points de pourcentage
    },

    // Règle 5 : Valeur et analyse des cotes bookmaker (Odds Value)
    oddsValue: {
      weight: 15.0,            // Poids maximal relatif
      balancedOdd: 1.85,       // Cote médiane de référence
      valueEdgeMultiplier: 8.0,// Sensibilité sur l'espérance de valeur mathématique
      maxImpact: 15.0          // Impact maximum en points de pourcentage
    }
  },

  // Déclencheurs spécifiques (Alertes et Boosts contextuels)
  triggers: {
    // Alerte perte de rôle / passage sur le banc
    benchDropAlert: {
      enabled: true,
      minutesDropThreshold: 5.0, // Chute de plus de 5 minutes par rapport à la moyenne
      overPenalty: -12.0,        // Forte pénalité sur le OVER
      underBoost: +10.0,         // Signal favorable pour le UNDER
      alertTag: 'BENCH_DROP_ALERT'
    },

    // Boost d'usage suite à l'absence/blessure d'un coéquipier clé
    injuryBoost: {
      enabled: true,
      starterOutPraBoost: 3.5,   // Estimation d'augmentation de PRA pour les lieutenants
      starOutPraBoost: 6.0,      // Si joueur franchise absent (>25 PRA moyen)
      confidenceBoost: 7.5,      // Bonus de confiance sur le OVER des survivants
      maxTeamInjuryBoost: 12.0,  // Plafond de boost cumulé
      alertTag: 'INJURY_BOOST'
    },

    // Risque de blowout (match plié d'avance / banc vidé dans le Q4)
    blowoutRisk: {
      enabled: true,
      rankDiffThreshold: 10,     // Écart de plus de 10 places au classement NBA
      winRateDiffThreshold: 0.30,// Écart de victoires > 30%
      starterMinutesReduction: 4.0, // Moins de minutes prévues pour les stars
      overPenalty: -8.0,         // Décote de confiance sur les OVERs élevés des stars
      underBoost: +6.0,          // Opportunité sur UNDER des titulaires surcotés
      alertTag: 'BLOWOUT_RISK'
    }
  }
};
