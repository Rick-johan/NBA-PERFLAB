const Match = require('../models/Match');
const PlayerGameLog = require('../models/PlayerGameLog');
const { normalizePlayerName } = require('../utils/nameNormalizer');

/**
 * Catalogue strict des 3 rencontres NBA non jouées de la nuit (fenêtre 04h00 - 04h00)
 * Correspondance exacte avec la capture d'écran de l'utilisateur :
 * 1. Orlando Magic vs Detroit Pistons (00:00)
 * 2. Washington Wizards vs Boston Celtics (01:00)
 * 3. Denver Nuggets vs Dallas Mavericks (03:00)
 */
const TONIGHT_NBA_MATCHES = {
  // 1. Orlando Magic vs Detroit Pistons
  '12345001': {
    sofascoreEventId: '12345001',
    league: 'NBA',
    homeTeam: 'Orlando Magic',
    awayTeam: 'Detroit Pistons',
    matchTimeStr: '00:00',
    matchDate: new Date('2026-11-25T00:00:00Z'),
    bookmakerOdds: { homeWin: 2.15, awayWin: 1.71 },
    competition: 'NBA • Saison Régulière',
    standings: {
      homeRank: 3,
      awayRank: 11,
      rankDiff: 8,
      homeRecord: '12-7',
      awayRecord: '7-11',
      blowoutRisk: false,
      blowoutReason: 'Écart de 8 places au classement de la conférence Est.'
    },
    homeTeamMeta: {
      code: 'ORL',
      rank: 3,
      wins: 12,
      losses: 7,
      ppgScored: 106.8,
      ppgConceded: 102.4
    },
    awayTeamMeta: {
      code: 'DET',
      rank: 11,
      wins: 7,
      losses: 11,
      ppgScored: 110.2,
      ppgConceded: 111.8
    },
    injuries: [
      { playerName: 'Paolo Banchero', team: 'Orlando Magic', status: 'Out', reason: 'Déchirure oblique' },
      { playerName: 'Wendell Carter Jr.', team: 'Orlando Magic', status: 'Out', reason: 'Pied' },
      { playerName: 'Ausar Thompson', team: 'Detroit Pistons', status: 'Questionable', reason: 'Condition physique' },
      { playerName: 'Bobi Klintman', team: 'Detroit Pistons', status: 'Out', reason: 'Mollet' }
    ],
    homeLast5: [
      { opponent: 'CHA', scoreTeam: 95, scoreOpponent: 84, totalPoints: 179, won: true, date: new Date() },
      { opponent: 'LAC', scoreTeam: 93, scoreOpponent: 104, totalPoints: 197, won: false, date: new Date() },
      { opponent: 'PHX', scoreTeam: 109, scoreOpponent: 99, totalPoints: 208, won: true, date: new Date() },
      { opponent: 'PHI', scoreTeam: 98, scoreOpponent: 86, totalPoints: 184, won: true, date: new Date() },
      { opponent: 'IND', scoreTeam: 94, scoreOpponent: 90, totalPoints: 184, won: true, date: new Date() }
    ],
    awayLast5: [
      { opponent: 'TOR', scoreTeam: 102, scoreOpponent: 100, totalPoints: 202, won: true, date: new Date() },
      { opponent: 'MIL', scoreTeam: 120, scoreOpponent: 127, totalPoints: 247, won: false, date: new Date() },
      { opponent: 'MIA', scoreTeam: 123, scoreOpponent: 121, totalPoints: 244, won: true, date: new Date() },
      { opponent: 'HOU', scoreTeam: 99, scoreOpponent: 101, totalPoints: 200, won: false, date: new Date() },
      { opponent: 'ATL', scoreTeam: 122, scoreOpponent: 121, totalPoints: 243, won: true, date: new Date() }
    ],
    h2hLast5: [
      { homeScore: 111, awayScore: 99, totalPoints: 210, winner: 'home', date: new Date() },
      { homeScore: 113, awayScore: 91, totalPoints: 204, winner: 'home', date: new Date() },
      { homeScore: 112, awayScore: 109, totalPoints: 221, winner: 'home', date: new Date() },
      { homeScore: 123, awayScore: 91, totalPoints: 214, winner: 'home', date: new Date() },
      { homeScore: 128, awayScore: 118, totalPoints: 246, winner: 'home', date: new Date() }
    ],
    players: [
      {
        name: 'Franz Wagner',
        team: 'Orlando Magic',
        isStarter: true,
        minutesAvg: 36.5,
        logs: [
          { points: 30, rebounds: 9, assists: 8, minutes: 38 },
          { points: 28, rebounds: 8, assists: 6, minutes: 37 },
          { points: 32, rebounds: 5, assists: 8, minutes: 39 },
          { points: 24, rebounds: 6, assists: 5, minutes: 35 },
          { points: 29, rebounds: 3, assists: 6, minutes: 36 }
        ]
      },
      {
        name: 'Cade Cunningham',
        team: 'Detroit Pistons',
        isStarter: true,
        minutesAvg: 36.8,
        logs: [
          { points: 26, rebounds: 6, assists: 10, minutes: 37 },
          { points: 35, rebounds: 7, assists: 11, minutes: 39 },
          { points: 21, rebounds: 10, assists: 10, minutes: 36 },
          { points: 22, rebounds: 5, assists: 8, minutes: 35 },
          { points: 33, rebounds: 8, assists: 8, minutes: 38 }
        ]
      },
      {
        name: 'Jaden Ivey',
        team: 'Detroit Pistons',
        isStarter: true,
        minutesAvg: 33.0,
        logs: [
          { points: 25, rebounds: 5, assists: 4, minutes: 34 },
          { points: 21, rebounds: 3, assists: 4, minutes: 32 },
          { points: 19, rebounds: 4, assists: 5, minutes: 33 },
          { points: 16, rebounds: 4, assists: 3, minutes: 31 },
          { points: 23, rebounds: 6, assists: 4, minutes: 35 }
        ]
      },
      {
        name: 'Jalen Suggs',
        team: 'Orlando Magic',
        isStarter: true,
        minutesAvg: 32.5,
        logs: [
          { points: 19, rebounds: 4, assists: 5, minutes: 33 },
          { points: 16, rebounds: 5, assists: 4, minutes: 31 },
          { points: 21, rebounds: 6, assists: 4, minutes: 34 },
          { points: 15, rebounds: 3, assists: 3, minutes: 30 },
          { points: 18, rebounds: 4, assists: 6, minutes: 33 }
        ]
      },
      {
        name: 'Tobias Harris',
        team: 'Detroit Pistons',
        isStarter: true,
        minutesAvg: 34.0,
        logs: [
          { points: 18, rebounds: 9, assists: 3, minutes: 35 },
          { points: 16, rebounds: 8, assists: 2, minutes: 34 },
          { points: 14, rebounds: 7, assists: 2, minutes: 32 },
          { points: 19, rebounds: 10, assists: 4, minutes: 36 },
          { points: 15, rebounds: 6, assists: 3, minutes: 33 }
        ]
      },
      {
        name: 'Moritz Wagner',
        team: 'Orlando Magic',
        isStarter: false,
        minutesAvg: 25.0,
        logs: [
          { points: 18, rebounds: 6, assists: 2, minutes: 26 },
          { points: 14, rebounds: 7, assists: 3, minutes: 24 },
          { points: 16, rebounds: 5, assists: 2, minutes: 25 },
          { points: 19, rebounds: 6, assists: 1, minutes: 27 },
          { points: 12, rebounds: 4, assists: 2, minutes: 22 }
        ]
      },
      {
        name: 'Goga Bitadze',
        team: 'Orlando Magic',
        isStarter: true,
        minutesAvg: 28.0,
        logs: [
          { points: 12, rebounds: 12, assists: 3, minutes: 29 },
          { points: 10, rebounds: 11, assists: 2, minutes: 28 },
          { points: 11, rebounds: 9, assists: 4, minutes: 30 },
          { points: 8, rebounds: 8, assists: 1, minutes: 25 },
          { points: 9, rebounds: 10, assists: 2, minutes: 27 }
        ]
      },
      {
        name: 'Jalen Duren',
        team: 'Detroit Pistons',
        isStarter: true,
        minutesAvg: 28.5,
        logs: [
          { points: 14, rebounds: 13, assists: 2, minutes: 30 },
          { points: 11, rebounds: 10, assists: 1, minutes: 27 },
          { points: 15, rebounds: 12, assists: 3, minutes: 31 },
          { points: 9, rebounds: 8, assists: 1, minutes: 25 },
          { points: 13, rebounds: 11, assists: 2, minutes: 29 }
        ]
      },
      {
        name: 'Kentavious Caldwell-Pope',
        team: 'Orlando Magic',
        isStarter: true,
        minutesAvg: 30.0,
        logs: [
          { points: 11, rebounds: 3, assists: 2, minutes: 30 },
          { points: 13, rebounds: 2, assists: 3, minutes: 31 },
          { points: 8, rebounds: 2, assists: 1, minutes: 28 },
          { points: 10, rebounds: 3, assists: 4, minutes: 32 },
          { points: 12, rebounds: 1, assists: 2, minutes: 29 }
        ]
      },
      {
        name: 'Malik Beasley',
        team: 'Detroit Pistons',
        isStarter: false,
        minutesAvg: 26.0,
        logs: [
          { points: 20, rebounds: 3, assists: 2, minutes: 28 },
          { points: 16, rebounds: 2, assists: 1, minutes: 25 },
          { points: 23, rebounds: 4, assists: 2, minutes: 29 },
          { points: 11, rebounds: 2, assists: 1, minutes: 23 },
          { points: 15, rebounds: 3, assists: 2, minutes: 26 }
        ]
      }
    ]
  },

  // 2. Washington Wizards vs Boston Celtics
  '12345002': {
    sofascoreEventId: '12345002',
    league: 'NBA',
    homeTeam: 'Washington Wizards',
    awayTeam: 'Boston Celtics',
    matchTimeStr: '01:00',
    matchDate: new Date('2026-11-25T01:00:00Z'),
    bookmakerOdds: { homeWin: 4.35, awayWin: 1.22 },
    competition: 'NBA • Groupe East Group C',
    standings: {
      homeRank: 15,
      awayRank: 2,
      rankDiff: 13,
      homeRecord: '2-14',
      awayRecord: '16-3',
      blowoutRisk: true,
      blowoutReason: 'Écart massif de 13 places (84.2% vs 12.5% de victoires). Risque élevé de repos des stars Celtics au Q4.'
    },
    homeTeamMeta: {
      code: 'WAS',
      rank: 15,
      wins: 2,
      losses: 14,
      ppgScored: 108.5,
      ppgConceded: 123.6
    },
    awayTeamMeta: {
      code: 'BOS',
      rank: 2,
      wins: 16,
      losses: 3,
      ppgScored: 120.5,
      ppgConceded: 108.2
    },
    injuries: [
      { playerName: 'Kristaps Porzingis', team: 'Boston Celtics', status: 'Out', reason: 'Jambe / Cheville' },
      { playerName: 'Saddiq Bey', team: 'Washington Wizards', status: 'Out', reason: 'Genou' },
      { playerName: 'Malcolm Brogdon', team: 'Washington Wizards', status: 'Questionable', reason: 'Pouce' }
    ],
    homeLast5: [
      { opponent: 'IND', scoreTeam: 103, scoreOpponent: 115, totalPoints: 218, won: false, date: new Date() },
      { opponent: 'BOS', scoreTeam: 96, scoreOpponent: 108, totalPoints: 204, won: false, date: new Date() },
      { opponent: 'NYK', scoreTeam: 106, scoreOpponent: 134, totalPoints: 240, won: false, date: new Date() },
      { opponent: 'DET', scoreTeam: 104, scoreOpponent: 124, totalPoints: 228, won: false, date: new Date() },
      { opponent: 'ATL', scoreTeam: 117, scoreOpponent: 129, totalPoints: 246, won: false, date: new Date() }
    ],
    awayLast5: [
      { opponent: 'MIN', scoreTeam: 107, scoreOpponent: 105, totalPoints: 212, won: true, date: new Date() },
      { opponent: 'WAS', scoreTeam: 108, scoreOpponent: 96, totalPoints: 204, won: true, date: new Date() },
      { opponent: 'CLE', scoreTeam: 120, scoreOpponent: 117, totalPoints: 237, won: true, date: new Date() },
      { opponent: 'TOR', scoreTeam: 126, scoreOpponent: 123, totalPoints: 249, won: true, date: new Date() },
      { opponent: 'BKN', scoreTeam: 139, scoreOpponent: 114, totalPoints: 253, won: true, date: new Date() }
    ],
    h2hLast5: [
      { homeScore: 96, awayScore: 108, totalPoints: 204, winner: 'away', date: new Date() },
      { homeScore: 102, awayScore: 122, totalPoints: 224, winner: 'away', date: new Date() },
      { homeScore: 104, awayScore: 130, totalPoints: 234, winner: 'away', date: new Date() },
      { homeScore: 129, awayScore: 133, totalPoints: 262, winner: 'away', date: new Date() },
      { homeScore: 107, awayScore: 126, totalPoints: 233, winner: 'away', date: new Date() }
    ],
    players: [
      {
        name: 'Jayson Tatum',
        team: 'Boston Celtics',
        isStarter: true,
        minutesAvg: 35.0,
        logs: [
          { points: 33, rebounds: 12, assists: 7, minutes: 38 },
          { points: 24, rebounds: 11, assists: 9, minutes: 37 },
          { points: 36, rebounds: 9, assists: 10, minutes: 35 },
          { points: 20, rebounds: 6, assists: 8, minutes: 34 },
          { points: 31, rebounds: 12, assists: 6, minutes: 37 }
        ]
      },
      {
        name: 'Jaylen Brown',
        team: 'Boston Celtics',
        isStarter: true,
        minutesAvg: 34.5,
        logs: [
          { points: 28, rebounds: 7, assists: 5, minutes: 36 },
          { points: 27, rebounds: 6, assists: 4, minutes: 35 },
          { points: 24, rebounds: 8, assists: 3, minutes: 34 },
          { points: 22, rebounds: 5, assists: 4, minutes: 33 },
          { points: 25, rebounds: 7, assists: 5, minutes: 36 }
        ]
      },
      {
        name: 'Derrick White',
        team: 'Boston Celtics',
        isStarter: true,
        minutesAvg: 33.0,
        logs: [
          { points: 19, rebounds: 6, assists: 5, minutes: 35 },
          { points: 18, rebounds: 5, assists: 4, minutes: 34 },
          { points: 16, rebounds: 4, assists: 6, minutes: 33 },
          { points: 14, rebounds: 3, assists: 5, minutes: 32 },
          { points: 17, rebounds: 5, assists: 7, minutes: 34 }
        ]
      },
      {
        name: 'Jordan Poole',
        team: 'Washington Wizards',
        isStarter: true,
        minutesAvg: 30.5,
        logs: [
          { points: 22, rebounds: 3, assists: 6, minutes: 32 },
          { points: 21, rebounds: 2, assists: 5, minutes: 31 },
          { points: 13, rebounds: 2, assists: 4, minutes: 28 },
          { points: 24, rebounds: 4, assists: 6, minutes: 33 },
          { points: 18, rebounds: 3, assists: 4, minutes: 29 }
        ]
      },
      {
        name: 'Kyle Kuzma',
        team: 'Washington Wizards',
        isStarter: true,
        minutesAvg: 31.0,
        logs: [
          { points: 18, rebounds: 8, assists: 3, minutes: 32 },
          { points: 21, rebounds: 6, assists: 3, minutes: 33 },
          { points: 22, rebounds: 7, assists: 3, minutes: 34 },
          { points: 14, rebounds: 4, assists: 2, minutes: 28 },
          { points: 17, rebounds: 5, assists: 2, minutes: 30 }
        ]
      },
      {
        name: 'Al Horford',
        team: 'Boston Celtics',
        isStarter: true,
        minutesAvg: 28.5,
        logs: [
          { points: 20, rebounds: 7, assists: 3, minutes: 32 },
          { points: 13, rebounds: 8, assists: 4, minutes: 29 },
          { points: 16, rebounds: 9, assists: 2, minutes: 31 },
          { points: 8, rebounds: 4, assists: 2, minutes: 24 },
          { points: 15, rebounds: 8, assists: 3, minutes: 30 }
        ]
      },
      {
        name: 'Payton Pritchard',
        team: 'Boston Celtics',
        isStarter: false,
        minutesAvg: 26.0,
        logs: [
          { points: 13, rebounds: 3, assists: 4, minutes: 25 },
          { points: 22, rebounds: 2, assists: 3, minutes: 28 },
          { points: 15, rebounds: 4, assists: 5, minutes: 27 },
          { points: 18, rebounds: 3, assists: 4, minutes: 26 },
          { points: 12, rebounds: 2, assists: 3, minutes: 24 }
        ]
      },
      {
        name: 'Alexandre Sarr',
        team: 'Washington Wizards',
        isStarter: true,
        minutesAvg: 26.0,
        logs: [
          { points: 11, rebounds: 5, assists: 2, minutes: 27 },
          { points: 8, rebounds: 4, assists: 3, minutes: 25 },
          { points: 15, rebounds: 6, assists: 2, minutes: 29 },
          { points: 9, rebounds: 4, assists: 1, minutes: 24 },
          { points: 12, rebounds: 5, assists: 2, minutes: 27 }
        ]
      }
    ]
  },

  // 3. Denver Nuggets vs Dallas Mavericks
  '12345003': {
    sofascoreEventId: '12345003',
    league: 'NBA',
    homeTeam: 'Denver Nuggets',
    awayTeam: 'Dallas Mavericks',
    matchTimeStr: '03:00',
    matchDate: new Date('2026-11-25T03:00:00Z'),
    bookmakerOdds: { homeWin: 1.30, awayWin: 3.53 },
    competition: 'NBA • Groupe West Group A',
    standings: {
      homeRank: 4,
      awayRank: 9,
      rankDiff: 5,
      homeRecord: '10-6',
      awayRecord: '9-8',
      blowoutRisk: false,
      blowoutReason: 'Choc du haut de tableau de l\'Ouest (Nuggets #4 vs Mavericks #9).'
    },
    homeTeamMeta: {
      code: 'DEN',
      rank: 4,
      wins: 10,
      losses: 6,
      ppgScored: 118.2,
      ppgConceded: 114.5
    },
    awayTeamMeta: {
      code: 'DAL',
      rank: 9,
      wins: 9,
      losses: 8,
      ppgScored: 116.0,
      ppgConceded: 110.2
    },
    injuries: [
      { playerName: 'Aaron Gordon', team: 'Denver Nuggets', status: 'Out', reason: 'Mollet' },
      { playerName: 'Luka Doncic', team: 'Dallas Mavericks', status: 'Questionable', reason: 'Poignet' },
      { playerName: 'Dante Exum', team: 'Dallas Mavericks', status: 'Out', reason: 'Poignet' }
    ],
    homeLast5: [
      { opponent: 'LAL', scoreTeam: 127, scoreOpponent: 102, totalPoints: 229, won: true, date: new Date() },
      { opponent: 'DAL', scoreTeam: 122, scoreOpponent: 120, totalPoints: 242, won: true, date: new Date() },
      { opponent: 'MEM', scoreTeam: 90, scoreOpponent: 105, totalPoints: 195, won: false, date: new Date() },
      { opponent: 'MEM', scoreTeam: 122, scoreOpponent: 110, totalPoints: 232, won: true, date: new Date() },
      { opponent: 'NOP', scoreTeam: 94, scoreOpponent: 101, totalPoints: 195, won: false, date: new Date() }
    ],
    awayLast5: [
      { opponent: 'ATL', scoreTeam: 129, scoreOpponent: 119, totalPoints: 248, won: true, date: new Date() },
      { opponent: 'NOP', scoreTeam: 132, scoreOpponent: 91, totalPoints: 223, won: true, date: new Date() },
      { opponent: 'OKC', scoreTeam: 121, scoreOpponent: 119, totalPoints: 240, won: true, date: new Date() },
      { opponent: 'SAS', scoreTeam: 110, scoreOpponent: 93, totalPoints: 203, won: true, date: new Date() },
      { opponent: 'UTA', scoreTeam: 113, scoreOpponent: 115, totalPoints: 228, won: false, date: new Date() }
    ],
    h2hLast5: [
      { homeScore: 122, awayScore: 120, totalPoints: 242, winner: 'home', date: new Date() },
      { homeScore: 105, awayScore: 107, totalPoints: 212, winner: 'away', date: new Date() },
      { homeScore: 130, awayScore: 104, totalPoints: 234, winner: 'home', date: new Date() },
      { homeScore: 125, awayScore: 114, totalPoints: 239, winner: 'home', date: new Date() },
      { homeScore: 118, awayScore: 109, totalPoints: 227, winner: 'home', date: new Date() }
    ],
    players: [
      {
        name: 'Nikola Jokić',
        team: 'Denver Nuggets',
        isStarter: true,
        minutesAvg: 38.0,
        logs: [
          { points: 37, rebounds: 18, assists: 15, minutes: 38 },
          { points: 30, rebounds: 11, assists: 14, minutes: 37 },
          { points: 23, rebounds: 20, assists: 16, minutes: 39 },
          { points: 28, rebounds: 14, assists: 13, minutes: 38 },
          { points: 29, rebounds: 18, assists: 16, minutes: 40 }
        ]
      },
      {
        name: 'Kyrie Irving',
        team: 'Dallas Mavericks',
        isStarter: true,
        minutesAvg: 37.0,
        logs: [
          { points: 32, rebounds: 7, assists: 6, minutes: 38 },
          { points: 23, rebounds: 1, assists: 6, minutes: 36 },
          { points: 22, rebounds: 8, assists: 6, minutes: 32 },
          { points: 21, rebounds: 3, assists: 6, minutes: 37 },
          { points: 28, rebounds: 3, assists: 7, minutes: 36 }
        ]
      },
      {
        name: 'Jamal Murray',
        team: 'Denver Nuggets',
        isStarter: true,
        minutesAvg: 35.0,
        logs: [
          { points: 18, rebounds: 4, assists: 6, minutes: 36 },
          { points: 27, rebounds: 4, assists: 6, minutes: 37 },
          { points: 22, rebounds: 5, assists: 7, minutes: 35 },
          { points: 13, rebounds: 2, assists: 3, minutes: 31 },
          { points: 24, rebounds: 3, assists: 8, minutes: 36 }
        ]
      },
      {
        name: 'Michael Porter Jr.',
        team: 'Denver Nuggets',
        isStarter: true,
        minutesAvg: 36.5,
        logs: [
          { points: 24, rebounds: 10, assists: 3, minutes: 37 },
          { points: 20, rebounds: 9, assists: 2, minutes: 36 },
          { points: 21, rebounds: 8, assists: 1, minutes: 35 },
          { points: 24, rebounds: 11, assists: 3, minutes: 38 },
          { points: 19, rebounds: 7, assists: 2, minutes: 34 }
        ]
      },
      {
        name: 'Christian Braun',
        team: 'Denver Nuggets',
        isStarter: true,
        minutesAvg: 34.0,
        logs: [
          { points: 15, rebounds: 5, assists: 3, minutes: 35 },
          { points: 19, rebounds: 7, assists: 2, minutes: 36 },
          { points: 14, rebounds: 4, assists: 1, minutes: 32 },
          { points: 18, rebounds: 5, assists: 2, minutes: 34 },
          { points: 16, rebounds: 6, assists: 3, minutes: 33 }
        ]
      },
      {
        name: 'Klay Thompson',
        team: 'Dallas Mavericks',
        isStarter: true,
        minutesAvg: 30.0,
        logs: [
          { points: 19, rebounds: 4, assists: 1, minutes: 24 },
          { points: 5, rebounds: 3, assists: 0, minutes: 25 },
          { points: 9, rebounds: 1, assists: 2, minutes: 22 },
          { points: 17, rebounds: 3, assists: 2, minutes: 28 },
          { points: 22, rebounds: 4, assists: 3, minutes: 33 }
        ]
      },
      {
        name: 'PJ Washington',
        team: 'Dallas Mavericks',
        isStarter: true,
        minutesAvg: 33.0,
        logs: [
          { points: 19, rebounds: 10, assists: 4, minutes: 35 },
          { points: 17, rebounds: 7, assists: 2, minutes: 34 },
          { points: 15, rebounds: 8, assists: 3, minutes: 33 },
          { points: 11, rebounds: 6, assists: 1, minutes: 31 },
          { points: 18, rebounds: 9, assists: 2, minutes: 36 }
        ]
      },
      {
        name: 'Russell Westbrook',
        team: 'Denver Nuggets',
        isStarter: false,
        minutesAvg: 24.5,
        logs: [
          { points: 12, rebounds: 4, assists: 5, minutes: 25 },
          { points: 29, rebounds: 6, assists: 6, minutes: 32 },
          { points: 5, rebounds: 2, assists: 5, minutes: 20 },
          { points: 12, rebounds: 3, assists: 5, minutes: 24 },
          { points: 14, rebounds: 5, assists: 7, minutes: 26 }
        ]
      }
    ]
  }
};

