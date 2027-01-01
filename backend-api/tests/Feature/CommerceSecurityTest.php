<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\SupplierOrder;
use App\Models\SupplierProduct;
use App\Models\SupplierVariantStock;
use App\Models\User;
use App\Models\Vendor;
use App\Models\VendorUser;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CommerceSecurityTest extends TestCase
{
    use RefreshDatabase;

    public function test_health_endpoint_reports_success(): void
    {
        $this->getJson('/api/v1/health')->assertOk()->assertJsonPath('success', true);
    }

    public function test_customer_login_without_firebase_token_is_rejected(): void
    {
        $this->postJson('/api/v1/auth/customer/firebase', [])->assertStatus(422);
    }

    public function test_storefront_product_does_not_expose_supplier_fields(): void
    {
        [$product] = $this->catalogFixture();

        $response = $this->getJson('/api/v1/storefront/products/' . $product->slug)->assertOk();
        $payload = json_encode($response->json());

        $this->assertStringNotContainsString('Northloom', $payload);
        $this->assertStringNotContainsString('supplier_cost', $payload);
        $this->assertStringNotContainsString('vendor_id', $payload);
        $this->assertGreaterThanOrEqual(399, (float) $response->json('data.selling_price'));
        $this->assertLessThanOrEqual(1599, (float) $response->json('data.selling_price'));
    }

    public function test_storefront_search_treats_wildcards_as_plain_text(): void
    {
        $this->catalogFixture();

        $this->getJson('/api/v1/storefront/products?q=' . urlencode('%'))
            ->assertOk()
            ->assertJsonPath('meta.total', 0);

        $this->getJson('/api/v1/storefront/products?q=Night')
            ->assertOk()
            ->assertJsonPath('meta.total', 1);
    }

    public function test_out_of_range_published_product_is_hidden_from_storefront(): void
    {
        [$product] = $this->catalogFixture();
        $product->update(['selling_price' => 2499, 'mrp' => 3499]);

        $this->getJson('/api/v1/storefront/products/' . $product->slug)->assertNotFound();
    }

    public function test_vendor_cannot_open_another_vendors_order(): void
    {
        [, $vendorA, $vendorB] = $this->catalogFixture();
        $order = $this->supplierOrderFor($vendorA);

        $token = $vendorB['user']->createToken('vendor')->plainTextToken;

        $this->withToken($token)
            ->getJson('/api/v1/vendor/orders/' . $order->id)
            ->assertStatus(404);
    }

    public function test_duplicate_webhook_is_idempotent(): void
    {
        $payload = [
            'id' => 'evt_test_1',
            'event' => 'payment.captured',
            'payload' => ['payment' => ['entity' => ['id' => 'pay_1', 'order_id' => 'order_missing']]],
        ];

        $this->postJson('/api/v1/payments/webhook', $payload)->assertOk();
        $this->postJson('/api/v1/payments/webhook', $payload)->assertOk();
        $this->assertDatabaseCount('payment_webhook_events', 1);
    }

    private function catalogFixture(): array
    {
        $category = Category::create([
            'name' => 'Women',
            'slug' => 'women',
            'audience' => 'women',
        ]);
        $product = Product::create([
            'category_id' => $category->id,
            'name' => 'Cotton Night Suit',
            'slug' => 'cotton-night-suit',
            'sku' => 'AWTEST1',
            'audience' => 'women',
            'mrp' => 999,
            'selling_price' => 799,
            'status' => 'published',
        ]);
        $variant = ProductVariant::create([
            'product_id' => $product->id,
            'sku' => 'AWTEST1-M',
            'size' => 'M',
            'colour' => 'Ivory',
            'mrp' => 999,
            'selling_price' => 799,
        ]);

        $vendorA = $this->makeVendor('Northloom Atelier', 'a');
        $vendorB = $this->makeVendor('Little Loom Works', 'b');

        $mapping = SupplierProduct::create([
            'vendor_id' => $vendorA['vendor']->id,
            'product_id' => $product->id,
            'supplier_sku' => 'NL-AWTEST1',
            'supplier_cost' => 1200,
            'priority' => 1,
            'is_active' => true,
        ]);
        SupplierVariantStock::create([
            'supplier_product_id' => $mapping->id,
            'product_variant_id' => $variant->id,
            'quantity' => 10,
            'reserved_quantity' => 0,
        ]);

        return [$product, $vendorA, $vendorB, $variant];
    }

    private function makeVendor(string $name, string $suffix): array
    {
        $user = User::factory()->create([
            'user_type' => 'vendor',
            'email' => "vendor{$suffix}@example.com",
            'password' => 'password',
        ]);
        $vendor = Vendor::create([
            'code' => 'VND' . strtoupper($suffix),
            'business_name' => $name,
            'contact_name' => $name,
            'email' => $user->email,
            'mobile' => $user->mobile,
            'status' => 'active',
        ]);
        VendorUser::create(['vendor_id' => $vendor->id, 'user_id' => $user->id, 'is_primary' => true]);
        $vendor->recordAgreement($user->id);

        return ['user' => $user, 'vendor' => $vendor];
    }

    private function supplierOrderFor(array $vendorA): SupplierOrder
    {
        $customer = User::factory()->create(['user_type' => 'customer']);
        $order = \App\Models\Order::create([
            'order_number' => 'AWTESTORDER',
            'user_id' => $customer->id,
            'status' => 'confirmed',
            'payment_status' => 'paid',
            'subtotal' => 799,
            'discount_amount' => 0,
            'shipping_amount' => 0,
            'tax_amount' => 0,
            'grand_total' => 799,
            'shipping_address' => ['city' => 'Pune'],
        ]);

        return SupplierOrder::create([
            'supplier_order_number' => 'AWTESTORDER-V1',
            'order_id' => $order->id,
            'vendor_id' => $vendorA['vendor']->id,
            'status' => 'assigned',
            'supplier_cost_total' => 1200,
        ]);
    }
}
