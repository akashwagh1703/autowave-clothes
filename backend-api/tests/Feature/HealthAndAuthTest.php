<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class HealthAndAuthTest extends TestCase
{
    use RefreshDatabase;

    public function test_old_otp_login_routes_are_removed(): void
    {
        $this->postJson('/api/v1/auth/customer/otp/request', [
            'mobile' => '9876543210',
        ])->assertNotFound();
    }

    public function test_unauthenticated_api_request_returns_json_without_login_route(): void
    {
        $this->get('/api/v1/admin/dashboard')
            ->assertUnauthorized()
            ->assertJsonPath('success', false)
            ->assertJsonPath('message', 'Unauthenticated.');
    }

    public function test_admin_login_rejects_invalid_credentials(): void
    {
        $this->postJson('/api/v1/auth/admin/login', [
            'email' => 'nobody@example.com',
            'password' => 'wrong-password',
        ])->assertStatus(422);
    }

    public function test_customer_cannot_access_admin_dashboard(): void
    {
        $user = User::factory()->create(['user_type' => 'customer']);
        $token = $user->createToken('customer')->plainTextToken;

        $this->withToken($token)
            ->getJson('/api/v1/admin/dashboard')
            ->assertStatus(403);
    }

    public function test_vendor_cannot_read_another_vendor_order(): void
    {
        $vendorUser = User::factory()->create(['user_type' => 'vendor', 'email' => 'v1@example.com']);
        $token = $vendorUser->createToken('vendor')->plainTextToken;

        $this->withToken($token)
            ->getJson('/api/v1/vendor/orders/999')
            ->assertStatus(403);
    }
}
