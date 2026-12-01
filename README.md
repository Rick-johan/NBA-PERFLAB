# 🏀 NBA PRA Analyzer (Node.js / Express / MongoDB)

Moteur autonome et 100% gratuit d'analyse et de prédiction pour les paris NBA sur le marché **Performance du joueur : Points + Rebonds + Passes (+/-)**, soit le cumul **PRA = PTS + REB + AST** sur des lignes en `.5`.

Aucune IA payante ni API externe payante : tout est calculé localement via des **règles mathématiques modulaires et évolutives**.

---

## 🚀 Fonctionnalités & Workflow en 2 Étapes

1. **Phase A — Pré-Match (avant capture) :**
   - Synchronisation des données Sofascore (L5 équipes, H2H, classements, blessés, temps de jeu).
   - Calcul automatique du cumul `PRA = PTS + REB + AST`.
   - Calcul du seuil cible estimé (`projectedThreshold` en `.5`, ex: `23.5`) et d'un **pourcentage initial de confiance** pour chaque joueur actif.

2. **Phase B — Calibration avec seuils & cotes bookmaker :**
   - **OCR local gratuit (`tesseract.js`)** directement dans le navigateur ou saisie/édition des lignes (`line`) et cotes (`oddOver`, `oddUnder`).
   - Croisement des données réelles du bookmaker avec l'analyse Sofascore.
   - Sélection et retour **d'au maximum 5 picks** sur la rencontre (toutes équipes confondues, `OVER` ou `UNDER`), **triés par pourcentage décroissant** avec justification en français.

3. **Phase Post-Match & Settlement :**
   - Enregistrement des statistiques réelles (`actualPra`, `outcome`: `won` / `lost` / `push`).
   - Bilan du combiné et analyse des erreurs pour affiner les prédictions futures.

---

## 🏗️ Architecture du Projet

```
NBA Predict/
├── public/                     # Interface Web & OCR dans le navigateur
│   ├── index.html              # Dashboard et workflow en 2 phases
│   ├── app.js                  # Logique client & OCR Tesseract.js
│   └── style.css               # Design sombre moderne NBA
├── src/
│   ├── config/
│   │   ├── db.js               # Connexion MongoDB / Mongoose
│   │   └── weights.js          # Poids et seuils des règles modulaires
│   ├── models/
│   │   ├── Match.js            # Modèle Mongoose Rencontre NBA
│   │   ├── PlayerGameLog.js    # Modèle GameLog (calcul auto du PRA)
│   │   └── PlayerLine.js       # Modèle Ligne / Calibration / Top 5
│   ├── scrapers/
│   │   └── sofascoreScraper.js # Scraper Sofascore & résilience hors-ligne
│   ├── services/
│   │   ├── praCalculator.js    # Calculs statistiques (moyenne, médiane, hit rate)
│   │   ├── scoringEngine.js    # Orchestrateur Phase A, Phase B (Top 5), Settlement
│   │   └── rules/              # 5 Règles modulaires sans IA
│   │       ├── l5FormRule.js         # Forme récente sur 5 matchs
│   │       ├── h2hRule.js            # Confrontations directes
│   │       ├── lineupMinutesRule.js  # Statut titulaire/banc & alerte benchDropAlert
│   │       ├── teamContextRule.js    # Rythme & déclencheurs injuryBoost / blowoutRisk
│   │       └── oddsValueRule.js      # Analyse de la cote et value edge
│   ├── controllers/
│   │   └── matchController.js  # Contrôleur REST Express
│   ├── routes/
│   │   └── matchRoutes.js      # Routes de l'API REST
│   └── utils/
│       └── nameNormalizer.js   # Normalisation des noms de joueurs (accents, jr/iii)
│   └── app.js                  # Application Express & node-cron
├── tests/
│   ├── testWorkflow.js         # Suite de validation complète
│   └── testEndpoints.js        # Tests HTTP des endpoints REST
├── package.json
└── .env
```

---

## ⚡ Démarrage Rapide

### Prérequis
- **Node.js** (v18+)
- **MongoDB** (Service local ou MongoDB Atlas)

### Lancement
```bash
# 1. Lancer l'application Express
npm start

# 2. Accéder à l'interface Web dans votre navigateur
# Rendez-vous sur : http://localhost:3000
```

---

## 📡 Endpoints de l'API REST

| Méthode | Route | Description |
| :--- | :--- | :--- |
| `POST` | `/api/matches/sync` | Synchronise un match depuis Sofascore et génère la Phase A |
| `GET` | `/api/matches/:id/pre-picks` | Liste pré-match triée par % avec `projectedThreshold` |
| `POST` | `/api/matches/:id/lines` | Enregistre les lignes/cotes saisies ou lues par OCR |
| `POST` | `/api/matches/:id/top5` | Calcule et retourne **au max 5 picks** triés par % décroissant |
| `POST` | `/api/matches/:id/settle` | Enregistre `actualPra` et évalue le résultat (`won` / `lost`) |
| `GET` | `/api/matches` | Liste des matchs enregistrés en base |
| `GET` | `/api/matches/:id` | Détails complets du match et historique |

---

## 🧪 Lancement des Tests de Validation

Pour exécuter la suite de tests automatisée validant l'ensemble du cahier des charges :
```bash
npm test
```
