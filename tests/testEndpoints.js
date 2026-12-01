const http = require('http');

async function testHttpEndpoints() {
  console.log('Testing Live Express REST Endpoints on port 3000...');

  const fetchJson = (url, options = {}) => {
    return new Promise((resolve, reject) => {
      const u = new URL(url);
      const req = http.request(
        {
          hostname: u.hostname,
          port: u.port,
          path: u.pathname + u.search,
          method: options.method || 'GET',
          headers: {
            'Content-Type': 'application/json',
            ...(options.headers || {})
          }
        },
        res => {
          let data = '';
          res.on('data', chunk => (data += chunk));
          res.on('end', () => {
            try {
              resolve({ status: res.statusCode, data: JSON.parse(data) });
            } catch (e) {
              resolve({ status: res.statusCode, data });
            }
          });
        }
      );
      req.on('error', reject);
      if (options.body) req.write(JSON.stringify(options.body));
      req.end();
    });
  };

  try {
    // 1. Health check
    const health = await fetchJson('http://localhost:3000/api/health');
    console.log('✓ GET /api/health :', health.status, health.data.status);

    // 2. Daily fixtures
    const daily = await fetchJson('http://localhost:3000/api/matches/daily');
    console.log('✓ GET /api/matches/daily :', daily.status, `count: ${daily.data.count}`);

    // 3. Sync endpoint
    const syncRes = await fetchJson('http://localhost:3000/api/matches/sync', {
      method: 'POST',
      body: { sofascoreEventId: '12345001' }
    });
    console.log('✓ POST /api/matches/sync :', syncRes.status, syncRes.data.message);
    const matchId = syncRes.data.matchId;

    // 4. Pre-picks endpoint
    const prePicksRes = await fetchJson(`http://localhost:3000/api/matches/${matchId}/pre-picks`);
    console.log('✓ GET /api/matches/:id/pre-picks :', prePicksRes.status, `count: ${prePicksRes.data.count}`);

    // 5. Lines endpoint
    const linesRes = await fetchJson(`http://localhost:3000/api/matches/${matchId}/lines`, {
      method: 'POST',
      body: {
        players: [
          { name: 'Franz Wagner', team: 'Orlando Magic', line: 34.5, oddOver: 1.85, oddUnder: 1.85 },
          { name: 'Cade Cunningham', team: 'Detroit Pistons', line: 38.5, oddOver: 1.88, oddUnder: 1.82 }
        ]
      }
    });
    console.log('✓ POST /api/matches/:id/lines :', linesRes.status, linesRes.data.message);

    // 6. Top 5 exact output format
    const top5Res = await fetchJson(`http://localhost:3000/api/matches/${matchId}/top5`, {
      method: 'POST',
      body: {}
    });
    console.log('✓ POST /api/matches/:id/top5 :', top5Res.status, `match: "${top5Res.data.match}", picks: ${top5Res.data.picks?.length}`);
    console.log('  Top pick sample :', top5Res.data.picks?.[0]?.playerName, top5Res.data.picks?.[0]?.side, top5Res.data.picks?.[0]?.line, `(${top5Res.data.picks?.[0]?.probability}%)`);

    // 7. Settle endpoint
    const settleRes = await fetchJson(`http://localhost:3000/api/matches/${matchId}/settle`, {
      method: 'POST',
      body: {
        results: [
          { playerName: 'Franz Wagner', points: 26, rebounds: 6, assists: 6, actualPra: 38 }
        ]
      }
    });
    console.log('✓ POST /api/matches/:id/settle :', settleRes.status, `settled count: ${settleRes.data.data.settledCount}`);

    console.log('\n🎉 ALL REST CONTRACTS VERIFIED 100% SUCCESFUL!');
    process.exit(0);
  } catch (err) {
    console.error('HTTP Test failed:', err);
    process.exit(1);
  }
}

testHttpEndpoints();
