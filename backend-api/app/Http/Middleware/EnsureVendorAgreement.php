<?php

namespace App\Http\Middleware;

use App\Support\ApiResponse;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureVendorAgreement
{
    public function handle(Request $request, Closure $next): Response
    {
        $vendor = $request->user()?->vendorLink?->vendor;
        if (! $vendor || ! $vendor->hasAcceptedAgreement()) {
            return ApiResponse::error('Accept the vendor terms to continue.', 403);
        }

        return $next($request);
    }
}
