'use strict';

const http = require('node:http');
const https = require('node:https');

const REQUIRED_IONAPI_KEYS = ['ti', 'iu', 'pu', 'ot', 'ci', 'cs', 'saak', 'sask'];
const ID_REGEX = /^[A-Za-z0-9_]{1,32}$/;

const tokenCache = new Map();

function validateIdentifier(value) {
  return typeof value === 'string' && ID_REGEX.test(value) ? value : null;
}

function normalizeMaxRecs(value) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value >= 0 ? value : null;
  }
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
    const n = Number(value.trim());
    return Number.isSafeInteger(n) && n >= 0 ? n : null;
  }
  return null;
}

function buildExecuteEndpoint(minm, trnm, options = {}) {
  const validMinm = validateIdentifier(minm);
  const validTrnm = validateIdentifier(trnm);
  if (!validMinm || !validTrnm) return null;
  const maxrecs = normalizeMaxRecs(options?.maxrecs);
  const suffix = maxrecs !== null ? `;maxrecs=${maxrecs}` : '';
  return `${validMinm}/${validTrnm}${suffix}`;
}

function parseIonapi(rawText) {
  if (typeof rawText !== 'string' || !rawText.trim()) {
    throw new Error('Le fichier .ionapi est vide.');
  }
  let ion;
  try {
    ion = JSON.parse(rawText);
  } catch (err) {
    throw new Error('Fichier .ionapi invalide (JSON illisible) : ' + err.message);
  }
  if (!ion || typeof ion !== 'object' || Array.isArray(ion)) {
    throw new Error('Le fichier .ionapi doit contenir un objet JSON.');
  }

  const missing = REQUIRED_IONAPI_KEYS.filter(
    (k) => typeof ion[k] !== 'string' || !ion[k].trim()
  );
  if (missing.length > 0) {
    throw new Error(
      `Fichier .ionapi incomplet : champs requis manquants (${missing.join(', ')}). ` +
      'Utilisez une application ION API de type "Backend Service".'
    );
  }

  try {
    new URL(ion.iu);
    new URL(ion.pu);
  } catch {
    throw new Error('Les URLs (iu / pu) du fichier .ionapi sont invalides.');
  }

  const parts = ion.ti.split('_');
  const label = parts[parts.length - 1] || ion.ti;

  return {
    ion,
    summary: {
      ti: ion.ti,
      cn: typeof ion.cn === 'string' ? ion.cn : '',
      dt: typeof ion.dt === 'string' ? ion.dt : '',
      iu: ion.iu,
      label,
    },
  };
}

function clearTokenCache() {
  tokenCache.clear();
}

function httpRequest(urlStr, options = {}) {
  return new Promise((resolve, reject) => {
    let parsedUrl;
    try {
      parsedUrl = new URL(urlStr);
    } catch {
      reject(new Error(`URL invalide : ${urlStr}`));
      return;
    }

    const isHttps = parsedUrl.protocol === 'https:';
    const transport = isHttps ? https : http;
    const method = options.method || 'GET';
    const headers = { ...(options.headers || {}) };
    const body = options.body || null;

    if (body !== null && headers['Content-Length'] === undefined) {
      headers['Content-Length'] = Buffer.byteLength(body);
    }

    const reqOptions = {
      protocol: parsedUrl.protocol,
      hostname: parsedUrl.hostname,
      port: parsedUrl.port || (isHttps ? 443 : 80),
      path: parsedUrl.pathname + parsedUrl.search,
      method,
      headers,
      timeout: options.connectTimeoutMs || 10000,
    };

    if (isHttps) {
      reqOptions.rejectUnauthorized = false;
    }

    const req = transport.request(reqOptions, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        clearTimeout(totalTimer);
        const raw = Buffer.concat(chunks).toString('utf8');
        const status = res.statusCode || 0;

        if (status === 401) {
          const err = new Error('M3 : authentification refusée (401)');
          err.code = 'AUTH_FAILED';
          err.statusCode = 401;
          reject(err);
          return;
        }
        if (status === 403) {
          const err = new Error('M3 : accès refusé (403)');
          err.statusCode = 403;
          reject(err);
          return;
        }

        let json = null;
        try {
          json = raw ? JSON.parse(raw) : {};
        } catch {
          json = null;
        }

        if (status >= 400) {
          const detail =
            (json && (json.error_description || json.error || json.message || json.Message)) ||
            raw.slice(0, 200) ||
            `HTTP ${status}`;
          const err = new Error(`M3 : erreur HTTP ${status} (${detail})`);
          err.statusCode = status;
          reject(err);
          return;
        }

        resolve(json ?? {});
      });
    });

    const totalTimeoutMs = options.timeoutMs || 120000;
    const totalTimer = setTimeout(() => {
      req.destroy(new Error('Délai d’attente dépassé'));
    }, totalTimeoutMs);

    req.on('timeout', () => {
      req.destroy(new Error('Délai de connexion dépassé'));
    });

    req.on('error', (err) => {
      clearTimeout(totalTimer);
      reject(new Error('M3 injoignable : ' + err.message));
    });

    if (body !== null) {
      req.write(body);
    }
    req.end();
  });
}

function buildTokenUrl(pu, ot) {
  if (pu.endsWith('/') || ot.startsWith('/')) {
    return pu + ot;
  }
  return `${pu}/${ot}`;
}

