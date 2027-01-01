<?php

namespace App\Providers;

use App\Contracts\FirebaseTokenVerifier as FirebaseTokenVerifierContract;
use App\Services\FirebaseTokenVerifier;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->bind(FirebaseTokenVerifierContract::class, FirebaseTokenVerifier::class);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        $caBundle = storage_path('app/cacert.pem');
        if (is_file($caBundle)) {
            Http::globalOptions(['verify' => $caBundle]);
        }
    }
}
