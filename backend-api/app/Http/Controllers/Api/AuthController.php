<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\AuditService;
use App\Services\CustomerAuthService;
use App\Support\ApiResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    public function firebaseLogin(Request $request, CustomerAuthService $auth, AuditService $audit)
    {
        $data = $request->validate([
            'id_token' => ['required', 'string', 'max:8192'],
            'name' => ['nullable', 'string', 'max:120'],
        ]);

        $user = $auth->login($data['id_token'], $data['name'] ?? null);
        $token = $user->createToken('customer', ['customer'])->plainTextToken;
        $audit->log($request, 'customer.login', $user);

        return ApiResponse::success([
            'token' => $token,
            'user' => $auth->payload($user),
        ], 'Logged in successfully');
    }

    public function firebaseMobile(Request $request, CustomerAuthService $auth)
    {
        $data = $request->validate(['id_token' => ['required', 'string', 'max:8192']]);
        $user = $auth->attachMobile($request->user(), $data['id_token']);

        return ApiResponse::success(['user' => $auth->payload($user)], 'Mobile number verified');
    }

    public function adminLogin(Request $request, AuditService $audit)
    {
        return $this->passwordLogin($request, $audit, 'admin', 'admin');
    }

    public function vendorLogin(Request $request, AuditService $audit)
    {
        return $this->passwordLogin($request, $audit, 'vendor', 'vendor');
    }

    public function me(Request $request)
    {
        $user = $request->user()->load(['roles.permissions', 'vendorLink.vendor.logo']);

        if ($user->isVendor()) {
            $vendor = $user->vendorLink?->vendor;

            return ApiResponse::success([
                'user' => [
                    'id' => $user->id,
                    'name' => $user->name,
                    'email' => $user->email,
                    'user_type' => $user->user_type,
                ],
                'vendor' => $vendor ? [
                    'business_name' => $vendor->business_name,
                    'logo_url' => $vendor->logo?->url(),
                    'status' => $vendor->status,
                ] : null,
            ]);
        }

        if ($user->isAdmin()) {
            return ApiResponse::success([
                'user' => [
                    'id' => $user->id,
                    'name' => $user->name,
                    'email' => $user->email,
                    'user_type' => $user->user_type,
                    'permissions' => $user->roles->flatMap->permissions->pluck('slug')->unique()->values(),
                    'roles' => $user->roles->pluck('slug'),
                ],
            ]);
        }

        return ApiResponse::success(['user' => app(CustomerAuthService::class)->payload($user)]);
    }

    public function updateCustomerProfile(Request $request)
    {
        $user = $request->user();
        abort_unless($user->isCustomer(), 403);
        if ($request->exists('alternate_mobile') && $request->input('alternate_mobile') === '') {
            $request->merge(['alternate_mobile' => null]);
        }
        $data = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'min:2', 'max:80', 'regex:/^[A-Za-z][A-Za-z .\'-]*$/'],
            'alternate_mobile' => ['nullable', 'string', 'regex:/^(?:\+91|91)?[6-9]\d{9}$/'],
        ]);
        $updates = [];
        if (array_key_exists('name', $data)) {
            $updates['name'] = trim($data['name']);
        }
        if (array_key_exists('alternate_mobile', $data)) {
            $mobile = preg_replace('/\D+/', '', (string) $data['alternate_mobile']) ?? '';
            if (strlen($mobile) === 12 && str_starts_with($mobile, '91')) {
                $mobile = substr($mobile, 2);
            }
            $updates['alternate_mobile'] = $mobile !== '' ? $mobile : null;
            if ($updates['alternate_mobile'] && $updates['alternate_mobile'] === $user->mobile) {
                throw ValidationException::withMessages(['alternate_mobile' => 'Use a different number from your login mobile.']);
            }
        }
        if ($updates !== []) {
            $user->update($updates);
        }

        return ApiResponse::success(['user' => app(CustomerAuthService::class)->payload($user->fresh())], 'Profile saved');
    }

    /** Admin and vendor users change their own password; other devices are signed out. */
    public function changePassword(Request $request, AuditService $audit)
    {
        $data = $request->validate([
            'current_password' => ['required', 'string'],
            'password' => ['required', 'string', 'min:8', 'max:100', 'confirmed', 'different:current_password'],
        ]);
        $user = $request->user();
        if (! $user->password || ! Hash::check($data['current_password'], $user->password)) {
            throw ValidationException::withMessages(['current_password' => 'The current password is not correct.']);
        }
        $user->update(['password' => $data['password']]);
        $user->tokens()->whereKeyNot($user->currentAccessToken()->getKey())->delete();
        $audit->log($request, $user->user_type . '.password_changed', $user);

        return ApiResponse::success(null, 'Password changed. Other devices have been signed out.');
    }

    public function logout(Request $request)
    {
        $request->user()?->currentAccessToken()?->delete();

        return ApiResponse::success(null, 'Logged out successfully');
    }

    private function passwordLogin(Request $request, AuditService $audit, string $type, string $ability)
    {
        $data = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        $user = User::where('email', $data['email'])->where('user_type', $type)->first();

        if (! $user || ! $user->password || ! Hash::check($data['password'], $user->password) || $user->status !== 'active') {
            throw ValidationException::withMessages(['email' => 'Invalid credentials.']);
        }

        if ($type === 'vendor' && $user->vendorLink?->vendor?->status !== 'active') {
            throw ValidationException::withMessages(['email' => 'Vendor account is not active.']);
        }

        $user->update(['last_login_at' => now()]);
        $token = $user->createToken($ability, [$ability])->plainTextToken;
        $audit->log($request, $type . '.login', $user);

        return ApiResponse::success(['token' => $token], 'Logged in successfully');
    }
}
