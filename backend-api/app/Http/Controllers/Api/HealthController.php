<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class HealthController extends Controller
{
    public function show()
    {
        $database = false;
        $storage = false;
        $databaseError = null;
        $storageError = null;

        try {
            DB::select('select 1');
            $database = true;
        } catch (\Throwable $e) {
            $databaseError = 'Database connection failed';
        }

        try {
            $disk = Storage::disk('s3');
            if (! $disk->exists('health/runtime-ping.txt')) {
                $disk->put('health/runtime-ping.txt', 'ok');
            }
            $storage = $disk->exists('health/runtime-ping.txt');
        } catch (\Throwable $e) {
            $storageError = 'Object storage connection failed';
        }

        $ok = $database && $storage;

        return ApiResponse::success([
            'app' => 'AutoWave Clothes',
            'database' => $database,
            'storage' => $storage,
            'queue' => config('queue.default'),
            'cache' => config('cache.default'),
            'errors' => array_filter([
                'database' => $databaseError,
                'storage' => $storageError,
            ]),
        ], $ok ? 'Service is healthy' : 'Service is degraded', [], $ok ? 200 : 503);
    }
}
