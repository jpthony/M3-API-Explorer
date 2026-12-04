<?php
// Copier en config.php et renseigner les accès. config.php n'est pas versionné.
return [
    // 'onprem' : M3 on-premise (auth Basic) · 'cloud' : M3 CloudSuite via ION API (OAuth2)
    'mode' => 'onprem',

    // ── onprem ── DEV : 16301 · PROD : 16101 · REP : 16401
    'base_url' => 'http://m3-server.local:16301/m3api-rest/execute',
    'user'     => 'M3USER',
    'password' => '',

    // ── cloud ── fichier .ionapi téléchargé depuis ION API (Authorized Apps, type "Backend Service")
    'ionapi' => __DIR__ . '/ExtAPP_TRN.ionapi',

    // IP autorisées à appeler api.php ('*' = tout le monde). L'outil exécute des transactions M3 avec ce compte.
    'allowed_ips' => ['127.0.0.1', '::1'],
    // Autoriser l'exécution des transactions (bouton "Tester"). false = consultation seule.
    'allow_execute' => false,
];
