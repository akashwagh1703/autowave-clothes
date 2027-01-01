<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\NotificationService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class NotificationTest extends TestCase
{
    use RefreshDatabase;

    public function test_customer_can_list_and_mark_own_notifications(): void
    {
        $customer = User::factory()->create(['user_type' => 'customer']);
        $other = User::factory()->create(['user_type' => 'customer']);
        app(NotificationService::class)->notify($customer, 'Shipment update', 'Your order has been dispatched.');
        app(NotificationService::class)->notify($other, 'Hidden', 'Should not leak.');

        $token = $customer->createToken('customer')->plainTextToken;

        $list = $this->withToken($token)->getJson('/api/v1/notifications')->assertOk();
        $list->assertJsonPath('meta.unread', 1);
        $list->assertJsonPath('data.0.title', 'Shipment update');
        $this->assertCount(1, $list->json('data'));

        $id = $list->json('data.0.id');
        $this->withToken($token)->postJson('/api/v1/notifications/' . $id . '/read')->assertOk();
        $this->withToken($token)->getJson('/api/v1/notifications')->assertJsonPath('meta.unread', 0);
    }

    public function test_guest_cannot_read_notifications(): void
    {
        $this->getJson('/api/v1/notifications')->assertStatus(401);
    }
}
