<?php

declare(strict_types=1);

$apiEnv = '/var/www/autowave-clothes/backend-api/.env';
$storeEnv = '/var/www/autowave-clothes/customer-website/.env.production';

if (! is_file($apiEnv)) {
    fwrite(STDERR, "Missing {$apiEnv}\n");
    exit(1);
}

$backup = $apiEnv.'.bak.'.date('YmdHis');
if (! copy($apiEnv, $backup)) {
    fwrite(STDERR, "Could not back up {$apiEnv}\n");
    exit(1);
}

$raw = file_get_contents($apiEnv);
if ($raw === false) {
    fwrite(STDERR, "Could not read {$apiEnv}\n");
    exit(1);
}

$raw = str_replace(["\r\n", "\r"], "\n", $raw);
$lines = explode("\n", $raw);
$fixed = [];
$seen = [];

foreach ($lines as $line) {
    if ($line === '' || str_starts_with(ltrim($line), '#')) {
        $fixed[] = $line;
        continue;
    }

    if (! str_contains($line, '=')) {
        if (preg_match('/^"\$\{APP_NAME\}".*$/', trim($line))) {
            continue;
        }
        $fixed[] = $line;
        continue;
    }

    [$key, $value] = explode('=', $line, 2);
    $key = trim($key);
    $value = trim($value);

    if (preg_match('/^"\$\{APP_NAME\}".+$/', $value)) {
        $value = '"${APP_NAME}"';
    }

    $seen[$key][] = count($fixed);
    $fixed[] = $key.'='.$value;
}

foreach ($seen as $key => $indexes) {
    if (count($indexes) < 2) {
        continue;
    }
    $keep = $indexes[array_key_last($indexes)];
    foreach ($indexes as $index) {
        if ($index !== $keep) {
            $fixed[$index] = null;
        }
    }
}

$fixed = array_values(array_filter($fixed, static fn ($line) => $line !== null));

$set = static function (array &$rows, string $key, string $value): void {
    foreach ($rows as $i => $line) {
        if (str_starts_with($line, $key.'=')) {
            $rows[$i] = $key.'='.$value;
            return;
        }
    }
    $rows[] = $key.'='.$value;
};

$get = static function (array $rows, string $key): ?string {
    foreach ($rows as $line) {
        if (str_starts_with($line, $key.'=')) {
            return substr($line, strlen($key) + 1);
        }
    }
    return null;
};

$minioUser = trim((string) shell_exec('docker exec minio printenv MINIO_ROOT_USER 2>/dev/null'));
$minioPass = trim((string) shell_exec('docker exec minio printenv MINIO_ROOT_PASSWORD 2>/dev/null'));

$set($fixed, 'APP_URL', 'https://api-awc.autowave.co.in');
$set($fixed, 'FRONTEND_CUSTOMER_URL', 'https://awc.autowave.co.in');
$set($fixed, 'FRONTEND_ADMIN_URL', 'https://admin-awc.autowave.co.in');
$set($fixed, 'FRONTEND_VENDOR_URL', 'https://vendor-awc.autowave.co.in');
$set($fixed, 'SANCTUM_STATEFUL_DOMAINS', 'awc.autowave.co.in,admin-awc.autowave.co.in,vendor-awc.autowave.co.in');
$mailFrom = trim((string) $get($fixed, 'MAIL_FROM_ADDRESS'), " \t\"'");
if ($mailFrom === '' || str_contains($mailFrom, 'example.com') || str_contains($mailFrom, 'autowaveclothes.local')) {
    $set($fixed, 'MAIL_FROM_ADDRESS', '"care@awc.autowave.co.in"');
}

$set($fixed, 'FILESYSTEM_DISK', 's3');
$set($fixed, 'AWS_DEFAULT_REGION', 'us-east-1');
$set($fixed, 'AWS_BUCKET', 'autowave-clothes');
$set($fixed, 'AWS_ENDPOINT', 'http://127.0.0.1:9000');
$set($fixed, 'AWS_URL', 'http://168.144.121.155:9000/autowave-clothes');
$set($fixed, 'AWS_USE_PATH_STYLE_ENDPOINT', 'true');

if ($minioUser !== '') {
    $set($fixed, 'AWS_ACCESS_KEY_ID', $minioUser);
    $set($fixed, 'MINIO_ACCESS_KEY', $minioUser);
}
if ($minioPass !== '') {
    $quoted = '"'.str_replace(['\\', '"'], ['\\\\', '\\"'], $minioPass).'"';
    $set($fixed, 'AWS_SECRET_ACCESS_KEY', $quoted);
    $set($fixed, 'MINIO_SECRET_KEY', $quoted);
}

