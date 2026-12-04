'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { parseIonapi, describeEnv } = require('./m3Client');
const { normalizeLang } = require('../shared/i18n');

function createDefaultCrypto(safeStorage) {
  return {
    encrypt(plain) {
      if (!plain) return '';
      if (
        safeStorage &&
        typeof safeStorage.isEncryptionAvailable === 'function' &&
        safeStorage.isEncryptionAvailable()
      ) {
        return 'enc:' + safeStorage.encryptString(plain).toString('base64');
      }
      return 'plain:' + Buffer.from(plain, 'utf8').toString('base64');
    },
    decrypt(stored) {
      if (!stored || typeof stored !== 'string') return '';
      if (stored.startsWith('enc:')) {
        if (safeStorage && typeof safeStorage.decryptString === 'function') {
          try {
            return safeStorage.decryptString(Buffer.from(stored.slice(4), 'base64'));
          } catch {
            return '';
          }
        }
        return '';
      }
      if (stored.startsWith('plain:')) {
        return Buffer.from(stored.slice(6), 'base64').toString('utf8');
      }
      return stored;
    },
  };
}

function emptyIso() {
  return { baseUrl: '', user: '', passwordEnc: '' };
}

function emptyCloud() {
  return { filename: '', ti: '', cn: '', iu: '', label: '', ionapiEnc: '' };
}

function normalizeProfile(raw) {
  return {
    id: typeof raw?.id === 'string' && raw.id.trim() ? raw.id.trim() : crypto.randomUUID(),
    name: typeof raw?.name === 'string' ? raw.name.trim() : '',
    mode: raw?.mode === 'cloud' ? 'cloud' : 'iso',
    allowExecute: Boolean(raw?.allowExecute),
    iso: {
      baseUrl: typeof raw?.iso?.baseUrl === 'string' ? raw.iso.baseUrl : '',
      user: typeof raw?.iso?.user === 'string' ? raw.iso.user : '',
      passwordEnc: typeof raw?.iso?.passwordEnc === 'string' ? raw.iso.passwordEnc : '',
    },
    cloud: {
      filename: typeof raw?.cloud?.filename === 'string' ? raw.cloud.filename : '',
      ti: typeof raw?.cloud?.ti === 'string' ? raw.cloud.ti : '',
      cn: typeof raw?.cloud?.cn === 'string' ? raw.cloud.cn : '',
      iu: typeof raw?.cloud?.iu === 'string' ? raw.cloud.iu : '',
      label: typeof raw?.cloud?.label === 'string' ? raw.cloud.label : '',
      ionapiEnc: typeof raw?.cloud?.ionapiEnc === 'string' ? raw.cloud.ionapiEnc : '',
    },
  };
}

function emptyState(defaultLang = 'en') {
  return {
    version: 2,
    language: normalizeLang(defaultLang),
    activeProfileId: null,
    profiles: [],
  };
}

function suggestProfileName(profile) {
  if (profile.mode === 'cloud') {
    if (profile.cloud.label) return `Cloud ${profile.cloud.label}`;
    if (profile.cloud.cn) return profile.cloud.cn;
    return 'Cloud ION';
  }
  if (profile.iso.baseUrl) {
    try {
      const u = new URL(profile.iso.baseUrl);
      if (u.port === '16301') return 'DEV ISO';
      if (u.port === '16101') return 'PROD ISO';
      if (u.port === '16401') return 'REP ISO';
      return u.port ? `ISO :${u.port}` : `ISO ${u.hostname}`;
    } catch {
      return 'ISO';
    }
  }
  return 'ISO';
}

class ConfigStore {
  constructor(configFilePath, safeStorage = null, defaultLang = 'en') {
    this.configFilePath = configFilePath;
    this.crypto = createDefaultCrypto(safeStorage);
    this.defaultLang = normalizeLang(defaultLang);
    this.state = this._readDisk();
  }

  _migrateV1(raw) {
    const profiles = [];
    let activeId = null;

    const hasIso = Boolean(raw.iso?.baseUrl && raw.iso?.user);
    const hasCloud = Boolean(raw.cloud?.ionapiEnc && raw.cloud?.ti);

    if (hasIso) {
      const p = normalizeProfile({
        mode: 'iso',
        allowExecute: Boolean(raw.allowExecute),
        iso: raw.iso,
        cloud: emptyCloud(),
      });
      p.name = suggestProfileName(p);
      profiles.push(p);
      if ((raw.mode || 'iso') === 'iso') activeId = p.id;
    }

    if (hasCloud) {
      const p = normalizeProfile({
        mode: 'cloud',
        allowExecute: Boolean(raw.allowExecute),
        iso: emptyIso(),
        cloud: raw.cloud,
      });
      p.name = suggestProfileName(p);
      profiles.push(p);
      if (raw.mode === 'cloud') activeId = p.id;
    }

    if (!activeId && profiles.length > 0) {
      activeId = profiles[0].id;
    }

    return {
      version: 2,
      language: raw.language ? normalizeLang(raw.language) : this.defaultLang,
      activeProfileId: activeId,
      profiles,
    };
  }

