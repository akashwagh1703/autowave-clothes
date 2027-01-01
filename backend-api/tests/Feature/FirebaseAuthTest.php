<?php

namespace Tests\Feature;

use App\Contracts\FirebaseTokenVerifier;
use App\Models\LoginSetting;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class FirebaseAuthTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->enableFirebase();
        $this->app->instance(FirebaseTokenVerifier::class, new class implements FirebaseTokenVerifier
        {
            public function verify(string $idToken): array
            {
                return match ($idToken) {
                    'phone-token' => [
                        'uid' => 'uid-phone',
                        'email' => null,
                        'email_verified' => false,
                        'phone_number' => '+919876543210',
                        'name' => null,
                        'provider' => 'phone',
                    ],
                    'google-token' => [
                        'uid' => 'uid-google',
                        'email' => 'asha@example.com',
                        'email_verified' => true,
                        'phone_number' => null,
                        'name' => 'Asha Sharma',
                        'provider' => 'google.com',
                    ],
                    'google-phone-token' => [
                        'uid' => 'uid-google',
                        'email' => 'asha@example.com',
                        'email_verified' => true,
                        'phone_number' => '+919811122233',
                        'name' => 'Asha Sharma',
                        'provider' => 'google.com',
                    ],
                    'other-phone-token' => [
                        'uid' => 'uid-other',
                        'email' => null,
                        'email_verified' => false,
                        'phone_number' => '+919811122233',
                        'name' => null,
                        'provider' => 'phone',
                    ],
                    'unverified-email-token' => [
                        'uid' => 'uid-email',
                        'email' => 'new@example.com',
                        'email_verified' => false,
                        'phone_number' => null,
                        'name' => 'New Customer',
                        'provider' => 'password',
                    ],
                    default => throw \Illuminate\Validation\ValidationException::withMessages([
                        'id_token' => 'Login could not be verified. Please try again.',
                    ]),
                };
            }
        });
    }

    public function test_public_auth_settings_hide_secrets_until_firebase_is_ready(): void
    {
        LoginSetting::query()->delete();

        $this->getJson('/api/v1/storefront/auth')
            ->assertOk()
            ->assertJsonPath('data.enabled', false)
            ->assertJsonPath('data.firebase', null);
    }

    public function test_phone_login_reuses_the_existing_mobile_customer(): void
    {
        $customer = User::factory()->create([
            'user_type' => 'customer',
            'mobile' => '9876543210',
            'name' => 'Test Customer',
        ]);

        $this->postJson('/api/v1/auth/customer/firebase', ['id_token' => 'phone-token'])
            ->assertOk()
            ->assertJsonPath('data.user.id', $customer->id)
            ->assertJsonPath('data.user.mobile', '9876543210')
            ->assertJsonPath('data.user.needs_mobile', false)
            ->assertJsonMissingPath('data.otp');

        $this->assertSame('uid-phone', $customer->fresh()->firebase_uid);
    }

    public function test_google_login_requires_mobile_before_checkout(): void
    {
        $login = $this->postJson('/api/v1/auth/customer/firebase', ['id_token' => 'google-token'])
            ->assertOk()
            ->assertJsonPath('data.user.needs_mobile', true);

        $this->withToken($login->json('data.token'))
            ->postJson('/api/v1/checkout/place', [
                'address_id' => 1,
                'payment_method' => 'cod',
            ])
            ->assertStatus(422);
    }

    public function test_google_login_can_attach_a_verified_mobile(): void
    {
        $login = $this->postJson('/api/v1/auth/customer/firebase', ['id_token' => 'google-token'])->assertOk();

        $this->withToken($login->json('data.token'))
            ->postJson('/api/v1/auth/customer/firebase/mobile', ['id_token' => 'google-phone-token'])
            ->assertOk()
            ->assertJsonPath('data.user.mobile', '9811122233')
            ->assertJsonPath('data.user.needs_mobile', false);
    }

    public function test_mobile_attach_rejects_a_different_firebase_user(): void
    {
        $login = $this->postJson('/api/v1/auth/customer/firebase', ['id_token' => 'google-token'])->assertOk();

        $this->withToken($login->json('data.token'))
            ->postJson('/api/v1/auth/customer/firebase/mobile', ['id_token' => 'other-phone-token'])
            ->assertStatus(422);
    }

    public function test_google_login_cannot_open_an_admin_account(): void
    {
        User::factory()->create([
            'user_type' => 'admin',
            'email' => 'asha@example.com',
            'mobile' => null,
        ]);

        $this->postJson('/api/v1/auth/customer/firebase', ['id_token' => 'google-token'])
            ->assertStatus(422);
    }

    public function test_unverified_email_login_is_rejected_when_required(): void
    {
        $this->postJson('/api/v1/auth/customer/firebase', ['id_token' => 'unverified-email-token'])
            ->assertStatus(422);
    }

    public function test_invalid_firebase_token_is_rejected(): void
    {
        $this->postJson('/api/v1/auth/customer/firebase', ['id_token' => 'bad-token'])
            ->assertStatus(422);
    }

    public function test_admin_can_save_login_settings_without_returning_secrets(): void
    {
        $admin = User::factory()->create(['user_type' => 'admin', 'email' => 'admin@example.com']);
        $role = \App\Models\Role::create(['name' => 'Admin', 'slug' => 'admin-login', 'guard' => 'admin']);
        $permission = \App\Models\Permission::create(['name' => 'settings.manage', 'slug' => 'settings.manage', 'group_name' => 'test']);
        $role->permissions()->attach($permission);
        $admin->roles()->attach($role);

        $this->actingAs($admin, 'sanctum')
            ->putJson('/api/v1/admin/login-settings', [
                'enabled' => true,
                'api_key' => 'public-firebase-key',
                'auth_domain' => 'autowave.firebaseapp.com',
                'project_id' => 'autowave',
                'app_id' => '1:123:web:abc',
                'google_enabled' => true,
                'phone_enabled' => true,
                'email_enabled' => true,
            ])
            ->assertOk()
            ->assertJsonPath('data.ready', true)
            ->assertJsonPath('data.api_key_set', true);

        $this->actingAs($admin, 'sanctum')
            ->getJson('/api/v1/admin/login-settings')
            ->assertOk()
            ->assertJsonPath('data.api_key_set', true);

        $this->assertStringNotContainsString('public-firebase-key', (string) $this->actingAs($admin, 'sanctum')->getJson('/api/v1/admin/login-settings')->getContent());
    }

    private function enableFirebase(): void
    {
        LoginSetting::query()->create([
            'enabled' => true,
            'google_enabled' => true,
            'phone_enabled' => true,
            'email_enabled' => true,
            'require_email_verification' => true,
            'password_reset_enabled' => true,
            'credentials' => [
                'api_key' => 'test-key',
                'auth_domain' => 'autowave.firebaseapp.com',
                'project_id' => 'autowave',
                'app_id' => '1:123:web:abc',
            ],
        ]);
    }
}