$set($fixed, 'MINIO_ENDPOINT', '127.0.0.1');
$set($fixed, 'MINIO_PORT', '9000');
$set($fixed, 'MINIO_USE_SSL', 'false');
$set($fixed, 'MINIO_BUCKET', 'autowave-clothes');
$set($fixed, 'MINIO_REGION', 'us-east-1');

if (! in_array('MAIL_FROM_NAME="${APP_NAME}"', $fixed, true) && $get($fixed, 'MAIL_FROM_NAME') === null) {
    $set($fixed, 'MAIL_FROM_NAME', '"${APP_NAME}"');
}
if ($get($fixed, 'VITE_APP_NAME') === null) {
    $set($fixed, 'VITE_APP_NAME', '"${APP_NAME}"');
}

$appKey = $get($fixed, 'APP_KEY') ?? '';
if ($appKey === '' || $appKey === 'base64:') {
    $set($fixed, 'APP_KEY', 'base64:'.base64_encode(random_bytes(32)));
}

$output = implode("\n", $fixed);
if (! str_ends_with($output, "\n")) {
    $output .= "\n";
}

if (file_put_contents($apiEnv, $output) === false) {
    fwrite(STDERR, "Could not write {$apiEnv}\n");
    exit(1);
}

require '/var/www/autowave-clothes/backend-api/vendor/autoload.php';
try {
    Dotenv\Dotenv::parse($output);
    echo "backend .env parse ok\n";
} catch (Throwable $e) {
    copy($backup, $apiEnv);
    fwrite(STDERR, 'backend .env still invalid: '.$e->getMessage()."\n");
    exit(1);
}

$store = is_file($storeEnv) ? (string) file_get_contents($storeEnv) : '';
$store = str_replace(["\r\n", "\r"], "\n", $store);
$storeLines = $store === '' ? [] : explode("\n", rtrim($store, "\n"));
$storeSet = static function (array &$rows, string $key, string $value): void {
    foreach ($rows as $i => $line) {
        if (str_starts_with($line, $key.'=')) {
            $rows[$i] = $key.'='.$value;
            return;
        }
    }
    $rows[] = $key.'='.$value;
};
$storeSet($storeLines, 'NEXT_PUBLIC_API_URL', 'https://api-awc.autowave.co.in/api/v1');
$storeSet($storeLines, 'NEXT_PUBLIC_SITE_URL', 'https://awc.autowave.co.in');
$storeSet($storeLines, 'NEXT_PUBLIC_MEDIA_HOST', '168.144.121.155');
$storeSet($storeLines, 'NEXT_PUBLIC_MEDIA_CDN_HOST', '');
$storeSet($storeLines, 'NEXT_PUBLIC_MEDIA_PROTOCOL', 'http');
$storeSet($storeLines, 'NEXT_PUBLIC_MEDIA_PORT', '9000');
file_put_contents($storeEnv, implode("\n", $storeLines)."\n");

$writePortalEnv = static function (string $path, array $values): void {
    $raw = is_file($path) ? (string) file_get_contents($path) : '';
    $raw = str_replace(["\r\n", "\r"], "\n", $raw);
    $lines = $raw === '' ? [] : explode("\n", rtrim($raw, "\n"));
    foreach ($values as $key => $value) {
        $found = false;
        foreach ($lines as $i => $line) {
            if (str_starts_with($line, $key.'=')) {
                $lines[$i] = $key.'='.$value;
                $found = true;
                break;
            }
        }
        if (! $found) {
            $lines[] = $key.'='.$value;
        }
    }
    file_put_contents($path, implode("\n", $lines)."\n");
};

$writePortalEnv('/var/www/autowave-clothes/admin-portal/.env.production', [
    'VITE_API_URL' => 'https://api-awc.autowave.co.in/api/v1',
    'VITE_APP_NAME' => 'AutoWave Clothes Admin',
    'VITE_STORE_URL' => 'https://awc.autowave.co.in',
]);
$writePortalEnv('/var/www/autowave-clothes/vendor-portal/.env.production', [
    'VITE_API_URL' => 'https://api-awc.autowave.co.in/api/v1',
    'VITE_APP_NAME' => 'AutoWave Clothes Vendor',
]);

echo "repaired {$apiEnv}\n";
echo "backup {$backup}\n";
echo "app_key_set=".(($get($fixed, 'APP_KEY') ?? '') !== '' ? 'yes' : 'no')."\n";
echo "minio_user_set=".($minioUser !== '' ? 'yes' : 'no')."\n";