  _readDisk() {
    const base = emptyState(this.defaultLang);
    try {
      if (!fs.existsSync(this.configFilePath)) return base;
      const raw = JSON.parse(fs.readFileSync(this.configFilePath, 'utf8'));
      if (!raw || typeof raw !== 'object') return base;

      if (Array.isArray(raw.profiles)) {
        const profiles = raw.profiles.map(normalizeProfile);
        const activeValid = profiles.some((p) => p.id === raw.activeProfileId);
        return {
          version: 2,
          language: raw.language ? normalizeLang(raw.language) : this.defaultLang,
          activeProfileId: activeValid ? raw.activeProfileId : profiles[0]?.id || null,
          profiles,
        };
      }

      // Migration automatique depuis le format v1 (mono-profil)
      return this._migrateV1(raw);
    } catch {
      return base;
    }
  }

  _writeDisk() {
    const dir = path.dirname(this.configFilePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmp = this.configFilePath + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf8');
    fs.renameSync(tmp, this.configFilePath);
  }

  _findProfile(id) {
    if (!id) return null;
    return this.state.profiles.find((p) => p.id === id) || null;
  }

  _getActiveProfile() {
    return this._findProfile(this.state.activeProfileId);
  }

  _isProfileConfigured(profile) {
    if (!profile) return false;
    if (profile.mode === 'cloud') {
      return Boolean(profile.cloud.ionapiEnc && profile.cloud.ti);
    }
    return Boolean(profile.iso.baseUrl && profile.iso.user);
  }

  isConfigured() {
    return this._isProfileConfigured(this._getActiveProfile());
  }

  _buildRuntimeFromProfile(profile, override = null) {
    const mode =
      override?.mode === 'cloud' || override?.mode === 'iso'
        ? override.mode
        : profile?.mode || 'iso';

    if (mode === 'cloud') {
      let ionapiRaw = '';
      let filename = profile?.cloud?.filename || '';

      if (override?.cloud?.ionapiContent) {
        ionapiRaw = override.cloud.ionapiContent;
        filename = override.cloud.filename || filename;
      } else if (!override?.cloud?.clearIonapi && profile?.cloud?.ionapiEnc) {
        ionapiRaw = this.crypto.decrypt(profile.cloud.ionapiEnc);
      }

      if (!ionapiRaw) {
        return { mode: 'cloud', ionapi: null, filename: '' };
      }

      const { ion } = parseIonapi(ionapiRaw);
      return {
        mode: 'cloud',
        ionapi: ion,
        filename,
        allowExecute:
          override?.allowExecute !== undefined
            ? Boolean(override.allowExecute)
            : Boolean(profile?.allowExecute),
      };
    }

    const baseUrl =
      override?.iso?.baseUrl !== undefined
        ? String(override.iso.baseUrl).trim()
        : profile?.iso?.baseUrl || '';
    const user =
      override?.iso?.user !== undefined
        ? String(override.iso.user).trim()
        : profile?.iso?.user || '';

    let password;
    if (override?.iso?.password !== undefined && override.iso.password !== '') {
      password = String(override.iso.password);
    } else if (override?.iso?.clearPassword) {
      password = '';
    } else if (profile?.iso?.passwordEnc) {
      password = this.crypto.decrypt(profile.iso.passwordEnc);
    } else {
      password = '';
    }

    return {
      mode: 'iso',
      baseUrl,
      user,
      password,
      allowExecute:
        override?.allowExecute !== undefined
          ? Boolean(override.allowExecute)
          : Boolean(profile?.allowExecute),
    };
  }

  getRuntimeConfig(override = null) {
    if (override) {
      const baseProfile = override.id ? this._findProfile(override.id) : null;
      return this._buildRuntimeFromProfile(baseProfile, override);
    }
    return this._buildRuntimeFromProfile(this._getActiveProfile(), null);
  }

  _toPublicProfile(profile) {
    const configured = this._isProfileConfigured(profile);
    let env = null;
    if (configured) {
      try {
        const desc = describeEnv(this._buildRuntimeFromProfile(profile, null));
        if (desc) {
          env = { ...desc, profileName: profile.name };
        }
      } catch {
        env = null;
      }
    }

    return {
      id: profile.id,
      name: profile.name,
      mode: profile.mode,
      allowExecute: profile.allowExecute,
      isConfigured: configured,
      iso: {
        baseUrl: profile.iso.baseUrl,
        user: profile.iso.user,
        hasPassword: Boolean(profile.iso.passwordEnc),
      },
      cloud: {
        filename: profile.cloud.filename,
        ti: profile.cloud.ti,
        cn: profile.cloud.cn,
        iu: profile.cloud.iu,
        label: profile.cloud.label,
        hasIonapi: Boolean(profile.cloud.ionapiEnc),
      },
      env,
    };
  }

  getPublicConfig() {
    const profiles = this.state.profiles.map((p) => this._toPublicProfile(p));
    const activeProfile = profiles.find((p) => p.id === this.state.activeProfileId) || null;

    return {
      language: this.state.language || this.defaultLang,
      activeProfileId: activeProfile?.id || null,
      activeProfile,
      mode: activeProfile?.mode || 'iso',
      allowExecute: Boolean(activeProfile?.allowExecute),
      isConfigured: Boolean(activeProfile?.isConfigured),
      env: activeProfile?.env || null,
      profiles,
    };
  }

  getLanguage() {
    return this.state.language || this.defaultLang;
  }

  setLanguage(lang) {
    this.state.language = normalizeLang(lang);
    this._writeDisk();
    return this.getPublicConfig();
  }

  saveProfile(payload) {
    if (!payload || typeof payload !== 'object') {
      throw new Error('Configuration invalide.');
    }

    const existing = payload.id ? this._findProfile(payload.id) : null;
    const mode = payload.mode === 'cloud' ? 'cloud' : 'iso';

    const next = {
      id: existing ? existing.id : crypto.randomUUID(),
      name: typeof payload.name === 'string' ? payload.name.trim() : existing?.name || '',
      mode,
      allowExecute:
        payload.allowExecute !== undefined
          ? Boolean(payload.allowExecute)
          : Boolean(existing?.allowExecute),
      iso: existing ? { ...existing.iso } : emptyIso(),
      cloud: existing ? { ...existing.cloud } : emptyCloud(),
    };

    if (payload.iso) {
      const baseUrl = String(payload.iso.baseUrl || '').trim();
      const user = String(payload.iso.user || '').trim();

      if (baseUrl) {
        try {
          const parsed = new URL(baseUrl);
          if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            throw new Error('Protocole non supporté');
          }
        } catch {
          throw new Error('URL ISO invalide (attendu : http://... ou https://...).');
        }
      }

      next.iso.baseUrl = baseUrl;
      next.iso.user = user;

      if (payload.iso.clearPassword) {
        next.iso.passwordEnc = '';
      } else if (typeof payload.iso.password === 'string' && payload.iso.password.length > 0) {
        next.iso.passwordEnc = this.crypto.encrypt(payload.iso.password);
      }
    }

    if (payload.cloud) {
      if (payload.cloud.clearIonapi) {
        next.cloud = emptyCloud();
      } else if (typeof payload.cloud.ionapiContent === 'string' && payload.cloud.ionapiContent.trim()) {
        const { summary } = parseIonapi(payload.cloud.ionapiContent);
        next.cloud = {
          filename: String(payload.cloud.filename || 'config.ionapi'),
          ti: summary.ti,
          cn: summary.cn,
          iu: summary.iu,
          label: summary.label,
          ionapiEnc: this.crypto.encrypt(payload.cloud.ionapiContent),
        };
      }
    }

    if (mode === 'iso') {
      if (!next.iso.baseUrl || !next.iso.user) {
        throw new Error('En mode ISO, l’URL M3 et l’identifiant sont obligatoires.');
      }
    } else if (mode === 'cloud') {
      if (!next.cloud.ionapiEnc) {
        throw new Error('En mode Cloud, veuillez importer un fichier .ionapi.');
      }
    }

    if (!next.name) {
      next.name = suggestProfileName(next);
    }

    if (existing) {
      const idx = this.state.profiles.findIndex((p) => p.id === existing.id);
      this.state.profiles[idx] = next;
    } else {
      this.state.profiles.push(next);
    }

    if (payload.activate !== false || !this.state.activeProfileId) {
      this.state.activeProfileId = next.id;
    }

    this._writeDisk();
    const config = this.getPublicConfig();
    const profile = config.profiles.find((p) => p.id === next.id);
    return { profile, config };
  }

  deleteProfile(id) {
    const idx = this.state.profiles.findIndex((p) => p.id === id);
    if (idx === -1) {
      throw new Error('Profil introuvable.');
    }
    this.state.profiles.splice(idx, 1);
    if (this.state.activeProfileId === id) {
      this.state.activeProfileId = this.state.profiles[0]?.id || null;
    }
    this._writeDisk();
    return this.getPublicConfig();
  }

  setActiveProfile(id) {
    const found = this._findProfile(id);
    if (!found) {
      return { switched: false, reason: 'not_found', config: this.getPublicConfig() };
    }
    this.state.activeProfileId = found.id;
    this._writeDisk();
    return { switched: true, config: this.getPublicConfig() };
  }

  setAllowExecute(enabled) {
    const active = this._getActiveProfile();
    if (!active) return this.getPublicConfig();
    active.allowExecute = Boolean(enabled);
    this._writeDisk();
    return this.getPublicConfig();
  }
}

module.exports = { ConfigStore, suggestProfileName };
