# Starts AutoWave Clothes for local work. Each service opens in its own window.
# Usage: powershell -ExecutionPolicy Bypass -File start-local.ps1
$root = $PSScriptRoot

docker start autowave-minio | Out-Null
if ($LASTEXITCODE -ne 0) { Write-Warning 'MinIO did not start. Open Docker Desktop, then run this again. Images will not load until then.' }

function Test-Port($port) { [bool](Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) }

# OPcache keeps the compiled framework in memory: about 0.1 s per request instead of 0.8 s.
if (Test-Port 8000) { Write-Host 'API: port 8000 is already in use, skipped' } else {
    $router = Join-Path $root 'backend-api\vendor\laravel\framework\src\Illuminate\Foundation\resources\server.php'
    Start-Process php -WorkingDirectory (Join-Path $root 'backend-api\public') -WindowStyle Minimized -ArgumentList @(
        '-d', 'zend_extension=opcache', '-d', 'opcache.enable=1', '-d', 'opcache.memory_consumption=192',
        '-d', 'opcache.max_accelerated_files=20000', '-S', '127.0.0.1:8000', "`"$router`"")
}

foreach ($app in @(@('customer-website', 3000), @('admin-portal', 5173), @('vendor-portal', 5174))) {
    if (Test-Port $app[1]) { Write-Host "$($app[0]): port $($app[1]) is already in use, skipped"; continue }
    Start-Process cmd -WorkingDirectory (Join-Path $root $app[0]) -WindowStyle Minimized -ArgumentList '/c', 'npm run dev'
}

Write-Host ''
Write-Host 'Store   http://localhost:3000'
Write-Host 'Admin   http://localhost:5173'
Write-Host 'Vendor  http://localhost:5174'
