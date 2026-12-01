const fs = require('fs');
const puppeteer = require('puppeteer-core');
const { arePlayerNamesMatching } = require('../utils/nameNormalizer');

const TEAM_ALIASES = {
  'atlanta hawks': ['atlanta', 'hawks'],
  'boston celtics': ['boston', 'celtics'],
  'brooklyn nets': ['brooklyn', 'nets'],
  'charlotte hornets': ['charlotte', 'hornets'],
  'chicago bulls': ['chicago', 'bulls'],
  'cleveland cavaliers': ['cleveland', 'cavaliers'],
  'dallas mavericks': ['dallas', 'mavericks'],
  'denver nuggets': ['denver', 'nuggets'],
  'detroit pistons': ['detroit', 'pistons'],
  'golden state warriors': ['golden state', 'warriors'],
  'houston rockets': ['houston', 'rockets'],
  'indiana pacers': ['indiana', 'pacers'],
  'la clippers': ['clippers', 'los angeles clippers', 'la clippers'],
  'los angeles lakers': ['lakers', 'los angeles lakers', 'la lakers'],
  'memphis grizzlies': ['memphis', 'grizzlies'],
  'miami heat': ['miami', 'heat'],
  'milwaukee bucks': ['milwaukee', 'bucks'],
  'minnesota timberwolves': ['minnesota', 'timberwolves'],
  'new orleans pelicans': ['new orleans', 'la nouvelle orleans', 'pelicans'],
  'new york knicks': ['new york', 'knicks'],
  'oklahoma city thunder': ['oklahoma', 'thunder'],
  'orlando magic': ['orlando', 'magic'],
  'philadelphia 76ers': ['philadelphie', 'philadelphia', '76ers'],
  'phoenix suns': ['phoenix', 'suns'],
  'portland trail blazers': ['portland', 'trail blazers', 'blazers'],
  'sacramento kings': ['sacramento', 'kings'],
  'san antonio spurs': ['san antonio', 'spurs'],
  'toronto raptors': ['toronto', 'raptors'],
  'utah jazz': ['utah', 'jazz'],
  'washington wizards': ['washington', 'wizards']
};

function normalizeSlug(str = '') {
  return String(str)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function getTeamKeywords(teamName) {
  const norm = normalizeSlug(teamName);
  if (TEAM_ALIASES[norm]) return TEAM_ALIASES[norm];
  return norm.split(' ').filter(w => w.length > 3);
}

function doesSlugMatchTeams(slug, homeTeam, awayTeam) {
  const clean = normalizeSlug(slug);
  const homeKeys = getTeamKeywords(homeTeam);
  const awayKeys = getTeamKeywords(awayTeam);
  const hasHome = homeKeys.some(k => clean.includes(k));
  const hasAway = awayKeys.some(k => clean.includes(k));
  return hasHome && hasAway;
}

async function fetchHtml(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
        'Accept-Language': 'fr-FR,fr;q=0.9'
      }
    });
    if (!res.ok) throw new Error(`Betclic HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

async function fetchBetclicMatchPraLines(homeTeam, awayTeam) {
  const listUrl = 'https://www.betclic.ci/basketball-sbasketball/nba-c13';
  const listHtml = await fetchHtml(listUrl);

  const linkMatches = [...new Set(listHtml.match(/\/basketball-sbasketball\/nba-c13\/[a-z0-9-]+-m\d+/gi) || [])];
  const matchedPath = linkMatches.find(path => doesSlugMatchTeams(path, homeTeam, awayTeam));

  if (!matchedPath) {
    return {
      found: false,
      players: [],
      message: `Match "${homeTeam} vs ${awayTeam}" introuvable sur Betclic.ci pour le moment.`
    };
  }

  const matchUrl = `https://www.betclic.ci${matchedPath}`;
  const matchHtml = await fetchHtml(matchUrl);
  const ngMatch = matchHtml.match(/<script id="ng-state"[^>]*>([\s\S]*?)<\/script>/);
  if (!ngMatch) {
    return { found: false, matchUrl, players: [], message: 'Données Betclic.ci (ng-state) introuvables.' };
  }

  const state = JSON.parse(ngMatch[1]);
  let praMarket = null;

  function walk(obj) {
    if (praMarket || !obj || typeof obj !== 'object') return;
    if (Array.isArray(obj)) {
      for (const item of obj) walk(item);
      return;
    }
    if (
      typeof obj.name === 'string' &&
      /Performance\s*\(points\s*\+\s*rebonds\s*\+\s*passes\)\s*du\s*joueur\s*\(\+\/-\)/i.test(obj.name) &&
      Array.isArray(obj.selectionMatrix)
    ) {
      praMarket = obj;
      return;
    }
    for (const k of Object.keys(obj)) walk(obj[k]);
  }
  walk(state);

  if (!praMarket || !praMarket.selectionMatrix.length) {
    return {
      found: false,
      matchUrl,
      players: [],
      message: `Le marché PRA (+/-) n'est pas encore ouvert sur Betclic.ci pour ce match.`
    };
  }

  const matchIdFromUrl = matchedPath.match(/-m(\d+)$/)?.[1] || '';
  const marketId = String(praMarket.id || '');
  const matchId = String(praMarket.matchId || matchIdFromUrl);

  const players = [];
  for (const row of praMarket.selectionMatrix) {
    let name = null;
    let line = null;
    let oddOver = 1.85;
    let oddUnder = 1.85;
    let overSelectionId = null;
    let underSelectionId = null;
    let rowMarketId = marketId;

    for (const item of (row.selections || [])) {
      const sel = item?.selectionOneof?.selection;
      if (!sel || !sel.name || sel.status !== 1) continue;
      const m = sel.name.match(/^(.+?)\s*([+-])\s*de\s*(\d+(?:[.,]\d+)?)$/i);
      if (!m) continue;

      name = m[1].trim();
      line = parseFloat(m[3].replace(',', '.'));
      const odd = Number(sel.odds);
      if (sel.betslipMarketId) rowMarketId = String(sel.betslipMarketId);
      if (m[2] === '+') {
        oddOver = odd;
        overSelectionId = String(sel.id);
      } else if (m[2] === '-') {
        oddUnder = odd;
        underSelectionId = String(sel.id);
      }
    }

    if (name && line != null && !Number.isNaN(line)) {
      players.push({ name, line, oddOver, oddUnder, overSelectionId, underSelectionId, marketId: rowMarketId, matchId });
    }
  }

  return {
    found: true,
    matchUrl,
    count: players.length,
    players
  };
}

