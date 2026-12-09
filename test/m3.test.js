'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  parseIonapi,
  callM3,
  clearTokenCache,
  describeEnv,
  validateIdentifier,
  normalizeMaxRecs,
  buildExecuteEndpoint,
} = require('../electron/m3Client');
const { ConfigStore } = require('../electron/configStore');
const { DICT, t, normalizeLang } = require('../shared/i18n');
const { escapeCsvCell, recordsToCsv } = require('../shared/csv');

function startMockServer(handler) {
  return new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

function stopServer(server) {
  return new Promise((resolve) => server.close(resolve));
}

function createFakeSafeStorage() {
  return {
    isEncryptionAvailable: () => true,
    encryptString: (s) => Buffer.from('ENC:' + s, 'utf8'),
    decryptString: (b) => b.toString('utf8').replace(/^ENC:/, ''),
  };
}

function sampleIonapi(ti = 'TENANT123_TRN', cn = 'M3 Explorer App') {
  return JSON.stringify({
    ti,
    cn,
    iu: 'https://mingle-ionapi.eu1.inforcloudsuite.com',
    pu: `https://mingle-sso.eu1.inforcloudsuite.com:443/${ti}/as/`,
    ot: 'token.oauth2',
    ci: 'client-id',
    cs: 'client-secret',
    saak: 'svc-user',
    sask: 'svc-pass-secret',
  });
}

test('validateIdentifier accepts valid M3 identifiers and rejects invalid ones', () => {
  assert.equal(validateIdentifier('MMS200MI'), 'MMS200MI');
  assert.equal(validateIdentifier('Get_Item_01'), 'Get_Item_01');
  assert.equal(validateIdentifier('../etc/passwd'), null);
  assert.equal(validateIdentifier(''), null);
  assert.equal(validateIdentifier('A'.repeat(33)), null);
});

test('parseIonapi validates required fields and extracts summary', () => {
  const parsed = parseIonapi(sampleIonapi('TENANT123_TRN', 'M3 Explorer App'));
  assert.equal(parsed.summary.ti, 'TENANT123_TRN');
  assert.equal(parsed.summary.label, 'TRN');
  assert.equal(parsed.summary.cn, 'M3 Explorer App');

  assert.throws(() => parseIonapi('not json'), /JSON illisible/);
  assert.throws(() => parseIonapi(JSON.stringify({ ti: 'ONLY_TI' })), /champs requis manquants/);
});

test('callM3 ISO (on-premise) sends Basic Auth and normalizes v1 MIRecord responses', async () => {
  const requests = [];
  const { server, baseUrl } = await startMockServer((req, res) => {
    requests.push({ url: req.url, auth: req.headers.authorization });

    if (req.url.includes('SingleRecord')) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          MIRecord: {
            NameValue: { Name: 'MINM', Value: 'MMS200MI   ' },
          },
        })
      );
      return;
    }

    if (req.url.includes('Unauth')) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end('{}');
      return;
    }

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        MIRecord: [
          {
            NameValue: [
              { Name: 'MINM', Value: 'MMS200MI  ' },
              { Name: 'MIDS', Value: 'Item interface  ' },
            ],
          },
          {
            NameValue: [
              { Name: 'MINM', Value: 'OIS100MI' },
              { Name: 'MIDS', Value: 'Customer order' },
            ],
          },
        ],
      })
    );
  });

  try {
    const cfg = {
      mode: 'iso',
      baseUrl: `${baseUrl}/m3api-rest/execute`,
      user: 'M3DEV',
      password: 'secret!',
    };

    const res1 = await callM3(cfg, 'MRS001MI/LstPrograms;maxrecs=0');
    assert.equal(res1.success, true);
    assert.equal(res1.count, 2);
    assert.deepEqual(res1.data[0], { MINM: 'MMS200MI', MIDS: 'Item interface' });

    const expectedAuth = 'Basic ' + Buffer.from('M3DEV:secret!').toString('base64');
    assert.equal(requests[0].auth, expectedAuth);
    assert.match(requests[0].url, /dateformat=YMD8/);
    assert.match(requests[0].url, /righttrim=true/);

    const res2 = await callM3(cfg, 'MRS001MI/SingleRecord');
    assert.equal(res2.count, 1);
    assert.deepEqual(res2.data[0], { MINM: 'MMS200MI' });

    await assert.rejects(() => callM3(cfg, 'MRS001MI/Unauth'), /authentification refusée/);
  } finally {
    await stopServer(server);
  }
});

