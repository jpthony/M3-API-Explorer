# M3 API Explorer

**English** | [Français](README.fr.md)

[![Latest release](https://img.shields.io/github/v/release/jpthony/M3-API-Explorer?style=for-the-badge)](https://github.com/jpthony/M3-API-Explorer/releases/latest)
[![Buy Me A Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-ffdd00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://buymeacoffee.com/jpthony)

An **Electron** desktop application to browse **Infor M3** REST APIs (MI programs, transactions, input/output fields), generate Markdown documentation, and test transactions, supporting both **On-Premise ISO** and **Infor CloudSuite (ION API)**.

![M3 API Explorer: program search](docs/screenshots/explorer.png)

---

## Download

Get the Windows installer (`M3-API-Explorer-Setup-<version>.exe`, or the portable ZIP) from the **[latest release](https://github.com/jpthony/M3-API-Explorer/releases/latest)**. Once installed, the app checks for updates on its own.

---

## Features

- **Dual M3 Connection Modes**:
  - **ISO (On-Premise)**: HTTP Basic Auth (M3 REST URL + username / password), compatible with internal/self-signed TLS certificates.
  - **Cloud (Infor CloudSuite / ION API)**: drag-and-drop or file picker upload of `.ionapi` credentials, OAuth2 (`grant_type=password`) with token caching and automatic refresh on `401`.
- **Multiple Named Profiles** (`DEV`, `TRN`, `PRD`…):
  - Switch environments in 1 click from the **Connection** native menu or the topbar selector.
  - Per-profile **Allow transaction execution** toggle (e.g. allow testing on `DEV`/`TRN` while keeping `PRD` strictly read-only).
  - Live connection test with latency measurement before saving.
- **Encrypted Local Storage**: passwords and `.ionapi` contents are encrypted at rest using Electron `safeStorage` (Windows DPAPI) and never exposed to the renderer process.
- **Bilingual UI (English / French)**: instant language switching from the topbar (`EN` / `FR`) or **View → Language**, persisted automatically.
- **Fast API Exploration**:
  - Smart search by program code (`MMS200MI`, `OIS`), English description keywords (`customer order`, `supplier`, `stock`), or direct `PROGRAM_TRANSACTION` syntax (`APS450MI_AddLine`).
  - Real-time filtering for transactions and fields (Input / Output) with 1-click field name copy.
  - Export transaction documentation as **Markdown** (`.md`).
  - Interactive transaction runner with structured record output, configurable `maxrecs` limit (including `maxrecs=0`) and **CSV export** for list transactions.
- **Light & Dark Theme** synced with OS preference or toggled manually (`Ctrl+Shift+T`).
- **Built-in Updates**: silent startup check and **Help → Check for updates…** against GitHub Releases, with SHA-256 verification and 1-click installer launch.

---

## Quick Start

- **Node.js** 18+ (tested with Node 24)
- **npm**

```bash
# Install dependencies
npm install

# Start the Electron app
npm start
```

---

## Configuring a Connection

Open the profile manager via the **Connections** button, **Connection → Manage connections…**, or `Ctrl+,`.

### 1. On-Premise ISO

- **Profile name** *(optional)*: e.g. `DEV ISO`, `PROD ISO` (auto-suggested from the port if omitted).
- **M3 REST API URL**: e.g. `http://m3-server.local:16301/m3api-rest/execute`
  - Common ports: `16301` (DEV), `16101` (PROD), `16401` (REP).
- **Username & Password**: M3 user authorized to call `MRS001MI` (and business APIs). When editing an existing profile, leave the password blank to keep the saved password.

Click **Test** to verify connectivity (`MRS001MI/LstPrograms`), then **Save & activate**.

![ISO connection profile](docs/screenshots/profile-iso.png)

### 2. CloudSuite (ION API)

1. In **Infor OS → ION API → Authorized Apps**, create or open an app of type **Backend Service** and download the `.ionapi` credentials file.
2. In **M3 API Explorer**, select the **Cloud (ION API)** tab and either:
   - **drag & drop** the `.ionapi` file into the dropzone, or
   - click the dropzone (or use **File → Import .ionapi file…** / `Ctrl+O`).
3. Required keys (`ti`, `iu`, `pu`, `ot`, `ci`, `cs`, `saak`, `sask`) are validated automatically and the tenant summary is displayed.
4. Click **Test**, then **Save & activate**.

![Cloud (ION API) connection profile](docs/screenshots/profile-cloud.png)

> **Safety tip:** *Allow transaction execution* is disabled by default for every new profile. Keep it off for `PRD` environments.

---

## Keyboard Shortcuts

| Shortcut | Menu | Action |
|---|---|---|
| `Ctrl+,` | File / Connection | Open connection profile manager |
| `Ctrl+N` | File / Connection | Create a new connection profile |
| `Ctrl+O` | File | Import a `.ionapi` file directly |
| `F5` | Connection | Reload M3 programs list |
| `Ctrl+Shift+T` | View | Toggle light / dark theme |
| `F12` | View | Toggle Developer Tools |

---

## Building for Windows

Packaging bundles only `electron/`, `shared/`, `renderer/`, `assets/`, and `package.json` into `app.asar` (no `.ionapi` or local config files are ever packaged).

```bash
# Build the Windows Setup installer (NSIS, per-user, no admin rights required)
npm run build:win

# Other targets
npm run pack                # Unpacked folder dist/win-unpacked/ only
npm run build:win:installer # Alias for build:win (dist/M3-API-Explorer-Setup-<version>.exe)
npm run build:win:zip       # Portable ZIP archive (dist/M3 API Explorer-<version>-win.zip)

# Regenerate assets/icon.png and assets/icon.ico
npm run icon
```

---

## Tests

Built-in Node.js tests (`node:test`) verify `.ionapi` parsing, ISO Basic Auth & v1 normalization, Cloud OAuth2 token caching & v2 parsing, encrypted multi-profile `ConfigStore` + v1 migration, and EN/FR i18n completeness:

```bash
npm test
```

---

## Project Structure

```text
m3-api-explorer/
├── electron/
│   ├── main.js          # Main process, BrowserWindow, native menu, IPC handlers
│   ├── preload.js       # Secure contextBridge (window.m3Api)
│   ├── m3Client.js      # Native Node HTTP/HTTPS M3 ISO (v1) & Cloud ION API (OAuth2 + v2) client
│   └── configStore.js   # Multi-profile persistence & safeStorage encryption
├── shared/
│   └── i18n.js          # Shared EN / FR dictionary (main & renderer)
├── renderer/
│   └── index.html       # Desktop UI (explorer, Markdown doc, transaction tester, profiles)
├── build/
│   └── installer.nsi    # NSIS MUI2 Windows installer script
├── assets/
│   ├── icon.ico         # Multi-resolution Windows icon
│   └── icon.png         # 256×256 PNG icon
├── scripts/
│   ├── build-installer.js
│   ├── generate-icon.js
│   └── before-build.js
├── test/
│   └── m3.test.js       # Automated unit tests
└── package.json
```

---

## Troubleshooting

- **Local config path**: `%APPDATA%\m3-api-explorer\config.json` (delete this file to reset all profiles).
- **`401 Unauthorized`**: verify your ISO login/password, or ensure the ION API Service Account (`saak`/`sask`) is active and mapped to a valid M3 user.
- **Incomplete `.ionapi` file**: make sure the ION API Authorized App is created as **Backend Service** (not *Web App*).

---

## Support

If this tool saves you time working with Infor M3 APIs, feel free to support the project:

[![Buy Me A Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-ffdd00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://buymeacoffee.com/jpthony)