/**
 * Récupère STRICTEMENT les 3 rencontres NBA non jouées de la nuit (fenêtre 04h00 - 04h00)
 */
// Mapping complet des 30 franchises NBA sur ESPN
const ESPN_TEAM_IDS = {
  'Atlanta Hawks': 1, 'Boston Celtics': 2, 'Brooklyn Nets': 17, 'Charlotte Hornets': 30,
  'Chicago Bulls': 4, 'Cleveland Cavaliers': 5, 'Dallas Mavericks': 6, 'Denver Nuggets': 7,
  'Detroit Pistons': 8, 'Golden State Warriors': 9, 'Houston Rockets': 10, 'Indiana Pacers': 11,
  'LA Clippers': 12, 'Los Angeles Clippers': 12, 'Los Angeles Lakers': 13, 'Memphis Grizzlies': 29,
  'Miami Heat': 14, 'Milwaukee Bucks': 15, 'Minnesota Timberwolves': 16, 'New Orleans Pelicans': 3,
  'New York Knicks': 18, 'Oklahoma City Thunder': 25, 'Orlando Magic': 19, 'Philadelphia 76ers': 20,
  'Phoenix Suns': 21, 'Portland Trail Blazers': 22, 'Sacramento Kings': 23, 'San Antonio Spurs': 24,
  'Toronto Raptors': 28, 'Utah Jazz': 26, 'Washington Wizards': 27
};

