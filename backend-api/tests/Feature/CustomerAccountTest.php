<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\CustomerAddress;
use App\Models\Order;
use App\Models\Product;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class CustomerAccountTest extends TestCase
{
    use RefreshDatabase;

    public function test_pincode_lookup_returns_city_state_and_country(): void
    {
        Http::fake([
            'https://api.postalpincode.in/pincode/411001' => Http::response([[
                'Status' => 'Success',
                'PostOffice' => [[
                    'Name' => 'Pune H.O',
                    'District' => 'Pune',
                    'State' => 'Maharashtra',
                    'Country' => 'India',
                ]],
            ]], 200),
        ]);

        $this->getJson('/api/v1/storefront/pincode/411001')
            ->assertOk()
            ->assertJsonPath('data.city', 'Pune')
            ->assertJsonPath('data.state', 'Maharashtra')
            ->assertJsonPath('data.country', 'India')
            ->assertJsonPath('data.areas.0', 'Pune H.O');
    }

    public function test_invalid_pincode_lookup_is_rejected(): void
    {
        $this->getJson('/api/v1/storefront/pincode/12')->assertStatus(422);
        $this->getJson('/api/v1/storefront/pincode/41100a')->assertStatus(422);
    }

    public function test_first_saved_address_becomes_default(): void
    {
        $customer = User::factory()->create(['user_type' => 'customer', 'mobile' => '9876543210']);
        Sanctum::actingAs($customer, ['customer']);

        $this->postJson('/api/v1/addresses', $this->addressPayload([
            'alternate_mobile' => '9123456780',
        ]))->assertCreated()
            ->assertJsonPath('data.is_default', true)
            ->assertJsonPath('data.alternate_mobile', '9123456780');

        $this->getJson('/api/v1/addresses')->assertOk()->assertJsonPath('data.0.city', 'Pune');

        $this->postJson('/api/v1/addresses', $this->addressPayload([
            'label' => 'Office',
            'line1' => '88 FC Road',
            'alternate_mobile' => '9876543210',
            'is_default' => false,
        ]))->assertStatus(422);

        $office = $this->postJson('/api/v1/addresses', $this->addressPayload([
            'label' => 'Office',
            'line1' => '88 FC Road',
            'alternate_mobile' => '9123456780',
            'is_default' => false,
        ]))->assertCreated()->json('data.id');

        $this->putJson('/api/v1/addresses/' . $office, $this->addressPayload([
            'label' => 'Office',
            'line1' => '88 FC Road',
            'is_default' => false,
        ]))->assertOk()->assertJsonPath('data.alternate_mobile', '9123456780');
    }

    public function test_saved_address_without_default_is_promoted(): void
    {
        $customer = User::factory()->create(['user_type' => 'customer', 'mobile' => '9876543210']);
        $address = CustomerAddress::create($this->addressPayload(['user_id' => $customer->id, 'is_default' => false]));
        Sanctum::actingAs($customer, ['customer']);

        $this->getJson('/api/v1/addresses')->assertOk()->assertJsonPath('data.0.is_default', true);
        $this->assertTrue($address->fresh()->is_default);
    }

    public function test_customer_can_save_office_address_and_change_default(): void
    {
        $customer = User::factory()->create(['user_type' => 'customer', 'mobile' => '9876543210']);
        Sanctum::actingAs($customer, ['customer']);

        $home = $this->postJson('/api/v1/addresses', $this->addressPayload())->json('data.id');
        $office = $this->postJson('/api/v1/addresses', $this->addressPayload([
            'label' => 'Office',
            'line1' => '88 FC Road',
            'is_default' => false,
        ]))->assertCreated()->json('data.id');

        $this->postJson('/api/v1/addresses/' . $office . '/default')->assertOk()
            ->assertJsonPath('data.is_default', true);

        $this->assertFalse(CustomerAddress::find($home)->is_default);
        $this->assertTrue(CustomerAddress::find($office)->is_default);
    }

    public function test_customer_cannot_change_another_customers_address(): void
    {
        $owner = User::factory()->create(['user_type' => 'customer', 'mobile' => '9876543210']);
        $other = User::factory()->create(['user_type' => 'customer', 'mobile' => '9876543211']);
        $address = CustomerAddress::create($this->addressPayload(['user_id' => $owner->id, 'is_default' => true]));

        Sanctum::actingAs($other, ['customer']);
        $this->putJson('/api/v1/addresses/' . $address->id, $this->addressPayload(['line1' => '99 Other Road']))->assertStatus(404);
        $this->postJson('/api/v1/addresses/' . $address->id . '/default')->assertStatus(404);
        $this->deleteJson('/api/v1/addresses/' . $address->id)->assertStatus(404);
    }

    public function test_customer_can_update_own_name(): void
    {
        $customer = User::factory()->create([
            'user_type' => 'customer',
            'mobile' => '9876543210',
            'name' => 'AutoWave Customer',
        ]);
        Sanctum::actingAs($customer, ['customer']);

        $this->putJson('/api/v1/account/profile', ['name' => 'Asha Kulkarni'])
            ->assertOk()
            ->assertJsonPath('data.user.name', 'Asha Kulkarni')
            ->assertJsonPath('data.user.mobile', '9876543210');

        $this->putJson('/api/v1/account/profile', ['alternate_mobile' => '9123456780'])
            ->assertOk()
            ->assertJsonPath('data.user.mobile', '9876543210')
            ->assertJsonPath('data.user.alternate_mobile', '9123456780');

        $this->putJson('/api/v1/account/profile', ['mobile' => '9000000000', 'name' => 'Asha Kulkarni'])
            ->assertOk()
            ->assertJsonPath('data.user.mobile', '9876543210');
    }

    public function test_customer_sees_own_order_products_with_pagination(): void
    {
        $customer = User::factory()->create(['user_type' => 'customer', 'mobile' => '9876543210']);
        $other = User::factory()->create(['user_type' => 'customer', 'mobile' => '9876543211']);
        $product = $this->catalogueProduct();
        $this->orderWithItems($customer, $product, 11);
        $this->orderWithItems($other, $product, 1);

        Sanctum::actingAs($customer, ['customer']);
        $first = $this->getJson('/api/v1/order-items')->assertOk();
        $first->assertJsonPath('meta.total', 11)
            ->assertJsonPath('meta.last_page', 2)
            ->assertJsonPath('data.0.slug', 'cotton-night-suit')
            ->assertJsonCount(10, 'data');
        $this->getJson('/api/v1/order-items?page=2')->assertOk()->assertJsonCount(1, 'data');

        Sanctum::actingAs($other, ['customer']);
        $this->getJson('/api/v1/order-items')->assertOk()->assertJsonPath('meta.total', 1);
    }

    private function catalogueProduct(): Product
    {
        $category = Category::create(['name' => 'Women', 'slug' => 'women', 'audience' => 'women']);

        $product = Product::create([
            'category_id' => $category->id,
            'name' => 'Cotton Night Suit',
            'slug' => 'cotton-night-suit',
            'sku' => 'AW1',
            'audience' => 'women',
            'mrp' => 999,
            'selling_price' => 800,
            'status' => 'published',
        ]);
        $product->variants()->create(['sku' => 'AW1-M', 'size' => 'M', 'colour' => 'Ivory', 'mrp' => 999, 'selling_price' => 800]);

        return $product->fresh('variants');
    }

    private function orderWithItems(User $customer, Product $product, int $count): Order
    {
        $order = Order::create([
            'order_number' => 'AW' . $customer->id . $count,
            'user_id' => $customer->id,
            'status' => 'confirmed',
            'payment_status' => 'paid',
            'subtotal' => 800,
            'grand_total' => 800,
            'shipping_address' => ['city' => 'Pune'],
            'placed_at' => now(),
        ]);
        $variantId = $product->variants->first()->id;
        for ($index = 0; $index < $count; $index++) {
            $order->items()->create([
                'product_id' => $product->id,
                'product_variant_id' => $variantId,
                'product_name' => $product->name,
                'variant_label' => 'M / Ivory',
                'sku' => 'AW1-M-' . $index,
                'quantity' => 1,
                'unit_price' => 800,
                'mrp' => 999,
                'line_total' => 800,
            ]);
        }

        return $order;
    }

    private function addressPayload(array $overrides = []): array
    {
        return array_merge([
            'label' => 'Home',
            'recipient_name' => 'Asha Kulkarni',
            'mobile' => '9876543210',
            'line1' => '12 MG Road',
            'city' => 'Pune',
            'state' => 'Maharashtra',
            'pincode' => '411001',
            'country' => 'India',
        ], $overrides);
    }
}
