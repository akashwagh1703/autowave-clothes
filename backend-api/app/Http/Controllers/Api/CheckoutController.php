<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\CustomerAddress;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\Review;
use App\Services\InvoiceService;
use App\Services\NotificationService;
use App\Services\CartService;
use App\Services\CheckoutService;
use App\Services\PaymentService;
use App\Services\RefundService;
use App\Support\OrderPayment;
use App\Support\ApiResponse;
use Illuminate\Http\Request;

class CheckoutController extends Controller
{
    private const CUSTOMER_RELATIONS = ['items.product.media.media', 'shipments.events', 'returns.items', 'statusHistory', 'payments'];

    public function addresses(Request $request)
    {
        $rows = $request->user()->addresses()->orderByDesc('is_default')->latest()->get();
        if ($rows->isNotEmpty() && ! $rows->contains(fn ($address) => $address->is_default)) {
            $rows->first()->update(['is_default' => true]);
            $rows = $request->user()->addresses()->orderByDesc('is_default')->latest()->get();
        }

        return ApiResponse::success($rows);
    }

    public function storeAddress(Request $request)
    {
        $data = $this->validatedAddress($request);
        $data['user_id'] = $request->user()->id;
        $makeDefault = ! empty($data['is_default']) || ! $request->user()->addresses()->where('is_default', true)->exists();
        if ($makeDefault) {
            $request->user()->addresses()->update(['is_default' => false]);
            $data['is_default'] = true;
        }
        $address = CustomerAddress::create($data);

        return ApiResponse::success($address, 'Address saved', [], 201);
    }

    public function updateAddress(Request $request, CustomerAddress $address)
    {
        $this->ownedAddress($request, $address);
        $data = $this->validatedAddress($request);
        if (! empty($data['is_default'])) {
            $request->user()->addresses()->update(['is_default' => false]);
            $data['is_default'] = true;
        } else {
            unset($data['is_default']);
        }
        $address->update($data);

        return ApiResponse::success($address->fresh(), 'Address saved');
    }

    public function defaultAddress(Request $request, CustomerAddress $address)
    {
        $this->ownedAddress($request, $address);
        $request->user()->addresses()->update(['is_default' => false]);
        $address->update(['is_default' => true]);

        return ApiResponse::success($address->fresh(), 'Default address saved');
    }

    public function destroyAddress(Request $request, CustomerAddress $address)
    {
        $this->ownedAddress($request, $address);
        $wasDefault = $address->is_default;
        $address->delete();
        if ($wasDefault) {
            $next = $request->user()->addresses()->latest()->first();
            $next?->update(['is_default' => true]);
        }

        return ApiResponse::success(null, 'Address removed');
    }

    private function validatedAddress(Request $request): array
    {
        if ($request->exists('alternate_mobile') && $request->input('alternate_mobile') === '') {
            $request->merge(['alternate_mobile' => null]);
        }
        $data = $request->validate([
            'label' => ['nullable', 'string', 'max:40'],
            'recipient_name' => ['required', 'string', 'min:2', 'max:120'],
            'mobile' => ['required', 'string', 'regex:/^(?:\+91|91)?[6-9]\d{9}$/'],
            'alternate_mobile' => ['nullable', 'string', 'regex:/^(?:\+91|91)?[6-9]\d{9}$/'],
            'line1' => ['required', 'string', 'min:5', 'max:180'],
            'line2' => ['nullable', 'string', 'max:180'],
            'landmark' => ['nullable', 'string', 'max:120'],
            'city' => ['required', 'string', 'min:2', 'max:80'],
            'state' => ['required', 'string', 'min:2', 'max:80'],
            'pincode' => ['required', 'regex:/^[1-9][0-9]{5}$/'],
            'country' => ['nullable', 'string', 'max:80'],
            'is_default' => ['boolean'],
        ]);
        $mobile = preg_replace('/\D+/', '', $data['mobile']) ?? '';
        if (strlen($mobile) === 12 && str_starts_with($mobile, '91')) {
            $mobile = substr($mobile, 2);
        }
        $data['mobile'] = $mobile;
        if ($request->exists('alternate_mobile')) {
            $alternate = preg_replace('/\D+/', '', (string) ($data['alternate_mobile'] ?? '')) ?? '';
            if (strlen($alternate) === 12 && str_starts_with($alternate, '91')) {
                $alternate = substr($alternate, 2);
            }
            $data['alternate_mobile'] = $alternate !== '' ? $alternate : null;
            if ($data['alternate_mobile'] && $data['alternate_mobile'] === $mobile) {
                throw \Illuminate\Validation\ValidationException::withMessages([
                    'alternate_mobile' => 'Use a different number from the delivery mobile.',
                ]);
            }
        } else {
            unset($data['alternate_mobile']);
        }
        $data['country'] = trim((string) ($data['country'] ?? '')) ?: 'India';
        $data['label'] = trim((string) ($data['label'] ?? '')) ?: 'Home';

        return $data;
    }

