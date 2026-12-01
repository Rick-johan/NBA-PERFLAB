// ============================================================
// NBA PRA Analyzer — Front-End Pro Raffiné
// Toutes fonctionnalités préservées : 04h-04h, Logos, B, OCR, <=30, Live, Historique
// ============================================================

window.__pwaPrompt = null;
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  window.__pwaPrompt = e;
  const btn = document.getElementById('btn-pwa-install');
  if (btn) btn.style.display = 'inline-flex';
});
window.addEventListener('appinstalled', () => {
  window.__pwaPrompt = null;
  const btn = document.getElementById('btn-pwa-install');
  if (btn) btn.style.display = 'none';
});

const state = {
  currentMatchId: null,
  currentMatch: null,
  fixtures: [],
  prePicks: [],
  teamFilter: 'ALL',
  prePicksSort: 'default',
  searchQuery: '',
  top5: [],
  top5Others: [],
  showAllPrePicks: false,
  liveLastStatus: {},
  historyData: [],
  historyFilter: 'ALL',
  historySearch: '',
  coupon: (() => { try { return JSON.parse(localStorage.getItem('nba_perflab_coupon') || '[]'); } catch { return []; } })(),
  liveTimer: null
};

const TEAM_ABBR = {
  'Atlanta Hawks': 'ATL', 'Boston Celtics': 'BOS', 'Brooklyn Nets': 'BKN', 'Charlotte Hornets': 'CHA',
  'Chicago Bulls': 'CHI', 'Cleveland Cavaliers': 'CLE', 'Dallas Mavericks': 'DAL', 'Denver Nuggets': 'DEN',
  'Detroit Pistons': 'DET', 'Golden State Warriors': 'GS', 'Houston Rockets': 'HOU', 'Indiana Pacers': 'IND',
  'LA Clippers': 'LAC', 'Los Angeles Clippers': 'LAC', 'Los Angeles Lakers': 'LAL', 'Memphis Grizzlies': 'MEM',
  'Miami Heat': 'MIA', 'Milwaukee Bucks': 'MIL', 'Minnesota Timberwolves': 'MIN', 'New Orleans Pelicans': 'NO',
  'New York Knicks': 'NY', 'Oklahoma City Thunder': 'OKC', 'Orlando Magic': 'ORL', 'Philadelphia 76ers': 'PHI',
  'Phoenix Suns': 'PHX', 'Portland Trail Blazers': 'POR', 'Sacramento Kings': 'SAC', 'San Antonio Spurs': 'SA',
  'Toronto Raptors': 'TOR', 'Utah Jazz': 'UTAH', 'Washington Wizards': 'WSH'
};

function getTeamAbbr(name) {
  return TEAM_ABBR[name] || (name ? name.slice(0, 3).toUpperCase() : 'NBA');
}

function getTeamLogoUrl(name) {
  const abbr = getTeamAbbr(name).toLowerCase();
  return `https://a.espncdn.com/i/teamlogos/nba/500/${abbr}.png`;
}

const FLAG_LABELS = {
  'INJURED_OUT':     { label: '🚑 FORFAIT',         cls: 'badge-red' },
  'NO_RECENT_GAMES': { label: '⏸️ 0 match (L5)',    cls: 'badge-purple' },
  'LOW_SAMPLE':      { label: '⚠️ Reprise',         cls: 'badge-gold' },
  'QUESTIONABLE':    { label: '⚠️ Incertain',       cls: 'badge-gold' },
  'INJURY_BOOST':    { label: '📈 Boost absence',   cls: 'badge-orange' },
  'BENCH_DROP':      { label: '📉 Perte minutes',   cls: 'badge-purple' },
  'BLOWOUT_RISK':    { label: '⚠️ Risque blowout',  cls: 'badge-gold' },
  'HOT_FORM':        { label: '🔥 En forme',        cls: 'badge-green' },
  'COLD_FORM':       { label: '❄️ En baisse',       cls: 'badge-purple' },
  'VALUE_ODD':       { label: '💎 Value',           cls: 'badge-blue' }
};

document.addEventListener('DOMContentLoaded', () => {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }
  setupTabs();
  setupFilters();
  setupOCR();
  setupEvents();
  setupNotificationsButton();
  setupPwaInstallButton();
  renderCouponBar();

  const splash = document.getElementById('pwa-splash');
  const sText = document.getElementById('splash-status');
  const sBar = document.getElementById('splash-bar-fill');
  const setSplash = (pct, msg) => {
    if (sBar) sBar.style.width = `${pct}%`;
    if (sText && msg) sText.textContent = msg;
  };
  setSplash(35, 'Synchronisation des matchs du jour…');
  const minWait = new Promise(r => setTimeout(r, 1650));
  const maxWait = new Promise(r => setTimeout(r, 4500));
  const syncTask = loadDailyMatches().then(() => setSplash(90, 'Prêt 🏀'));
  Promise.race([Promise.all([minWait, syncTask]), maxWait]).then(() => {
    setSplash(100, 'Prêt 🏀');
    if (splash) setTimeout(() => splash.classList.add('hide'), 320);
  });
});

function setupPwaInstallButton() {
  const btn = document.getElementById('btn-pwa-install');
  if (!btn) return;
  if (window.__pwaPrompt) {
    btn.style.display = 'inline-flex';
  }
  btn.addEventListener('click', async () => {
    const promptEvt = window.__pwaPrompt;
    if (!promptEvt) return;
    promptEvt.prompt();
    await promptEvt.userChoice;
    window.__pwaPrompt = null;
    btn.style.display = 'none';
  });
}

function setupNotificationsButton() {
  const btn = document.getElementById('btn-notif-perm');
  if (!btn) return;
  const updateUI = () => {
    if (!('Notification' in window)) {
      btn.style.display = 'none';
      return;
    }
    if (Notification.permission === 'granted') {
      btn.classList.add('granted');
      btn.textContent = '🔔 Actives';
      btn.title = 'Alertes Live activées';
    } else if (Notification.permission === 'denied') {
      btn.textContent = '🔕 Bloquées';
      btn.title = 'Autorisez les notifications dans les réglages du navigateur';
    } else {
      btn.textContent = '🔔 Alertes';
      btn.title = 'Cliquer pour activer les notifications en direct';
    }
  };
  updateUI();
  btn.addEventListener('click', async () => {
    if (!('Notification' in window)) return;
    if (Notification.permission === 'default') {
      const perm = await Notification.requestPermission();
      updateUI();
      if (perm === 'granted') {
        showFlashToast('win', '🔔 Alertes Live activées !', 'Vous serez prévenu dès qu’un joueur atteint son objectif.');
      }
    } else if (Notification.permission === 'granted') {
      showFlashToast('win', '🔔 Alertes déjà actives', 'Les notifications Live sont bien activées.');
    } else {
      alert('Les notifications sont bloquées par votre navigateur. Activez-les dans les paramètres du site.');
    }
  });
}

// ============================================================
// NAVIGATION ONGLETS + POLLING LIVE
// ============================================================
function setupTabs() {
  const tabs = document.querySelectorAll('.nav-tab');
  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      tabs.forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      tab.classList.add('active');
      const target = tab.dataset.tab;
      document.getElementById(target)?.classList.add('active');

      if (target === 'tab-live') {
        refreshLiveResults();
        startLivePolling();
      } else {
        stopLivePolling();
      }
      if (target === 'tab-history') {
        document.body.classList.add('on-history-tab');
        loadHistory();
        startHistoryPolling();
      } else {
        document.body.classList.remove('on-history-tab');
        stopHistoryPolling();
      }
    });
  });
}

let historyPollTimer = null;
function startHistoryPolling() {
  stopHistoryPolling();
  historyPollTimer = setInterval(() => {
    const panel = document.getElementById('tab-history');
    if (panel?.classList.contains('active')) loadHistory(true);
  }, 30000);
}
function stopHistoryPolling() {
  if (historyPollTimer) {
    clearInterval(historyPollTimer);
    historyPollTimer = null;
  }
}

function switchTab(id) {
  document.querySelector(`.nav-tab[data-tab="${id}"]`)?.click();
}

function startLivePolling() {
  stopLivePolling();
  state.liveTimer = setInterval(refreshLiveResults, 20000);
}

function stopLivePolling() {
  if (state.liveTimer) {
    clearInterval(state.liveTimer);
    state.liveTimer = null;
  }
}

