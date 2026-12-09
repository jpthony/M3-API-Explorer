'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const https = require('node:https');
const os = require('node:os');
const path = require('node:path');

const DEFAULT_REPO = 'jpthony/M3-API-Explorer';
const DEFAULT_API_BASE = 'https://api.github.com';
const MAX_REDIRECTS = 5;
const SAFE_FILENAME_RE = /^[A-Za-z0-9._ -]+\.exe$/i;

function parseSemver(raw) {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/^v/i, '');
  const m = cleaned.match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/);
  if (!m) return null;
  return {
    major: Number(m[1]),
    minor: Number(m[2]),
    patch: Number(m[3]),
    prerelease: m[4] ? m[4].split('.') : [],
    normalized: `${Number(m[1])}.${Number(m[2])}.${Number(m[3])}${m[4] ? '-' + m[4] : ''}`,
  };
}

function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return 0;

  if (pa.major !== pb.major) return pa.major - pb.major;
  if (pa.minor !== pb.minor) return pa.minor - pb.minor;
  if (pa.patch !== pb.patch) return pa.patch - pb.patch;

  const aPre = pa.prerelease;
  const bPre = pb.prerelease;
  if (!aPre.length && !bPre.length) return 0;
  if (!aPre.length) return 1; // stable > prerelease
  if (!bPre.length) return -1;

  const len = Math.max(aPre.length, bPre.length);
  for (let i = 0; i < len; i++) {
    if (i >= aPre.length) return -1;
    if (i >= bPre.length) return 1;
    const ai = aPre[i];
    const bi = bPre[i];
    if (ai === bi) continue;
    const aNum = /^\d+$/.test(ai);
    const bNum = /^\d+$/.test(bi);
    if (aNum && bNum) return Number(ai) - Number(bi);
    if (aNum) return -1;
    if (bNum) return 1;
    return ai < bi ? -1 : 1;
  }
  return 0;
}

function isNewerVersion(latest, current) {
  return compareSemver(latest, current) > 0;
}

function extractSha256(digest) {
  if (typeof digest !== 'string') return null;
  const m = digest.trim().match(/^sha256:([a-f0-9]{64})$/i);
  return m ? m[1].toLowerCase() : null;
}

function selectInstallerAsset(assets) {
  if (!Array.isArray(assets) || !assets.length) return null;
  const valid = assets.filter(
    (a) => a && typeof a.name === 'string' && typeof a.browser_download_url === 'string'
  );
  const picked =
    valid.find((a) => /setup.*\.exe$/i.test(a.name)) ||
    valid.find((a) => /\.exe$/i.test(a.name)) ||
    null;

  if (!picked) return null;
  return {
    name: path.basename(picked.name),
    url: picked.browser_download_url,
    size: Number(picked.size) || 0,
    sha256: extractSha256(picked.digest),
  };
}

function isAllowedDownloadUrl(urlStr, allowInsecureHttp = false) {
  let u;
  try {
    u = new URL(urlStr);
  } catch {
    return false;
  }
  if (allowInsecureHttp && u.protocol === 'http:') {
    return u.hostname === '127.0.0.1' || u.hostname === 'localhost';
  }
  if (u.protocol !== 'https:') return false;
  const host = u.hostname.toLowerCase();
  return (
    host === 'github.com' ||
    host === 'api.github.com' ||
    host.endsWith('.githubusercontent.com')
  );
}

