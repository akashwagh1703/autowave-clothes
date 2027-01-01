<?php

namespace App\Http\Middleware;

use App\Support\ApiResponse;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureUserType
{
    public function handle(Request $request, Closure $next, string ...$types): Response
    {
        $user = $request->user();

        if (! $user || ! in_array($user->user_type, $types, true) || $user->status !== 'active') {
            return ApiResponse::error('You are not allowed to access this resource.', 403);
        }

        // A suspended vendor loses access at once, even with a token that is still valid.
        if ($user->isVendor() && $user->vendorLink?->vendor && $user->vendorLink->vendor->status !== 'active') {
            return ApiResponse::error('This vendor account is not active. Please contact AutoWave Clothes.', 403);
        }

        return $next($request);
    }
}