// ============================================================
// ÉVÉNEMENTS
// ============================================================
function setupEvents() {
  document.getElementById('btn-compute-top5').addEventListener('click', handleComputeTop5);
  document.getElementById('btn-add-line').addEventListener('click', addCalibrationRow);
  document.getElementById('btn-import-betclic')?.addEventListener('click', handleImportBetclic);
  document.getElementById('btn-reset-lines')?.addEventListener('click', () => handleResetCalibration(false));
  document.getElementById('btn-reset-top5')?.addEventListener('click', () => handleResetCalibration(true));
  document.getElementById('btn-refresh-live').addEventListener('click', refreshLiveResults);
  document.getElementById('mobile-match-toggle')?.addEventListener('click', () => {
    document.getElementById('matches-grid')?.classList.toggle('mobile-open');
  });
  document.getElementById('btn-show-all-prepicks')?.addEventListener('click', () => {
    state.showAllPrePicks = true;
    renderPrePicksTable();
  });
  document.getElementById('prepicks-sort')?.addEventListener('change', e => {
    state.prePicksSort = e.target.value;
    renderPrePicksTable();
  });
  document.getElementById('btn-add-all-top5')?.addEventListener('click', () => {
    if (!state.currentMatch || !state.top5 || state.top5.length === 0) return;
    state.top5.forEach(p => {
      const item = {
        playerName: p.playerName,
        team: p.team,
        homeTeam: state.currentMatch.homeTeam,
        awayTeam: state.currentMatch.awayTeam,
        side: p.side,
        line: p.line,
        odd: p.odd || 1.85
      };
      const key = getCouponKey(item);
      if (!state.coupon.some(c => c.key === key)) {
        state.coupon.push({ ...item, key });
      }
    });
    saveCoupon();
    renderCouponBar();
    refreshCouponButtons();
    showFlashToast('win', '🛒 Picks ajoutés au coupon', `${state.top5.length} sélection(s) prête(s) pour Betclic.ci`);
  });
  document.getElementById('history-filters')?.querySelectorAll('.filter-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      document.getElementById('history-filters').querySelectorAll('.filter-pill').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.historyFilter = btn.dataset.hfilter || 'ALL';
      renderHistoryList();
    });
  });
  document.getElementById('history-search')?.addEventListener('input', e => {
    state.historySearch = e.target.value.trim().toLowerCase();
    renderHistoryList();
  });
  const scrollBtn = document.getElementById('btn-scroll-top');
  if (scrollBtn) {
    window.addEventListener('scroll', () => {
      scrollBtn.classList.toggle('show', window.scrollY > 280);
    }, { passive: true });
    scrollBtn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  }
  document.getElementById('coupon-toggle-btn')?.addEventListener('click', () => {
    document.getElementById('coupon-bar')?.classList.toggle('collapsed');
  });
  document.getElementById('btn-clear-coupon')?.addEventListener('click', () => {
    state.coupon = [];
    saveCoupon();
    renderCouponBar();
    refreshCouponButtons();
  });
  document.getElementById('btn-generate-coupon')?.addEventListener('click', generateBetclicCoupon);

  document.getElementById('btn-toggle-raw')?.addEventListener('click', () => {
    const box = document.getElementById('ocr-raw-box');
    box.style.display = box.style.display === 'none' ? 'block' : 'none';
  });

  document.getElementById('btn-reparse-raw')?.addEventListener('click', () => {
    const raw = document.getElementById('ocr-raw-textarea').value;
    const eligibles = parseOCRIntoEligiblePlayers(raw);
    buildCalibrationFromEligible(eligibles);
  });
}

function setupFilters() {
  document.getElementById('player-search').addEventListener('input', e => {
    state.searchQuery = e.target.value.trim().toLowerCase();
    renderPrePicksTable();
  });
}

// ============================================================
// CHARGEMENT DES MATCHS (04H -> 04H) AVEC LOGOS NBA
// ============================================================
async function loadDailyMatches() {
  try {
    const res = await fetch('/api/matches/daily');
    const data = await res.json();
    state.fixtures = data.data || [];
    renderMatchCards();

    if (state.fixtures.length > 0) {
      selectMatch(state.fixtures[0].sofascoreEventId);
    }
  } catch (err) {
    console.error('Erreur chargement matchs:', err);
  }
}

function renderMatchCards() {
  const grid = document.getElementById('matches-grid');
  grid.innerHTML = '';

  if (state.fixtures.length === 0) {
    grid.innerHTML = `<div class="match-card" style="grid-column:1/-1;"><div class="mc-top"><span>Aucun match non joué dans le créneau 04h-04h</span></div></div>`;
    return;
  }

  state.fixtures.forEach((f, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `match-card ${idx === 0 ? 'active' : ''}`;
    btn.dataset.id = f.sofascoreEventId;
    btn.innerHTML = `
      <div class="mc-top">
        <span>NBA</span>
        <span class="mc-time">${f.matchTimeStr || '00:00'}</span>
      </div>
      <div class="mc-teams">
        <div class="mc-team-row">
          <div class="mc-team-left">
            <img class="team-logo" src="${getTeamLogoUrl(f.homeTeam)}" alt="${getTeamAbbr(f.homeTeam)}" onerror="this.style.display='none'">
            <span>${f.homeTeam}</span>
          </div>
          <span class="mc-odd">${f.bookmakerOdds?.homeWin && f.bookmakerOdds.homeWin !== '-' ? f.bookmakerOdds.homeWin : ''}</span>
        </div>
        <div class="mc-team-row">
          <div class="mc-team-left">
            <img class="team-logo" src="${getTeamLogoUrl(f.awayTeam)}" alt="${getTeamAbbr(f.awayTeam)}" onerror="this.style.display='none'">
            <span>${f.awayTeam}</span>
          </div>
          <span class="mc-odd">${f.bookmakerOdds?.awayWin && f.bookmakerOdds.awayWin !== '-' ? f.bookmakerOdds.awayWin : ''}</span>
        </div>
      </div>
    `;
    btn.addEventListener('click', () => {
      document.querySelectorAll('.match-card').forEach(c => c.classList.remove('active'));
      btn.classList.add('active');
      selectMatch(f.sofascoreEventId);
    });
    grid.appendChild(btn);
  });
}

async function selectMatch(sofascoreEventId) {
  const pill = document.getElementById('sync-pill');
  pill.classList.add('show');

  state.teamFilter = 'ALL';
  state.showAllPrePicks = false;
  state.top5 = [];
  state.top5Others = [];
  renderTop5Cards([], []);
  resetCalibrationEmpty();

  try {
    const res = await fetch('/api/matches/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sofascoreEventId })
    });
    const result = await res.json();

    if (result.success && result.data?.match) {
      state.currentMatch = result.data.match;
      state.currentMatchId = result.data.match._id;
      const matchTitle = `${state.currentMatch.homeTeam} vs ${state.currentMatch.awayTeam}`;
      const mToggle = document.getElementById('mobile-match-toggle');
      if (mToggle) mToggle.innerHTML = `<span>🏀 ${matchTitle}</span><span>▾</span>`;
      document.getElementById('matches-grid')?.classList.remove('mobile-open');
      const bTitle = document.getElementById('phase-b-title');
      if (bTitle) bTitle.textContent = `Joueurs éligibles — ${matchTitle}`;
      const tLabel = document.getElementById('top5-match-label');
      if (tLabel) tLabel.textContent = `Picks retenus — ${matchTitle}`;
      renderTeamFilters(state.currentMatch);
      await loadPrePicks(state.currentMatchId);
    }
  } catch (err) {
    console.error('Erreur synchro:', err);
  } finally {
    pill.classList.remove('show');
  }
}

// ============================================================
// ÉTAPE 1 : EFFECTIFS COMPLETS + CHIPS COULEUR + FORFAITS REPLIABLES
// ============================================================
function renderTeamFilters(match) {
  const wrap = document.getElementById('team-filters');
  wrap.innerHTML = `
    <button type="button" class="filter-pill active" data-team="ALL">Tout l'effectif</button>
    <button type="button" class="filter-pill" data-team="STARTERS">⭐ Titulaires</button>
    <button type="button" class="filter-pill" data-team="${match.homeTeam}">${getTeamAbbr(match.homeTeam)} • ${match.homeTeam}</button>
    <button type="button" class="filter-pill" data-team="${match.awayTeam}">${getTeamAbbr(match.awayTeam)} • ${match.awayTeam}</button>
  `;
  wrap.querySelectorAll('.filter-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      wrap.querySelectorAll('.filter-pill').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.teamFilter = btn.dataset.team;
      state.showAllPrePicks = false;
      renderPrePicksTable();
    });
  });
}

async function loadPrePicks(matchId) {
  try {
    const res = await fetch(`/api/matches/${matchId}/pre-picks`);
    const data = await res.json();
    if (data.success) {
      state.prePicks = data.data || [];
      renderPrePicksTable();
    }
  } catch (err) {
    console.error('Erreur pré-picks:', err);
  }
}