    private function ownedAddress(Request $request, CustomerAddress $address): void
    {
        abort_unless($address->user_id === $request->user()->id, 404);
    }

    public function quote(Request $request, CartService $carts, CheckoutService $checkout)
    {
        $data = $request->validate([
            'coupon_code' => ['nullable', 'string', 'max:40'],
        ]);
        $cart = $carts->resolve($request->user('sanctum'), $request->header('X-Guest-Token'));
        $coupon = isset($data['coupon_code']) ? trim((string) $data['coupon_code']) : null;

        return ApiResponse::success($checkout->quote($cart, $coupon ?: null));
    }

    public function place(Request $request, CartService $carts, CheckoutService $checkout, PaymentService $payments)
    {
        $data = $request->validate([
            'address_id' => ['required', 'integer'],
            'coupon_code' => ['nullable', 'string', 'max:40'],
            'customer_note' => ['nullable', 'string', 'max:300'],
            'payment_method' => ['required', 'in:razorpay,phonepe,cod,sandbox'],
        ]);
        $cart = $carts->resolve($request->user(), null);
        $order = $checkout->place(
            $request->user(),
            $cart,
            (int) $data['address_id'],
            isset($data['coupon_code']) ? (trim((string) $data['coupon_code']) ?: null) : null,
            $data['customer_note'] ?? null,
            $request->header('Idempotency-Key'),
            $data['payment_method']
        );
        try {
            $payment = $payments->start($order->fresh(['payments']));
        } catch (\Illuminate\Validation\ValidationException $e) {
            return ApiResponse::success([
                'order' => $this->customerOrder($order->fresh()),
                'payment' => null,
                'payment_error' => collect($e->errors())->flatten()->first(),
            ], 'Order created', [], 201);
        }

        return ApiResponse::success([
            'order' => $this->customerOrder($order->fresh()),
            'payment' => $payment,
        ], 'Order created', [], 201);
    }

    public function verifyPayment(Request $request, Order $order, PaymentService $payments)
    {
        abort_unless($order->user_id === $request->user()->id, 404);
        $paid = $payments->verify($order, $request->all());

        return ApiResponse::success($this->customerOrder($paid), 'Payment verified');
    }

    public function webhook(Request $request, PaymentService $payments)
    {
        $payments->handleRazorpayWebhook($request->all(), $request->header('X-Razorpay-Signature'), $request->getContent());

        return ApiResponse::success(null, 'Webhook processed');
    }

    public function phonepeWebhook(Request $request, PaymentService $payments)
    {
        $payments->handlePhonePeWebhook($request->all(), $request->getContent(), [
            'authorization' => $request->header('Authorization'),
            'x-phonepe-checksum-signature' => $request->header('x-phonepe-checksum-signature') ?: $request->header('X-Phonepe-Checksum-Signature'),
            'x-phonepe-checksum-key-id' => $request->header('x-phonepe-checksum-key-id'),
            'x-verify' => $request->header('X-VERIFY') ?: $request->header('x-verify'),
        ]);

        return ApiResponse::success(null, 'Webhook processed');
    }

