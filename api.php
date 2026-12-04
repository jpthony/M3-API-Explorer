<?php
// Proxy JSON vers l'API REST M3 (MRS001MI + exécution de transactions)
header('Content-Type: application/json; charset=utf-8');

function out(array $a): void { echo json_encode($a); exit; }

if (!is_file(__DIR__ . '/config.php')) out(['success' => false, 'error' => 'config.php manquant (voir config.example.php)']);
$cfg = require __DIR__ . '/config.php';

$ips = $cfg['allowed_ips'] ?? [];
if (!in_array('*', $ips, true) && !in_array($_SERVER['REMOTE_ADDR'] ?? '', $ips, true)) {
    http_response_code(403);
    out(['success' => false, 'error' => 'Accès refusé pour ' . ($_SERVER['REMOTE_ADDR'] ?? '?') . ' : ajouter cette IP à allowed_ips dans config.php']);
}

require_once __DIR__ . '/M3Client.php';

function m3(array $cfg, string $endpoint, array $params = []): array {
    try {
        return M3Client::call($cfg, $endpoint, $params);
    } catch (RuntimeException $e) {
        out(['success' => false, 'error' => $e->getMessage()]);
    }
}

$id = fn($v) => preg_match('/^[A-Za-z0-9_]{1,32}$/', $v ?? '') ? $v : null;

switch ($_REQUEST['action'] ?? '') {
    case 'settings':
        // Environnement affiché à côté du titre : tenant ION (ex. XNY56Z3T5TN9LTSG_TRN → TRN) ou hôte:port on-prem
        if (($cfg['mode'] ?? 'onprem') === 'cloud') {
            $ti  = json_decode(@file_get_contents($cfg['ionapi']), true)['ti'] ?? '';
            $env = ['label' => substr(strrchr('_' . $ti, '_'), 1), 'detail' => $ti, 'cloud' => true];
        } else {
            $u   = parse_url($cfg['base_url'] ?? '');
            $env = ['label' => 'On-prem :' . ($u['port'] ?? ''), 'detail' => ($u['host'] ?? '') . ':' . ($u['port'] ?? '')];
        }
        out(['success' => true, 'allow_execute' => !empty($cfg['allow_execute']), 'env' => $env]);

    case 'programs':
        out(m3($cfg, 'MRS001MI/LstPrograms;maxrecs=0'));

    case 'transactions':
        if (!$minm = $id($_GET['minm'] ?? '')) out(['success' => false, 'error' => 'MINM invalide']);
        out(m3($cfg, 'MRS001MI/LstTransactions;maxrecs=0', ['MINM' => $minm]));

    case 'fields':
        $minm = $id($_GET['minm'] ?? '');
        $trnm = $id($_GET['trnm'] ?? '');
        $trtp = ($_GET['trtp'] ?? '') === 'O' ? 'O' : 'I';
        if (!$minm || !$trnm) out(['success' => false, 'error' => 'Paramètres invalides']);
        out(m3($cfg, 'MRS001MI/LstFields;maxrecs=0', ['MINM' => $minm, 'TRNM' => $trnm, 'TRTP' => $trtp]));

    case 'execute':
        if (empty($cfg['allow_execute'])) {
            http_response_code(403);
            out(['success' => false, 'error' => "Exécution désactivée (allow_execute dans config.php)"]);
        }
        $minm = $id($_POST['minm'] ?? '');
        $trnm = $id($_POST['trnm'] ?? '');
        if (!$minm || !$trnm) out(['success' => false, 'error' => 'Paramètres invalides']);
        $params = json_decode($_POST['params'] ?? '{}', true);
        out(m3($cfg, "$minm/$trnm", is_array($params) ? $params : []));

    default:
        out(['success' => false, 'error' => 'Action inconnue']);
}