function renderPrePicksTable() {
  const tbody = document.getElementById('prepicks-tbody');
  const outAcc = document.getElementById('out-players-acc');
  const outTbody = document.getElementById('out-players-tbody');
  tbody.innerHTML = '';
  outTbody.innerHTML = '';

  const filtered = state.prePicks.filter(p => {
    const matchTeam =
      state.teamFilter === 'ALL' ||
      (state.teamFilter === 'STARTERS' ? Boolean(p.isStarter) : p.team === state.teamFilter);
    const matchSearch = !state.searchQuery || p.playerName.toLowerCase().includes(state.searchQuery);
    return matchTeam && matchSearch;
  });

  const activeList = filtered.filter(p => !p.isInjuredOut);
  if (state.prePicksSort === 'score') {
    activeList.sort((a, b) => (b.preMatchScore || 0) - (a.preMatchScore || 0));
  } else if (state.prePicksSort === 'pra') {
    activeList.sort((a, b) => (b.praAvg || 0) - (a.praAvg || 0));
  } else if (state.prePicksSort === 'min') {
    activeList.sort((a, b) => (b.minutesAvg || 0) - (a.minutesAvg || 0));
  }
  const outList = filtered.filter(p => p.isInjuredOut);

  const moreWrap = document.getElementById('prepicks-more-wrap');
  const moreBtn = document.getElementById('btn-show-all-prepicks');
  const limit = (!state.showAllPrePicks && !state.searchQuery && activeList.length > 12) ? 12 : activeList.length;
  const visibleActive = activeList.slice(0, limit);
  if (moreWrap && moreBtn) {
    if (activeList.length > limit) {
      moreWrap.style.display = 'block';
      moreBtn.textContent = `👁️ Voir les ${activeList.length - limit} autres joueurs (${activeList.length} au total)`;
    } else {
      moreWrap.style.display = 'none';
    }
  }

  if (visibleActive.length === 0) {
    tbody.innerHTML = `<tr><td colspan="9" class="empty">Aucun joueur actif trouvé.</td></tr>`;
  } else {
    visibleActive.forEach(p => {
      const tr = document.createElement('tr');
      const avg = p.praAvg || 0;

      const formChips = (p.preMatchAnalysis?.recentFormPra || []).map((v, idx) => {
        const latestCls = idx === 0 ? ' pra-latest' : '';
        const titleAttr = idx === 0 ? ' title="Dernier match joué"' : '';
        if (v === 'B') return `<span class="pra-chip pra-b${latestCls}" title="${idx === 0 ? 'Dernier match : Blessé / Absent' : 'Blessé / Absent'}">B</span>`;
        const isHot = avg > 0 && Number(v) >= avg;
        return `<span class="pra-chip ${isHot ? 'pra-hot' : ''}${latestCls}"${titleAttr}>${v}</span>`;
      }).join('');

      const statusBadge = `<span class="badge ${p.isStarter ? 'badge-green' : 'badge-purple'}">${p.isStarter ? 'Titulaire' : 'Banc'}</span>`;

      const dir = p.preMatchDirection || p.recommendedSide || p.side || 'OVER';
      const isOver = dir === 'OVER';
      const avisHtml = !p.projectedThreshold
        ? `<span style="color:var(--text-3);">—</span>`
        : `<strong class="${isOver ? 'side-over' : 'side-under'}">${isOver ? '▲ PLUS' : '▼ MOINS'}</strong>`;

      const score = p.preMatchScore || 0;
      const confHtml = !score
        ? `<span style="color:var(--text-3);">—</span>`
        : `<div class="conf-gauge"><div class="conf-bar"><div class="conf-fill" style="width:${score}%"></div></div><strong style="color:var(--accent);font-size:0.84rem;">${score}%</strong></div>`;

      const flagsHtml = (p.flags || []).map(f => {
        const t = FLAG_LABELS[f];
        return t ? `<span class="badge ${t.cls}">${t.label}</span>` : '';
      }).join(' ');

      tr.innerHTML = `
        <td data-label="Joueur">
          <div class="player-cell">
            <span class="team-tag">${getTeamAbbr(p.team)}</span>
            <strong>${p.playerName}</strong>
          </div>
        </td>
        <td data-label="Statut">${statusBadge}</td>
        <td data-label="Min" style="color:var(--text-2);">${p.minutesAvg || 0}m</td>
        <td data-label="5 Derniers Matchs" class="col-full"><div class="pra-row">${formChips}</div></td>
        <td data-label="Moy."><strong>${avg}</strong></td>
        <td data-label="Seuil Estimé"><strong style="color:var(--accent);font-size:0.95rem;">${p.projectedThreshold || '—'}</strong></td>
        <td data-label="Avis">${avisHtml}</td>
        <td data-label="Confiance">${confHtml}</td>
        <td data-label="Contexte" class="col-full">${flagsHtml || '<span style="color:var(--text-3);">—</span>'}</td>
      `;
      tbody.appendChild(tr);
    });
  }

  // Bloc repliable des Forfaits (Out)
  if (outList.length > 0) {
    outAcc.style.display = 'block';
    document.getElementById('out-players-count').textContent = outList.length;
    outList.forEach(p => {
      const tr = document.createElement('tr');
      tr.style.opacity = '0.72';
      const formChips = (p.preMatchAnalysis?.recentFormPra || []).map((v, idx) => {
        const latestCls = idx === 0 ? ' pra-latest' : '';
        const titleAttr = idx === 0 ? ' title="Dernier match"' : '';
        return v === 'B'
          ? `<span class="pra-chip pra-b${latestCls}"${titleAttr}>B</span>`
          : `<span class="pra-chip${latestCls}"${titleAttr}>${v}</span>`;
      }).join('');
      tr.innerHTML = `
        <td data-label="Joueur"><div class="player-cell"><span class="team-tag">${getTeamAbbr(p.team)}</span><strong>${p.playerName}</strong></div></td>
        <td data-label="Statut"><span class="badge badge-red">🚑 FORFAIT (${p.injuryStatus || 'Out'})</span></td>
        <td data-label="Motif" class="col-full" style="color:var(--text-3);font-size:0.8rem;">${p.injuryReason || 'Blessé'}</td>
        <td data-label="5 Derniers Matchs" class="col-full"><div class="pra-row">${formChips}</div></td>
      `;
      outTbody.appendChild(tr);
    });
  } else {
    outAcc.style.display = 'none';
  }
}

// ============================================================
// ÉTAPE 2 : CAPTURE OCR & TABLEAU ÉLIGIBLE (AVEC ÉCART LIVE)
// ============================================================
function resetCalibrationEmpty() {
  document.getElementById('calibration-tbody').innerHTML =
    `<tr><td colspan="7" class="empty">Importez une capture bookmaker à gauche.</td></tr>`;
  document.getElementById('ocr-image-preview-container').style.display = 'none';
  document.getElementById('ocr-raw-toggle-wrap').style.display = 'none';
}

function buildCalibrationFromEligible(eligiblePlayers) {
  const tbody = document.getElementById('calibration-tbody');
  tbody.innerHTML = '';

  if (!eligiblePlayers || eligiblePlayers.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="empty">Aucun joueur détecté dans la capture.</td></tr>`;
    return;
  }

  eligiblePlayers.forEach(p => {
    const pre = state.prePicks.find(pp =>
      pp.playerName.toLowerCase() === p.name.toLowerCase() ||
      pp.playerName.toLowerCase().includes(p.name.split(' ').pop().toLowerCase())
    );

    const statut = pre
      ? (pre.isInjuredOut
        ? `<span class="badge badge-red">Forfait</span>`
        : `<span class="badge ${pre.isStarter ? 'badge-green' : 'badge-purple'}">${pre.isStarter ? 'Titulaire' : 'Banc'}</span>`)
      : `<span style="color:var(--text-3);">Hors Étape 1</span>`;

    let preInfo = `<span style="color:var(--text-3);">—</span>`;
    if (pre && !pre.isInjuredOut && pre.praAvg > 0) {
      const diff = Number((pre.praAvg - p.line).toFixed(1));
      const diffBadge = Math.abs(diff) >= 2
        ? `<span class="badge ${diff > 0 ? 'badge-green' : 'badge-blue'}" style="margin-left:4px;">${diff > 0 ? '+' : ''}${diff}</span>`
        : '';
      preInfo = `<strong style="color:var(--accent);">${pre.projectedThreshold}</strong> <span style="color:var(--text-3);font-size:0.76rem;">(Moy. ${pre.praAvg})</span> ${diffBadge}`;
    }

    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td data-label="Joueur">
        <input type="text" class="input player-name-input" value="${p.name}" style="width:130px;max-width:100%;">
        <div style="font-size:0.7rem;color:var(--text-3);margin-top:2px;">${pre?.team || p.team || ''}</div>
      </td>
      <td data-label="Statut">${statut}</td>
      <td data-label="Ligne (.5)"><input type="number" step="0.5" class="input line-input" value="${p.line}" style="width:60px;"></td>
      <td data-label="Cote (+)"><input type="number" step="0.01" class="input odd-over-input" value="${p.oddOver}" style="width:58px;"></td>
      <td data-label="Cote (-)"><input type="number" step="0.01" class="input odd-under-input" value="${p.oddUnder}" style="width:58px;"></td>
      <td data-label="Pré-Match & Écart">${preInfo}</td>
      <td data-label="Suppr."><button type="button" class="btn btn-ghost" onclick="this.closest('tr').remove()" style="padding:4px 8px;">✕</button></td>
    `;
    tbody.appendChild(tr);
  });
}