function getBrowserExecutablePath() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
  ];
  return candidates.find(p => fs.existsSync(p)) || null;
}

async function buildBetclicShareLink(items = []) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Aucune sélection fournie pour le coupon.');
  }

  const exePath = getBrowserExecutablePath();
  if (!exePath) {
    throw new Error('Chrome ou Edge introuvable sur cette machine pour générer le coupon.');
  }

  // 1. Récupérer la liste des matchs NBA sur Betclic.ci et résoudre chaque match + joueur à jour
  const listHtml = await fetchHtml('https://www.betclic.ci/basketball-sbasketball/nba-c13');
  const linkMatches = [...new Set(listHtml.match(/\/basketball-sbasketball\/nba-c13\/[a-z0-9-]+-m\d+/gi) || [])];

  const byMatchKey = new Map();
  const notFound = [];

  for (const item of items) {
    const matchedPath = linkMatches.find(path => doesSlugMatchTeams(path, item.homeTeam, item.awayTeam));
    if (!matchedPath) {
      notFound.push({ playerName: item.playerName, reason: `Match introuvable sur Betclic.ci (${item.homeTeam} vs ${item.awayTeam})` });
      continue;
    }
    const matchUrl = `https://www.betclic.ci${matchedPath}`;
    if (!byMatchKey.has(matchUrl)) {
      byMatchKey.set(matchUrl, { matchUrl, homeTeam: item.homeTeam, awayTeam: item.awayTeam, items: [] });
    }
    byMatchKey.get(matchUrl).items.push(item);
  }

  if (byMatchKey.size === 0) {
    return { success: false, shareUrl: null, resolved: [], notFound, message: 'Aucun match correspondant trouvé sur Betclic.ci.' };
  }

  // Résoudre tous les matchs en parallèle (< 1.5s même pour 7+ matchs)
  const resolved = [];
  const selectionIdentifiers = [];
  let firstMatchUrl = null;

  await Promise.all([...byMatchKey.values()].map(async group => {
    const preCheck = await fetchBetclicMatchPraLines(group.homeTeam, group.awayTeam).catch(() => ({ found: false, players: [] }));
    if (!firstMatchUrl && preCheck.found && preCheck.matchUrl) {
      firstMatchUrl = preCheck.matchUrl;
    }
    for (const item of group.items) {
      const matchP = (preCheck.players || []).find(p => arePlayerNamesMatching(p.name, item.playerName));
      if (!matchP) {
        notFound.push({ playerName: item.playerName, reason: 'Marché PRA indisponible ou suspendu sur Betclic.ci' });
        continue;
      }
      const side = (item.side || 'OVER').toUpperCase();
      const selId = side === 'OVER' ? matchP.overSelectionId : matchP.underSelectionId;
      if (!selId || !matchP.matchId || !matchP.marketId) {
        notFound.push({ playerName: item.playerName, reason: 'Sélection indisponible sur Betclic.ci' });
        continue;
      }
      selectionIdentifiers.push({
        selection_id: selId,
        match_id: matchP.matchId,
        market_id: matchP.marketId
      });
      resolved.push({
        playerName: matchP.name,
        side,
        line: matchP.line,
        odd: side === 'OVER' ? matchP.oddOver : matchP.oddUnder,
        homeTeam: group.homeTeam,
        awayTeam: group.awayTeam
      });
    }
  }));

  if (selectionIdentifiers.length === 0 || !firstMatchUrl) {
    return { success: false, shareUrl: null, resolved: [], notFound, message: 'Aucun des joueurs sélectionnés n’est actuellement ouvert au pari PRA sur Betclic.ci.' };
  }

  // 2. N'ouvrir QU'UNE SEULE page Betclic.ci pour obtenir les en-têtes valides et injecter toutes les sélections dans /api/v3/bets/share
  const browser = await puppeteer.launch({
    executablePath: exePath,
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  let shareToken = null;

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1366, height: 900 });
    await page.setRequestInterception(true);
    page.on('request', req => {
      const type = req.resourceType();
      const url = req.url();
      if (url.includes('/api/v3/bets/share') && req.method() === 'POST') {
        req.continue({
          postData: JSON.stringify({ selection_identifiers: selectionIdentifiers })
        });
        return;
      }
      if (
        type === 'image' || type === 'font' || type === 'media' ||
        /googleadservices|doubleclick|facebook|tagcommander|googletagmanager/i.test(url)
      ) {
        req.abort();
      } else {
        req.continue();
      }
    });

    page.on('response', async res => {
      if (res.url().includes('/api/v3/bets/share') && res.status() === 200) {
        try {
          const json = await res.json();
          if (json?.token) shareToken = json.token;
        } catch (_) {}
      }
    });

    await page.goto(firstMatchUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });

    await page.waitForFunction(
      () => [...document.querySelectorAll('button, [role="tab"], a, div')].some(el => el.innerText && el.innerText.trim() === 'Statistiques joueurs'),
      { timeout: 20000 }
    );

    await page.evaluate(() => {
      const accept = [...document.querySelectorAll('button')].find(b => /accepter|continuer|accept/i.test(b.innerText));
      if (accept) accept.click();
    });
    await new Promise(r => setTimeout(r, 250));

    await page.evaluate(() => {
      const tab = [...document.querySelectorAll('button, [role="tab"], a, div')].find(el => el.innerText && el.innerText.trim() === 'Statistiques joueurs');
      if (tab) tab.click();
    });

    await page.waitForSelector('sports-betting-slip', { timeout: 15000 });
    await page.waitForSelector('button.btn.is-large.is-odd', { timeout: 15000 });

    for (let attempt = 0; attempt < 3; attempt++) {
      await page.evaluate(() => {
        const btn = document.querySelector('button.btn.is-large.is-odd');
        if (btn) btn.click();
      });
      const ok = await page.waitForSelector('button[data-qa="actions-dropdown-trigger"]', { timeout: 3000 }).then(() => true).catch(() => false);
      if (ok) break;
    }

    await page.waitForSelector('button[data-qa="actions-dropdown-trigger"]', { timeout: 6000 });
    await page.evaluate(() => document.querySelector('button[data-qa="actions-dropdown-trigger"]').click());
    await page.waitForSelector('.icon_utilityShare', { timeout: 6000 });
    await page.evaluate(() => {
      document.querySelector('.icon_utilityShare').closest('.list_itemLink').click();
    });

    const deadline = Date.now() + 8000;
    while (!shareToken && Date.now() < deadline) {
      await new Promise(r => setTimeout(r, 200));
    }
  } finally {
    await browser.close();
  }

  if (!shareToken) {
    throw new Error('Impossible de récupérer le lien de partage Betclic.ci (timeout).');
  }

  return {
    success: true,
    token: shareToken,
    shareUrl: `https://www.betclic.ci/bet/${shareToken}`,
    resolved,
    notFound
  };
}

module.exports = {
  fetchBetclicMatchPraLines,
  buildBetclicShareLink
};