test('callM3 Cloud (ION API) fetches/caches OAuth2 token and parses v2 records', async () => {
  clearTokenCache();
  let tokenCalls = 0;
  let apiCalls = 0;

  const { server, baseUrl } = await startMockServer((req, res) => {
    if (req.url === '/oauth/token.oauth2' && req.method === 'POST') {
      tokenCalls++;
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        const params = new URLSearchParams(body);
        assert.equal(params.get('grant_type'), 'password');
        assert.equal(params.get('username'), 'my-saak');
        assert.equal(params.get('password'), 'my-sask');
        assert.equal(
          req.headers.authorization,
          'Basic ' + Buffer.from('my-ci:my-cs').toString('base64')
        );
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ access_token: `tok-${tokenCalls}`, expires_in: 3600 }));
      });
      return;
    }

    if (req.url.startsWith('/CORP_TRN/M3/m3api-rest/v2/execute/')) {
      apiCalls++;
      assert.equal(req.headers.authorization, 'Bearer tok-1');
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          results: [
            {
              records: [{ MINM: 'OIS100MI  ', MIDS: 'Customer Order  ' }],
              errorMessage: '',
            },
          ],
        })
      );
      return;
    }

    res.writeHead(404);
    res.end();
  });

  try {
    const cfg = {
      mode: 'cloud',
      filename: 'ExtAPP_TRN.ionapi',
      ionapi: {
        ti: 'CORP_TRN',
        cn: 'Explorer',
        iu: baseUrl,
        pu: `${baseUrl}/oauth/`,
        ot: 'token.oauth2',
        ci: 'my-ci',
        cs: 'my-cs',
        saak: 'my-saak',
        sask: 'my-sask',
      },
    };

    const r1 = await callM3(cfg, 'MRS001MI/LstPrograms;maxrecs=0');
    const r2 = await callM3(cfg, 'MRS001MI/LstTransactions;maxrecs=0', { MINM: 'OIS100MI' });

    assert.equal(r1.success, true);
    assert.equal(r1.count, 1);
    assert.deepEqual(r1.data[0], { MINM: 'OIS100MI', MIDS: 'Customer Order' });
    assert.equal(r2.success, true);
    assert.equal(tokenCalls, 1, 'OAuth2 token should be cached across calls');
    assert.equal(apiCalls, 2);

    const env = describeEnv(cfg);
    assert.equal(env.cloud, true);
    assert.equal(env.label, 'TRN');
  } finally {
    await stopServer(server);
  }
});