function addCalibrationRow() {
  const tbody = document.getElementById('calibration-tbody');
  if (tbody.rows.length === 1 && tbody.rows[0].cells.length === 1) tbody.innerHTML = '';
  const tr = document.createElement('tr');
  tr.innerHTML = `
    <td><input type="text" class="input player-name-input" placeholder="Nom du joueur" style="width:130px;max-width:100%;"></td>
    <td>—</td>
    <td><input type="number" step="0.5" class="input line-input" value="20.5" style="width:60px;"></td>
    <td><input type="number" step="0.01" class="input odd-over-input" value="1.85" style="width:58px;"></td>
    <td><input type="number" step="0.01" class="input odd-under-input" value="1.85" style="width:58px;"></td>
    <td style="color:var(--text-3);">—</td>
    <td><button type="button" class="btn btn-ghost" onclick="this.closest('tr').remove()" style="padding:4px 8px;">✕</button></td>
  `;
  tbody.appendChild(tr);
}

function setupOCR() {
  const dropzone = document.getElementById('ocr-dropzone');
  const fileInput = document.getElementById('ocr-file-input');

  dropzone.addEventListener('dragover', e => { e.preventDefault(); dropzone.classList.add('drag'); });
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('drag'));
  dropzone.addEventListener('drop', e => {
    e.preventDefault();
    dropzone.classList.remove('drag');
    if (e.dataTransfer.files?.[0]) handleImageFile(e.dataTransfer.files[0]);
  });
  fileInput.addEventListener('change', e => {
    if (e.target.files?.[0]) handleImageFile(e.target.files[0]);
  });
}

function handleImageFile(file) {
  const reader = new FileReader();
  reader.onload = e => {
    document.getElementById('ocr-image-preview').src = e.target.result;
    document.getElementById('ocr-image-preview-container').style.display = 'block';
  };
  reader.readAsDataURL(file);
  processOCRImage(file);
}

function preprocessImageForOCR(fileOrUrl) {
  return new Promise(resolve => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const scale = img.width < 1200 ? 2 : 1.5;
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const d = imgData.data;
      let sumLum = 0;
      for (let i = 0; i < d.length; i += 16) sumLum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      const isDark = (sumLum / (d.length / 16)) < 100;

      for (let i = 0; i < d.length; i += 4) {
        let gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        if (isDark) gray = 255 - gray;
        d[i] = d[i + 1] = d[i + 2] = gray;
      }
      ctx.putImageData(imgData, 0, 0);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => resolve(fileOrUrl);

    if (fileOrUrl instanceof File || fileOrUrl instanceof Blob) {
      const r = new FileReader();
      r.onload = e => { img.src = e.target.result; };
      r.readAsDataURL(fileOrUrl);
    } else {
      img.src = fileOrUrl;
    }
  });
}