function requestJson(urlStr, options = {}, redirectDepth = 0) {
  return new Promise((resolve, reject) => {
    let parsedUrl;
    try {
      parsedUrl = new URL(urlStr);
    } catch {
      reject(new Error(`Invalid URL: ${urlStr}`));
      return;
    }

    const isHttps = parsedUrl.protocol === 'https:';
    const transport = isHttps ? https : http;
    const timeoutMs = options.timeoutMs || 8000;

    const req = transport.request(
      {
        protocol: parsedUrl.protocol,
        hostname: parsedUrl.hostname,
        port: parsedUrl.port || (isHttps ? 443 : 80),
        path: parsedUrl.pathname + parsedUrl.search,
        method: 'GET',
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': options.userAgent || 'M3-API-Explorer',
          ...(options.headers || {}),
        },
        timeout: timeoutMs,
      },
      (res) => {
        const status = res.statusCode || 0;
        if (
          [301, 302, 303, 307, 308].includes(status) &&
          res.headers.location &&
          redirectDepth < MAX_REDIRECTS
        ) {
          res.resume();
          const nextUrl = new URL(res.headers.location, parsedUrl).toString();
          resolve(requestJson(nextUrl, options, redirectDepth + 1));
          return;
        }

        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          clearTimeout(timer);
          const raw = Buffer.concat(chunks).toString('utf8');
          let json = null;
          try {
            json = raw ? JSON.parse(raw) : null;
          } catch {
            json = null;
          }
          resolve({ status, json, raw });
        });
      }
    );

    const timer = setTimeout(() => {
      req.destroy(new Error('Update check timed out'));
    }, timeoutMs);

    req.on('timeout', () => {
      req.destroy(new Error('Connection timed out'));
    });

    req.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });

    req.end();
  });
}

async function checkForUpdates({
  currentVersion,
  repo = DEFAULT_REPO,
  apiBaseUrl = DEFAULT_API_BASE,
  timeoutMs = 8000,
} = {}) {
  const curParsed = parseSemver(currentVersion);
  const normalizedCurrent = curParsed ? curParsed.normalized : String(currentVersion || '0.0.0');
  const url = `${apiBaseUrl.replace(/\/+$/, '')}/repos/${repo}/releases/latest`;

  const { status, json } = await requestJson(url, {
    timeoutMs,
    userAgent: `M3-API-Explorer/${normalizedCurrent}`,
  });

  if (status === 404) {
    return {
      currentVersion: normalizedCurrent,
      latestVersion: normalizedCurrent,
      tagName: `v${normalizedCurrent}`,
      updateAvailable: false,
      releaseUrl: `https://github.com/${repo}/releases`,
      releaseName: '',
      notes: '',
      publishedAt: '',
      asset: null,
    };
  }

  if (status < 200 || status >= 300 || !json || typeof json !== 'object') {
    const detail = (json && json.message) || `HTTP ${status}`;
    throw new Error(`GitHub API error (${detail})`);
  }

  const tagName = typeof json.tag_name === 'string' ? json.tag_name.trim() : '';
  const latestParsed = parseSemver(tagName);
  if (!latestParsed) {
    throw new Error(`Invalid release tag: ${tagName || '?'}`);
  }

  const updateAvailable = !json.draft && !json.prerelease && isNewerVersion(latestParsed.normalized, normalizedCurrent);
  const asset = selectInstallerAsset(json.assets);

  return {
    currentVersion: normalizedCurrent,
    latestVersion: latestParsed.normalized,
    tagName,
    updateAvailable,
    releaseUrl:
      typeof json.html_url === 'string' && json.html_url
        ? json.html_url
        : `https://github.com/${repo}/releases/tag/${encodeURIComponent(tagName)}`,
    releaseName: typeof json.name === 'string' && json.name.trim() ? json.name.trim() : tagName,
    notes: typeof json.body === 'string' ? json.body.trim() : '',
    publishedAt: typeof json.published_at === 'string' ? json.published_at : '',
    asset,
  };
}