    public function retryPayment(Request $request, Order $order, PaymentService $payments)
    {
        abort_unless($order->user_id === $request->user()->id, 404);

        return ApiResponse::success($payments->retry($order), 'Payment restarted');
    }

    public function paymentStatus(Request $request, Order $order, PaymentService $payments)
    {
        abort_unless($order->user_id === $request->user()->id, 404);

        return ApiResponse::success($payments->status($order));
    }

    public function invoice(Request $request, Order $order, InvoiceService $invoices)
    {
        abort_unless($order->user_id === $request->user()->id, 404);
        abort_unless($order->status !== 'pending_payment' || $order->payment_method === 'cod', 404);
        $invoice = $order->invoice ?: $invoices->issue($order);

        return ApiResponse::success($invoices->present($invoice));
    }

    public function orders(Request $request)
    {
        $orders = Order::with(self::CUSTOMER_RELATIONS)
            ->where('user_id', $request->user()->id)
            ->latest()
            ->paginate(10);

        return ApiResponse::success(
            collect($orders->items())->map(fn ($order) => $this->customerOrder($order)),
            'Data fetched successfully',
            ['current_page' => $orders->currentPage(), 'last_page' => $orders->lastPage(), 'total' => $orders->total()]
        );
    }

    public function orderItems(Request $request)
    {
        $items = OrderItem::query()
            ->whereHas('order', fn ($query) => $query->where('user_id', $request->user()->id))
            ->with(['product.media.media', 'order' => fn ($query) => $query->with(self::CUSTOMER_RELATIONS)])
            ->latest('id')
            ->paginate(10);

        return ApiResponse::success(
            collect($items->items())->map(function (OrderItem $item) {
                $order = $this->customerOrder($item->order);
                $row = collect($order['items'])->firstWhere('id', $item->id) ?? [];

                return [
                    ...$row,
                    'order_id' => $order['id'],
                    'order_number' => $order['order_number'],
                    'status' => $order['status'],
                    'payment_status' => $order['payment_status'],
                    'payment_method' => $order['payment_method'],
                    'payment_method_label' => $order['payment_method_label'],
                    'payment_status_label' => $order['payment_status_label'],
                    'can_pay' => $order['can_pay'],
                    'invoice_available' => $order['invoice_available'],
                    'placed_at' => $order['placed_at'],
                    'progress' => $order['progress'],
                    'shipments' => $order['shipments'],
                    'returns' => $order['returns'],
                    'can_request_cancellation' => $order['can_request_cancellation'],
                    'grand_total' => $order['grand_total'],
                    'order_items' => $order['items'],
                ];
            }),
            'Data fetched successfully',
            ['current_page' => $items->currentPage(), 'last_page' => $items->lastPage(), 'total' => $items->total()]
        );
    }

    public function order(Request $request, Order $order)
    {
        abort_unless($order->user_id === $request->user()->id, 404);

        return ApiResponse::success($this->customerOrder($order));
    }

