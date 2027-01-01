<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\CustomerAddress;
use App\Models\PaymentGateway;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\SupplierProduct;
use App\Models\SupplierVariantStock;
use App\Models\User;
use App\Models\Vendor;
use App\Models\VendorUser;
use App\Services\PaymentConfig;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PaymentCheckoutTest extends TestCase
{
    use RefreshDatabase;

    private const API = '/api/v1';

    private User $customer;

    private CustomerAddress $address;

    private ProductVariant $variant;

    protected function setUp(): void
    {
        parent::setUp();
        $this->customer = User::factory()->create(['user_type' => 'customer']);
        $this->address = CustomerAddress::create([
            'user_id' => $this->customer->id,
            'recipient_name' => 'Asha Sharma',
            'mobile' => '9811111111',
            'line1' => '12 MG Road',
            'city' => 'Pune',
            'state' => 'Maharashtra',
            'pincode' => '411001',
            'country' => 'India',
            'is_default' => true,
        ]);
        $category = Category::create(['name' => 'Women', 'slug' => 'women', 'audience' => 'women']);
        $product = Product::create([
            'category_id' => $category->id, 'name' => 'Cotton Night Suit', 'slug' => 'cotton-night-suit', 'sku' => 'AWPAY1',
            'audience' => 'women', 'mrp' => 999, 'selling_price' => 800, 'status' => 'published',
        ]);
        $this->variant = $product->variants()->create(['sku' => 'AWPAY1-M', 'size' => 'M', 'colour' => 'Ivory', 'mrp' => 999, 'selling_price' => 800]);
        $vendorUser = User::factory()->create(['user_type' => 'vendor']);
        $vendor = Vendor::create(['code' => 'VPAY', 'business_name' => 'Pay Vendor', 'contact_name' => 'Contact', 'email' => $vendorUser->email, 'mobile' => $vendorUser->mobile, 'status' => 'active', 'dispatch_sla_hours' => 48]);
        VendorUser::create(['vendor_id' => $vendor->id, 'user_id' => $vendorUser->id]);
        $mapping = SupplierProduct::create(['vendor_id' => $vendor->id, 'product_id' => $product->id, 'supplier_sku' => 'SPAY', 'supplier_cost' => 300, 'priority' => 1, 'is_active' => true]);
        SupplierVariantStock::create(['supplier_product_id' => $mapping->id, 'product_variant_id' => $this->variant->id, 'quantity' => 10, 'reserved_quantity' => 0]);
        Sanctum::actingAs($this->customer);
        $this->postJson(self::API . '/cart/items', ['product_variant_id' => $this->variant->id, 'quantity' => 1])->assertSuccessful();
    }

    public function test_admin_can_save_masked_gateway_settings(): void
    {
        $admin = User::factory()->create(['user_type' => 'admin']);
        $role = \App\Models\Role::create(['name' => 'Admin', 'slug' => 'admin-pay', 'guard' => 'admin']);
        $permission = \App\Models\Permission::create(['name' => 'settings.manage', 'slug' => 'settings.manage', 'group_name' => 'test']);
        $role->permissions()->attach($permission);
        $admin->roles()->attach($role);
        Sanctum::actingAs($admin);

        $this->putJson(self::API . '/admin/payments', [
            'razorpay' => [
                'enabled' => true,
                'mode' => 'sandbox',
                'key_id' => 'rzp_test_example',
                'key_secret' => 'secret_example_value',
                'webhook_secret' => 'whsec_example',
            ],
            'cod' => ['enabled' => true],
        ])->assertOk()
            ->assertJsonPath('data.razorpay.enabled', true)
            ->assertJsonPath('data.razorpay.key_secret_set', true);

        $shown = $this->getJson(self::API . '/admin/payments')->assertOk()->json('data.razorpay.key_secret');
        $this->assertStringNotContainsString('secret_example_value', (string) $shown);
        $this->assertTrue(app(PaymentConfig::class)->razorpayReady());
    }

    public function test_cod_order_is_confirmed_with_invoice_and_unpaid_status(): void
    {
        $quote = $this->postJson(self::API . '/checkout/quote', [])->assertOk();
        $this->assertTrue(collect($quote->json('data.payment_methods'))->contains(fn ($method) => $method['id'] === 'cod'));

        $placed = $this->postJson(self::API . '/checkout/place', [
            'address_id' => $this->address->id,
            'payment_method' => 'cod',
        ])->assertCreated();

        $orderId = $placed->json('data.order.id');
        $this->assertSame('cod', $placed->json('data.payment.provider'));
        $this->assertSame('confirmed', $placed->json('data.order.status'));
        $this->assertSame('pending', $placed->json('data.order.payment_status'));

        $invoice = $this->getJson(self::API . "/orders/{$orderId}/invoice")->assertOk();
        $invoice->assertJsonPath('data.payment_method', 'cod');
        $invoice->assertJsonPath('data.payment_status_label', 'Due on delivery');
        $invoice->assertJsonPath('data.amount_due', $placed->json('data.order.grand_total'));
        $invoice->assertJsonPath('data.items.0.sku', 'AWPAY1-M');
        $invoice->assertJsonPath('data.tax_rate_percent', '5');
        $this->assertNotEmpty($invoice->json('data.invoice_number'));
        $this->assertNotEmpty($invoice->json('data.amount_in_words'));
    }

    public function test_disabled_gateway_cannot_be_used_at_checkout(): void
    {
        PaymentGateway::where('provider', 'razorpay')->update(['enabled' => false]);

        $this->postJson(self::API . '/checkout/place', [
            'address_id' => $this->address->id,
            'payment_method' => 'razorpay',
        ])->assertStatus(422);
    }

    public function test_razorpay_start_uses_saved_keys_and_does_not_mark_paid_until_verified(): void
    {
        app(PaymentConfig::class)->save([
            'razorpay' => [
                'enabled' => true,
                'mode' => 'sandbox',
                'key_id' => 'rzp_test_example',
                'key_secret' => 'secret_example_value',
                'webhook_secret' => 'whsec_example',
            ],
        ]);

        Http::fake([
            'https://api.razorpay.com/v1/orders' => Http::response(['id' => 'order_test_1', 'amount' => 91900], 200),
        ]);

        $placed = $this->postJson(self::API . '/checkout/place', [
            'address_id' => $this->address->id,
            'payment_method' => 'razorpay',
        ])->assertCreated();

        $this->assertSame('pending_payment', $placed->json('data.order.status'));
        $this->assertSame('order_test_1', $placed->json('data.payment.razorpay_order_id'));
        $this->getJson(self::API . '/orders/' . $placed->json('data.order.id') . '/invoice')->assertNotFound();
        $this->assertSame(9, $this->variant->fresh()->availableQuantity());
    }

    public function test_gateway_cannot_be_switched_on_without_webhook_details(): void
    {
        $admin = User::factory()->create(['user_type' => 'admin']);
        $role = \App\Models\Role::create(['name' => 'Admin', 'slug' => 'admin-pay-wh', 'guard' => 'admin']);
        $permission = \App\Models\Permission::create(['name' => 'settings.manage', 'slug' => 'settings.manage', 'group_name' => 'test']);
        $role->permissions()->attach($permission);
        $admin->roles()->attach($role);
        Sanctum::actingAs($admin);

        $this->putJson(self::API . '/admin/payments', [
            'razorpay' => [
                'enabled' => true,
                'mode' => 'sandbox',
                'key_id' => 'rzp_test_example',
                'key_secret' => 'secret_example_value',
            ],
        ])->assertStatus(422);
    }

    public function test_phonepe_sandbox_salt_can_start_checkout_without_marking_paid(): void
    {
        app(PaymentConfig::class)->save([
            'phonepe' => [
                'enabled' => true,
                'mode' => 'sandbox',
                'merchant_id' => 'PGTESTPAYUAT86',
                'salt_key' => 'test_salt_key',
                'salt_index' => '1',
            ],
        ]);

        Http::fake([
            'https://api-preprod.phonepe.com/apis/pg-sandbox/pg/v1/pay' => Http::response([
                'success' => true,
                'code' => 'PAYMENT_INITIATED',
                'data' => [
                    'instrumentResponse' => [
                        'redirectInfo' => ['url' => 'https://mercury-uat.phonepe.com/transact/pg?token=test'],
                    ],
                ],
            ], 200),
        ]);

        config(['autowave.customer_url' => 'https://awc.autowave.co.in']);

        $placed = $this->postJson(self::API . '/checkout/place', [
            'address_id' => $this->address->id,
            'payment_method' => 'phonepe',
        ])->assertCreated();

        $this->assertSame('pending_payment', $placed->json('data.order.status'));
        $this->assertSame('phonepe', $placed->json('data.payment.provider'));
        $this->assertNotEmpty($placed->json('data.payment.redirect_url'));
        Http::assertSent(function ($request) use ($placed) {
            $encoded = $request['request'] ?? '';
            $payload = json_decode((string) base64_decode((string) $encoded, true), true);

            return ($payload['redirectUrl'] ?? '') === 'https://awc.autowave.co.in/checkout/return?order=' . $placed->json('data.order.id');
        });
        $this->getJson(self::API . '/orders/' . $placed->json('data.order.id') . '/invoice')->assertNotFound();
    }
}
