<?php

namespace App\Services;

use App\Contracts\FirebaseTokenVerifier;
use App\Models\CustomerProfile;
use App\Models\User;
use App\Models\Wishlist;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class CustomerAuthService
{
    public function __construct(
        private AuthConfig $config,
        private FirebaseTokenVerifier $tokens,
    ) {}

    public function login(string $idToken, ?string $name = null): User
    {
        $this->assertReady();
        $claims = $this->tokens->verify($idToken);
        $this->assertMethodAllowed($claims);
        $this->assertEmailVerified($claims);

        return DB::transaction(function () use ($claims, $name) {
            $user = $this->resolveUser($claims, $name);
            $this->assertCustomer($user, $claims);
            $this->syncIdentity($user, $claims, $name);
            CustomerProfile::firstOrCreate(['user_id' => $user->id]);
            Wishlist::firstOrCreate(['user_id' => $user->id]);
            $user->update(['last_login_at' => now()]);

            return $user->fresh();
        });
    }

    public function attachMobile(User $user, string $idToken): User
    {
        $this->assertReady();
        abort_unless($user->isCustomer(), 403);
        $claims = $this->tokens->verify($idToken);

        if ($user->firebase_uid && $user->firebase_uid !== $claims['uid']) {
            throw ValidationException::withMessages(['id_token' => 'Verify the mobile number on this same login.']);
        }

        $mobile = $this->indianMobile($claims['phone_number']);
        if ($mobile === null) {
            throw ValidationException::withMessages(['mobile' => 'Verify a valid Indian mobile number.']);
        }

        return DB::transaction(function () use ($user, $claims, $mobile) {
            $owner = User::query()->where('mobile', $mobile)->where('id', '!=', $user->id)->first();
            if ($owner) {
                throw ValidationException::withMessages([
                    'mobile' => $owner->firebase_uid
                        ? 'This mobile number is already used by another customer.'
                        : 'This mobile number already has an account. Logout and login with that mobile number.',
                ]);
            }

            $user->update([
                'mobile' => $mobile,
                'mobile_verified_at' => now(),
                'firebase_uid' => $user->firebase_uid ?: $claims['uid'],
            ]);

            return $user->fresh();
        });
    }

    public function payload(User $user): array
    {
        return [
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'mobile' => $user->mobile,
            'alternate_mobile' => $user->alternate_mobile,
            'user_type' => $user->user_type,
            'needs_mobile' => blank($user->mobile) || $user->mobile_verified_at === null,
        ];
    }

    public function normalizeMobile(string $mobile): string
    {
        $digits = preg_replace('/\D+/', '', $mobile) ?? '';
        if (strlen($digits) === 12 && str_starts_with($digits, '91')) {
            $digits = substr($digits, 2);
        }
        if (! preg_match('/^[6-9]\d{9}$/', $digits)) {
            throw ValidationException::withMessages(['mobile' => 'Enter a valid Indian mobile number.']);
        }

        return $digits;
    }

    private function resolveUser(array $claims, ?string $name): User
    {
        $mobile = $this->indianMobile($claims['phone_number']);
        $email = $claims['email'];

        $byUid = User::query()->where('firebase_uid', $claims['uid'])->first();
        if ($byUid) {
            return $byUid;
        }

        if ($mobile) {
            $byMobile = User::query()->where('mobile', $mobile)->first();
            if ($byMobile) {
                return $byMobile;
            }
        }

        if ($email && $claims['email_verified']) {
            $byEmail = User::query()->where('email', $email)->first();
            if ($byEmail) {
                if ($mobile && filled($byEmail->mobile) && $byEmail->mobile !== $mobile) {
                    throw ValidationException::withMessages([
                        'email' => 'This email is already linked to another mobile number. Login with that mobile number.',
                    ]);
                }

                return $byEmail;
            }
        }

        return User::create([
            'name' => $this->displayName($claims, $name),
            'email' => $email,
            'mobile' => $mobile,
            'firebase_uid' => $claims['uid'],
            'user_type' => 'customer',
            'status' => 'active',
            'email_verified_at' => $claims['email_verified'] ? now() : null,
            'mobile_verified_at' => $mobile ? now() : null,
        ]);
    }

    private function syncIdentity(User $user, array $claims, ?string $name): void
    {
        $mobile = $this->indianMobile($claims['phone_number']);
        $updates = [
            'firebase_uid' => $claims['uid'],
        ];

        if ($claims['email'] && (! $user->email || $user->email === $claims['email'])) {
            $emailOwner = User::query()->where('email', $claims['email'])->where('id', '!=', $user->id)->first();
            if (! $emailOwner) {
                $updates['email'] = $claims['email'];
                if ($claims['email_verified']) {
                    $updates['email_verified_at'] = $user->email_verified_at ?: now();
                }
            }
        }

        if ($mobile) {
            $mobileOwner = User::query()->where('mobile', $mobile)->where('id', '!=', $user->id)->first();
            if ($mobileOwner) {
                throw ValidationException::withMessages(['mobile' => 'This mobile number is already used by another customer.']);
            }
            $updates['mobile'] = $mobile;
            $updates['mobile_verified_at'] = now();
        }

        if (($user->name === 'AutoWave Customer' || blank($user->name)) && filled($name ?: $claims['name'])) {
            $updates['name'] = $this->displayName($claims, $name);
        }

        $user->update($updates);
    }

    private function assertReady(): void
    {
        if (! $this->config->ready()) {
            throw ValidationException::withMessages(['login' => 'Customer login is not available yet.']);
        }
    }

    private function assertMethodAllowed(array $claims): void
    {
        $row = $this->config->row();
        $provider = $claims['provider'];
        $allowed = match ($provider) {
            'google.com' => $row->google_enabled,
            'phone' => $row->phone_enabled,
            'password' => $row->email_enabled,
            default => false,
        };

        if (! $allowed) {
            throw ValidationException::withMessages(['login' => 'That login method is switched off.']);
        }
    }

    private function assertEmailVerified(array $claims): void
    {
        $row = $this->config->row();
        if ($row->email_enabled && $row->require_email_verification && $claims['provider'] === 'password' && ! $claims['email_verified']) {
            throw ValidationException::withMessages(['email' => 'Verify your email address, then login.']);
        }
    }

    private function assertCustomer(User $user, array $claims): void
    {
        if (! $user->isCustomer()) {
            throw ValidationException::withMessages(['login' => 'This login cannot be used for a customer account.']);
        }
        if ($user->status !== 'active') {
            throw ValidationException::withMessages(['login' => 'This account is blocked. Please contact customer support.']);
        }
        if ($user->firebase_uid && $user->firebase_uid !== $claims['uid']) {
            throw ValidationException::withMessages(['login' => 'This account is already linked to another login.']);
        }
    }

    private function indianMobile(?string $phone): ?string
    {
        if (! filled($phone)) {
            return null;
        }

        try {
            return $this->normalizeMobile($phone);
        } catch (ValidationException) {
            throw ValidationException::withMessages(['mobile' => 'Use a valid Indian mobile number.']);
        }
    }

    private function displayName(array $claims, ?string $name): string
    {
        $candidate = trim((string) ($name ?: $claims['name'] ?: ''));
        if ($candidate !== '' && preg_match("/^[A-Za-z][A-Za-z .'-]*$/", $candidate)) {
            return substr($candidate, 0, 80);
        }

        return 'AutoWave Customer';
    }
}
