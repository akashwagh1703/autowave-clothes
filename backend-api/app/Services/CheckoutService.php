<?php

namespace App\Services;

use App\Models\Cart;
use App\Models\Coupon;
use App\Models\CouponUsage;
use App\Models\CustomerAddress;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\OrderStatusHistory;
use App\Models\Payment;
use App\Models\ProductVariant;
use App\Models\User;
use App\Support\Money;
use App\Support\PricePolicy;
use App\Support\ShippingPolicy;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class CheckoutService
{
    public function quote(Cart $cart, ?string $couponCode = null): array
    {
        $presented = app(CartService::class)->present($cart);
        if (count($presented['items']) === 0) {
            throw ValidationException::withMessages(['cart' => 'Your cart is empty.']);
        }

        foreach ($presented['items'] as $item) {
            if (! ($item['purchasable'] ?? false)) {
                throw ValidationException::withMessages(['cart' => $item['product']['name'] . ' is no longer available. Remove it from your cart to continue.']);
            }
            if ($item['quantity'] > $item['available']) {
                throw ValidationException::withMessages(['cart' => $item['product']['name'] . ' is no longer available in the requested quantity.']);
            }
        }

        $subtotal = Money::of($presented['subtotal']);
        $discount = '0.00';
        $coupon = null;

        if ($couponCode) {
            $coupon = $this->validCoupon($couponCode, $subtotal, $cart->user_id);
            $discount = $this->discountAmount($coupon, $subtotal, $presented['items']);
        }

        $payableProducts = Money::sub($subtotal, $discount);
        $rates = ShippingPolicy::rates();
        $shipping = Money::cmp($payableProducts, $rates['free_above']) >= 0
            ? '0.00'
            : Money::of($rates['flat_rate']);
        $taxable = Money::max($payableProducts, '0');
        $tax = Money::percent($taxable, bcmul((string) config('autowave.tax_rate'), '100', 2));
        $grand = Money::add(Money::add($taxable, $shipping), $tax);

        $grand = number_format($grand, 2, '.', '');

        return [
            'cart' => $presented,
            'coupon' => $coupon?->only(['code', 'name', 'discount_type', 'discount_value']),
            'subtotal' => number_format($subtotal, 2, '.', ''),
            'discount_amount' => number_format($discount, 2, '.', ''),
            'shipping_amount' => number_format($shipping, 2, '.', ''),
            'tax_amount' => number_format($tax, 2, '.', ''),
            'grand_total' => $grand,
            'payment_methods' => app(PaymentConfig::class)->methods($grand),
        ];
    }

    public function place(User $user, Cart $cart, int $addressId, ?string $couponCode, ?string $note, ?string $idempotencyKey, string $paymentMethod = 'sandbox'): Order
    {
        if ($idempotencyKey) {
            $existing = Order::where('idempotency_key', $idempotencyKey)->where('user_id', $user->id)->first();
            if ($existing) {
                return $existing->load(['items', 'payments', 'shipments']);
            }
        }

        if (blank($user->mobile) || $user->mobile_verified_at === null) {
            throw ValidationException::withMessages(['mobile' => 'Verify your Indian mobile number before placing the order.']);
        }

        $address = CustomerAddress::where('user_id', $user->id)->findOrFail($addressId);
        $quote = $this->quote($cart, $couponCode);

        app(PaymentConfig::class)->assertMethod($paymentMethod, $quote['grand_total']);
        $provider = match ($paymentMethod) {
            'cod' => 'cod',
            'razorpay' => 'razorpay',
            'phonepe' => 'phonepe',
            default => 'sandbox',
        };
        $orderMethod = $paymentMethod === 'cod' ? 'cod' : 'online';

        return DB::transaction(function () use ($user, $cart, $address, $quote, $couponCode, $note, $idempotencyKey, $provider, $orderMethod) {
            $order = Order::create([
                'order_number' => 'AW' . now()->format('ymd') . strtoupper(Str::random(6)),
                'user_id' => $user->id,
                'status' => 'pending_payment',
                'payment_status' => 'pending',
                'payment_method' => $orderMethod,
                'subtotal' => $quote['subtotal'],
                'discount_amount' => $quote['discount_amount'],
                'shipping_amount' => $quote['shipping_amount'],
                'tax_amount' => $quote['tax_amount'],
                'grand_total' => $quote['grand_total'],
                'coupon_code' => $couponCode,
                'shipping_address' => $address->toArray(),
                'billing_address' => $address->toArray(),
                'idempotency_key' => $idempotencyKey,
                'customer_note' => $note,
                'placed_at' => now(),
            ]);

            foreach ($cart->items()->with('variant.product')->get() as $item) {
                $variant = ProductVariant::lockForUpdate()->findOrFail($item->product_variant_id);
                if ($item->quantity > $variant->availableQuantity()) {
                    throw ValidationException::withMessages(['cart' => 'Stock changed during checkout. Please review your cart.']);
                }

                OrderItem::create([
                    'order_id' => $order->id,
                    'product_id' => $variant->product_id,
                    'product_variant_id' => $variant->id,
                    'product_name' => $variant->product->name,
                    'variant_label' => $variant->size . ' / ' . $variant->colour,
                    'sku' => $variant->sku,
                    'quantity' => $item->quantity,
                    'unit_price' => $variant->selling_price,
                    'mrp' => $variant->mrp,
                    'line_total' => Money::mul($variant->selling_price, $item->quantity),
                ]);
            }

            OrderStatusHistory::create([
                'order_id' => $order->id,
                'to_status' => 'pending_payment',
                'changed_by' => $user->id,
                'note' => 'Order created',
            ]);

            Payment::create([
                'order_id' => $order->id,
                'provider' => $provider,
                'amount' => $order->grand_total,
                'status' => 'created',
                'idempotency_key' => $idempotencyKey ? $idempotencyKey . '-pay' : null,
            ]);

            // The pieces stay reserved on this order until it is paid or cancelled.
            Cart::where('user_id', $user->id)->first()?->items()->delete();

            return $order->load(['items', 'payments']);
        });
    }

    public function markPaid(Order $order, ?string $providerPaymentId = null): Order
    {
        if ($order->payment_status === 'paid') {
            return $order->load(['items', 'supplierOrders', 'shipments']);
        }

        return DB::transaction(function () use ($order, $providerPaymentId) {
            $order = Order::lockForUpdate()->findOrFail($order->id);
            if ($order->payment_status === 'paid') {
                return $order;
            }

            $order->loadMissing(['user', 'items']);
            $wasCancelled = $order->status === 'cancelled';
            $alreadyConfirmed = $order->status !== 'pending_payment' && ! $wasCancelled;
            $order->update([
                'status' => $wasCancelled ? 'cancelled' : ($alreadyConfirmed ? $order->status : 'confirmed'),
                'payment_status' => 'paid',
            ]);

            $order->payments()->latest('id')->first()?->update([
                'status' => 'paid',
                'provider_payment_id' => $providerPaymentId,
                'paid_at' => now(),
            ]);

            // Money that arrives after a cancellation must be refunded, not fulfilled.
            if ($wasCancelled) {
                app(NotificationService::class)->notifyAdmins('Payment on a cancelled order', 'Order ' . $order->order_number . ' was paid after it was cancelled. Please refund the customer.', [
                    'order_number' => $order->order_number,
                ]);
                app(InvoiceService::class)->issue($order->fresh(['items', 'payments', 'user']));

                return $order->fresh(['items', 'supplierOrders.items', 'payments', 'shipments']);
            }

            if ($alreadyConfirmed) {
                OrderStatusHistory::create([
                    'order_id' => $order->id,
                    'from_status' => $order->status,
                    'to_status' => $order->status,
                    'changed_by' => $order->user_id,
                    'note' => 'Cash on delivery collected',
                ]);
                app(InvoiceService::class)->issue($order->fresh(['items', 'payments', 'user']));

                return $order->fresh(['items', 'supplierOrders.items', 'payments', 'shipments']);
            }

            OrderStatusHistory::create([
                'order_id' => $order->id,
                'from_status' => 'pending_payment',
                'to_status' => 'confirmed',
                'changed_by' => $order->user_id,
                'note' => 'Payment confirmed',
            ]);

            // The order stops here: AutoWave Admin reviews it and picks the vendor.
            app(FulfilmentService::class)->openReview($order, $order->user_id);

            $notifications = app(NotificationService::class);
            $notifications->notify($order->user, 'Order confirmed', 'Your AutoWave Clothes order ' . $order->order_number . ' is confirmed.', [
                'order_number' => $order->order_number,
            ]);
            $notifications->notifyAdmins('New order to review', 'Order ' . $order->order_number . ' is paid. Review it and assign a vendor.', [
                'order_id' => $order->id,
                'order_number' => $order->order_number,
            ]);
            $this->consumeCoupon($order);

            Cart::where('user_id', $order->user_id)->first()?->items()->delete();
            app(InvoiceService::class)->issue($order->fresh(['items', 'payments', 'user']));

            return $order->fresh(['items', 'supplierOrders.items', 'payments', 'shipments']);
        });
    }

    public function confirmCod(Order $order): Order
    {
        if ($order->payment_method === 'cod' && $order->status !== 'pending_payment' && $order->status !== 'cancelled') {
            return $order->load(['items', 'payments']);
        }

        return DB::transaction(function () use ($order) {
            $order = Order::lockForUpdate()->findOrFail($order->id);
            if ($order->status === 'cancelled') {
                throw \Illuminate\Validation\ValidationException::withMessages(['order' => 'This order was cancelled.']);
            }
            if ($order->status !== 'pending_payment') {
                return $order->load(['items', 'payments']);
            }

            $order->loadMissing(['user', 'items']);
            $order->update([
                'status' => 'confirmed',
                'payment_method' => 'cod',
            ]);
            $order->payments()->latest('id')->first()?->update([
                'provider' => 'cod',
                'status' => 'pending',
            ]);

            OrderStatusHistory::create([
                'order_id' => $order->id,
                'from_status' => 'pending_payment',
                'to_status' => 'confirmed',
                'changed_by' => $order->user_id,
                'note' => 'Cash on delivery order placed',
            ]);

            app(FulfilmentService::class)->openReview($order, $order->user_id);

            $notifications = app(NotificationService::class);
            $notifications->notify($order->user, 'Order confirmed', 'Your AutoWave Clothes order ' . $order->order_number . ' is confirmed. Pay cash on delivery.', [
                'order_number' => $order->order_number,
            ]);
            $notifications->notifyAdmins('New order to review', 'Order ' . $order->order_number . ' is a cash on delivery order. Review it and assign a vendor.', [
                'order_id' => $order->id,
                'order_number' => $order->order_number,
            ]);
            $this->consumeCoupon($order);
            Cart::where('user_id', $order->user_id)->first()?->items()->delete();
            app(InvoiceService::class)->issue($order->fresh(['items', 'payments', 'user']));

            return $order->fresh(['items', 'supplierOrders.items', 'payments', 'shipments']);
        });
    }

    private function consumeCoupon(Order $order): void
    {
        if (! $order->coupon_code) {
            return;
        }
        $coupon = Coupon::whereRaw('LOWER(code) = ?', [strtolower($order->coupon_code)])->first();
        if ($coupon) {
            $order->update(['coupon_id' => $coupon->id]);
            CouponUsage::firstOrCreate([
                'coupon_id' => $coupon->id,
                'user_id' => $order->user_id,
                'order_id' => $order->id,
            ]);
        }
    }

    private function validCoupon(string $code, string $subtotal, ?int $userId): Coupon
    {
        $coupon = Coupon::whereRaw('LOWER(code) = ?', [strtolower($code)])->where('is_active', true)->first();
        if (! $coupon) {
            throw ValidationException::withMessages(['coupon_code' => 'Coupon is invalid.']);
        }
        if ($coupon->starts_at && $coupon->starts_at->isFuture()) {
            throw ValidationException::withMessages(['coupon_code' => 'Coupon is not active yet.']);
        }
        if ($coupon->ends_at && $coupon->ends_at->isPast()) {
            throw ValidationException::withMessages(['coupon_code' => 'Coupon has expired.']);
        }
        if (Money::cmp($subtotal, $coupon->min_order_amount) < 0) {
            throw ValidationException::withMessages(['coupon_code' => 'Order does not meet the coupon minimum.']);
        }
        if ($coupon->usage_limit && CouponUsage::where('coupon_id', $coupon->id)->count() >= $coupon->usage_limit) {
            throw ValidationException::withMessages(['coupon_code' => 'Coupon usage limit reached.']);
        }
        if ($userId && CouponUsage::where('coupon_id', $coupon->id)->where('user_id', $userId)->count() >= $coupon->per_customer_limit) {
            throw ValidationException::withMessages(['coupon_code' => 'You have already used this coupon.']);
        }

        return $coupon;
    }

    private function discountAmount(Coupon $coupon, string $subtotal, array $items): string
    {
        $amount = $coupon->discount_type === 'percent'
            ? Money::percent($subtotal, $coupon->discount_value)
            : Money::of($coupon->discount_value);

        if ($coupon->max_discount_amount) {
            $amount = Money::min($amount, $coupon->max_discount_amount);
        }

        $floor = '0.00';
        foreach ($items as $item) {
            $floor = Money::add($floor, Money::mul(PricePolicy::maxDiscountForUnit($item['unit_price']), $item['quantity']));
        }

        return Money::min(Money::min($amount, $subtotal), $floor);
    }
}