    public function requestReturn(Request $request, Order $order)
    {
        abort_unless($order->user_id === $request->user()->id, 404);
        $data = $request->validate([
            'reason' => ['required', 'string', 'max:180'],
            'notes' => ['nullable', 'string'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.order_item_id' => ['required', 'integer'],
            'items.*.quantity' => ['required', 'integer', 'min:1'],
        ]);

        $return = app(RefundService::class)->requestReturn($order, $request->user()->id, $data);

        app(NotificationService::class)->notifyAdmins('Return request', 'A customer requested a return for order ' . $order->order_number . '.', [
            'return_number' => $return->return_number,
        ]);

        return ApiResponse::success($return->only(['id', 'return_number', 'status', 'reason', 'created_at']), 'Return requested', [], 201);
    }

    public function storeReview(Request $request, Product $product)
    {
        $data = $request->validate([
            'rating' => ['required', 'integer', 'min:1', 'max:5'],
            'title' => ['nullable', 'string', 'max:120'],
            'body' => ['nullable', 'string', 'max:1000'],
            'order_id' => ['nullable', 'integer'],
        ]);

        $review = Review::create([
            'product_id' => $product->id,
            'user_id' => $request->user()->id,
            'order_id' => $data['order_id'] ?? null,
            'rating' => $data['rating'],
            'title' => $data['title'] ?? null,
            'body' => $data['body'] ?? null,
            'status' => 'pending',
        ]);

        return ApiResponse::success($review, 'Review submitted for approval', [], 201);
    }

    /**
     * What a customer may know about an order. Fields are listed one by one, so
     * vendor names, costs, review stages and internal notes cannot slip through.
     */
    private function customerOrder(Order $order): array
    {
        $order->loadMissing(self::CUSTOMER_RELATIONS);
        $returned = $order->returns->where('status', '!=', 'rejected')->flatMap->items->groupBy('order_item_id')->map->sum('quantity');

        return [
            ...$order->only(['id', 'order_number', 'status', 'payment_status', 'payment_method', 'subtotal', 'discount_amount', 'shipping_amount', 'tax_amount', 'grand_total', 'shipping_address']),
            'payment_method_label' => OrderPayment::methodLabel($order->payment_method, $order->payments->sortByDesc('id')->first()?->provider),
            'payment_status_label' => OrderPayment::statusLabel($order),
            'can_pay' => $order->status === 'pending_payment' && $order->payment_method !== 'cod',
            'invoice_available' => $order->status !== 'pending_payment',
            'placed_at' => optional($order->placed_at)?->timezone('Asia/Kolkata')?->toDateTimeString(),
            'progress' => $this->progress($order),
            'items' => $order->items->map(function ($item) use ($order, $returned) {
                $media = $item->product?->media;
                $photo = $media ? ($media->firstWhere('is_primary', true) ?? $media->first()) : null;

                return [
                    ...$item->only(['id', 'product_id', 'product_name', 'variant_label', 'sku', 'quantity', 'unit_price', 'mrp', 'line_total']),
                    'slug' => $item->product?->slug,
                    'image' => $photo?->media?->url(),
                    'returnable' => $order->status === 'delivered' ? max(0, $item->quantity - (int) ($returned[$item->id] ?? 0)) : 0,
                ];
            }),
            // A parcel is shown once AutoWave has checked its courier details.
            'shipments' => $order->shipments->whereNotNull('confirmed_at')->values()->map(fn ($shipment) => [
                ...$shipment->only(['courier_name', 'tracking_number', 'status', 'dispatched_at', 'delivered_at']),
                'events' => $shipment->events->sortBy('id')->values()->map->only(['status', 'description', 'occurred_at']),
            ]),
            'returns' => $order->returns->sortByDesc('id')->values()->map->only(['id', 'return_number', 'status', 'reason', 'created_at']),
            'can_request_cancellation' => in_array($order->status, ['pending_payment', 'confirmed', 'processing'], true),
        ];
    }

    private function progress(Order $order): array
    {
        $reached = $order->statusHistory->where('stage', 'order')->sortBy('id')->groupBy('to_status')->map(fn ($rows) => $rows->first()->created_at);
        $steps = [
            ['key' => 'placed', 'label' => 'Placed', 'at' => $order->placed_at ?? $order->created_at],
            ['key' => 'confirmed', 'label' => 'Confirmed', 'at' => $reached['confirmed'] ?? null],
        ];
        if ($order->status === 'cancelled') {
            return [...array_filter($steps, fn ($step) => $step['at']), ['key' => 'cancelled', 'label' => 'Cancelled', 'at' => $reached['cancelled'] ?? $order->updated_at]];
        }

        return [
            ...$steps,
            ['key' => 'processing', 'label' => 'Preparing', 'at' => $reached['processing'] ?? null],
            ['key' => 'shipped', 'label' => $order->status === 'partially_shipped' ? 'Partly shipped' : 'Shipped', 'at' => $reached['partially_shipped'] ?? $reached['shipped'] ?? null],
            ['key' => 'delivered', 'label' => 'Delivered', 'at' => $reached['delivered'] ?? null],
        ];
    }
}