async function getCloudToken(ion, forceRefresh = false) {
  const key = `${ion.ti}|${ion.ci}|${ion.saak}`;
  const cached = tokenCache.get(key);
  if (!forceRefresh && cached && cached.exp > Date.now()) {
    return cached.access_token;
  }

  const tokenUrl = buildTokenUrl(ion.pu, ion.ot);
  const body = new URLSearchParams({
    grant_type: 'password',
    username: ion.saak,
    password: ion.sask,
  }).toString();

  const basic = Buffer.from(`${ion.ci}:${ion.cs}`).toString('base64');
  let res;
  try {
    res = await httpRequest(tokenUrl, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: `Basic ${basic}`,
      },
      body,
    });
  } catch (err) {
    throw new Error(
      err.code === 'AUTH_FAILED'
        ? 'ION API : identifiants OAuth2 refusés (401)'
        : `ION API : ${err.message}`
    );
  }

  if (!res || !res.access_token) {
    throw new Error(
      `ION API : jeton refusé (${res?.error_description || res?.error || '?'})`
    );
  }

  const expiresIn = Number(res.expires_in) || 3600;
  tokenCache.set(key, {
    access_token: res.access_token,
    exp: Date.now() + Math.max(expiresIn - 60, 10) * 1000,
  });

  return res.access_token;
}

async function callM3(cfg, endpoint, params = {}) {
  if (!cfg || !cfg.mode) {
    throw new Error('Aucune connexion M3 configurée. Ouvrez le menu Connexion pour configurer l’accès.');
  }

  const mergedParams = { ...params };
  if (mergedParams.dateformat === undefined) mergedParams.dateformat = 'YMD8';
  if (mergedParams.excludeempty === undefined) mergedParams.excludeempty = 'false';
  if (mergedParams.righttrim === undefined) mergedParams.righttrim = 'true';

  const qs = '?' + new URLSearchParams(mergedParams).toString();

  if (cfg.mode === 'cloud') {
    const ion = cfg.ionapi;
    if (!ion) {
      throw new Error('Fichier .ionapi non configuré.');
    }

    const url = `${ion.iu.replace(/\/+$/, '')}/${ion.ti}/M3/m3api-rest/v2/execute/${endpoint}${qs}`;

    const execCloud = async (forceRefresh) => {
      const token = await getCloudToken(ion, forceRefresh);
      return httpRequest(url, {
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${token}`,
        },
      });
    };

    let arr;
    try {
      arr = await execCloud(false);
    } catch (err) {
      if (err.code === 'AUTH_FAILED') {
        arr = await execCloud(true);
      } else {
        throw err;
      }
    }

    const res = (Array.isArray(arr.results) && arr.results[0]) || {};
    const rawRecords = Array.isArray(res.records) ? res.records : [];
    const rows = rawRecords.map((rec) => {
      const clean = {};
      for (const [k, v] of Object.entries(rec || {})) {
        clean[k] = typeof v === 'string' ? v.trimEnd() : v;
      }
      return clean;
    });

    return {
      success: true,
      count: rows.length,
      data: rows,
      message: res.errorMessage || '',
    };
  }

  if (cfg.mode === 'iso') {
    if (!cfg.baseUrl || !cfg.user) {
      throw new Error('Configuration ISO incomplète (URL et identifiant requis).');
    }

    const url = `${cfg.baseUrl.replace(/\/+$/, '')}/${endpoint}${qs}`;
    const basic = Buffer.from(`${cfg.user}:${cfg.password || ''}`).toString('base64');

    const arr = await httpRequest(url, {
      headers: {
        Accept: 'application/json',
        Authorization: `Basic ${basic}`,
      },
    });

    let mi = arr.MIRecord ?? [];
    if (!Array.isArray(mi)) {
      mi = mi && mi.NameValue ? [mi] : [];
    }

    const rows = mi.map((rec) => {
      let nv = rec.NameValue ?? [];
      if (!Array.isArray(nv)) {
        nv = nv && nv.Name !== undefined ? [nv] : [];
      }
      const row = {};
      for (const field of nv) {
        const val = field.Value;
        row[field.Name] =
          typeof val === 'string'
            ? val.trimEnd()
            : val == null || typeof val === 'object'
              ? ''
              : String(val);
      }
      return row;
    });

    return {
      success: true,
      count: rows.length,
      data: rows,
      message: arr.Message || '',
    };
  }

  throw new Error(`Mode de connexion inconnu : ${cfg.mode}`);
}

function describeEnv(cfg) {
  if (!cfg) return null;
  if (cfg.mode === 'cloud' && cfg.ionapi) {
    const ti = cfg.ionapi.ti || '';
    const parts = ti.split('_');
    const label = parts[parts.length - 1] || 'Cloud';
    const detail = [ti, cfg.ionapi.cn, cfg.filename].filter(Boolean).join(' · ');
    return { mode: 'cloud', cloud: true, label, detail };
  }
  if (cfg.mode === 'iso' && cfg.baseUrl) {
    try {
      const u = new URL(cfg.baseUrl);
      const label = u.port ? `ISO :${u.port}` : `ISO ${u.hostname}`;
      const hostPort = u.port ? `${u.hostname}:${u.port}` : u.hostname;
      const detail = cfg.user ? `${hostPort} · ${cfg.user}` : hostPort;
      return { mode: 'iso', cloud: false, label, detail };
    } catch {
      return { mode: 'iso', cloud: false, label: 'ISO', detail: cfg.baseUrl };
    }
  }
  return null;
}

module.exports = {
  REQUIRED_IONAPI_KEYS,
  validateIdentifier,
  normalizeMaxRecs,
  buildExecuteEndpoint,
  parseIonapi,
  clearTokenCache,
  callM3,
  describeEnv,
};