function reconstructVisualRowsFromTesseract(data) {
  const words = data?.words;
  if (!Array.isArray(words) || words.length === 0) {
    return (data?.text || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  }
  const valid = words
    .filter(w => w.text?.trim() && w.bbox)
    .map(w => ({ text: w.text.trim(), x0: w.bbox.x0, yCenter: (w.bbox.y0 + w.bbox.y1) / 2, height: Math.max(10, w.bbox.y1 - w.bbox.y0) }))
    .sort((a, b) => a.yCenter - b.yCenter);

  const rows = [];
  for (const w of valid) {
    const tol = Math.max(12, w.height * 0.65);
    const row = rows.find(r => Math.abs(r.yCenter - w.yCenter) <= tol);
    if (row) {
      row.words.push(w);
      row.yCenter = (row.yCenter * (row.words.length - 1) + w.yCenter) / row.words.length;
    } else {
      rows.push({ yCenter: w.yCenter, words: [w] });
    }
  }
  return rows.sort((a, b) => a.yCenter - b.yCenter).map(r => r.words.sort((a, b) => a.x0 - b.x0).map(w => w.text).join(' ').trim()).filter(Boolean);
}

async function processOCRImage(fileOrUrl) {
  const prog = document.getElementById('ocr-progress-container');
  const bar = document.getElementById('ocr-progress-bar');
  const status = document.getElementById('ocr-status-text');
  const pctText = document.getElementById('ocr-percent-text');

  prog.style.display = 'block';
  bar.style.width = '10%';
  pctText.textContent = '10%';
  status.textContent = 'Préparation…';

  try {
    const enhanced = await preprocessImageForOCR(fileOrUrl);
    const result = await Tesseract.recognize(enhanced, 'fra+eng', {
      logger: m => {
        if (m.status === 'recognizing text') {
          const pct = Math.round((m.progress || 0) * 100);
          bar.style.width = `${pct}%`;
          pctText.textContent = `${pct}%`;
          status.textContent = 'Transcription…';
        }
      }
    });

    const structuredText = reconstructVisualRowsFromTesseract(result.data).join('\n');
    document.getElementById('ocr-raw-textarea').value = structuredText;
    document.getElementById('ocr-raw-toggle-wrap').style.display = 'block';

    const eligibles = parseOCRIntoEligiblePlayers(structuredText);
    buildCalibrationFromEligible(eligibles);

    setTimeout(() => { prog.style.display = 'none'; }, 400);
  } catch (err) {
    console.error('Erreur OCR:', err);
    status.textContent = 'Erreur OCR : ' + err.message;
  }
}

function parseOCRIntoEligiblePlayers(rawText) {
  if (!rawText || !rawText.trim()) return [];

  const lines = rawText.split(/\r?\n/).map(l => l.replace(/[|•·]/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
  const UI_NOISE = /\b(plus\s*de|moins\s*de|over|under|performance|points|rebonds|passes|joueur|ligne|cote|total|pari|paris|cette\s*nuit|statistiques|pts|reb|ast|pra|afficher|masquer|mise|gain|retirer|action)\b/gi;
  const knownPlayers = state.prePicks.map(p => ({ name: p.playerName, team: p.team }));

  function resolveKnown(rawName) {
    const clean = rawName.toLowerCase().replace(/[^a-zà-ÿ.\s-]/g, ' ').trim();
    if (!clean || clean.length < 3) return null;
    for (const kp of knownPlayers) {
      const parts = kp.name.toLowerCase().split(/\s+/);
      const first = parts[0], last = parts[parts.length - 1];
      if (clean.includes(kp.name.toLowerCase())) return kp;
      if (last.length >= 4 && new RegExp(`\\b${last}\\b`, 'i').test(clean)) {
        if (clean.includes(first) || new RegExp(`\\b${first[0]}[.]?\\s+${last}\\b`, 'i').test(clean)) return kp;
        if (knownPlayers.filter(x => x.name.toLowerCase().endsWith(last)).length === 1) return kp;
      }
    }
    return null;
  }

  function cleanName(text) {
    const stripped = text.replace(UI_NOISE, ' ').replace(/\b\d+[.,]\d+\b/g, ' ').replace(/\b\d+\b/g, ' ').replace(/[+\-():/.,_@#$%^&*=[\]{}]/g, ' ').replace(/\s+/g, ' ').trim();
    return stripped.split(' ').filter(w => /^[A-Za-zÀ-ÿ'-]{1,25}$/.test(w)).join(' ').trim();
  }

  function extractLineAndOdds(text) {
    const halves = [], odds = [];
    let m;
    const hRx = /\b(\d{1,2}[.,]5)\b/g;
    while ((m = hRx.exec(text)) !== null) {
      const v = parseFloat(m[1].replace(',', '.'));
      if (v >= 4.5 && v <= 79.5) halves.push({ val: v, idx: m.index });
    }
    const oRx = /\b([1-9][.,]\d{2})\b/g;
    while ((m = oRx.exec(text)) !== null) {
      const v = parseFloat(m[1].replace(',', '.'));
      if (v >= 1.05 && v <= 9.99) odds.push({ val: v, idx: m.index });
    }
    return { halves, odds };
  }

  const extracted = [];
  const consumed = new Set();

  for (let i = 0; i < lines.length; i++) {
    if (consumed.has(i)) continue;
    const { halves, odds } = extractLineAndOdds(lines[i]);
    if (halves.length === 0) continue;

    let nameCand = cleanName(lines[i].slice(0, halves[0].idx));
    let blockText = lines[i];

    if (!nameCand && i > 0 && !consumed.has(i - 1) && extractLineAndOdds(lines[i - 1]).halves.length === 0) {
      nameCand = cleanName(lines[i - 1]);
    }

    let blockOdds = odds;
    if (blockOdds.length < 2 && (i + 1) < lines.length) {
      const next = extractLineAndOdds(lines[i + 1]);
      const sameHalfUnder = next.halves.length > 0 && next.halves[0].val === halves[0].val && /(moins|under|-)/i.test(lines[i + 1]) && !cleanName(lines[i + 1].slice(0, next.halves[0].idx));
      if ((next.halves.length === 0 || sameHalfUnder) && next.odds.length > 0) {
        blockOdds = [...blockOdds, ...next.odds];
        blockText += ' ' + lines[i + 1];
        consumed.add(i + 1);
      }
    }

    const known = resolveKnown(nameCand || lines[i]);
    const oddOver = blockOdds[0] ? blockOdds[0].val : 1.85;
    const oddUnder = blockOdds[1] ? blockOdds[1].val : (blockOdds[0] && /(moins|under|-)/i.test(blockText) && !/(plus|over|\+)/i.test(blockText) ? blockOdds[0].val : 1.85);

    extracted.push({
      name: known ? known.name : (nameCand || `Joueur #${extracted.length + 1}`),
      team: known ? known.team : (state.currentMatch?.homeTeam || 'NBA'),
      line: halves[0].val,
      oddOver,
      oddUnder
    });
    consumed.add(i);
  }

  return extracted;
}

// ============================================================
// ÉTAPE 3 : PICKS RETENUS (TICKETS PREMIUM + ANNEAU SVG)
// ============================================================
async function handleImportBetclic() {
  if (!state.currentMatchId) return;
  const btn = document.getElementById('btn-import-betclic');
  const prevText = btn ? btn.textContent : '';
  if (btn) {
    btn.disabled = true;
    btn.textContent = '⏳ Chargement Betclic…';
  }
  try {
    const res = await fetch(`/api/matches/${state.currentMatchId}/betclic-lines`);
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Erreur Betclic');
    if (!data.found || !data.players || data.players.length === 0) {
      alert(data.message || 'Aucune ligne PRA trouvée sur Betclic.ci pour ce match.');
      return;
    }
    const mapped = data.players.map(p => ({
      name: p.name,
      team: state.currentMatch?.homeTeam || 'NBA',
      line: p.line,
      oddOver: p.oddOver,
      oddUnder: p.oddUnder
    }));
    buildCalibrationFromEligible(mapped);
    const statusBanner = document.getElementById('betclic-import-status');
    if (statusBanner) {
      const hhmm = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
      statusBanner.style.display = 'block';
      statusBanner.textContent = `✅ ${mapped.length} joueurs importés depuis Betclic.ci à ${hhmm}`;
    }
  } catch (err) {
    alert('Erreur import Betclic.ci : ' + err.message);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = prevText;
    }
  }
}

async function handleComputeTop5() {
  if (!state.currentMatchId) return;

  const rows = document.querySelectorAll('#calibration-tbody tr');
  const payload = [];
  rows.forEach(row => {
    const name = row.querySelector('.player-name-input')?.value.trim();
    const line = parseFloat(row.querySelector('.line-input')?.value);
    const oddOver = parseFloat(row.querySelector('.odd-over-input')?.value);
    const oddUnder = parseFloat(row.querySelector('.odd-under-input')?.value);
    if (name && !isNaN(line)) {
      payload.push({ name, line, oddOver: isNaN(oddOver) ? 1.85 : oddOver, oddUnder: isNaN(oddUnder) ? 1.85 : oddUnder });
    }
  });

  if (payload.length === 0) {
    alert('Ajoutez ou importez au moins un joueur.');
    return;
  }

  try {
    const res = await fetch(`/api/matches/${state.currentMatchId}/top5`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ players: payload })
    });
    const result = await res.json();
    state.top5 = result.picks || [];
    state.top5Others = result.others || [];
    renderTop5Cards(state.top5, state.top5Others);
    switchTab('tab-top5');
  } catch (err) {
    alert('Erreur calcul: ' + err.message);
  }
}

async function handleResetCalibration(goBackToStep2 = false) {
  if (!state.currentMatchId) return;
  try {
    const res = await fetch(`/api/matches/${state.currentMatchId}/lines`, { method: 'DELETE' });
    const result = await res.json();
    if (!result.success) throw new Error(result.error || 'Échec réinitialisation');

    resetCalibrationEmpty();
    const fileInput = document.getElementById('ocr-file-input');
    if (fileInput) fileInput.value = '';
    const previewWrap = document.getElementById('ocr-image-preview-container');
    if (previewWrap) previewWrap.style.display = 'none';
    const previewImg = document.getElementById('ocr-image-preview');
    if (previewImg) previewImg.src = '';
    const rawWrap = document.getElementById('ocr-raw-toggle-wrap');
    if (rawWrap) rawWrap.style.display = 'none';
    const rawBox = document.getElementById('ocr-raw-box');
    if (rawBox) rawBox.style.display = 'none';
    const rawText = document.getElementById('ocr-raw-textarea');
    if (rawText) rawText.value = '';

    state.top5 = [];
    state.top5Others = [];
    renderTop5Cards([], []);
    if (goBackToStep2) switchTab('tab-phase-b');
  } catch (err) {
    alert('Erreur réinitialisation: ' + err.message);
  }
}

function renderTop5Cards(picks, others = []) {
  const container = document.getElementById('top5-container');
  container.innerHTML = '';

  const othersAcc = document.getElementById('top5-others-acc');
  const othersTbody = document.getElementById('top5-others-tbody');
  const othersCount = document.getElementById('top5-others-count');

  if (othersAcc && othersTbody && othersCount) {
    othersTbody.innerHTML = '';
    if (others && others.length > 0) {
      othersAcc.style.display = 'block';
      othersCount.textContent = others.length;
      others.forEach(o => {
        const isOver = o.side === 'OVER';
        const pct = Math.max(0, Math.min(100, o.probability || 0));
        const tr = document.createElement('tr');
        const cBtn = state.currentMatch ? makeCouponBtnHtml({
          playerName: o.playerName,
          team: o.team,
          homeTeam: state.currentMatch.homeTeam,
          awayTeam: state.currentMatch.awayTeam,
          side: o.side,
          line: o.line,
          odd: o.odd || 1.85
        }) : '';
        tr.innerHTML = `
          <td data-label="Joueur">
            <div class="player-cell">
              <span class="team-tag">${getTeamAbbr(o.team)}</span>
              <div>
                <strong>${o.playerName}</strong>
                <div style="font-size:0.72rem;color:var(--text-3);">${o.isStarter ? 'Titulaire' : 'Banc'}</div>
              </div>
            </div>
          </td>
          <td data-label="Tendance"><strong class="${isOver ? 'side-over' : 'side-under'}">${isOver ? 'PLUS' : 'MOINS'} ${o.line}</strong></td>
          <td data-label="Cote">${o.odd || 1.85}</td>
          <td data-label="Moy. PRA"><strong>${o.praAvg ?? '-'}</strong></td>
          <td data-label="Confiance">
            <div class="conf-gauge">
              <div class="conf-bar"><div class="conf-fill" style="width:${pct}%"></div></div>
              <strong>${pct}%</strong>
            </div>
          </td>
          <td data-label="Motif & Analyse" class="col-full">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;">
              <div>
                <span class="badge badge-orange" style="margin-bottom:3px;">${o.exclusionReason || 'Non retenu'}</span>
                <div style="font-size:0.75rem;color:var(--text-3);">${(o.reasons || []).slice(0, 2).join(' • ')}</div>
              </div>
              ${cBtn}
            </div>
          </td>
        `;
        othersTbody.appendChild(tr);
      });
    } else {
      othersAcc.style.display = 'none';
    }
  }

  const allBtn = document.getElementById('btn-add-all-top5');
  if (allBtn) allBtn.style.display = (picks && picks.length > 0) ? 'inline-flex' : 'none';

  if (!picks || picks.length === 0) {
    container.innerHTML = `<div class="empty" style="grid-column:1/-1;">Aucun joueur ne remplit les critères stricts (Étape 1 ∩ Étape 2, non blessé, ligne ≤ 30, écart logique suffisant).</div>`;
    return;
  }

  const medals = { 1: '🥇', 2: '🥈', 3: '🥉', 4: '4', 5: '5' };
  const circ = 2 * Math.PI * 22;

  picks.forEach(p => {
    const isOver = p.side === 'OVER';
    const pct = Math.max(0, Math.min(100, p.probability || 0));
    const offset = circ - (pct / 100) * circ;

    const card = document.createElement('div');
    card.className = `pick-card rank-${p.rank}`;

    const flagsHtml = (p.flags || []).map(f => {
      const t = FLAG_LABELS[f];
      return t ? `<span class="badge ${t.cls}">${t.label}</span>` : '';
    }).join(' ');

    card.innerHTML = `
      <div class="pick-head">
        <div class="player-cell">
          <span class="team-tag">${getTeamAbbr(p.team)}</span>
          <div>
            <div class="pick-name">${p.playerName}</div>
            <div class="pick-meta">${p.isStarter ? 'Titulaire' : 'Banc'} • Moy. ${p.praAvg}</div>
          </div>
        </div>
        <div class="pick-rank">${medals[p.rank] || p.rank}</div>
      </div>

      <div class="pick-bet-box">
        <div>
          <span class="pick-side-pill ${isOver ? 'over' : 'under'}">${isOver ? '▲ PLUS DE' : '▼ MOINS DE'} ${p.line}</span>
          <div style="font-size:0.78rem;color:var(--text-2);margin-top:6px;">Cote Bookmaker <strong style="color:var(--gold);">${p.odd}</strong></div>
        </div>
        <div class="ring-wrap">
          <svg viewBox="0 0 54 54">
            <circle class="ring-bg" cx="27" cy="27" r="22"></circle>
            <circle class="ring-fg" cx="27" cy="27" r="22" stroke-dasharray="${circ}" stroke-dashoffset="${offset}"></circle>
          </svg>
          <span class="ring-val">${pct}%</span>
        </div>
      </div>

      <ul class="pick-reasons">${(p.reasons || []).map(r => `<li>${r}</li>`).join('')}</ul>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-top:auto;">
        <div style="display:flex;gap:5px;flex-wrap:wrap;">${flagsHtml}</div>
        ${state.currentMatch ? makeCouponBtnHtml({
          playerName: p.playerName,
          team: p.team,
          homeTeam: state.currentMatch.homeTeam,
          awayTeam: state.currentMatch.awayTeam,
          side: p.side,
          line: p.line,
          odd: p.odd || 1.85
        }, true) : ''}
      </div>
    `;
    container.appendChild(card);
  });
}

// ============================================================
// ÉTAPE 4 : RÉSULTATS EN TEMPS RÉEL (AVEC BARRE DE PROGRESSION)
// ============================================================
async function refreshLiveResults() {
  if (!state.currentMatchId) return;

  try {
    const res = await fetch(`/api/matches/${state.currentMatchId}/live-results`);
    const data = await res.json();
    if (!data.success) return;

    const g = data.game;
    const statusText = g.state === 'in'
      ? `EN DIRECT • ${g.detail}`
      : (g.state === 'post' ? `TERMINÉ • ${g.detail}` : `À VENIR • ${g.detail}`);

    const liveItems = data.items || [];
    const wonLiveCount = liveItems.filter(i => i.status === 'won' || i.status === 'live_won').length;
    const lostLiveCount = liveItems.filter(i => i.status === 'lost' || i.status === 'live_lost').length;
    const summaryNote = liveItems.length > 0 && g.state !== 'pre'
      ? ` • ${wonLiveCount}/${liveItems.length} validés${lostLiveCount > 0 ? `, ${lostLiveCount} perdu(s)` : ''}`
      : '';
    document.getElementById('live-status-text').textContent = statusText + summaryNote;
    document.getElementById('live-score-display').textContent =
      `${g.homeTeam} ${g.homeScore} — ${g.awayScore} ${g.awayTeam}`;

    const tbody = document.getElementById('live-tbody');
    tbody.innerHTML = '';

    if (liveItems.length === 0) {
      tbody.innerHTML = `<tr><td colspan="9" class="empty">Aucun pick retenu à suivre pour ce match.</td></tr>`;
      return;
    }

    liveItems.forEach(item => {
      const tr = document.createElement('tr');
      const isOver = item.side === 'OVER';
      const isDnp = Boolean(item.didNotPlay);
      if (isDnp) tr.style.cssText = 'opacity:0.5;filter:grayscale(0.7);';
      const pct = isDnp ? 0 : Math.min(100, Math.round(((item.actualPra || 0) / (item.line || 1)) * 100));

      const statusKey = `${state.currentMatchId}__${item.playerName}`;
      const prevStatus = state.liveLastStatus[statusKey];
      if (!isDnp && prevStatus !== item.status) {
        if (item.status === 'live_won' || item.status === 'won') {
          showFlashToast('win', `🎉 ${item.playerName} • Objectif atteint !`, `${isOver ? 'PLUS' : 'MOINS'} ${item.line} → PRA ${item.actualPra}`);
        } else if (item.status === 'live_lost' || item.status === 'lost') {
          showFlashToast('loss', `❌ ${item.playerName} • Pari perdu`, `${isOver ? 'PLUS' : 'MOINS'} ${item.line} → PRA ${item.actualPra}`);
        }
      }
      state.liveLastStatus[statusKey] = item.status;

      let badgeHtml = `<span class="badge badge-purple">En attente</span>`;
      if (isDnp) {
        badgeHtml = `<span class="badge" style="background:rgba(148,163,184,0.14);color:var(--text-2);">⚪ ${item.dnpReason || "N'a pas joué (DNP)"}</span>`;
      } else if (item.status === 'won' || item.status === 'live_won') {
        badgeHtml = `<span class="badge badge-green">✓ GAGNÉ (${item.actualPra})</span>`;
      } else if (item.status === 'lost' || item.status === 'live_lost') {
        badgeHtml = `<span class="badge badge-red">✗ PERDU (${item.actualPra})</span>`;
      } else if (item.status === 'void') {
        badgeHtml = `<span class="badge badge-gold">⚖️ NUL (${item.actualPra})</span>`;
      } else if (item.status === 'live_ongoing') {
        const diff = isOver
          ? `Reste ${(item.line - item.actualPra + 0.5).toFixed(1)}`
          : `Marge ${(item.line - item.actualPra).toFixed(1)}`;
        const proj = item.minutes >= 4 ? ` • Proj. ~${Math.round((item.actualPra / item.minutes) * 34)}` : '';
        badgeHtml = `<span class="badge badge-orange">⏳ ${diff}${proj}</span>`;
      }

      tr.innerHTML = `
        <td data-label="Joueur"><div class="player-cell"><span class="team-tag">${getTeamAbbr(item.team)}</span><strong>${item.playerName}</strong></div></td>
        <td data-label="Pari"><strong class="${isOver ? 'side-over' : 'side-under'}">${isOver ? 'PLUS' : 'MOINS'}</strong></td>
        <td data-label="Ligne"><strong>${item.line}</strong></td>
        <td data-label="Min" style="color:var(--text-2);">${isDnp ? '—' : `${item.minutes}m`}</td>
        <td data-label="PTS">${isDnp ? '—' : item.points}</td>
        <td data-label="REB">${isDnp ? '—' : item.rebounds}</td>
        <td data-label="AST">${isDnp ? '—' : item.assists}</td>
        <td data-label="PRA Live">
          <strong style="font-size:1rem;color:${isDnp ? 'var(--text-3)' : 'var(--accent)'};">${isDnp ? 'DNP' : item.actualPra}</strong>
          <div class="live-prog-bar"><div class="live-prog-fill" style="width:${pct}%"></div></div>
        </td>
        <td data-label="Statut" class="col-full">${badgeHtml}</td>
      `;
      tbody.appendChild(tr);
    });
  } catch (err) {
    console.error('Erreur live results:', err);
  }
}

function showFlashToast(type, title, subtitle) {
  const stack = document.getElementById('flash-toast-stack');
  if (stack) {
    const toast = document.createElement('div');
    toast.className = `flash-toast ${type}`;
    toast.innerHTML = `<div class="flash-toast-title">${title}</div><div class="flash-toast-sub">${subtitle}</div>`;
    stack.appendChild(toast);
    setTimeout(() => {
      toast.style.transition = 'opacity 0.3s ease';
      toast.style.opacity = '0';
      setTimeout(() => toast.remove(), 320);
    }, 5500);
  }
  if ('Notification' in window && Notification.permission === 'granted') {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.ready
        .then(reg => reg.showNotification(title, { body: subtitle, icon: '/icon-192.png', badge: '/icon-180.png' }))
        .catch(() => { try { new Notification(title, { body: subtitle, icon: '/icon-192.png' }); } catch (_) {} });
    } else {
      try { new Notification(title, { body: subtitle, icon: '/icon-192.png' }); } catch (_) {}
    }
  }
}

// ============================================================
// ÉTAPE 5 : HISTORIQUE (KPIs GLOBAUX + ACCORDÉONS DATE -> MATCH)
// ============================================================
async function loadHistory(silent = false) {
  const container = document.getElementById('history-container');
  const kpiStrip = document.getElementById('history-kpis');
  if (!silent) {
    container.innerHTML = `<div class="empty">Chargement de l'historique…</div>`;
    kpiStrip.style.display = 'none';
  }

  try {
    const res = await fetch('/api/matches/history');
    const data = await res.json();
    const list = data.data || [];
    state.historyData = list;

    if (list.length === 0) {
      container.innerHTML = `<div class="empty">Aucun match validé dans l'historique pour le moment.</div>`;
      return;
    }

    // KPIs globaux + ROI simulé à 1u
    const allWon = list.reduce((a, m) => a + (m.summary?.won || 0), 0);
    const allLost = list.reduce((a, m) => a + (m.summary?.lost || 0), 0);
    const allSettled = allWon + allLost;
    const globalRate = allSettled > 0 ? Math.round((allWon / allSettled) * 100) : 0;
    let netUnits = 0;
    list.forEach(m => {
      (m.picks || []).forEach(p => {
        if (p.didNotPlay || p.outcome === 'void') return;
        if (p.outcome === 'won') netUnits += ((Number(p.odd) || 1.85) - 1);
        else if (p.outcome === 'lost') netUnits -= 1;
      });
    });
    const roiSign = netUnits >= 0 ? '+' : '';
    const roiColor = netUnits >= 0 ? 'var(--green)' : 'var(--red)';

    kpiStrip.style.display = 'grid';
    kpiStrip.innerHTML = `
      <div class="kpi-card"><span class="kpi-label">Matchs</span><span class="kpi-val">${list.length}</span></div>
      <div class="kpi-card"><span class="kpi-label">Picks gagnés</span><span class="kpi-val" style="color:var(--green);">${allWon} / ${allSettled}</span></div>
      <div class="kpi-card"><span class="kpi-label">Réussite</span><span class="kpi-val" style="color:var(--accent);">${globalRate}%</span></div>
      <div class="kpi-card"><span class="kpi-label">Bilan (1u/pick)</span><span class="kpi-val" style="color:${roiColor};">${roiSign}${netUnits.toFixed(2)} u</span></div>
    `;

    renderHistoryList();
  } catch (err) {
    console.error('Erreur historique:', err);
    container.innerHTML = `<div class="empty">Erreur lors du chargement de l'historique.</div>`;
  }
}

function renderHistoryList() {
  const container = document.getElementById('history-container');
  const rawList = state.historyData || [];
  if (rawList.length === 0) return;

  const openKeys = new Set(
    Array.from(container.querySelectorAll('.acc-open[data-acc-key]')).map(el => el.dataset.accKey)
  );

  const hf = state.historyFilter || 'ALL';
  const hq = state.historySearch || '';

  const matchPickFilter = p => {
    if (hq && !p.playerName.toLowerCase().includes(hq)) return false;
    if (hf === 'ALL') return true;
    if (hf === 'won') return p.outcome === 'won';
    if (hf === 'lost') return p.outcome === 'lost';
    if (hf === 'pending') return !p.outcome || p.outcome === 'pending' || p.outcome.startsWith('live_');
    return true;
  };

  const list = rawList
    .map(m => {
      const teamHit = hq && (`${m.homeTeam} ${m.awayTeam}`.toLowerCase().includes(hq));
      const filteredPicks = (m.picks || []).filter(p => teamHit ? (hf === 'ALL' || matchPickFilter({ ...p, playerName: p.playerName })) : matchPickFilter(p));
      const filteredOthers = (m.otherLines || []).filter(p => teamHit ? (hf === 'ALL' || matchPickFilter({ ...p, playerName: p.playerName })) : matchPickFilter(p));
      return { ...m, picks: filteredPicks, otherLines: filteredOthers };
    })
    .filter(m => m.picks.length > 0 || m.otherLines.length > 0);

  if (list.length === 0) {
    container.innerHTML = `<div class="empty">Aucun résultat pour ce filtre.</div>`;
    return;
  }

  // Grouper par date
  const byDate = {};
  list.forEach(item => {
    const d = item.matchDate ? new Date(item.matchDate) : new Date();
    const key = d.toISOString().slice(0, 10);
    if (!byDate[key]) {
      const label = d.toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
      byDate[key] = { label: label.charAt(0).toUpperCase() + label.slice(1), items: [] };
    }
    byDate[key].items.push(item);
  });

  container.innerHTML = '';
  const sortedDates = Object.keys(byDate).sort().reverse();

  sortedDates.forEach((dateKey, dateIdx) => {
    const group = byDate[dateKey];
    const totalWon   = group.items.reduce((acc, m) => acc + (m.summary?.won || 0), 0);
    const totalLost  = group.items.reduce((acc, m) => acc + (m.summary?.lost || 0), 0);
    const settled    = totalWon + totalLost;
    const dayPct     = settled > 0 ? Math.round((totalWon / settled) * 100) : null;

    const dayBadge = dayPct != null
      ? `<span class="badge ${totalWon >= Math.ceil(settled / 2) ? 'badge-green' : 'badge-red'}">${totalWon}/${settled} (${dayPct}%)</span>`
      : `<span class="badge badge-orange">${group.items.length} match${group.items.length > 1 ? 's' : ''}</span>`;

    const isOpenDate = openKeys.has(`d:${dateKey}`) || (openKeys.size === 0 && dateIdx === 0) || Boolean(hq) || hf !== 'ALL';
    const dateAcc = document.createElement('div');
    dateAcc.className = 'acc-date' + (isOpenDate ? ' acc-open' : '');
    dateAcc.dataset.accKey = `d:${dateKey}`;

    const dateHead = document.createElement('button');
    dateHead.type = 'button';
    dateHead.className = 'acc-date-head';
    dateHead.innerHTML = `
      <div class="acc-left">
        <span class="acc-chevron">▶</span>
        <span>📅 ${group.label}</span>
      </div>
      <div class="acc-right">${dayBadge}</div>
    `;
    dateHead.addEventListener('click', () => dateAcc.classList.toggle('acc-open'));

    const dateBody = document.createElement('div');
    dateBody.className = 'acc-date-body';

      group.items.forEach(item => {
        const s = item.summary || {};
        const timeStr = item.matchDate
          ? new Date(item.matchDate).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
          : '';
        const settledMatch = (s.won || 0) + (s.lost || 0);
        const allDnp = item.statusPhase === 'settled' && item.picks.length > 0 && item.picks.every(p => p.didNotPlay || p.outcome === 'void');
        const winBadge = item.liveGame?.state === 'in'
          ? `<span class="badge badge-red">🔴 LIVE ${item.liveGame.homeScore}-${item.liveGame.awayScore} (${item.liveGame.detail})</span>`
          : (s.winRate != null
            ? `<span class="badge ${s.won >= Math.ceil(settledMatch / 2) ? 'badge-green' : 'badge-red'}">${s.won}/${settledMatch} Gagnés (${s.winRate}%)</span>`
            : (allDnp
              ? `<span class="badge" style="background:rgba(148,163,184,0.14);color:var(--text-2);">⚪ Annulé (DNP)</span>`
              : `<span class="badge badge-orange">En attente</span>`));

        const formatPickRow = p => {
          const isOver = p.side === 'OVER';
          const isDnp = Boolean(p.didNotPlay);
          let outHtml = `<span class="badge badge-purple">En attente</span>`;
          if (isDnp) {
            outHtml = `<span class="badge" style="background:rgba(148,163,184,0.14);color:var(--text-2);">⚪ ${p.dnpReason || "N'a pas joué (DNP)"}</span>`;
          } else if (p.outcome === 'won') outHtml = `<span class="badge badge-green">✓ GAGNÉ (${p.actualPra ?? '-'})</span>`;
          else if (p.outcome === 'lost') outHtml = `<span class="badge badge-red">✗ PERDU (${p.actualPra ?? '-'})</span>`;
          else if (p.outcome === 'void') outHtml = `<span class="badge badge-gold">⚖️ NUL (${p.actualPra ?? '-'})</span>`;
          else if (p.outcome === 'live_won') outHtml = `<span class="badge badge-green">🟢 EN COURS ✓ (${p.actualPra ?? 0})</span>`;
          else if (p.outcome === 'live_lost') outHtml = `<span class="badge badge-red">🔴 EN COURS ✗ (${p.actualPra ?? 0})</span>`;
          else if (p.outcome === 'live_ongoing') outHtml = `<span class="badge badge-orange">⏳ LIVE (${p.actualPra ?? 0})</span>`;

          const hasReasons = Array.isArray(p.reasons) && p.reasons.length > 0;
          const whyBtn = hasReasons
            ? `<button type="button" class="btn btn-ghost" onclick="this.closest('tr').nextElementSibling?.classList.toggle('open')" title="Voir pourquoi ce choix" style="padding:1px 6px;font-size:0.7rem;margin-left:5px;border-radius:999px;">ℹ️</button>`
            : '';
          const whyRow = hasReasons
            ? `<tr class="hist-why-row"><td colspan="5"><ul class="hist-why-list">${p.reasons.map(r => `<li>${r}</li>`).join('')}</ul></td></tr>`
            : '';

          const cBtn = makeCouponBtnHtml({
            playerName: p.playerName,
            team: p.team,
            homeTeam: item.homeTeam,
            awayTeam: item.awayTeam,
            side: p.side,
            line: p.line,
            odd: p.odd || 1.85
          });

          return `
            <tr${isDnp ? ' style="opacity:0.5;filter:grayscale(0.7);"' : ''}>
              <td data-label="Joueur"><div class="player-cell"><span class="team-tag">${getTeamAbbr(p.team)}</span><strong>${p.playerName}</strong></div></td>
              <td data-label="Pari"><strong class="${isOver ? 'side-over' : 'side-under'}">${isOver ? 'PLUS' : 'MOINS'} ${p.line}</strong></td>
              <td data-label="Cote">${p.odd || 1.85}</td>
              <td data-label="Confiance"><strong>${p.probability != null ? p.probability : '-'}%</strong>${whyBtn}</td>
              <td data-label="Résultat" class="col-full"><div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">${outHtml}${cBtn}</div></td>
            </tr>${whyRow}
          `;
        };

        const rowsHtml = item.picks.map(formatPickRow).join('');
        const others = item.otherLines || [];
        const otherWon = others.filter(o => o.outcome === 'won').length;
        const otherSettled = others.filter(o => o.outcome === 'won' || o.outcome === 'lost').length;
        const othersHtml = others.length > 0 ? `
          <div class="acc-match ${openKeys.has(`o:${item.matchId}`) ? 'acc-open' : ''}" data-acc-key="o:${item.matchId}" style="margin:10px 12px 12px;border-style:dashed;">
            <button type="button" class="acc-match-head" onclick="this.parentElement.classList.toggle('acc-open')" style="font-size:0.82rem;color:var(--text-2);">
              <div style="display:flex;align-items:center;gap:8px;">
                <span class="acc-chevron">▶</span>
                <span>📋 Autres joueurs de la capture (${others.length})</span>
              </div>
              <div>${otherSettled > 0 ? `<span class="badge badge-blue">${otherWon}/${otherSettled} (${Math.round((otherWon / otherSettled) * 100)}%)</span>` : ''}</div>
            </button>
            <div class="acc-match-body">
              <div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Joueur</th>
                      <th>Tendance</th>
                      <th>Cote</th>
                      <th>Confiance</th>
                      <th>Résultat</th>
                    </tr>
                  </thead>
                  <tbody>${others.map(formatPickRow).join('')}</tbody>
                </table>
              </div>
            </div>
          </div>
        ` : '';

        const matchAcc = document.createElement('div');
        matchAcc.className = 'acc-match' + (openKeys.has(`m:${item.matchId}`) ? ' acc-open' : '');
        matchAcc.dataset.accKey = `m:${item.matchId}`;

        const matchHead = document.createElement('button');
        matchHead.type = 'button';
        matchHead.className = 'acc-match-head';
        matchHead.innerHTML = `
          <div style="display:flex;align-items:center;gap:8px;">
            <span class="acc-chevron">▶</span>
            <span>${item.homeTeam} vs ${item.awayTeam}</span>
            <span style="color:var(--text-3);font-size:0.76rem;font-weight:500;">${timeStr}</span>
          </div>
          <div>${winBadge}</div>
        `;
        matchHead.addEventListener('click', () => matchAcc.classList.toggle('acc-open'));

        const matchBody = document.createElement('div');
        matchBody.className = 'acc-match-body';
        matchBody.innerHTML = `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Joueur</th>
                  <th>Pari</th>
                  <th>Cote</th>
                  <th>Confiance</th>
                  <th>Résultat</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>
          ${othersHtml}
        `;

        matchAcc.appendChild(matchHead);
        matchAcc.appendChild(matchBody);
        dateBody.appendChild(matchAcc);
      });

      dateAcc.appendChild(dateHead);
      dateAcc.appendChild(dateBody);
      container.appendChild(dateAcc);
    });
}

// ============================================================
// COUPON BETCLIC.CI (PANIER + GÉNÉRATION LIEN PARTAGÉ)
// ============================================================
function getCouponKey(item) {
  return `${item.homeTeam}__${item.awayTeam}__${item.playerName}`.toLowerCase();
}

function saveCoupon() {
  try { localStorage.setItem('nba_perflab_coupon', JSON.stringify(state.coupon)); } catch (_) {}
}

function makeCouponBtnHtml(item, withLabel = false) {
  const key = getCouponKey(item);
  const inCart = state.coupon.some(c => c.key === key);
  const payload = encodeURIComponent(JSON.stringify(item));
  const label = inCart ? (withLabel ? '✓ Dans le coupon' : '✓') : (withLabel ? '➕ Coupon' : '➕');
  return `<button type="button" class="btn btn-ghost js-coupon-btn ${inCart ? 'btn-coupon-added' : ''}" data-coupon-key="${key.replace(/"/g, '&quot;')}" data-coupon-label="${withLabel ? '1' : '0'}" onclick="toggleCouponSelection(decodeURIComponent('${payload}'))" title="Ajouter / retirer du coupon Betclic.ci" style="padding:${withLabel ? '5px 10px' : '2px 8px'};font-size:0.74rem;">${label}</button>`;
}

window.toggleCouponSelection = function(rawJson) {
  const item = JSON.parse(rawJson);
  const key = getCouponKey(item);
  const idx = state.coupon.findIndex(c => c.key === key);
  if (idx >= 0) {
    state.coupon.splice(idx, 1);
  } else {
    state.coupon.push({ ...item, key });
  }
  saveCoupon();
  const resBox = document.getElementById('coupon-result-box');
  if (resBox) resBox.style.display = 'none';
  renderCouponBar();
  refreshCouponButtons();
};

function refreshCouponButtons() {
  const keys = new Set(state.coupon.map(c => c.key));
  document.querySelectorAll('.js-coupon-btn').forEach(btn => {
    const k = btn.dataset.couponKey;
    const withLabel = btn.dataset.couponLabel === '1';
    const inCart = keys.has(k);
    btn.classList.toggle('btn-coupon-added', inCart);
    btn.textContent = inCart ? (withLabel ? '✓ Dans le coupon' : '✓') : (withLabel ? '➕ Coupon' : '➕');
  });
}

function renderCouponBar() {
  const bar = document.getElementById('coupon-bar');
  const badge = document.getElementById('coupon-count-badge');
  const list = document.getElementById('coupon-items-list');
  if (!bar || !badge || !list) return;

  if (state.coupon.length === 0) {
    bar.style.display = 'none';
    return;
  }

  bar.style.display = 'block';
  badge.textContent = state.coupon.length;
  list.innerHTML = state.coupon.map((c, idx) => {
    const isOver = (c.side || 'OVER') === 'OVER';
    return `
      <div class="coupon-item">
        <div>
          <strong>${c.playerName}</strong>
          <span class="${isOver ? 'side-over' : 'side-under'}" style="font-weight:800;margin-left:4px;">${isOver ? 'PLUS' : 'MOINS'} ${c.line ?? ''}</span>
          <div style="font-size:0.7rem;color:var(--text-3);">${c.homeTeam} vs ${c.awayTeam}</div>
        </div>
        <button type="button" class="btn btn-ghost" onclick="removeCouponAt(${idx})" style="padding:2px 7px;font-size:0.72rem;">✕</button>
      </div>
    `;
  }).join('');
}

window.removeCouponAt = function(idx) {
  state.coupon.splice(idx, 1);
  saveCoupon();
  renderCouponBar();
  refreshCouponButtons();
};

async function generateBetclicCoupon() {
  if (state.coupon.length === 0) return;
  const btn = document.getElementById('btn-generate-coupon');
  const resBox = document.getElementById('coupon-result-box');
  const prev = btn ? btn.textContent : '';
  if (btn) {
    btn.disabled = true;
    btn.textContent = '⏳ Génération…';
  }
  if (resBox) resBox.style.display = 'none';

  try {
    const res = await fetch('/api/matches/betclic-coupon', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: state.coupon })
    });
    const data = await res.json();
    if (!data.success || !data.shareUrl) {
      throw new Error(data.message || data.error || 'Impossible de générer le coupon Betclic.ci');
    }

    const notFoundHtml = (data.notFound && data.notFound.length > 0)
      ? `<div style="margin-top:6px;color:var(--gold);font-size:0.72rem;">⚠️ Non ajoutés : ${data.notFound.map(n => `${n.playerName} (${n.reason})`).join(', ')}</div>`
      : '';
    const resolvedHtml = (data.resolved && data.resolved.length > 0)
      ? `<div style="margin-top:4px;color:var(--text-2);font-size:0.72rem;">${data.resolved.map(r => `${r.playerName} ${r.side === 'OVER' ? '+' : '-'} ${r.line} @ ${r.odd}`).join(' • ')}</div>`
      : '';

    const bar = document.getElementById('coupon-bar');
    if (bar) bar.classList.remove('collapsed');
    if (resBox) {
      resBox.style.display = 'block';
      resBox.innerHTML = `
        <div style="font-weight:800;color:var(--green);margin-bottom:4px;">✅ Coupon prêt sur Betclic.ci (${data.resolved?.length || 0} sélection(s))</div>
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
          <a href="${data.shareUrl}" target="_blank" rel="noopener" style="color:#fff;font-weight:800;text-decoration:underline;word-break:break-all;">${data.shareUrl}</a>
          <button type="button" class="btn btn-ghost" onclick="navigator.clipboard?.writeText('${data.shareUrl}');this.textContent='✓ Copié';" style="padding:2px 8px;font-size:0.72rem;">Copier</button>
        </div>
        ${resolvedHtml}${notFoundHtml}
      `;
    }
  } catch (err) {
    const bar = document.getElementById('coupon-bar');
    if (bar) bar.classList.remove('collapsed');
    if (resBox) {
      resBox.style.display = 'block';
      resBox.style.background = 'var(--red-soft)';
      resBox.style.borderColor = 'rgba(239,68,68,0.4)';
      resBox.innerHTML = `<span style="color:var(--red);font-weight:700;">❌ ${err.message}</span>`;
    } else {
      alert('Erreur coupon Betclic.ci : ' + err.message);
    }
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = prev;
    }
  }
}
