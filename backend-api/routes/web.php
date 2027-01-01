<?php

use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return response()->json([
        'success' => true,
        'message' => 'AutoWave Clothes API',
        'data' => [
            'name' => 'AutoWave Clothes',
            'docs' => '/api/v1/health',
        ],
        'meta' => [],
    ]);
});
