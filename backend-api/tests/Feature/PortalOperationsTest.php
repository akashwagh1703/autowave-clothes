<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Payment;
use App\Models\Permission;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\Refund;
use App\Models\Role;
use App\Models\SupplierOrder;
use App\Models\SupplierProduct;
use App\Models\SupplierSettlement;
use App\Models\SupplierVariantStock;
use App\Models\User;
use App\Models\Vendor;
use App\Models\VendorUser;
use App\Services\CheckoutService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PortalOperationsTest extends TestCase
{
    use RefreshDatabase;

    private const API = '/api/v1';

    private Product $product;

    private ProductVariant $variant;

    private int $sequence = 0;

    protected function setUp(): void
    {
        parent::setUp();
        foreach (['dashboard.view', 'catalogue.manage', 'orders.manage', 'vendors.manage', 'settings.manage', 'reports.view', 'users.manage'] as $slug) {
            Permission::create(['name' => $slug, 'slug' => $slug, 'group_name' => 'test']);
        }
        Role::create(['name' => 'Super Admin', 'slug' => 'super-admin', 'guard' => 'admin']);
        $category = Category::create(['name' => 'Women', 'slug' => 'women', 'audience' => 'women']);
        $this->product = Product::create([
            'category_id' => $category->id, 'name' => 'Cotton Night Suit', 'slug' => 'cotton-night-suit', 'sku' => 'AW1',
            'audience' => 'women', 'mrp' => 999, 'selling_price' => 800, 'status' => 'published',
        ]);
        $this->variant = $this->product->variants()->create(['sku' => 'AW1-M', 'size' => 'M', 'colour' => 'Ivory', 'mrp' => 999, 'selling_price' => 800]);
    }

    // -------------------------------------------------------------- Payments

    public function test_admin_sees_vendor_choices_best_first(): void
    {
        $none = $this->vendor(priority: 1, cost: 50, stock: 0);
        $third = $this->vendor(priority: 2, cost: 100);
        $second = $this->vendor(priority: 1, cost: 300);
        $best = $this->vendor(priority: 1, cost: 200);
        $order = $this->paidOrder();
        $this->asAdmin();

        $options = $this->getJson(self::API . "/admin/orders/{$order->id}")->assertOk()->json('data.vendor_options.' . $order->items->first()->id);
        $this->assertSame([$best->id, $second->id, $third->id, $none->id], array_column($options, 'vendor_id'));
        $this->assertFalse($options[3]['enough_stock']);
    }

    public function test_paid_order_waits_for_admin_when_no_vendor_has_stock(): void
    {
        $vendor = $this->vendor(stock: 1);
        $order = $this->paidOrder(quantity: 2);

        $this->assertSame(['paid', 'confirmed', 'pending_review'], [$order->payment_status, $order->status, $order->review_status]);
        $this->asAdmin();
        $body = ['items' => [['order_item_id' => $order->items->first()->id, 'vendor_id' => $vendor->id]]];
        $this->postJson(self::API . "/admin/orders/{$order->id}/assign", $body)->assertStatus(422)->assertJsonStructure(['errors' => ['items.0.vendor_id']]);
        $this->assertSame(0, SupplierOrder::count());

        SupplierVariantStock::query()->update(['quantity' => 5]);
        $this->postJson(self::API . "/admin/orders/{$order->id}/assign", $body)->assertOk()->assertJsonPath('data.review_status', 'vendor_pending');
        $this->assertSame(2, SupplierVariantStock::first()->reserved_quantity);
    }
    public function test_payment_on_a_cancelled_order_is_not_sent_to_suppliers(): void
    {
        $this->vendor();
        $order = $this->order();
        $order->update(['status' => 'cancelled']);
        app(CheckoutService::class)->markPaid($order, 'pay_late');

        $this->assertSame('cancelled', $order->fresh()->status);
        $this->assertSame('paid', $order->fresh()->payment_status);
        $this->assertSame(0, SupplierOrder::count());
    }

    // ------------------------------------------------------------ Fulfilment

    public function test_rejected_order_returns_to_admin_and_frees_stock(): void
    {
        $first = $this->vendor(priority: 1);
        $second = $this->vendor(priority: 2);
        $order = $this->paidOrder();
        $this->assign($first, $order);
        $this->reject($first, $order);

        // Nothing moves to the second vendor until Admin decides.
        $this->assertSame([$first->id], $order->supplierOrders()->pluck('vendor_id')->all());
        $this->assertSame(['confirmed', 'action_required'], [$order->fresh()->status, $order->fresh()->review_status]);
        $this->assertSame(0, (int) SupplierVariantStock::sum('reserved_quantity'));

        $this->asAdmin();
        $options = $this->getJson(self::API . "/admin/orders/{$order->id}")->json('data.vendor_options.' . $order->items->first()->id);
        $this->assertSame([$second->id, $first->id], array_column($options, 'vendor_id'));
        $this->assertTrue($options[1]['rejected_before']);
    }

    public function test_reassigned_order_can_still_reach_delivered(): void
    {
        $first = $this->vendor(priority: 1);
        $second = $this->vendor(priority: 2);
        $order = $this->paidOrder();
        $this->assign($first, $order);
        $this->reject($first, $order);
        $this->assign($second, $order);
        $this->deliver($second, $order);

        $this->assertSame(['delivered', 'completed'], [$order->fresh()->status, $order->fresh()->review_status]);
        $stock = SupplierVariantStock::whereHas('supplierProduct', fn ($q) => $q->where('vendor_id', $second->id))->first();
        $this->assertSame([9, 0], [$stock->quantity, $stock->reserved_quantity]);
    }

    public function test_admin_can_move_an_order_even_while_it_is_being_packed(): void
    {
        $first = $this->vendor(priority: 1);
        $second = $this->vendor(priority: 2);
        $order = $this->paidOrder();
        $this->assign($first, $order);
        $old = $this->approveFulfilment($first, $order);
        $this->asVendor($first);
        $this->postJson(self::API . "/vendor/orders/{$old->id}/packing")->assertOk();

        $this->asAdmin();
        $url = self::API . "/admin/supplier-orders/{$old->id}/reassign";
        $item = $order->items->first()->id;
        $this->postJson($url, ['reason' => 'Too slow', 'items' => [['order_item_id' => $item, 'vendor_id' => $first->id]]])->assertStatus(422);
        $this->assertSame('packing', $old->fresh()->status);
        $body = ['reason' => 'Too slow', 'items' => [['order_item_id' => $item, 'vendor_id' => $second->id]]];
        $this->postJson($url, $body)->assertOk()->assertJsonPath('data.review_status', 'vendor_pending');
        $this->assertSame('cancelled', $old->fresh()->status);
        $this->assertSame(1, (int) SupplierVariantStock::sum('reserved_quantity'));

        // A second click must not create a third supplier order.
        $this->postJson($url, $body)->assertStatus(422);
        $this->assertSame(2, $order->supplierOrders()->count());

        $this->asVendor($first);
        foreach (['accept', 'packing', 'ready'] as $step) {
            $this->postJson(self::API . "/vendor/orders/{$old->id}/$step")->assertStatus(422);
        }
    }
    public function test_the_same_step_cannot_run_twice(): void
    {
        $vendor = $this->vendor();
        $order = $this->paidOrder();
        $id = $this->assign($vendor, $order)->id;
        $this->asVendor($vendor);
        $payload = ['courier_name' => 'Delhivery', 'tracking_number' => 'TRK1234'];

        $this->postJson(self::API . "/vendor/orders/$id/accept")->assertOk();
        $this->postJson(self::API . "/vendor/orders/$id/accept")->assertStatus(422);
        $this->asAdmin();
        $this->postJson(self::API . "/admin/supplier-orders/$id/approve")->assertOk();
        $this->postJson(self::API . "/admin/supplier-orders/$id/approve")->assertStatus(422);
        $this->asVendor($vendor);
        $this->postJson(self::API . "/vendor/orders/$id/packing")->assertOk();
        $this->postJson(self::API . "/vendor/orders/$id/dispatch", $payload)->assertOk();
        $this->postJson(self::API . "/vendor/orders/$id/dispatch", $payload)->assertStatus(422);
        $this->assertSame(9, SupplierVariantStock::first()->quantity);
    }

    // ------------------------------------- Customer, Admin and vendor flow

    public function test_order_passes_admin_at_every_stage(): void
    {
        $vendor = $this->vendor();
        $order = $this->paidOrder();
        $customer = $order->user;
        $seen = function () use ($order, $customer) {
            Sanctum::actingAs($customer);

            return $this->getJson(self::API . "/orders/{$order->id}")->assertOk()->json('data');
        };

        // Paid: Admin has it, no vendor does.
        $this->assertSame(0, SupplierOrder::count());
        $this->assertSame(0, $vendor->users()->first()->notifications()->count());
        $this->assertSame(['confirmed', 'pending_review'], [$order->status, $order->review_status]);
        $this->asVendor($vendor);
        $this->getJson(self::API . '/vendor/orders')->assertJsonPath('meta.total', 0);

        $row = $this->assign($vendor, $order);
        $this->assertSame('vendor_pending', $order->fresh()->review_status);
        $this->assertNull($row->dispatch_due_at);

        // The vendor's yes is not enough to pack or dispatch, and a vendor cannot approve for Admin.
        $this->asVendor($vendor);
        $this->postJson(self::API . "/vendor/orders/{$row->id}/accept")->assertOk();
        $courier = ['courier_name' => 'Delhivery', 'tracking_number' => 'TRK1234'];
        $this->postJson(self::API . "/vendor/orders/{$row->id}/packing")->assertStatus(422);
        $this->postJson(self::API . "/vendor/orders/{$row->id}/ready")->assertStatus(422);
        $this->postJson(self::API . "/vendor/orders/{$row->id}/dispatch", $courier)->assertStatus(422);
        foreach (['approve', 'confirm-dispatch', 'deliver', 'withdraw', 'reassign'] as $action) {
            $this->postJson(self::API . "/admin/supplier-orders/{$row->id}/$action", $courier)->assertStatus(403);
        }
        $this->assertSame(['confirmed', 'approval_pending'], [$order->fresh()->status, $order->fresh()->review_status]);
        $this->assertSame('confirmed', $seen()['status']);

        $admin = $this->asAdmin();
        $this->postJson(self::API . "/admin/supplier-orders/{$row->id}/approve", ['instructions' => 'Use the gift box'])->assertOk()->assertJsonPath('data.review_status', 'in_fulfilment');
        $this->assertNotNull($row->fresh()->dispatch_due_at);
        $this->assertSame($admin->id, $row->fresh()->approved_by);
        $this->assertSame('processing', $seen()['status']);

        $this->asVendor($vendor);
        $this->postJson(self::API . "/vendor/orders/{$row->id}/packing")->assertOk()->assertJsonPath('data.instructions', 'Use the gift box');
        $this->postJson(self::API . "/vendor/orders/{$row->id}/ready")->assertOk();
        $this->postJson(self::API . "/vendor/orders/{$row->id}/dispatch", $courier)->assertOk();

        // The customer sees nothing of the parcel until Admin has checked it.
        $this->assertSame('dispatch_pending', $order->fresh()->review_status);
        $this->assertSame(['processing', []], [$seen()['status'], $seen()['shipments']]);
        $this->asAdmin();
        $this->postJson(self::API . "/admin/supplier-orders/{$row->id}/deliver")->assertStatus(422);
        $this->postJson(self::API . "/admin/supplier-orders/{$row->id}/confirm-dispatch", ['tracking_number' => 'TRK9999'] + $courier)->assertOk();
        $this->assertSame(['shipped', 'TRK9999'], [$seen()['status'], $seen()['shipments'][0]['tracking_number']]);

        $this->asAdmin();
        $this->postJson(self::API . "/admin/supplier-orders/{$row->id}/deliver")->assertOk();
        $final = $seen();
        $this->assertSame('delivered', $final['status']);
        $this->assertNotContains(null, array_column($final['progress'], 'at'));

        // Every step has a time and a person, for Admin only.
        $this->asAdmin();
        $history = $this->getJson(self::API . "/admin/orders/{$order->id}")->json('data.history');
        $this->assertNotContains(null, array_column($history, 'by'));
        $this->assertNotContains(null, array_column($history, 'created_at'));
        $vendorSteps = array_column(array_filter($history, fn ($entry) => $entry['area'] === 'vendor'), 'to_status');
        $this->assertSame(['delivered', 'dispatched', 'dispatched', 'ready_to_dispatch', 'packing', 'approved', 'accepted', 'assigned'], $vendorSteps);
        foreach (['approved', 'packing', 'ready_to_dispatch', 'dispatched'] as $action) {
            $this->assertDatabaseHas('audit_logs', ['action' => "vendor_order.$action", 'actor_type' => 'vendor']);
        }
        $titles = $customer->notifications()->pluck('data')->map(fn ($data) => is_string($data) ? json_decode($data, true)['title'] : $data['title'])->all();
        foreach (['Order confirmed', 'Order is being prepared', 'Order shipped', 'Order delivered'] as $title) {
            $this->assertContains($title, $titles);
        }
    }

    public function test_admin_can_decline_a_vendors_approval(): void
    {
        $vendor = $this->vendor();
        $order = $this->paidOrder();
        $row = $this->assign($vendor, $order);
        $this->asVendor($vendor);
        $this->postJson(self::API . "/vendor/orders/{$row->id}/accept")->assertOk();
        $this->postJson(self::API . "/vendor/orders/{$row->id}/reject", ['reason' => 'Changed mind'])->assertStatus(422);
        $this->asAdmin();
        $this->postJson(self::API . "/admin/supplier-orders/{$row->id}/withdraw")->assertStatus(422);
        $this->postJson(self::API . "/admin/supplier-orders/{$row->id}/withdraw", ['reason' => 'Cost too high'])->assertOk()->assertJsonPath('data.review_status', 'action_required');
        $this->postJson(self::API . "/admin/supplier-orders/{$row->id}/approve")->assertStatus(422);
        $this->assertSame(0, (int) SupplierVariantStock::sum('reserved_quantity'));
    }

    public function test_order_split_between_vendors_ships_in_parts(): void
    {
        $first = $this->vendor();
        $second = $this->vendor();
        $order = $this->order();
        $extra = OrderItem::create(['order_id' => $order->id, 'product_id' => $this->product->id, 'product_variant_id' => $this->variant->id, 'product_name' => 'Second', 'variant_label' => 'M / Ivory', 'sku' => 'AW1-M', 'quantity' => 1, 'unit_price' => 800, 'mrp' => 999, 'line_total' => 800]);
        app(CheckoutService::class)->markPaid($order, 'pay_split');
        $order = $order->fresh('items');
        $this->asAdmin();
        $url = self::API . "/admin/orders/{$order->id}/assign";
        $this->postJson($url, ['items' => [['order_item_id' => $order->items->first()->id, 'vendor_id' => $first->id]]])->assertOk()->assertJsonPath('data.review_status', 'pending_review');
        $this->postJson($url, ['items' => [['order_item_id' => $order->items->first()->id, 'vendor_id' => $second->id]]])->assertStatus(422);
        $this->postJson($url, ['items' => [['order_item_id' => $extra->id, 'vendor_id' => $second->id]]])->assertOk()->assertJsonPath('data.review_status', 'vendor_pending');

        $this->deliver($first, $order);
        $this->assertSame(['partially_shipped', 'vendor_pending'], [$order->fresh()->status, $order->fresh()->review_status]);
        $this->deliver($second, $order);
        $this->assertSame(['delivered', 'completed'], [$order->fresh()->status, $order->fresh()->review_status]);
    }

    public function test_paid_orders_waiting_for_admin_are_not_sold_twice(): void
    {
        $vendor = $this->vendor(stock: 3);
        $order = $this->paidOrder(quantity: 2);
        $this->assertSame(1, $this->variant->availableQuantity());
        $this->assign($vendor, $order);
        $this->assertSame(1, $this->variant->availableQuantity());
        $this->asAdmin();
        $this->postJson(self::API . "/admin/orders/{$order->id}/cancel", ['reason' => 'Customer asked'])->assertOk();
        $this->assertSame(3, $this->variant->availableQuantity());
    }

    public function test_customer_never_receives_vendor_or_internal_details(): void
    {
        $vendor = $this->vendor(cost: 311.17);
        $vendor->update(['business_name' => 'Hidden Loom Works']);
        $order = $this->paidOrder();
        $this->assign($vendor, $order);
        $this->deliver($vendor, $order);
        Sanctum::actingAs($order->user);
        $item = $order->items->first();
        $bodies = [
            $this->getJson(self::API . '/orders')->assertOk()->getContent(),
            $this->getJson(self::API . '/order-items')->assertOk()->getContent(),
            $this->getJson(self::API . "/orders/{$order->id}")->assertOk()->getContent(),
            $this->postJson(self::API . "/orders/{$order->id}/returns", ['reason' => 'Size', 'items' => [['order_item_id' => $item->id, 'quantity' => 1]]])->assertCreated()->getContent(),
            $this->getJson(self::API . '/notifications')->assertOk()->getContent(),
            $this->postJson(self::API . '/support', ['topic' => 'complaint', 'order_id' => $order->id, 'message' => 'Loose thread'])->assertCreated()->getContent(),
        ];
        foreach ($bodies as $body) {
            foreach (['vendor', 'supplier', 'Hidden Loom', '311.17', 'review_status', 'confirmed_by', '-V' . $vendor->id, 'note'] as $secret) {
                $this->assertStringNotContainsStringIgnoringCase($secret, str_replace('customer_note', '', $body));
            }
        }
    }

    public function test_messages_stay_between_admin_and_one_side(): void
    {
        $vendor = $this->vendor();
        $other = $this->vendor();
        $order = $this->paidOrder();
        $row = $this->assign($vendor, $order);

        Sanctum::actingAs($order->user);
        $customerThread = $this->postJson(self::API . '/support', ['topic' => 'order_help', 'order_id' => $order->id, 'message' => 'When will it ship?'])->assertCreated()->json('data.id');
        $this->asVendor($vendor);
        $vendorThread = $this->postJson(self::API . '/vendor/messages', ['topic' => 'stock', 'supplier_order_id' => $row->id, 'message' => 'One piece is damaged'])->assertCreated()->json('data.id');

        // Neither side can reach the other, whatever id they try.
        $this->getJson(self::API . "/vendor/messages/$customerThread")->assertStatus(404);
        $this->postJson(self::API . "/vendor/messages/$customerThread/messages", ['message' => 'Hello customer'])->assertStatus(404);
        $this->getJson(self::API . "/support/$customerThread")->assertStatus(403);
        $this->asVendor($other);
        $this->getJson(self::API . "/vendor/messages/$vendorThread")->assertStatus(404);
        $this->postJson(self::API . '/vendor/messages', ['topic' => 'order', 'supplier_order_id' => $row->id, 'message' => 'Not mine'])->assertStatus(404);
        Sanctum::actingAs($order->user);
        $this->getJson(self::API . "/support/$vendorThread")->assertStatus(404);
        $this->getJson(self::API . "/vendor/messages/$vendorThread")->assertStatus(403);
        Sanctum::actingAs(User::factory()->create());
        $this->getJson(self::API . "/support/$customerThread")->assertStatus(404);
        $this->postJson(self::API . '/support', ['topic' => 'order_help', 'order_id' => $order->id, 'message' => 'Not my order'])->assertStatus(404);

        $admin = $this->asAdmin();
        $this->getJson(self::API . '/admin/messages')->assertOk()->assertJsonPath('meta.total', 2)->assertJsonPath('meta.waiting.customer', 1);
        $this->getJson(self::API . '/admin/counters')->assertJsonPath('data.messages_waiting', 2);
        $this->postJson(self::API . "/admin/messages/$customerThread/messages", ['message' => 'It ships tomorrow'])->assertOk()->assertJsonPath('data.waiting_on', 'customer');
        $this->postJson(self::API . '/admin/messages', ['channel' => 'vendor', 'supplier_order_id' => $row->id, 'message' => 'Please send a photo'])->assertCreated();
        Sanctum::actingAs($order->user);
        $reply = $this->getJson(self::API . "/support/$customerThread")->assertOk()->assertJsonPath('data.messages.1.from', 'AutoWave Clothes');
        $this->assertStringNotContainsString($admin->name, $reply->getContent());
    }

    public function test_cancellation_request_goes_to_admin_and_closes_with_the_order(): void
    {
        $this->vendor();
        $order = $this->paidOrder();
        Sanctum::actingAs($order->user);
        $body = ['topic' => 'cancellation', 'order_id' => $order->id, 'message' => 'Ordered by mistake'];
        $id = $this->postJson(self::API . '/support', $body)->assertCreated()->json('data.id');
        $this->postJson(self::API . '/support', $body)->assertStatus(422);
        $this->postJson(self::API . '/support', ['topic' => 'cancellation', 'message' => 'No order'])->assertStatus(422);
        $this->assertSame('confirmed', $order->fresh()->status);

        $this->asAdmin();
        $this->getJson(self::API . '/admin/counters')->assertJsonPath('data.cancellations_pending', 1);
        $this->postJson(self::API . "/admin/orders/{$order->id}/cancel", ['reason' => 'Customer asked'])->assertOk();
        $this->assertDatabaseHas('conversations', ['id' => $id, 'status' => 'closed', 'waiting_on' => null]);
        Sanctum::actingAs($order->user);
        $this->postJson(self::API . '/support', $body)->assertStatus(422);
    }

    public function test_vendor_report_measures_answers_and_dispatch(): void
    {
        $vendor = $this->vendor();
        $order = $this->paidOrder();
        $row = $this->assign($vendor, $order);
        $row->update(['assigned_at' => now()->subHours(5)]);
        $this->approveFulfilment($vendor, $order);
        $row->fresh()->update(['dispatch_due_at' => now()->subHour()]);
        $this->asVendor($vendor);
        $this->getJson(self::API . '/vendor/counters')->assertJsonPath('data.overdue', 1);
        $this->postJson(self::API . "/vendor/orders/{$row->id}/packing")->assertOk();
        $this->postJson(self::API . "/vendor/orders/{$row->id}/dispatch", ['courier_name' => 'Delhivery', 'tracking_number' => 'TRK1234'])->assertOk();
        $this->asAdmin();
        $report = $this->getJson(self::API . '/admin/reports')->assertOk()->json('data.vendors.0');
        $this->assertSame([5.0, 1], [(float) $report['answer_hours'], (int) $report['late']]);
    }
    // --------------------------------------------------- Cancel and refunds

    public function test_cancelling_a_paid_order_refunds_once_and_frees_stock(): void
    {
        $vendor = $this->vendor();
        $order = $this->paidOrder();
        $this->assign($vendor, $order);
        $this->asAdmin();

        $this->postJson(self::API . "/admin/orders/{$order->id}/cancel", ['reason' => 'Customer asked'])
            ->assertOk()->assertJsonPath('data.status', 'cancelled')->assertJsonPath('data.refundable', '0.00');
        $this->postJson(self::API . "/admin/orders/{$order->id}/cancel", ['reason' => 'Customer asked'])->assertStatus(422);

        $this->assertSame(1, Refund::count());
        $this->assertSame('919.00', Refund::first()->amount);
        $this->assertSame(0, SupplierVariantStock::first()->reserved_quantity);
        $this->assertSame('cancelled', $order->supplierOrders()->first()->status);
    }

    public function test_dispatched_order_cannot_be_cancelled(): void
    {
        $vendor = $this->vendor();
        $order = $this->paidOrder();
        $this->assign($vendor, $order);
        $this->dispatchOrder($vendor, $order);
        $this->asAdmin();
        $this->postJson(self::API . "/admin/orders/{$order->id}/cancel", ['reason' => 'Too late'])->assertStatus(422);
        $this->assertSame(0, Refund::count());
    }

    public function test_return_refund_is_partial_and_only_happens_once(): void
    {
        $vendor = $this->vendor();
        $order = $this->paidOrder(quantity: 2);
        $this->assign($vendor, $order);
        $this->deliver($vendor, $order);
        $item = $order->items->first();

        Sanctum::actingAs($order->user);
        $body = ['reason' => 'Size issue', 'items' => [['order_item_id' => $item->id, 'quantity' => 1]]];
        $id = $this->postJson(self::API . "/orders/{$order->id}/returns", $body)->assertCreated()->json('data.id');
        $this->postJson(self::API . "/orders/{$order->id}/returns", $body)->assertCreated();
        $this->postJson(self::API . "/orders/{$order->id}/returns", $body)->assertStatus(422);

        $this->asAdmin();
        // One of two pieces: 800 plus 5% tax. Shipping stays with the store.
        $this->getJson(self::API . "/admin/returns/$id")->assertOk()->assertJsonPath('data.suggested_refund', '840.00');
        $this->putJson(self::API . "/admin/returns/$id", ['status' => 'refunded'])->assertStatus(422);
        $this->putJson(self::API . "/admin/returns/$id", ['status' => 'approved'])->assertOk();
        $this->putJson(self::API . "/admin/returns/$id", ['status' => 'received'])->assertOk();
        $this->putJson(self::API . "/admin/returns/$id", ['status' => 'refunded', 'amount' => 999999])->assertStatus(422);
        $this->putJson(self::API . "/admin/returns/$id", ['status' => 'refunded'])->assertOk();
        $this->putJson(self::API . "/admin/returns/$id", ['status' => 'refunded'])->assertStatus(422);

        $this->assertSame(1, Refund::count());
        $this->assertSame('840.00', Refund::first()->amount);
    }

    public function test_live_gateway_refund_needs_its_reference(): void
    {
        $this->vendor();
        $order = $this->paidOrder();
        Payment::query()->update(['provider' => 'razorpay']);
        $this->asAdmin();
        $url = self::API . "/admin/orders/{$order->id}/refund";

        $this->postJson($url, ['amount' => 100, 'reason' => 'Goodwill'])->assertStatus(422)->assertJsonStructure(['errors' => ['reference']]);
        $this->postJson($url, ['amount' => 100, 'reason' => 'Goodwill', 'reference' => 'rfnd_1'])->assertOk()->assertJsonPath('data.refunded_total', '100.00');
    }

    // ----------------------------------------------------------- Settlements

    public function test_delivered_order_is_settled_only_once(): void
    {
        $vendor = $this->vendor(cost: 300);
        $order = $this->paidOrder();
        $this->assign($vendor, $order);
        $this->deliver($vendor, $order);
        $this->asAdmin();
        $today = now('Asia/Kolkata')->toDateString();
        $body = ['vendor_id' => $vendor->id, 'period_start' => $today, 'period_end' => $today];

        $this->getJson(self::API . '/admin/settlements/preview?' . http_build_query($body))->assertOk()->assertJsonPath('data.gross_amount', '300.00');
        $this->postJson(self::API . '/admin/settlements', $body + ['adjustment_amount' => -500])->assertStatus(422);
        $id = $this->postJson(self::API . '/admin/settlements', $body + ['adjustment_amount' => -50])->assertCreated()->assertJsonPath('data.net_amount', '250.00')->json('data.id');
        $this->postJson(self::API . '/admin/settlements', $body)->assertStatus(422);

        $this->putJson(self::API . "/admin/settlements/$id", ['status' => 'cancelled'])->assertOk();
        $second = $this->postJson(self::API . '/admin/settlements', $body)->assertCreated()->json('data.id');
        $this->putJson(self::API . "/admin/settlements/$second", ['status' => 'paid'])->assertOk();
        $this->putJson(self::API . "/admin/settlements/$second", ['status' => 'paid'])->assertStatus(422);
        $this->assertSame(2, SupplierSettlement::count());
    }

    // ------------------------------------------------------- Vendor privacy

    public function test_vendor_never_receives_customer_money_details(): void
    {
        $vendor = $this->vendor();
        $order = $this->paidOrder();
        $id = $this->assign($vendor, $order)->id;
        $this->asVendor($vendor);

        foreach (['/vendor/dashboard', '/vendor/orders', "/vendor/orders/$id", '/vendor/products'] as $path) {
            $body = $this->getJson(self::API . $path)->assertOk()->getContent();
            foreach (['grand_total', 'unit_price', 'selling_price', 'coupon', $order->order_number . '"', 'idempotency'] as $secret) {
                $this->assertStringNotContainsString($secret, $body, "$path exposes $secret");
            }
        }
        // The address appears for the label once Admin approves; the phone number never does.
        $this->getJson(self::API . "/vendor/orders/$id")->assertJsonPath('data.delivery.city', 'Pune')->assertJsonMissingPath('data.delivery.landmark');
        $this->postJson(self::API . "/vendor/orders/$id/accept")->assertOk()->assertJsonMissingPath('data.delivery.recipient_name');
        $this->asAdmin();
        $this->postJson(self::API . "/admin/supplier-orders/$id/approve")->assertOk();
        $this->asVendor($vendor);
        $approved = $this->getJson(self::API . "/vendor/orders/$id")->assertJsonPath('data.delivery.landmark', 'Near park');
        $this->assertStringNotContainsString('9811111111', $approved->getContent());

        $this->asAdmin();
        $this->postJson(self::API . "/admin/supplier-orders/$id/withdraw", ['reason' => 'Changed plan'])->assertOk();
        $this->asVendor($vendor);
        $this->getJson(self::API . "/vendor/orders/$id")->assertJsonPath('data.delivery', null);
    }

    public function test_suspended_vendor_loses_access_at_once(): void
    {
        $vendor = $this->vendor();
        $this->asVendor($vendor);
        $this->getJson(self::API . '/vendor/orders')->assertOk();
        $vendor->update(['status' => 'suspended']);
        $this->asVendor($vendor);
        $this->getJson(self::API . '/vendor/orders')->assertStatus(403);
    }

    public function test_stock_cannot_drop_below_reserved_or_touch_another_vendor(): void
    {
        $vendor = $this->vendor();
        $other = $this->vendor(priority: 5);
        $this->assign($vendor, $this->paidOrder(quantity: 3));
        $stock = SupplierVariantStock::whereHas('supplierProduct', fn ($q) => $q->where('vendor_id', $vendor->id))->first();

        $this->asVendor($vendor);
        $this->putJson(self::API . '/vendor/stock', ['items' => [['id' => $stock->id, 'quantity' => 2]]])->assertStatus(422);
        $this->putJson(self::API . '/vendor/stock', ['items' => [['id' => $stock->id, 'quantity' => 7]]])->assertOk()->assertJsonPath('data.0.available', 4);
        $this->asVendor($other);
        $this->putJson(self::API . '/vendor/stock', ['items' => [['id' => $stock->id, 'quantity' => 50]]])->assertStatus(404);
        $this->assertSame(7, $stock->fresh()->quantity);
    }

    // ------------------------------------------------------------- Catalogue

    public function test_product_price_change_reaches_what_customers_pay(): void
    {
        $custom = $this->product->variants()->create(['sku' => 'AW1-XL', 'size' => 'XL', 'colour' => 'Ivory', 'mrp' => 999, 'selling_price' => 850]);
        $this->asAdmin();
        $this->putJson(self::API . "/admin/products/{$this->product->id}", ['selling_price' => 700])->assertOk();
        $this->assertSame('700.00', $this->variant->fresh()->selling_price);
        $this->assertSame('850.00', $custom->fresh()->selling_price);
        $this->putJson(self::API . "/admin/products/{$this->product->id}", ['selling_price' => 100])->assertStatus(422);
    }

    public function test_variants_can_be_edited_and_added(): void
    {
        $this->asAdmin();
        $url = self::API . "/admin/products/{$this->product->id}";
        $row = ['id' => $this->variant->id, 'size' => 'M', 'colour' => 'Ivory', 'is_active' => false];
        $this->putJson($url, ['variants' => [$row, ['size' => 'L', 'colour' => 'Rose']]])->assertOk()->assertJsonCount(2, 'data.variants');
        $this->assertFalse($this->variant->fresh()->is_active);
        $this->putJson($url, ['variants' => [['size' => 'l', 'colour' => 'rose']]])->assertStatus(422);
    }

    public function test_import_groups_variants_and_saves_nothing_on_error(): void
    {
        $this->asAdmin();
        $category = $this->product->category_id;
        $head = "name,sku,audience,category_id,mrp,selling_price,size,colour,status\n";
        $good = "Rose Suit,NEW1,women,$category,999,799,M,Rose,draft\nRose Suit,NEW1,women,$category,999,799,L,Rose,draft\n";
        $upload = fn ($csv) => $this->post(self::API . '/admin/products/import', ['file' => \Illuminate\Http\UploadedFile::fake()->createWithContent('p.csv', $csv)], ['Accept' => 'application/json']);

        $upload($head . $good . "Broken,NEW2,women\n")->assertStatus(422)->assertJsonPath('errors.0.row', 4);
        $this->assertSame(1, Product::count());
        $upload($head . $good)->assertOk()->assertJsonPath('data.created', 1);
        $this->assertSame(2, Product::where('sku', 'NEW1')->first()->variants()->count());
    }

    public function test_every_listing_searches_filters_sorts_and_paginates(): void
    {
        $vendor = $this->vendor();
        $this->paidOrder();
        $this->asAdmin();
        $query = '?q=a&from=2026-01-01&to=2030-01-01&per_page=5&sort=created_at&dir=asc';
        $this->getJson(self::API . '/admin/orders?stage=pending_review')->assertJsonPath('meta.total', 1)->assertJsonPath('meta.stages.pending_review', 1);
        foreach (['messages', 'categories', 'products', 'coupons', 'reviews', 'orders', 'returns', 'customers', 'vendors', 'supplier-products', 'settlements', 'seo', 'users', 'activity-logs'] as $list) {
            $this->getJson(self::API . "/admin/$list$query")->assertOk()->assertJsonStructure(['data', 'meta' => ['current_page', 'last_page', 'per_page', 'total']]);
        }
        foreach (['in' => 1, 'low' => 1, 'out' => 0] as $stock => $count) {
            $this->getJson(self::API . "/admin/products?stock=$stock")->assertOk()->assertJsonCount($count, 'data');
        }
        $this->getJson(self::API . '/admin/orders?status=confirmed')->assertJsonPath('meta.total', 1)->assertJsonPath('meta.counts.confirmed', 1);
        $this->getJson(self::API . '/admin/orders?q=nothing')->assertJsonPath('meta.total', 0);
        $this->getJson(self::API . '/admin/products?sort=password')->assertOk();

        foreach (['dashboard', 'counters', 'lookups', 'lookups/products?q=cotton', 'reports', 'roles', 'settings', "vendors/{$vendor->id}", "products/{$this->product->id}"] as $path) {
            $this->getJson(self::API . "/admin/$path")->assertOk();
        }
        foreach (['orders/export', 'reports/export/sales', 'reports/export/products', 'reports/export/vendors', 'products/import-template'] as $path) {
            $this->assertNotEmpty($this->get(self::API . "/admin/$path")->assertOk()->streamedContent());
        }
        $this->asVendor($vendor);
        foreach (['messages', "orders$query", 'orders?group=waiting', "orders?group=new", "products$query", "products?stock=low", "settlements$query", "submissions$query", "offers$query", 'lookups', 'counters', 'profile'] as $path) {
            $this->getJson(self::API . "/vendor/$path")->assertOk();
        }
    }

    public function test_vendor_can_submit_a_product_and_only_admin_can_publish_it(): void
    {
        $vendor = $this->vendor();
        $other = $this->vendor(priority: 4);
        $payload = [
            'category_id' => $this->product->category_id,
            'name' => 'Rose Night Suit',
            'sku' => 'VN100',
            'audience' => 'women',
            'mrp' => 999,
            'selling_price' => 799,
            'supplier_sku' => 'NL-ROSE',
            'supplier_cost' => 400,
            'variants' => [['size' => 'M', 'colour' => 'Rose']],
            'stocks' => [['size' => 'M', 'colour' => 'Rose', 'quantity' => 6]],
        ];
        $this->asVendor($vendor);
        $this->postJson(self::API . '/vendor/submissions', $payload + ['status' => 'published'])->assertStatus(422);
        $this->postJson(self::API . '/vendor/submissions', array_merge($payload, ['selling_price' => 100]))->assertStatus(422);
        $id = $this->postJson(self::API . '/vendor/submissions', $payload)->assertCreated()->assertJsonPath('data.status', 'pending')->json('data.id');
        $slug = Product::find($id)->slug;
        $this->getJson(self::API . '/storefront/products/' . $slug)->assertNotFound();
        $this->asVendor($other);
        $this->getJson(self::API . "/vendor/submissions/$id")->assertNotFound();
        $this->getJson(self::API . '/vendor/submissions')->assertOk()->assertJsonPath('meta.total', 0);

        $this->asAdmin();
        $this->getJson(self::API . '/admin/products?status=pending')->assertOk()->assertJsonPath('data.0.id', $id)->assertJsonPath('data.0.submitted_by', $vendor->business_name);
        $this->putJson(self::API . "/admin/products/$id", ['name' => 'Rose Night Suit Edited', 'selling_price' => 849])->assertOk();
        $this->postJson(self::API . "/admin/products/$id/reject", ['review_note' => 'Add a clearer fabric note.'])->assertOk()->assertJsonPath('data.status', 'rejected');

        $this->asVendor($vendor);
        $this->getJson(self::API . "/vendor/submissions/$id")->assertOk()->assertJsonPath('data.review_note', 'Add a clearer fabric note.');
        $this->putJson(self::API . "/vendor/submissions/$id", [
            'fabric' => 'Cotton',
            'variants' => [['id' => Product::find($id)->variants()->first()->id, 'size' => 'M', 'colour' => 'Rose']],
            'stocks' => [['size' => 'M', 'colour' => 'Rose', 'quantity' => 6]],
            'supplier_sku' => 'NL-ROSE',
            'supplier_cost' => 400,
        ])->assertOk();
        $this->postJson(self::API . "/vendor/submissions/$id/resubmit")->assertOk()->assertJsonPath('data.status', 'pending');

        $this->asAdmin();
        $this->putJson(self::API . "/admin/products/$id", ['status' => 'published'])->assertOk()->assertJsonPath('data.status', 'published');
        $store = $this->getJson(self::API . '/storefront/products/' . $slug)->assertOk();
        $this->assertStringNotContainsString($vendor->business_name, $store->getContent());
        $this->assertArrayNotHasKey('submitted_by', $store->json('data'));

        $this->asVendor($vendor);
        $this->putJson(self::API . "/vendor/submissions/$id", ['name' => 'Should not change'])->assertStatus(422);
        $this->assertSame('Rose Night Suit Edited', Product::find($id)->name);
        $this->assertSame('published', Product::find($id)->status);
        $this->assertSame(1, SupplierProduct::where('vendor_id', $vendor->id)->where('product_id', $id)->count());
    }

    public function test_admin_product_is_offered_to_vendors_then_admin_selects_who_supplies_it(): void
    {
        $first = $this->vendor();
        $second = $this->vendor(priority: 2, cost: 280);
        $this->asAdmin();
        $id = $this->postJson(self::API . '/admin/products', [
            'category_id' => $this->product->category_id,
            'name' => 'Ivory Night Suit',
            'sku' => 'AWOFFER1',
            'audience' => 'women',
            'mrp' => 999,
            'selling_price' => 799,
            'status' => 'published',
            'variants' => [['size' => 'M', 'colour' => 'Ivory']],
        ])->assertCreated()->json('data.id');
        $variantId = Product::find($id)->variants()->first()->id;
        $slug = Product::find($id)->slug;

        $this->asVendor($first);
        $offerId = $this->getJson(self::API . '/vendor/offers?status=offered')->assertOk()->json('data.0.id');
        $this->getJson(self::API . "/vendor/offers/$offerId")->assertOk()->assertJsonPath('data.product_id', $id)->assertJsonPath('data.status', 'offered');
        $this->asVendor($second);
        $otherOffer = $this->getJson(self::API . '/vendor/offers?status=offered')->assertOk()->json('data.0.id');
        $this->getJson(self::API . "/vendor/offers/$offerId")->assertNotFound();
        $this->assertNotSame($offerId, $otherOffer);

        $this->asVendor($first);
        $this->postJson(self::API . "/vendor/offers/$offerId/accept", [
            'supplier_sku' => 'V1-IVORY',
            'supplier_cost' => 350,
            'stocks' => [['product_variant_id' => $variantId, 'quantity' => 8]],
        ])->assertOk()->assertJsonPath('data.status', 'accepted');
        $this->assertFalse((bool) SupplierProduct::where('vendor_id', $first->id)->where('product_id', $id)->value('is_active'));
        $this->getJson(self::API . '/storefront/products/' . $slug)->assertOk()->assertJsonPath('data.variants.0.available', 0);
        $this->assertStringNotContainsString($first->business_name, $this->getJson(self::API . '/storefront/products/' . $slug)->getContent());

        $order = Order::create([
            'order_number' => 'AWT' . (++$this->sequence), 'user_id' => User::factory()->create()->id, 'status' => 'pending_payment', 'payment_status' => 'pending',
            'subtotal' => 799, 'discount_amount' => 0, 'shipping_amount' => 79, 'tax_amount' => 799 * 0.05, 'grand_total' => 799 * 1.05 + 79,
            'shipping_address' => ['recipient_name' => 'Asha', 'mobile' => '9811111111', 'line1' => '12 MG Road', 'landmark' => 'Near park', 'city' => 'Pune', 'state' => 'Maharashtra', 'pincode' => '411001'],
        ]);
        OrderItem::create([
            'order_id' => $order->id, 'product_id' => $id, 'product_variant_id' => $variantId, 'product_name' => 'Ivory Night Suit',
            'variant_label' => 'M / Ivory', 'sku' => Product::find($id)->variants()->first()->sku, 'quantity' => 1, 'unit_price' => 799, 'mrp' => 999, 'line_total' => 799,
        ]);
        Payment::create(['order_id' => $order->id, 'provider' => 'sandbox', 'amount' => $order->grand_total, 'status' => 'initiated']);
        app(CheckoutService::class)->markPaid($order, 'pay_' . $order->id);
        $order = $order->fresh(['items']);

        $this->asAdmin();
        $options = $this->getJson(self::API . "/admin/orders/{$order->id}")->assertOk()->json('data.vendor_options.' . $order->items->first()->id);
        $this->assertSame([], $options ?? []);
        $this->postJson(self::API . "/admin/orders/{$order->id}/assign", [
            'items' => [['order_item_id' => $order->items->first()->id, 'vendor_id' => $first->id]],
        ])->assertStatus(422);

        $offer = $this->getJson(self::API . "/admin/products/$id")->assertOk()->json('data.offers');
        $accepted = collect($offer)->firstWhere('vendor_id', $first->id);
        $this->postJson(self::API . "/admin/products/$id/offers/{$accepted['id']}/select")->assertOk();
        $this->assertTrue((bool) SupplierProduct::where('vendor_id', $first->id)->where('product_id', $id)->value('is_active'));
        $this->getJson(self::API . '/storefront/products/' . $slug)->assertOk()->assertJsonPath('data.variants.0.available', 7);
        $options = $this->getJson(self::API . "/admin/orders/{$order->id}")->assertOk()->json('data.vendor_options.' . $order->items->first()->id);
        $this->assertSame([$first->id], array_column($options, 'vendor_id'));

        $this->asVendor($second);
        $this->postJson(self::API . "/vendor/offers/$otherOffer/decline")->assertOk()->assertJsonPath('data.status', 'declined');
        $this->asAdmin();
        $this->postJson(self::API . "/admin/products/$id/offers/$otherOffer/select")->assertStatus(422);
    }

    // ------------------------------------------------- Settings and access

    public function test_shipping_settings_drive_checkout(): void
    {
        $this->vendor();
        $this->asAdmin();
        $this->putJson(self::API . '/admin/settings', ['flat_rate' => 49, 'free_above' => 5000])->assertOk()->assertJsonPath('data.flat_rate', '49.00');
        $this->putJson(self::API . '/admin/settings', ['flat_rate' => -1])->assertStatus(422);
        $this->putJson(self::API . '/admin/settings', ['hero_slides' => [['title' => 'A', 'desktop_image' => 'x', 'href' => 'javascript:alert(1)']]])->assertStatus(422);
        $this->putJson(self::API . '/admin/settings', ['hero_slides' => [['title' => '', 'desktop_image' => 'https://example.com/slide.jpg']]])->assertOk()->assertJsonPath('data.hero_slides.0.desktop_image', 'https://example.com/slide.jpg');

        Sanctum::actingAs($customer = User::factory()->create());
        $this->postJson(self::API . '/cart/items', ['product_variant_id' => $this->variant->id, 'quantity' => 2])->assertSuccessful();
        $this->postJson(self::API . '/checkout/quote')->assertOk()->assertJsonPath('data.shipping_amount', '49.00');
    }

    public function test_store_shows_saved_shipping_and_only_advertised_live_coupons(): void
    {
        $this->getJson(self::API . '/storefront/settings')->assertOk()->assertJsonPath('data.shipping.flat_rate.value', '79.00');

        foreach (['SHOWN' => true, 'SWITCHEDOFF' => false, 'PRIVATE' => true] as $code => $active) {
            \App\Models\Coupon::create(['code' => $code, 'name' => $code, 'discount_type' => 'flat', 'discount_value' => 50, 'is_active' => $active]);
        }
        $this->asAdmin();
        $this->putJson(self::API . '/admin/settings', ['flat_rate' => 60, 'offer_codes' => 'shown, SWITCHEDOFF'])->assertOk();

        $this->getJson(self::API . '/storefront/settings')->assertJsonPath('data.shipping.flat_rate.value', '60.00');
        $this->getJson(self::API . '/storefront/offers')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.code', 'SHOWN');

        $this->putJson(self::API . '/admin/settings', ['offer_codes' => null])->assertOk()->assertJsonPath('data.offer_codes', '');
        $this->getJson(self::API . '/storefront/offers')->assertJsonCount(0, 'data');
    }

    public function test_admin_permissions_are_enforced(): void
    {
        $role = Role::create(['name' => 'Orders', 'slug' => 'orders', 'guard' => 'admin']);
        $role->permissions()->sync(Permission::whereIn('slug', ['orders.manage', 'users.manage'])->pluck('id'));
        $user = User::factory()->create(['user_type' => 'admin']);
        $user->roles()->attach($role);
        $super = $this->asAdmin();
        Sanctum::actingAs($user->fresh());

        $this->getJson(self::API . '/admin/orders')->assertOk();
        $this->getJson(self::API . '/admin/counters')->assertOk();
        foreach (['products', 'vendors', 'settlements', 'settings', 'reports', 'dashboard'] as $path) {
            $this->getJson(self::API . "/admin/$path")->assertStatus(403);
        }
        // Nobody can raise their own or anyone else's access above their own level.
        $superRole = Role::where('slug', 'super-admin')->first()->id;
        $new = ['name' => 'New Person', 'email' => 'new@example.com', 'password' => 'password1'];
        $this->postJson(self::API . '/admin/users', $new + ['role_id' => $superRole])->assertStatus(422);
        $this->postJson(self::API . '/admin/roles', ['name' => 'Boss', 'permissions' => ['settings.manage']])->assertStatus(422);
        $this->putJson(self::API . "/admin/users/{$super->id}", ['name' => 'Hacked', 'email' => $super->email, 'role_id' => $role->id])->assertStatus(422);
        $this->putJson(self::API . "/admin/roles/{$role->id}", ['name' => 'Orders', 'permissions' => ['orders.manage']])->assertStatus(422);
        $this->postJson(self::API . '/admin/users', $new + ['role_id' => $role->id])->assertCreated();
    }

    public function test_vendor_accounts_can_be_created_edited_and_suspended(): void
    {
        $this->asAdmin();
        $body = ['business_name' => 'New Loom', 'contact_name' => 'Asha Rao', 'email' => 'asha@example.com', 'mobile' => '9876501234', 'password' => 'password1', 'pickup_line1' => '14 Mill Road', 'pickup_city' => 'Surat', 'pickup_state' => 'Gujarat', 'pickup_pincode' => '395003'];
        $id = $this->postJson(self::API . '/admin/vendors', $body)->assertCreated()->json('data.id');
        $this->postJson(self::API . '/admin/vendors', $body)->assertStatus(422)->assertJsonStructure(['errors' => ['email', 'mobile']]);
        $this->putJson(self::API . "/admin/vendors/$id", ['business_name' => 'Newer Loom', 'password' => null] + $body)->assertOk()->assertJsonPath('data.business_name', 'Newer Loom')->assertJsonPath('data.pickup_city', 'Surat');
        $login = $this->postJson(self::API . '/auth/vendor/login', ['email' => 'asha@example.com', 'password' => 'password1'])->assertOk();
        $this->app['auth']->forgetGuards();
        $this->withToken($login->json('data.token'))->getJson(self::API . '/vendor/orders')->assertStatus(403);
        $this->withToken($login->json('data.token'))->postJson(self::API . '/vendor/agreement/accept', ['accepted' => true, 'version' => '2026-12-31'])->assertOk()->assertJsonPath('data.accepted', true);
        $this->withToken($login->json('data.token'))->getJson(self::API . '/vendor/orders')->assertOk();
        $this->asAdmin();
        $this->putJson(self::API . "/admin/vendors/$id/status", ['status' => 'suspended'])->assertOk();
        $this->postJson(self::API . '/auth/vendor/login', ['email' => 'asha@example.com', 'password' => 'password1'])->assertStatus(422);
    }

    public function test_password_change_checks_the_current_one(): void
    {
        $user = User::factory()->create(['user_type' => 'admin', 'password' => 'password1']);
        $token = $user->createToken('admin')->plainTextToken;
        $user->createToken('other');
        $body = ['password' => 'password2', 'password_confirmation' => 'password2'];
        $this->withToken($token)->putJson(self::API . '/auth/password', $body + ['current_password' => 'wrong'])->assertStatus(422);
        $this->withToken($token)->putJson(self::API . '/auth/password', $body + ['current_password' => 'password1'])->assertOk();
        $this->assertSame(1, $user->tokens()->count());
    }

    // --------------------------------------------------------------- Helpers

    private function asAdmin(): User
    {
        $user = User::factory()->create(['user_type' => 'admin']);
        $user->roles()->attach(Role::where('slug', 'super-admin')->first());
        Sanctum::actingAs($user);

        return $user;
    }

    private function asVendor(Vendor $vendor): void
    {
        $vendor->recordAgreement($vendor->users()->first()->id);
        Sanctum::actingAs($vendor->users()->first()->fresh());
    }

    private function vendor(int $priority = 1, float $cost = 300, int $stock = 10): Vendor
    {
        $number = ++$this->sequence;
        $user = User::factory()->create(['user_type' => 'vendor']);
        $vendor = Vendor::create(['code' => "V$number", 'business_name' => "Vendor $number", 'contact_name' => 'Contact', 'email' => $user->email, 'mobile' => $user->mobile, 'status' => 'active', 'dispatch_sla_hours' => 48]);
        VendorUser::create(['vendor_id' => $vendor->id, 'user_id' => $user->id]);
        $mapping = SupplierProduct::create(['vendor_id' => $vendor->id, 'product_id' => $this->product->id, 'supplier_sku' => "S$number", 'supplier_cost' => $cost, 'priority' => $priority, 'is_active' => true]);
        SupplierVariantStock::create(['supplier_product_id' => $mapping->id, 'product_variant_id' => $this->variant->id, 'quantity' => $stock, 'reserved_quantity' => 0]);

        return $vendor;
    }

    private function order(int $quantity = 1): Order
    {
        $subtotal = 800 * $quantity;
        $order = Order::create([
            'order_number' => 'AWT' . (++$this->sequence), 'user_id' => User::factory()->create()->id, 'status' => 'pending_payment', 'payment_status' => 'pending',
            'subtotal' => $subtotal, 'discount_amount' => 0, 'shipping_amount' => 79, 'tax_amount' => $subtotal * 0.05, 'grand_total' => $subtotal * 1.05 + 79,
            'shipping_address' => ['recipient_name' => 'Asha', 'mobile' => '9811111111', 'line1' => '12 MG Road', 'landmark' => 'Near park', 'city' => 'Pune', 'state' => 'Maharashtra', 'pincode' => '411001'],
        ]);
        OrderItem::create([
            'order_id' => $order->id, 'product_id' => $this->product->id, 'product_variant_id' => $this->variant->id, 'product_name' => $this->product->name,
            'variant_label' => 'M / Ivory', 'sku' => 'AW1-M', 'quantity' => $quantity, 'unit_price' => 800, 'mrp' => 999, 'line_total' => $subtotal,
        ]);
        Payment::create(['order_id' => $order->id, 'provider' => 'sandbox', 'amount' => $order->grand_total, 'status' => 'initiated']);

        return $order;
    }

    private function paidOrder(int $quantity = 1): Order
    {
        $order = $this->order($quantity);
        app(CheckoutService::class)->markPaid($order, 'pay_' . $order->id);

        return $order->fresh(['items', 'supplierOrders', 'user']);
    }

    private function supplierOrder(Vendor $vendor, Order $order): SupplierOrder
    {
        return $order->supplierOrders()->where('vendor_id', $vendor->id)->firstOrFail();
    }

    /** Admin picks this vendor for everything that has no vendor yet. */
    private function assign(Vendor $vendor, Order $order): SupplierOrder
    {
        $this->asAdmin();
        $this->postJson(self::API . "/admin/orders/{$order->id}/assign", [
            'items' => $order->items->map(fn ($item) => ['order_item_id' => $item->id, 'vendor_id' => $vendor->id])->all(),
        ])->assertOk();

        return $this->supplierOrder($vendor, $order);
    }

    /** Vendor says yes, then Admin gives the final approval. */
    private function approveFulfilment(Vendor $vendor, Order $order): SupplierOrder
    {
        $row = $this->supplierOrder($vendor, $order);
        $this->asVendor($vendor);
        $this->postJson(self::API . "/vendor/orders/{$row->id}/accept")->assertOk();
        $this->asAdmin();
        $this->postJson(self::API . "/admin/supplier-orders/{$row->id}/approve")->assertOk();

        return $row;
    }

    private function reject(Vendor $vendor, Order $order): void
    {
        $this->asVendor($vendor);
        $this->postJson(self::API . '/vendor/orders/' . $this->supplierOrder($vendor, $order)->id . '/reject', ['reason' => 'Out of fabric'])->assertOk();
    }

    private function dispatchOrder(Vendor $vendor, Order $order): SupplierOrder
    {
        $row = $this->approveFulfilment($vendor, $order);
        $this->asVendor($vendor);
        $this->postJson(self::API . "/vendor/orders/{$row->id}/packing")->assertOk();
        $this->postJson(self::API . "/vendor/orders/{$row->id}/dispatch", ['courier_name' => 'Delhivery', 'tracking_number' => 'TRK1234'])->assertOk();

        return $row;
    }

    private function deliver(Vendor $vendor, Order $order): void
    {
        $row = $this->dispatchOrder($vendor, $order);
        $this->asAdmin();
        $this->postJson(self::API . "/admin/supplier-orders/{$row->id}/confirm-dispatch", ['courier_name' => 'Delhivery', 'tracking_number' => 'TRK1234'])->assertOk();
        $this->postJson(self::API . "/admin/supplier-orders/{$row->id}/deliver")->assertOk();
    }
}