test('ConfigStore manages multiple named profiles (DEV/TRN/PRD) with encrypted secrets and per-profile allowExecute', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'm3exp-multi-'));
  const cfgPath = path.join(tmpDir, 'config.json');
  const safe = createFakeSafeStorage();

  try {
    const store = new ConfigStore(cfgPath, safe);
    assert.equal(store.getPublicConfig().isConfigured, false);
    assert.equal(store.getPublicConfig().profiles.length, 0);

    // 1. Créer profil DEV ISO (nom auto-suggéré via port 16301) avec allowExecute=true
    const devRes = store.saveProfile({
      mode: 'iso',
      allowExecute: true,
      iso: {
        baseUrl: 'http://m3-be.lan:16301/m3api-rest/execute',
        user: 'M3DEV',
        password: 'DevPassword!',
      },
    });
    assert.equal(devRes.profile.name, 'DEV ISO');
    assert.equal(devRes.config.allowExecute, true);
    assert.equal(devRes.config.profiles.length, 1);
    assert.equal(JSON.stringify(devRes.config).includes('DevPassword!'), false);

    // 2. Créer profil TRN Cloud
    const trnRes = store.saveProfile({
      name: 'TRN Cloud',
      mode: 'cloud',
      allowExecute: true,
      cloud: {
        filename: 'ExtAPP_TRN.ionapi',
        ionapiContent: sampleIonapi('CORP_TRN', 'ExtAPP TRN'),
      },
    });
    assert.equal(trnRes.profile.name, 'TRN Cloud');
    assert.equal(trnRes.config.activeProfileId, trnRes.profile.id);
    assert.equal(trnRes.config.profiles.length, 2);
    assert.equal(JSON.stringify(trnRes.config).includes('svc-pass-secret'), false);

    // 3. Créer profil PRD Cloud en lecture seule (allowExecute=false)
    const prdRes = store.saveProfile({
      name: 'PRD Cloud',
      mode: 'cloud',
      allowExecute: false,
      cloud: {
        filename: 'ExtAPP_PRD.ionapi',
        ionapiContent: sampleIonapi('CORP_PRD', 'ExtAPP PRD'),
      },
    });
    assert.equal(prdRes.config.profiles.length, 3);
    assert.equal(prdRes.config.allowExecute, false);

    // 4. Modifier DEV ISO sans ressaisir le mot de passe -> mot de passe préservé
    store.saveProfile({
      id: devRes.profile.id,
      name: 'DEV ISO Renamed',
      mode: 'iso',
      allowExecute: true,
      iso: {
        baseUrl: 'http://m3-be.lan:16301/m3api-rest/execute',
        user: 'M3DEV2',
        password: '',
      },
    });
    assert.equal(store.getRuntimeConfig().user, 'M3DEV2');
    assert.equal(store.getRuntimeConfig().password, 'DevPassword!');

    // 5. Recharger depuis le disque et basculer entre profils
    const reloaded = new ConfigStore(cfgPath, safe);
    assert.equal(reloaded.getPublicConfig().profiles.length, 3);
    assert.equal(reloaded.getPublicConfig().activeProfile.name, 'DEV ISO Renamed');

    const sw = reloaded.setActiveProfile(prdRes.profile.id);
    assert.equal(sw.switched, true);
    assert.equal(sw.config.allowExecute, false);
    assert.equal(reloaded.getRuntimeConfig().ionapi.ti, 'CORP_PRD');

    // 6. Supprimer le profil actif -> bascule automatique sur le premier profil restant
    const afterDelete = reloaded.deleteProfile(prdRes.profile.id);
    assert.equal(afterDelete.profiles.length, 2);
    assert.equal(afterDelete.activeProfileId, devRes.profile.id);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('ConfigStore automatically migrates v1 single-profile config to v2 named profiles', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'm3exp-mig-'));
  const cfgPath = path.join(tmpDir, 'config.json');
  const safe = createFakeSafeStorage();

  try {
    const v1 = {
      mode: 'cloud',
      allowExecute: true,
      iso: {
        baseUrl: 'http://m3-be.lan:16301/m3api-rest/execute',
        user: 'M3USER',
        passwordEnc: 'plain:' + Buffer.from('legacy-pwd').toString('base64'),
      },
      cloud: {
        filename: 'Legacy_TRN.ionapi',
        ti: 'CORP_TRN',
        cn: 'LegacyApp',
        iu: 'https://mingle-ionapi.eu1.inforcloudsuite.com',
        label: 'TRN',
        ionapiEnc: 'plain:' + Buffer.from(sampleIonapi('CORP_TRN', 'LegacyApp')).toString('base64'),
      },
    };
    fs.writeFileSync(cfgPath, JSON.stringify(v1), 'utf8');

    const store = new ConfigStore(cfgPath, safe);
    const pub = store.getPublicConfig();
    assert.equal(pub.profiles.length, 2);
    assert.equal(pub.activeProfile.mode, 'cloud');
    assert.equal(pub.activeProfile.name, 'Cloud TRN');
    assert.equal(pub.profiles[0].name, 'DEV ISO');
    assert.equal(store.getRuntimeConfig().ionapi.ti, 'CORP_TRN');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('i18n EN and FR dictionaries have identical keys and ConfigStore persists language', () => {
  const enKeys = Object.keys(DICT.en).sort();
  const frKeys = Object.keys(DICT.fr).sort();
  assert.deepEqual(frKeys, enKeys, 'EN and FR translation keys must match');

  assert.equal(normalizeLang('fr-FR'), 'fr');
  assert.equal(normalizeLang('en-US'), 'en');
  assert.equal(normalizeLang('de-DE'), 'en');
  assert.equal(t('en', 'programCount', { count: 42 }), '42 programs');
  assert.equal(t('fr', 'programCount', { count: 42 }), '42 programmes');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'm3exp-lang-'));
  const cfgPath = path.join(tmpDir, 'config.json');
  try {
    const store = new ConfigStore(cfgPath, createFakeSafeStorage(), 'fr-FR');
    assert.equal(store.getLanguage(), 'fr');
    store.setLanguage('en');
    const reloaded = new ConfigStore(cfgPath, createFakeSafeStorage(), 'fr-FR');
    assert.equal(reloaded.getLanguage(), 'en');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('normalizeMaxRecs and buildExecuteEndpoint append ;maxrecs safely', () => {
  assert.equal(normalizeMaxRecs(undefined), null);
  assert.equal(normalizeMaxRecs(''), null);
  assert.equal(normalizeMaxRecs(null), null);
  assert.equal(normalizeMaxRecs(0), 0);
  assert.equal(normalizeMaxRecs('0'), 0);
  assert.equal(normalizeMaxRecs(500), 500);
  assert.equal(normalizeMaxRecs('1000'), 1000);
  assert.equal(normalizeMaxRecs(-1), null);
  assert.equal(normalizeMaxRecs(12.5), null);
  assert.equal(normalizeMaxRecs('0;evil=1'), null);

  assert.equal(buildExecuteEndpoint('OIS100MI', 'LstOrderHead'), 'OIS100MI/LstOrderHead');
  assert.equal(buildExecuteEndpoint('OIS100MI', 'LstOrderHead', { maxrecs: 0 }), 'OIS100MI/LstOrderHead;maxrecs=0');
  assert.equal(buildExecuteEndpoint('OIS100MI', 'LstOrderHead', { maxrecs: '500' }), 'OIS100MI/LstOrderHead;maxrecs=500');
  assert.equal(buildExecuteEndpoint('OIS100MI', 'LstOrderHead', { maxrecs: '' }), 'OIS100MI/LstOrderHead');
  assert.equal(buildExecuteEndpoint('OIS100MI', 'LstOrderHead', { maxrecs: '0;foo=1' }), 'OIS100MI/LstOrderHead');
  assert.equal(buildExecuteEndpoint('../bad', 'LstOrderHead', { maxrecs: 0 }), null);
});

test('recordsToCsv serializes list records with proper escaping, BOM, and column union', () => {
  assert.equal(recordsToCsv([]), '');
  assert.equal(escapeCsvCell('simple', ','), 'simple');
  assert.equal(escapeCsvCell('a,b', ','), '"a,b"');
  assert.equal(escapeCsvCell('a;b', ';'), '"a;b"');
  assert.equal(escapeCsvCell('say "hi"', ','), '"say ""hi"""');
  assert.equal(escapeCsvCell('line1\nline2', ','), '"line1\nline2"');

  const rows = [
    { ORNO: '10001', CUNO: 'CUST;1', NOTE: 'He said "OK"' },
    { ORNO: '10002', CUNO: 'CUST2', EXTRA: ['A', 'B'] },
  ];

  const csvFr = recordsToCsv(rows, { delimiter: ';', bom: true });
  assert.ok(csvFr.startsWith('\uFEFF'));
  assert.equal(
    csvFr,
    '\uFEFFORNO;CUNO;NOTE;EXTRA\r\n10001;"CUST;1";"He said ""OK""";\r\n10002;CUST2;;A, B\r\n'
  );

  const csvEn = recordsToCsv(rows, { delimiter: ',', bom: false });
  assert.equal(
    csvEn,
    'ORNO,CUNO,NOTE,EXTRA\r\n10001,CUST;1,"He said ""OK""",\r\n10002,CUST2,,"A, B"\r\n'
  );
});
