# M3 API Explorer

[English](README.md) | **Français**

[![Dernière version](https://img.shields.io/github/v/release/jpthony/M3-API-Explorer?style=for-the-badge)](https://github.com/jpthony/M3-API-Explorer/releases/latest)
[![Buy Me A Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-ffdd00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://buymeacoffee.com/jpthony)

Application desktop **Electron** permettant d'explorer les API REST **Infor M3** (programmes MI, transactions, champs d'entrée/sortie), de générer automatiquement leur documentation Markdown et de tester des transactions, aussi bien en **ISO (On-Premise)** qu'en **CloudSuite (ION API)**.

![M3 API Explorer : recherche de programmes](docs/screenshots/explorer.png)

---

## Téléchargement

Téléchargez l'installeur Windows (`M3-API-Explorer-Setup-<version>.exe`, ou le ZIP portable) depuis la **[dernière release](https://github.com/jpthony/M3-API-Explorer/releases/latest)**. Une fois installée, l'application vérifie elle-même les mises à jour.

---

## Fonctionnalités

- **Double mode de connexion M3** :
  - **ISO (On-Premise)** : authentification HTTP Basic (URL REST M3 + identifiant / mot de passe), compatible avec les certificats TLS internes/auto-signés.
  - **Cloud (Infor CloudSuite / ION API)** : import d'un fichier `.ionapi` (parcourir ou glisser-déposer), authentification OAuth2 (`grant_type=password`), mise en cache et renouvellement automatique du jeton sur `401`.
- **Profils nommés multiples** (`DEV`, `TRN`, `PRD`…) :
  - Bascule instantanée depuis le menu natif **Connexion** ou le sélecteur de la barre supérieure.
  - Option **Autoriser l'exécution des transactions** configurable **indépendamment par profil** (ex. exécution activée sur `DEV` / `TRN`, consultation seule sur `PRD`).
  - Test de connexion en direct (avec mesure de latence) avant enregistrement.
- **Stockage chiffré des secrets** : les mots de passe ISO et les fichiers `.ionapi` sont chiffrés localement via Electron `safeStorage` (DPAPI sous Windows) et ne sont jamais exposés au processus de rendu.
- **Interface bilingue (Français / Anglais)** : changement de langue instantané depuis la barre supérieure (`FR` / `EN`) ou le menu **Affichage → Langue**, mémorisé automatiquement.
- **Exploration rapide** :
  - Recherche combinée par code programme (`MMS200MI`, `OIS`), mots-clés de description (`customer order`, `supplier`, `stock`) ou accès direct `PROGRAMME_TRANSACTION` (`APS450MI_AddLine`).
  - Filtrage temps réel des transactions et des champs (Entrée / Sortie), copie en 1 clic des noms de champs.
  - Export de documentation **Markdown** (`.md`) prête à partager.
  - Exécution interactive des transactions avec affichage structuré, choix de la limite `maxrecs` (dont `maxrecs=0`) et **export CSV** pour les transactions de type liste.
- **Thème clair / sombre** synchronisé avec le système ou basculable manuellement (`Ctrl+Shift+T`).
- **Mises à jour intégrées** : vérification silencieuse au démarrage et via **Aide → Rechercher des mises à jour…** depuis GitHub Releases, avec vérification SHA-256 et lancement en 1 clic de l'installateur.

---

## Prérequis et démarrage

- **Node.js** 18 ou supérieur (testé avec Node 24)
- **npm**

```bash
# Installer les dépendances
npm install

# Lancer l'application Electron
npm start
```

---

## Configurer une connexion M3

Ouvrez le gestionnaire de profils via le bouton **Connexions** dans l'interface, le menu **Connexion → Gérer les connexions…** ou le raccourci `Ctrl+,`.

### 1. Mode ISO (On-Premise)

Renseignez :
- **Nom du profil** *(optionnel)* : ex. `DEV ISO`, `PROD ISO` (généré automatiquement selon le port si laissé vide).
- **URL M3 REST API** : ex. `http://m3-server.local:16301/m3api-rest/execute`
  - Ports usuels : `16301` (DEV), `16101` (PROD), `16401` (REP).
- **Identifiant (login)** : compte utilisateur M3 autorisé à appeler `MRS001MI` (et les API métier).
- **Mot de passe** : chiffré à l'enregistrement. Lors d'une modification ultérieure du profil, laissez le champ vide pour conserver le mot de passe existant.

Cliquez sur **Tester** pour vérifier la connectivité (`MRS001MI/LstPrograms`), puis sur **Enregistrer et activer**.

![Profil de connexion ISO](docs/screenshots/profile-iso.png)

### 2. Mode Cloud (ION API)

1. Dans **Infor OS → ION API → Authorized Apps**, créez ou ouvrez une application de type **Backend Service** puis téléchargez les identifiants (fichier `.ionapi`).
2. Dans **M3 API Explorer**, choisissez l'onglet **Cloud (ION API)** puis :
   - **glissez-déposez** le fichier `.ionapi` dans la zone prévue, **ou**
   - cliquez sur la zone (ou utilisez **Fichier → Importer un fichier .ionapi…** / `Ctrl+O`).
3. L'application valide automatiquement la présence des champs requis (`ti`, `iu`, `pu`, `ot`, `ci`, `cs`, `saak`, `sask`) et affiche le résumé (Tenant, Application, URL ION).
4. Cliquez sur **Tester** puis **Enregistrer et activer**.

![Profil de connexion Cloud (ION API)](docs/screenshots/profile-cloud.png)

> **Sécurité :** l'option *Autoriser l'exécution des transactions* est désactivée par défaut sur chaque nouveau profil. Il est recommandé de ne l'activer que sur les environnements hors production (`DEV`, `TRN`, `TST`).

---

## Menu natif et raccourcis clavier

| Raccourci | Menu | Action |
|---|---|---|
| `Ctrl+,` | Fichier / Connexion | Ouvrir la gestion des profils de connexion |
| `Ctrl+N` | Fichier / Connexion | Créer un nouveau profil de connexion |
| `Ctrl+O` | Fichier | Importer directement un fichier `.ionapi` |
| `F5` | Connexion | Recharger la liste des programmes M3 |
| `Ctrl+Shift+T` | Affichage | Basculer entre le thème clair et le thème sombre |
| `F12` | Affichage | Ouvrir / fermer les outils de développement |

Le menu **Connexion** liste également tous les profils enregistrés pour basculer d'un environnement à l'autre en un clic.

---

## Build et packaging Windows

Le packaging n'embarque que les fichiers strictement nécessaires (`electron/`, `shared/`, `renderer/`, `assets/`, `package.json`). Aucun fichier `.ionapi` ni fichier de configuration local n'est inclus dans l'archive finale `app.asar`.

```bash
# Construire l'installateur Windows Setup .exe (NSIS, sans droits admin)
npm run build:win

# Autres cibles disponibles
npm run pack                # Dossier dist/win-unpacked/ uniquement
npm run build:win:installer # Alias de build:win (dist/M3-API-Explorer-Setup-<version>.exe)
npm run build:win:zip       # Archive portable ZIP (dist/M3 API Explorer-<version>-win.zip)

# Regénérer les icônes assets/icon.png et assets/icon.ico
npm run icon
```

---

## Tests

```bash
npm test
```

---

## Architecture du projet

```text
m3-api-explorer/
├── electron/
│   ├── main.js          # Processus principal, BrowserWindow, menu natif, handlers IPC
│   ├── preload.js       # Passerelle sécurisée (contextBridge → window.m3Api)
│   ├── m3Client.js      # Client HTTP/HTTPS M3 ISO (v1) & Cloud ION API (OAuth2 + v2)
│   └── configStore.js   # Persistance multi-profils, langue & chiffrement safeStorage
├── shared/
│   └── i18n.js          # Dictionnaire EN / FR partagé (main & renderer)
├── renderer/
│   └── index.html       # Interface utilisateur (explorateur, doc Markdown, test, profils)
├── build/
│   └── installer.nsi    # Script d'installateur Windows NSIS MUI2
├── assets/
│   ├── icon.ico         # Icône Windows multi-résolutions
│   └── icon.png         # Icône PNG 256×256
├── scripts/
│   ├── build-installer.js
│   ├── generate-icon.js
│   └── before-build.js
├── test/
│   └── m3.test.js       # Tests unitaires
└── package.json
```

---

## Dépannage

- **Emplacement de la configuration locale** : `%APPDATA%\m3-api-explorer\config.json` (supprimez ce fichier pour réinitialiser la configuration).
- **`401 Unauthorized`** : vérifiez le couple login/mot de passe en ISO, ou que le compte de service (`saak`/`sask`) de l'application ION API est bien actif et rattaché à un utilisateur M3.
- **Fichier `.ionapi` incomplet** : vérifiez que l'application ION API est bien de type **Backend Service** (et non *Web App*).

---

## Soutenir le projet

Si cet outil vous fait gagner du temps sur vos développements Infor M3, vous pouvez soutenir le projet :

[![Buy Me A Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-ffdd00?style=for-the-badge&logo=buy-me-a-coffee&logoColor=black)](https://buymeacoffee.com/jpthony)
