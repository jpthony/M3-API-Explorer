<?php
// Client REST M3 partagé (API Explorer, chatbot2). Lève RuntimeException en cas d'échec.
// $cfg : ['mode' => 'onprem'|'cloud', 'base_url', 'user', 'password', 'ionapi' => chemin du .ionapi]

final class M3Client
{
    /** @return array{success: bool, count: int, data: array, message: string} */
    public static function call(array $cfg, string $endpoint, array $params = []): array
    {
        $params += ['dateformat' => 'YMD8', 'excludeempty' => 'false', 'righttrim' => 'true'];
        $qs = '?' . http_build_query($params);

        if (($cfg['mode'] ?? 'onprem') === 'cloud') {
            $ion = json_decode(@file_get_contents($cfg['ionapi'] ?? ''), true);
            if (!$ion) throw new RuntimeException('Fichier .ionapi illisible : ' . ($cfg['ionapi'] ?? '?'));
            $arr = self::http(rtrim($ion['iu'], '/') . '/' . $ion['ti'] . '/M3/m3api-rest/v2/execute/' . $endpoint . $qs, [
                CURLOPT_HTTPHEADER => ['Accept: application/json', 'Authorization: Bearer ' . self::cloudToken($ion)],
            ]);
            // v2 : {results: [{records: [{CHAMP: valeur}], errorMessage}]}
            $res  = $arr['results'][0] ?? [];
            $rows = array_map(fn($r) => array_map(fn($v) => is_string($v) ? rtrim($v) : $v, $r), $res['records'] ?? []);
            return ['success' => true, 'count' => count($rows), 'data' => $rows, 'message' => $res['errorMessage'] ?? ''];
        }

        $arr = self::http($cfg['base_url'] . '/' . $endpoint . $qs, [
            CURLOPT_HTTPHEADER => ['Accept: application/json'],
            CURLOPT_HTTPAUTH   => CURLAUTH_BASIC,
            CURLOPT_USERPWD    => $cfg['user'] . ':' . $cfg['password'],
        ]);
        // v1 : MIRecord / NameValue ne sont pas des tableaux quand il n'y a qu'un élément
        $mi = $arr['MIRecord'] ?? [];
        if (isset($mi['NameValue'])) $mi = [$mi];
        $rows = [];
        foreach ($mi as $rec) {
            $nv = $rec['NameValue'] ?? [];
            if (isset($nv['Name'])) $nv = [$nv];
            $row = [];
            foreach ($nv as $f) $row[$f['Name']] = is_array($f['Value'] ?? '') ? '' : rtrim($f['Value'] ?? '');
            $rows[] = $row;
        }
        return ['success' => true, 'count' => count($rows), 'data' => $rows, 'message' => $arr['Message'] ?? ''];
    }

    private static function http(string $url, array $opts): array
    {
        $ch = curl_init($url);
        curl_setopt_array($ch, $opts + [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_SSL_VERIFYHOST => 0,
            CURLOPT_SSL_VERIFYPEER => 0,
            CURLOPT_CONNECTTIMEOUT => 10,
            CURLOPT_TIMEOUT        => 120,
        ]);
        $raw  = curl_exec($ch);
        $err  = curl_error($ch);
        $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        if ($raw === false) throw new RuntimeException('M3 injoignable : ' . $err);
        if ($code === 401) throw new RuntimeException('M3 : authentification refusée');
        return json_decode($raw, true) ?? [];
    }

    // Jeton OAuth2 ION API (grant password), mis en cache dans le dossier temp jusqu'à expiration
    private static function cloudToken(array $ion): string
    {
        $cache = sys_get_temp_dir() . '/m3exp_token_' . md5($ion['ti'] . $ion['ci']) . '.json';
        $tok   = is_file($cache) ? json_decode(file_get_contents($cache), true) : null;
        if (($tok['exp'] ?? 0) > time()) return $tok['access_token'];

        $r = self::http($ion['pu'] . $ion['ot'], [
            CURLOPT_POST       => true,
            CURLOPT_POSTFIELDS => http_build_query(['grant_type' => 'password', 'username' => $ion['saak'], 'password' => $ion['sask']]),
            CURLOPT_USERPWD    => $ion['ci'] . ':' . $ion['cs'],
        ]);
        if (empty($r['access_token'])) throw new RuntimeException('ION API : jeton refusé (' . ($r['error_description'] ?? $r['error'] ?? '?') . ')');
        $r['exp'] = time() + ($r['expires_in'] ?? 3600) - 60;
        file_put_contents($cache, json_encode($r));
        return $r['access_token'];
    }
}