/**
 * Calcule la fenêtre du jour : de 04h00 ce matin à 04h00 le lendemain matin
 */
function get04hTo04hWindow() {
  const now = new Date();
  const start = new Date(now);
  if (now.getHours() < 4) {
    start.setDate(start.getDate() - 1);
  }
  start.setHours(4, 0, 0, 0);

  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  end.setHours(4, 0, 0, 0);

  const fmt = d => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  return { start, end, dateKeys: [fmt(start), fmt(end)] };
}

/**
 * Récupère STRICTEMENT les rencontres NBA NON JOUÉES dans le créneau 04h00 -> 04h00 du lendemain
 */
async function getTodaysMatches() {
  const { start, end, dateKeys } = get04hTo04hWindow();

  try {
    const scoreboards = await Promise.all(
      dateKeys.map(dk =>
        fetchJsonWithTimeout(`https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=${dk}`).catch(() => null)
      )
    );

    const seenIds = new Set();
    const upcoming = [];

    for (const sb of scoreboards) {
      for (const ev of (sb?.events || [])) {
        if (!ev?.id || seenIds.has(ev.id)) continue;
        const evState = ev.status?.type?.state;
        const evDate = new Date(ev.date);

        // Uniquement les matchs NON JOUÉS ('pre') entre 04h00 et 04h00 du lendemain
        if (evState !== 'pre') continue;
        if (evDate < start || evDate > end) continue;

        seenIds.add(ev.id);
        const comp = ev.competitions?.[0];
        const home = (comp?.competitors || []).find(c => c.homeAway === 'home');
        const away = (comp?.competitors || []).find(c => c.homeAway === 'away');
        if (!home || !away) continue;

        const homeTeam = home.team?.displayName || 'Home';
        const awayTeam = away.team?.displayName || 'Away';
        const timeStr = evDate.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

        // Extraire les cotes si disponibles sur ESPN
        const oddsObj = comp?.odds?.[0];
        const homeML = oddsObj?.homeTeamOdds?.moneyLine;
        const awayML = oddsObj?.awayTeamOdds?.moneyLine;
        const mlToDec = ml => {
          if (!ml || isNaN(ml)) return null;
          return ml > 0 ? Number((1 + ml / 100).toFixed(2)) : Number((1 + 100 / Math.abs(ml)).toFixed(2));
        };

        upcoming.push({
          sofascoreEventId: String(ev.id),
          homeTeam,
          awayTeam,
          homeTeamId: Number(home.team?.id) || ESPN_TEAM_IDS[homeTeam],
          awayTeamId: Number(away.team?.id) || ESPN_TEAM_IDS[awayTeam],
          homeRecord: home.records?.[0]?.summary || '',
          awayRecord: away.records?.[0]?.summary || '',
          matchDate: evDate,
          matchTimeStr: timeStr,
          competition: 'NBA • Programme du jour',
          bookmakerOdds: {
            homeWin: mlToDec(homeML) || '-',
            awayWin: mlToDec(awayML) || '-'
          },
          status: 'scheduled',
          description: `${timeStr} — ${homeTeam} vs ${awayTeam}`
        });
      }
    }

    upcoming.sort((a, b) => new Date(a.matchDate) - new Date(b.matchDate));
    if (upcoming.length > 0) {
      return upcoming;
    }
  } catch (err) {
    console.warn('[getTodaysMatches Live Fallback]', err.message);
  }

  // Fallback si aucun match ESPN trouvé ou hors-ligne
  return [];
}