function downloadFileWithRedirects(urlStr, destPath, options, redirectDepth = 0) {
  return new Promise((resolve, reject) => {
    const allowInsecureHttp = Boolean(options.allowInsecureHttp);
    if (!isAllowedDownloadUrl(urlStr, allowInsecureHttp)) {
      reject(new Error(`Disallowed download URL: ${urlStr}`));
      return;
    }

    if (options.signal?.aborted) {
      const err = new Error('Download cancelled');
      err.code = 'ABORTED';
      reject(err);
      return;
    }

    const parsedUrl = new URL(urlStr);
    const isHttps = parsedUrl.protocol === 'https:';
    const transport = isHttps ? https : http;
    const timeoutMs = options.timeoutMs || 300000;

    let settled = false;
    let fileStream = null;
    let req = null;

    const cleanupFile = () => {
      try {
        if (fileStream) fileStream.destroy();
      } catch {}
      try {
        if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
      } catch {}
    };

    const fail = (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (options.signal) options.signal.removeEventListener('abort', onAbort);
      cleanupFile();
      reject(err);
    };

    const onAbort = () => {
      const err = new Error('Download cancelled');
      err.code = 'ABORTED';
      if (req) req.destroy();
      fail(err);
    };

    if (options.signal) {
      options.signal.addEventListener('abort', onAbort, { once: true });
    }

    const timer = setTimeout(() => {
      if (req) req.destroy();
      fail(new Error('Download timed out'));
    }, timeoutMs);

    req = transport.request(
      {
        protocol: parsedUrl.protocol,
        hostname: parsedUrl.hostname,
        port: parsedUrl.port || (isHttps ? 443 : 80),
        path: parsedUrl.pathname + parsedUrl.search,
        method: 'GET',
        headers: {
          'User-Agent': options.userAgent || 'M3-API-Explorer',
          Accept: 'application/octet-stream',
        },
      },
      (res) => {
        const status = res.statusCode || 0;
        if (
          [301, 302, 303, 307, 308].includes(status) &&
          res.headers.location &&
          redirectDepth < MAX_REDIRECTS
        ) {
          res.resume();
          clearTimeout(timer);
          if (options.signal) options.signal.removeEventListener('abort', onAbort);
          settled = true;
          const nextUrl = new URL(res.headers.location, parsedUrl).toString();
          resolve(downloadFileWithRedirects(nextUrl, destPath, options, redirectDepth + 1));
          return;
        }

        if (status < 200 || status >= 300) {
          res.resume();
          fail(new Error(`Download failed (HTTP ${status})`));
          return;
        }

        const totalBytes = Number(res.headers['content-length']) || options.expectedSize || 0;
        let receivedBytes = 0;
        let lastReportAt = 0;
        const hash = crypto.createHash('sha256');
        fileStream = fs.createWriteStream(destPath);

        res.on('data', (chunk) => {
          receivedBytes += chunk.length;
          hash.update(chunk);
          if (typeof options.onProgress === 'function') {
            const now = Date.now();
            if (now - lastReportAt >= 100 || (totalBytes > 0 && receivedBytes >= totalBytes)) {
              lastReportAt = now;
              const percent = totalBytes > 0 ? Math.min(100, Math.round((receivedBytes / totalBytes) * 100)) : null;
              options.onProgress({ receivedBytes, totalBytes, percent });
            }
          }
        });

        res.on('error', (err) => fail(err));
        fileStream.on('error', (err) => fail(err));

        fileStream.on('finish', () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (options.signal) options.signal.removeEventListener('abort', onAbort);
          resolve({
            filePath: destPath,
            size: receivedBytes,
            sha256: hash.digest('hex'),
          });
        });

        res.pipe(fileStream);
      }
    );

    req.on('error', (err) => fail(err));
    req.end();
  });
}

async function downloadUpdate(asset, options = {}) {
  if (!asset || typeof asset.url !== 'string' || typeof asset.name !== 'string') {
    throw new Error('Invalid update asset');
  }
  const safeName = path.basename(asset.name);
  if (!SAFE_FILENAME_RE.test(safeName)) {
    throw new Error(`Invalid installer filename: ${safeName}`);
  }

  const destDir = options.destDir || os.tmpdir();
  fs.mkdirSync(destDir, { recursive: true });
  const destPath = path.join(destDir, `${Date.now()}-${safeName}`);

  const result = await downloadFileWithRedirects(asset.url, destPath, {
    ...options,
    expectedSize: asset.size || 0,
  });

  if (asset.sha256 && result.sha256.toLowerCase() !== asset.sha256.toLowerCase()) {
    try {
      fs.unlinkSync(result.filePath);
    } catch {}
    throw new Error('SHA-256 checksum mismatch for downloaded installer');
  }

  return result;
}

module.exports = {
  DEFAULT_REPO,
  parseSemver,
  compareSemver,
  isNewerVersion,
  extractSha256,
  selectInstallerAsset,
  isAllowedDownloadUrl,
  checkForUpdates,
  downloadUpdate,
};
