'use strict';

(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.M3_I18N = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const SUPPORTED_LANGS = ['en', 'fr'];
  const LINKS = {
    github: 'https://github.com/jpthony/M3-API-Explorer',
    buyMeACoffee: 'https://buymeacoffee.com/jpthony',
  };

  const DICT = {
    en: {
      appTitle: 'M3 API Explorer',
      subtitle: 'Browse M3 API programs, transactions, and fields (On-Premise ISO & CloudSuite ION API)',

      // Menu
      menuFile: 'File',
      menuManageConnections: 'Manage connections…',
      menuNewProfile: 'New connection profile…',
      menuImportIonapi: 'Import .ionapi file…',
      menuQuit: 'Quit',
      menuConnection: 'Connection',
      menuNoProfile: 'No profile configured',
      menuAllowExecuteActive: 'Allow transaction execution (active profile)',
      menuTestActive: 'Test active connection',
      menuReloadPrograms: 'Reload programs',
      menuEdit: 'Edit',
      menuUndo: 'Undo',
      menuRedo: 'Redo',
      menuCut: 'Cut',
      menuCopy: 'Copy',
      menuPaste: 'Paste',
      menuSelectAll: 'Select All',
      menuView: 'View',
      menuLanguage: 'Language',
      menuToggleTheme: 'Toggle light / dark theme',
      menuZoomIn: 'Zoom In',
      menuZoomOut: 'Zoom Out',
      menuResetZoom: 'Actual Size',
      menuDevTools: 'Developer Tools',
      menuHelp: 'Help',
      menuBuyMeACoffee: 'Support this project (Buy Me a Coffee)',
      menuGitHub: 'GitHub Repository',
      menuAbout: 'About M3 API Explorer',
      aboutDetail:
        'Version {version}\nActive profile: {env}\nSaved profiles: {count}\n\nOn-Premise ISO (Basic Auth) & CloudSuite ION API (OAuth2).\n\nSupport: {bmc}',
      aboutNotConfigured: 'No connection configured',
      openIonapiTitle: 'Select a .ionapi file',
      filterIonapi: 'ION API file (*.ionapi)',
      filterJson: 'JSON files (*.json)',
      filterAll: 'All files',

      // Topbar & Banner
      notConfigured: 'Not configured',
      clickToManage: 'Click to manage profiles',
      clickToCreate: 'Click to create an M3 connection profile',
      switchEnvTitle: 'Switch environment',
      btnConnections: 'Connections',
      btnConnectionsTitle: 'Manage connection profiles (Ctrl+,)',
      btnReloadTitle: 'Reload programs (F5)',
      btnThemeTitle: 'Toggle light / dark theme',
      langSwitchTitle: 'Switch language (EN / FR)',
      bannerTitle: 'No M3 connection profile configured',
      bannerText: 'Create one or more named profiles (DEV, TRN, PRD…) using On-Premise ISO (login/password) or CloudSuite (.ionapi file).',
      bannerCta: 'Create a profile',

      // Programs
      programCardTitle: 'M3 Program',
      programCount: '{count} programs',
      programPlaceholder: 'Search a program (e.g. MMS100MI, OIS100MI, APS450MI_AddLine…)',
      clearLabel: 'Clear',
      tipsTitle: 'Tips:',
      tipCode: 'Program code:',
      tipKeywords: 'English description keywords, in any order:',
      tipDirect: 'to jump directly to a transaction:',

      // Transactions
      transactionsTitle: 'Transactions',
      transactionsFilter: 'Filter transactions…',
      colTransaction: 'Transaction',
      colDescription: 'Description',
      colActions: 'Actions',
      actDocTitle: 'Markdown documentation',
      actTestTitle: 'Test transaction',
      noTransactions: 'No transactions found.',

      // Fields
      fieldsTitle: 'Fields',
      tabInput: 'Input',
      tabOutput: 'Output',
      fieldsFilter: 'Filter fields…',
      colField: 'Field',
      colType: 'Type',
      colLength: 'Len.',
      colMandatory: 'Req.',
      mandatoryLabel: 'Mandatory',
      noFields: 'No fields',
      typeAlpha: 'Alpha',
      typeNumeric: 'Numeric',
      typeDate: 'Date',
      loading: 'Loading…',
      errorPrefix: 'Error: {error}',

      // Config Modal
      cfgTitle: 'M3 Connection Profiles',
      cfgSidebarTitle: 'Profiles',
      cfgNewBtn: 'New',
      cfgEmptySidebar: 'No saved profile yet.<br>Fill in the form to create your first profile.',
      cfgActiveBadge: 'Active',
      cfgProfileName: 'Profile name',
      cfgProfileNamePlaceholder: 'e.g. DEV ISO, TRN Cloud, PRD…',
      cfgProfileNameHelp: 'Leave empty to auto-generate a name (e.g. <code>DEV ISO</code> or <code>Cloud TRN</code>).',
      cfgModeIsoTitle: 'ISO (On-Premise)',
      cfgModeIsoSub: 'Login / password (Basic Auth)',
      cfgModeCloudTitle: 'Cloud (ION API)',
      cfgModeCloudSub: '.ionapi file (OAuth2)',
      cfgIsoUrl: 'M3 REST API URL',
      cfgIsoUrlPlaceholder: 'http://m3-server:16301/m3api-rest/execute',
      cfgIsoUrlHelp: 'DEV: <code>16301</code> · PROD: <code>16101</code> · REP: <code>16401</code>',
      cfgIsoUser: 'Username (login)',
      cfgIsoPass: 'Password',
      cfgPassSaved: 'Saved',
      cfgPassPlaceholderNew: 'M3 password',
      cfgPassPlaceholderSaved: '•••••••• (unchanged)',
      cfgPassHintSaved: 'Leave blank to keep the currently saved password for this profile.',
      cfgTogglePassTitle: 'Show / hide password',
      cfgDropTitle: 'Drag & drop a <code>.ionapi</code> file here',
      cfgDropSub: 'or click to browse (ION API Authorized App of type "Backend Service")',
      cfgReplaceBtn: 'Replace',
      cfgRemoveBtn: 'Remove',
      cfgTenant: 'Tenant',
      cfgApp: 'Application',
      cfgIonUrl: 'ION URL',
      cfgAllowExec: 'Allow transaction execution on this profile',
      cfgAllowExecHelp: 'Enables the "Test" button only on this environment (e.g. DEV / TRN) while keeping PRD read-only.',
      cfgDelete: 'Delete',
      cfgDeleteConfirm: 'Confirm?',
      cfgTest: 'Test',
      cfgCancel: 'Cancel',
      cfgSave: 'Save & activate',
      cfgTesting: 'Testing…',
      cfgTestOk: 'Connection successful ({ms} ms)',
      cfgTestFail: 'Connection failed',
      cfgIonapiValid: 'Valid .ionapi file ({label})',
      cfgIonapiInvalid: 'Invalid .ionapi file.',
      cfgReadError: 'Unable to read file: {error}',
      cfgSaveError: 'Failed to save profile',

      // Doc Modal
      docGenerating: 'Generating documentation…',
      docCopy: 'Copy',
      docDownload: 'Download .md',
      docInputHeading: 'Input parameters',
      docOutputHeading: 'Output parameters',
      docNoFieldMd: '_No fields._\n',

      // Test Modal
      testLoadingParams: 'Loading parameters…',
      testNoInput: 'No input parameters.',
      testResultHeading: 'Result',
      testClose: 'Close',
      testRun: 'Execute',
      testRunning: 'Running…',
      testErrorLabel: 'Error',
      testUnknownError: 'Unknown error',
      testOkCount: 'OK · {count} result{plural}',
      testNoData: 'No data returned.',
      testRecordN: 'Record {n}',
      testMaxRecsLabel: 'Max records',
      testMaxRecsTitle: 'Maximum records returned by M3 (maxrecs=0 removes the default 100-record limit, up to the server cap)',
      testMaxRecsDefault: 'Default (100)',
      testMaxRecsUnlimited: 'Unlimited (maxrecs=0)',
      testExportCsv: 'Export CSV',
      testExportCsvTitle: 'Download all {count} records as CSV',
      testShowMore: 'Show {next} more ({shown} / {total})',

      // Toasts
      toastCopied: 'Copied!',
      toastCopyFailed: 'Unable to copy',
      toastCsvExported: 'CSV exported ({count} rows)',
      toastProgramsLoaded: '{count} programs loaded',
      toastActiveProfile: 'Active profile: {name}',
      toastProfileDeleted: 'Profile deleted',
      toastProfileSaved: 'Profile "{name}" activated',
      toastExecEnabled: 'Transaction execution enabled on this profile',
      toastExecDisabled: 'Read-only mode on this profile',
      toastTestingConn: 'Testing active connection…',
      toastTestOk: 'Connection OK ({ms} ms)',
      toastTestFail: 'Failed: {error}',

      // Footer
      footerCoffee: 'Buy me a coffee',
      footerGitHub: 'GitHub',
    },

    fr: {
      appTitle: 'M3 API Explorer',
      subtitle: "Parcourez les programmes, transactions et champs de l'API M3 (ISO On-Premise & CloudSuite ION API)",

      // Menu
      menuFile: 'Fichier',
      menuManageConnections: 'Gérer les connexions…',
      menuNewProfile: 'Nouveau profil de connexion…',
      menuImportIonapi: 'Importer un fichier .ionapi…',
      menuQuit: 'Quitter',
      menuConnection: 'Connexion',
      menuNoProfile: 'Aucun profil configuré',
      menuAllowExecuteActive: "Autoriser l'exécution des transactions (profil actif)",
      menuTestActive: 'Tester la connexion active',
      menuReloadPrograms: 'Recharger les programmes',
      menuEdit: 'Édition',
      menuUndo: 'Annuler',
      menuRedo: 'Rétablir',
      menuCut: 'Couper',
      menuCopy: 'Copier',
      menuPaste: 'Coller',
      menuSelectAll: 'Tout sélectionner',
      menuView: 'Affichage',
      menuLanguage: 'Langue',
      menuToggleTheme: 'Basculer thème clair / sombre',
      menuZoomIn: 'Zoom avant',
      menuZoomOut: 'Zoom arrière',
      menuResetZoom: 'Taille réelle',
      menuDevTools: 'Outils de développement',
      menuHelp: 'Aide',
      menuBuyMeACoffee: 'Soutenir le projet (Buy Me a Coffee)',
      menuGitHub: 'Dépôt GitHub',
      menuAbout: 'À propos de M3 API Explorer',
      aboutDetail:
        'Version {version}\nProfil actif : {env}\nProfils enregistrés : {count}\n\nConnexion ISO (On-Premise Basic Auth) & CloudSuite (ION API OAuth2).\n\nSoutenir : {bmc}',
      aboutNotConfigured: 'Aucune connexion configurée',
      openIonapiTitle: 'Sélectionner un fichier .ionapi',
      filterIonapi: 'Fichier ION API (*.ionapi)',
      filterJson: 'Fichiers JSON (*.json)',
      filterAll: 'Tous les fichiers',

      // Topbar & Banner
      notConfigured: 'Non configuré',
      clickToManage: 'Cliquer pour gérer les profils',
      clickToCreate: 'Cliquer pour créer un profil de connexion M3',
      switchEnvTitle: "Changer d'environnement",
      btnConnections: 'Connexions',
      btnConnectionsTitle: 'Gérer les profils de connexion (Ctrl+,)',
      btnReloadTitle: 'Recharger les programmes (F5)',
      btnThemeTitle: 'Basculer thème clair / sombre',
      langSwitchTitle: 'Changer de langue (EN / FR)',
      bannerTitle: 'Aucun profil de connexion M3 configuré',
      bannerText: 'Créez un ou plusieurs profils nommés (DEV, TRN, PRD…) en mode ISO (login/mdp) ou CloudSuite (fichier .ionapi).',
      bannerCta: 'Créer un profil',

      // Programs
      programCardTitle: 'Programme M3',
      programCount: '{count} programmes',
      programPlaceholder: 'Rechercher un programme (ex : MMS100MI, OIS100MI, APS450MI_AddLine…)',
      clearLabel: 'Effacer',
      tipsTitle: 'Astuces :',
      tipCode: 'Code programme :',
      tipKeywords: "Mots-clés anglais de la description, dans n'importe quel ordre :",
      tipDirect: 'pour aller directement à la transaction :',

      // Transactions
      transactionsTitle: 'Transactions',
      transactionsFilter: 'Filtrer les transactions…',
      colTransaction: 'Transaction',
      colDescription: 'Description',
      colActions: 'Actions',
      actDocTitle: 'Documentation Markdown',
      actTestTitle: 'Tester la transaction',
      noTransactions: 'Aucune transaction trouvée.',

      // Fields
      fieldsTitle: 'Champs',
      tabInput: 'Entrée',
      tabOutput: 'Sortie',
      fieldsFilter: 'Filtrer les champs…',
      colField: 'Champ',
      colType: 'Type',
      colLength: 'Long.',
      colMandatory: 'Obl.',
      mandatoryLabel: 'Obligatoire',
      noFields: 'Aucun champ',
      typeAlpha: 'Alpha',
      typeNumeric: 'Numérique',
      typeDate: 'Date',
      loading: 'Chargement…',
      errorPrefix: 'Erreur : {error}',

      // Config Modal
      cfgTitle: 'Profils de connexion M3',
      cfgSidebarTitle: 'Profils',
      cfgNewBtn: 'Nouveau',
      cfgEmptySidebar: 'Aucun profil enregistré.<br>Remplissez le formulaire pour créer votre premier profil.',
      cfgActiveBadge: 'Actif',
      cfgProfileName: 'Nom du profil',
      cfgProfileNamePlaceholder: 'Ex : DEV ISO, TRN Cloud, PRD…',
      cfgProfileNameHelp: 'Laissez vide pour générer un nom automatiquement (ex : <code>DEV ISO</code> ou <code>Cloud TRN</code>).',
      cfgModeIsoTitle: 'ISO (On-Premise)',
      cfgModeIsoSub: 'Login / mot de passe (Basic Auth)',
      cfgModeCloudTitle: 'Cloud (ION API)',
      cfgModeCloudSub: 'Fichier .ionapi (OAuth2)',
      cfgIsoUrl: 'URL M3 REST API',
      cfgIsoUrlPlaceholder: 'http://serveur-m3:16301/m3api-rest/execute',
      cfgIsoUrlHelp: 'DEV : <code>16301</code> · PROD : <code>16101</code> · REP : <code>16401</code>',
      cfgIsoUser: 'Identifiant (login)',
      cfgIsoPass: 'Mot de passe',
      cfgPassSaved: 'Enregistré',
      cfgPassPlaceholderNew: 'Mot de passe M3',
      cfgPassPlaceholderSaved: '•••••••• (inchangé)',
      cfgPassHintSaved: 'Laissez vide pour conserver le mot de passe enregistré pour ce profil.',
      cfgTogglePassTitle: 'Afficher / masquer le mot de passe',
      cfgDropTitle: 'Glissez-déposez un fichier <code>.ionapi</code> ici',
      cfgDropSub: 'ou cliquez pour parcourir (Authorized App de type « Backend Service »)',
      cfgReplaceBtn: 'Remplacer',
      cfgRemoveBtn: 'Retirer',
      cfgTenant: 'Tenant',
      cfgApp: 'Application',
      cfgIonUrl: 'URL ION',
      cfgAllowExec: "Autoriser l'exécution des transactions sur ce profil",
      cfgAllowExecHelp: "Permet d'activer le bouton « Tester » uniquement sur cet environnement (ex : DEV / TRN) tout en gardant PRD en lecture seule.",
      cfgDelete: 'Supprimer',
      cfgDeleteConfirm: 'Confirmer ?',
      cfgTest: 'Tester',
      cfgCancel: 'Annuler',
      cfgSave: 'Enregistrer et activer',
      cfgTesting: 'Test en cours…',
      cfgTestOk: 'Connexion réussie ({ms} ms)',
      cfgTestFail: 'Échec de connexion',
      cfgIonapiValid: 'Fichier .ionapi valide ({label})',
      cfgIonapiInvalid: 'Fichier .ionapi invalide.',
      cfgReadError: 'Impossible de lire le fichier : {error}',
      cfgSaveError: 'Erreur de sauvegarde',

      // Doc Modal
      docGenerating: 'Génération de la documentation…',
      docCopy: 'Copier',
      docDownload: 'Télécharger .md',
      docInputHeading: "Paramètres d'entrée",
      docOutputHeading: 'Paramètres de sortie',
      docNoFieldMd: '_Aucun champ._\n',

      // Test Modal
      testLoadingParams: 'Chargement des paramètres…',
      testNoInput: "Aucun paramètre d'entrée.",
      testResultHeading: 'Résultat',
      testClose: 'Fermer',
      testRun: 'Exécuter',
      testRunning: 'Exécution…',
      testErrorLabel: 'Erreur',
      testUnknownError: 'Erreur inconnue',
      testOkCount: 'OK · {count} résultat{plural}',
      testNoData: 'Aucune donnée retournée.',
      testRecordN: 'Enregistrement {n}',
      testMaxRecsLabel: 'Max. lignes',
      testMaxRecsTitle: "Nombre maximal d'enregistrements retournés par M3 (maxrecs=0 lève la limite par défaut de 100 lignes, jusqu'au plafond serveur)",
      testMaxRecsDefault: 'Défaut (100)',
      testMaxRecsUnlimited: 'Sans limite (maxrecs=0)',
      testExportCsv: 'Exporter CSV',
      testExportCsvTitle: 'Télécharger les {count} enregistrements en CSV',
      testShowMore: 'Afficher {next} de plus ({shown} / {total})',

      // Toasts
      toastCopied: 'Copié !',
      toastCopyFailed: 'Copie impossible',
      toastCsvExported: 'CSV exporté ({count} lignes)',
      toastProgramsLoaded: '{count} programmes chargés',
      toastActiveProfile: 'Profil actif : {name}',
      toastProfileDeleted: 'Profil supprimé',
      toastProfileSaved: 'Profil « {name} » activé',
      toastExecEnabled: 'Exécution activée sur ce profil',
      toastExecDisabled: 'Mode consultation seule sur ce profil',
      toastTestingConn: 'Test de connexion en cours…',
      toastTestOk: 'Connexion OK ({ms} ms)',
      toastTestFail: 'Échec : {error}',

      // Footer
      footerCoffee: 'Buy me a coffee',
      footerGitHub: 'GitHub',
    },
  };

  function normalizeLang(lang) {
    if (typeof lang !== 'string') return 'en';
    const base = lang.toLowerCase().slice(0, 2);
    return SUPPORTED_LANGS.includes(base) ? base : 'en';
  }

  function translate(lang, key, vars) {
    const l = normalizeLang(lang);
    let str = (DICT[l] && DICT[l][key]) || (DICT.en && DICT.en[key]) || key;
    if (vars && typeof vars === 'object') {
      for (const [k, v] of Object.entries(vars)) {
        str = str.replaceAll(`{${k}}`, String(v ?? ''));
      }
    }
    return str;
  }

  return {
    SUPPORTED_LANGS,
    LINKS,
    DICT,
    normalizeLang,
    t: translate,
  };
});