async function fetchJsonWithTimeout(url, timeoutMs = 6000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Récupère en direct via ESPN NBA l'effectif COMPLET d'une équipe (15-17 joueurs)
 * ainsi que ses 5 derniers matchs joués, en marquant didNotPlay=true ("B")
 * pour chaque match manqué par un joueur.
 */
async function fetchLiveTeamRosterAndLast5(teamName, explicitTeamId = null) {
  const teamId = explicitTeamId || ESPN_TEAM_IDS[teamName];
  if (!teamId) return null;

  const [rosterData, scheduleData] = await Promise.all([
    fetchJsonWithTimeout(`https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams/${teamId}/roster`),
    fetchJsonWithTimeout(`https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams/${teamId}/schedule`)
  ]);

  const athletes = rosterData?.athletes || [];
  const completedEvents = (scheduleData?.events || [])
    .filter(ev => ev.competitions?.[0]?.status?.type?.completed)
    .slice(-5)
    .reverse(); // Du plus récent au plus ancien

  if (athletes.length === 0 || completedEvents.length === 0) return null;

  // Récupérer les 5 boxscores en parallèle
  const summaries = await Promise.all(
    completedEvents.map(ev =>
      fetchJsonWithTimeout(`https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event=${ev.id}`).catch(() => null)
    )
  );

  // Extraire les stats par match pour cette équipe
  const teamBoxscores = summaries.map((sum, gameIdx) => {
    const ev = completedEvents[gameIdx];
    const teamPlayerGroup = (sum?.boxscore?.players || []).find(
      tp => tp.team?.id == teamId || (tp.team?.displayName || '').toLowerCase() === teamName.toLowerCase()
    );
    const statBlock = teamPlayerGroup?.statistics?.[0];
    const keys = statBlock?.keys || [];
    const idxMin = keys.indexOf('minutes');
    const idxPts = keys.indexOf('points');
    const idxReb = keys.indexOf('rebounds');
    const idxAst = keys.indexOf('assists');

    const byNormName = {};
    for (const a of (statBlock?.athletes || [])) {
      const aName = a.athlete?.displayName || a.athlete?.fullName;
      if (!aName) continue;
      const norm = normalizePlayerName(aName);
      const stats = a.stats || [];
      const minVal = idxMin >= 0 ? parseInt(stats[idxMin], 10) || 0 : 0;
      const dnp = Boolean(a.didNotPlay) || stats.length === 0 || minVal === 0;

      byNormName[norm] = {
        didNotPlay: dnp,
        dnpReason: dnp ? (a.reason || 'Blessé / Absent') : '',
        starter: Boolean(a.starter),
        minutes: minVal,
        points: !dnp && idxPts >= 0 ? (parseInt(stats[idxPts], 10) || 0) : 0,
        rebounds: !dnp && idxReb >= 0 ? (parseInt(stats[idxReb], 10) || 0) : 0,
        assists: !dnp && idxAst >= 0 ? (parseInt(stats[idxAst], 10) || 0) : 0
      };
    }

    return {
      matchDate: ev.date ? new Date(ev.date) : new Date(Date.now() - 86400000 * (gameIdx + 1) * 2),
      byNormName
    };
  });

  // Construire la fiche complète pour TOUS les joueurs du roster
  const fullPlayers = athletes.map(ath => {
    const pName = ath.fullName || ath.displayName;
    const norm = normalizePlayerName(pName);

    let starterVotes = 0;
    let playedCount = 0;
    let totalMinutes = 0;

    const logs = teamBoxscores.map(box => {
      const entry = box.byNormName[norm];
      if (!entry || entry.didNotPlay) {
        return {
          matchDate: box.matchDate,
          didNotPlay: true,
          dnpReason: entry?.dnpReason || 'Blessé / Absent',
          minutes: 0,
          points: 0,
          rebounds: 0,
          assists: 0,
          starter: false
        };
      }
      playedCount++;
      totalMinutes += entry.minutes;
      if (entry.starter) starterVotes++;
      return {
        matchDate: box.matchDate,
        didNotPlay: false,
        dnpReason: '',
        minutes: entry.minutes,
        points: entry.points,
        rebounds: entry.rebounds,
        assists: entry.assists,
        starter: entry.starter
      };
    });

    return {
      name: pName,
      team: teamName,
      isStarter: playedCount > 0 && starterVotes >= Math.ceil(playedCount / 2),
      minutesAvg: playedCount > 0 ? Number((totalMinutes / playedCount).toFixed(1)) : 0,
      logs
    };
  });

  return fullPlayers;
}

/**
 * Récupère en direct le rapport officiel des blessés NBA (ESPN) pour les 2 équipes
 */
async function fetchLiveInjuriesForMatch(homeTeam, awayTeam) {
  try {
    const data = await fetchJsonWithTimeout('https://site.api.espn.com/apis/site/v2/sports/basketball/nba/injuries');
    const allTeams = data?.injuries || [];
    const result = [];

    for (const tGroup of allTeams) {
      const tName = tGroup.displayName || '';
      if (tName !== homeTeam && tName !== awayTeam) continue;

      for (const inj of (tGroup.injuries || [])) {
        const playerName = inj.athlete?.displayName || inj.athlete?.fullName;
        if (!playerName) continue;
        result.push({
          playerName,
          team: tName,
          status: inj.status || 'Out',
          reason: inj.shortComment || inj.longComment || inj.details?.type || 'Blessure'
        });
      }
    }
    return result;
  } catch (err) {
    console.warn('[ESPN Injuries Warning]', err.message);
    return null;
  }
}

/**
 * Synchronise les données complètes d'un match (créneau 04h -> 04h ou catalogue local)
 */
async function syncMatchData(sofascoreEventId) {
  const sId = String(sofascoreEventId || '');
  console.log(`[Scraper] Synchronisation de la rencontre NBA #${sId}...`);

  // VERROU ANTI-ÉCRASEMENT : si le match est déjà calibré (Étape 3 validée) ou résolu,
  // ne jamais écraser ses stats pré-match ni ses picks !
  const existingLocked = await Match.findOne({
    sofascoreEventId: sId,
    statusPhase: { $in: ['lines-calibrated', 'settled'] }
  });
  if (existingLocked) {
    console.log(`[Scraper Lock] Rencontre #${sId} (${existingLocked.homeTeam} vs ${existingLocked.awayTeam}) déjà calibrée/verrouillée — données pré-match préservées.`);
    return existingLocked;
  }

  let matchData = TONIGHT_NBA_MATCHES[sId];

  // Si ce n'est pas dans le catalogue statique, chercher dans le programme live 04h-04h
  if (!matchData) {
    const todays = await getTodaysMatches().catch(() => []);
    const liveFix = todays.find(m => m.sofascoreEventId === sId);
    if (liveFix) {
      matchData = {
        sofascoreEventId: liveFix.sofascoreEventId,
        league: 'NBA',
        homeTeam: liveFix.homeTeam,
        awayTeam: liveFix.awayTeam,
        matchTimeStr: liveFix.matchTimeStr,
        matchDate: liveFix.matchDate,
        competition: liveFix.competition,
        homeTeamMeta: { id: String(liveFix.homeTeamId || ''), rank: 0, wins: 0, losses: 0, ppgScored: 112, ppgConceded: 112 },
        awayTeamMeta: { id: String(liveFix.awayTeamId || ''), rank: 0, wins: 0, losses: 0, ppgScored: 112, ppgConceded: 112 },
        standings: { homeRank: 8, awayRank: 8, rankDiff: 0, homeRecord: liveFix.homeRecord || '', awayRecord: liveFix.awayRecord || '', blowoutRisk: false },
        homeLast5: [],
        awayLast5: [],
        h2hLast5: [],
        injuries: [],
        players: []
      };
    } else if (/wizards|celtics/i.test(sId)) {
      matchData = TONIGHT_NBA_MATCHES['12345002'];
    } else if (/nuggets|mavs|mavericks/i.test(sId)) {
      matchData = TONIGHT_NBA_MATCHES['12345003'];
    } else {
      matchData = TONIGHT_NBA_MATCHES['12345001'];
    }
  }

  // Cloner pour ne pas muter le catalogue statique
  const workingMatch = { ...matchData };

  // Enrichissement LIVE via ESPN NBA (100% des effectifs + blessures réelles + 5 derniers boxscores)
  try {
    const hId = Number(workingMatch.homeTeamMeta?.id) || ESPN_TEAM_IDS[workingMatch.homeTeam];
    const aId = Number(workingMatch.awayTeamMeta?.id) || ESPN_TEAM_IDS[workingMatch.awayTeam];

    const [homePlayers, awayPlayers, liveInjuries] = await Promise.all([
      fetchLiveTeamRosterAndLast5(workingMatch.homeTeam, hId).catch(() => null),
      fetchLiveTeamRosterAndLast5(workingMatch.awayTeam, aId).catch(() => null),
      fetchLiveInjuriesForMatch(workingMatch.homeTeam, workingMatch.awayTeam).catch(() => null)
    ]);

    if (liveInjuries && liveInjuries.length > 0) {
      workingMatch.injuries = liveInjuries;
      console.log(`[Scraper Live] ${liveInjuries.length} blessé(s)/incertain(s) récupéré(s) pour ${workingMatch.homeTeam} vs ${workingMatch.awayTeam}.`);
    }

    if (homePlayers && awayPlayers && (homePlayers.length + awayPlayers.length) >= 15) {
      workingMatch.players = [...homePlayers, ...awayPlayers];
      console.log(`[Scraper Live] Effectifs complets chargés : ${homePlayers.length} (${workingMatch.homeTeam}) + ${awayPlayers.length} (${workingMatch.awayTeam}) = ${workingMatch.players.length} joueurs !`);
    }
  } catch (err) {
    console.warn(`[Scraper Live Fallback] Utilisation des données locales pour #${sId}:`, err.message);
  }

  // Enregistrement dans MongoDB (Modèle Match)
  const savedMatch = await saveMatchToDatabase(workingMatch);

  // Enregistrement des GameLogs (Modèle PlayerGameLog avec calcul auto PRA + statut didNotPlay)
  if (workingMatch.players && workingMatch.players.length > 0) {
    await savePlayerGameLogs(savedMatch, workingMatch.players);
  }

  console.log(`[Scraper] Rencontre #${savedMatch.sofascoreEventId} (${savedMatch.homeTeam} vs ${savedMatch.awayTeam}) prête !`);
  return savedMatch;
}

/**
 * Enregistre le match dans la collection Mongoose Match
 */
async function saveMatchToDatabase(matchData) {
  const sId = String(matchData.sofascoreEventId);

  const match = await Match.findOneAndUpdate(
    { sofascoreEventId: sId },
    {
      $set: {
        sofascoreId: sId,
        league: matchData.league || 'NBA',
        homeTeam: matchData.homeTeam,
        awayTeam: matchData.awayTeam,
        homeTeamMeta: matchData.homeTeamMeta,
        awayTeamMeta: matchData.awayTeamMeta,
        matchDate: matchData.matchDate,
        date: matchData.matchDate,
        status: 'scheduled',
        standings: matchData.standings,
        homeLast5: matchData.homeLast5,
        awayLast5: matchData.awayLast5,
        h2hLast5: matchData.h2hLast5,
        h2h: matchData.h2hLast5,
        injuries: matchData.injuries
      }
    },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  );

  return match;
}

/**
 * Enregistre les GameLogs des joueurs (y compris les matchs manqués "B")
 */
async function savePlayerGameLogs(match, playersList) {
  // Nettoyer les anciens logs du match pour refléter exactement le roster complet à jour
  await PlayerGameLog.deleteMany({ matchId: match._id });

  const allLogsToInsert = [];
  for (const p of playersList) {
    const norm = normalizePlayerName(p.name);

    (p.logs || []).forEach((l, idx) => {
      const isDnp = Boolean(l.didNotPlay);
      allLogsToInsert.push({
        playerName: p.name,
        normalizedName: norm,
        team: p.team,
        opponent: p.team === match.homeTeam ? match.awayTeam : match.homeTeam,
        matchId: match._id,
        sofascoreEventId: match.sofascoreEventId,
        matchDate: l.matchDate || new Date(Date.now() - 86400000 * (idx + 1) * 2),
        didNotPlay: isDnp,
        dnpReason: l.dnpReason || '',
        minutes: isDnp ? 0 : (Number(l.minutes) || 0),
        isStarter: l.starter !== undefined ? l.starter : (p.isStarter !== undefined ? p.isStarter : false),
        points: isDnp ? 0 : (Number(l.points) || 0),
        rebounds: isDnp ? 0 : (Number(l.rebounds) || 0),
        assists: isDnp ? 0 : (Number(l.assists) || 0)
      });
    });
  }

  if (allLogsToInsert.length > 0) {
    await PlayerGameLog.insertMany(allLogsToInsert);
  }
}

/**
 * Récupère en direct le score et les statistiques live (PTS, REB, AST, PRA)
 * de la rencontre en cours ou terminée via le scoreboard + boxscore ESPN NBA.
 */
async function fetchLiveGameBoxscore(homeTeam, awayTeam, matchDate = null) {
  const homeId = ESPN_TEAM_IDS[homeTeam];
  const awayId = ESPN_TEAM_IDS[awayTeam];

  const matchEvent = (events = []) => events.find(ev => {
    const comps = ev.competitions?.[0]?.competitors || [];
    const names = comps.map(c => (c.team?.displayName || '').toLowerCase());
    const ids = comps.map(c => Number(c.team?.id));
    return (
      (homeId && awayId && ids.includes(homeId) && ids.includes(awayId)) ||
      (names.includes(homeTeam.toLowerCase()) && names.includes(awayTeam.toLowerCase()))
    );
  });

  const scoreboard = await fetchJsonWithTimeout('https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard').catch(() => null);
  let event = matchEvent(scoreboard?.events);

  if (!event && matchDate) {
    const base = new Date(matchDate);
    if (!Number.isNaN(base.getTime())) {
      const candidates = [0, -1].map(offset => {
        const d = new Date(base.getTime() + offset * 86400000);
        return d.toISOString().slice(0, 10).replace(/-/g, '');
      });
      for (const yyyymmdd of candidates) {
        const dated = await fetchJsonWithTimeout(`https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=${yyyymmdd}`).catch(() => null);
        event = matchEvent(dated?.events);
        if (event) break;
      }
    }
  }

  if (!event) {
    return { found: false, state: 'pre', detail: 'Match à venir', homeScore: 0, awayScore: 0, players: {} };
  }

  const comp = event.competitions?.[0];
  const homeComp = (comp?.competitors || []).find(c => c.homeAway === 'home');
  const awayComp = (comp?.competitors || []).find(c => c.homeAway === 'away');
  const state = event.status?.type?.state || 'pre'; // 'pre', 'in', 'post'
  const detail = event.status?.type?.shortDetail || '';

  const playersMap = {};

  if (state !== 'pre') {
    const summary = await fetchJsonWithTimeout(`https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event=${event.id}`).catch(() => null);
    const injuryReasonByNorm = {};
    for (const ti of (summary?.injuries || [])) {
      for (const inj of (ti.injuries || [])) {
        const iName = inj.athlete?.displayName || inj.athlete?.fullName;
        if (!iName) continue;
        const reason = inj.details?.type || inj.shortComment || inj.status || '';
        if (reason) injuryReasonByNorm[normalizePlayerName(iName)] = reason;
      }
    }

    for (const tp of (summary?.boxscore?.players || [])) {
      const statBlock = tp.statistics?.[0];
      const keys = statBlock?.keys || [];
      const idxMin = keys.indexOf('minutes');
      const idxPts = keys.indexOf('points');
      const idxReb = keys.indexOf('rebounds');
      const idxAst = keys.indexOf('assists');

      for (const a of (statBlock?.athletes || [])) {
        const pName = a.athlete?.displayName || a.athlete?.fullName;
        if (!pName) continue;
        const stats = a.stats || [];
        const pts = idxPts >= 0 ? (parseInt(stats[idxPts], 10) || 0) : 0;
        const reb = idxReb >= 0 ? (parseInt(stats[idxReb], 10) || 0) : 0;
        const ast = idxAst >= 0 ? (parseInt(stats[idxAst], 10) || 0) : 0;
        const min = idxMin >= 0 ? (parseInt(stats[idxMin], 10) || 0) : 0;
        const normName = normalizePlayerName(pName);
        const isDnp = Boolean(a.didNotPlay) || (min === 0 && pts === 0 && reb === 0 && ast === 0);
        const dnpReason = a.reason || injuryReasonByNorm[normName] || (isDnp ? "N'a pas joué (DNP)" : '');

        playersMap[normName] = {
          playerName: pName,
          team: tp.team?.displayName || '',
          minutes: min,
          points: pts,
          rebounds: reb,
          assists: ast,
          pra: pts + reb + ast,
          didNotPlay: isDnp,
          dnpReason
        };
      }
    }
  }

  return {
    found: true,
    eventId: event.id,
    state,
    detail,
    homeTeam: homeComp?.team?.displayName || homeTeam,
    awayTeam: awayComp?.team?.displayName || awayTeam,
    homeScore: Number(homeComp?.score || 0),
    awayScore: Number(awayComp?.score || 0),
    players: playersMap
  };
}

module.exports = {
  getTodaysMatches,
  syncMatchData,
  fetchLiveGameBoxscore,
  TONIGHT_NBA_MATCHES
};
