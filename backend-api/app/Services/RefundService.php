<?php

namespace App\Services;

use App\Models\Order;
use App\Models\Refund;
use App\Models\ReturnItem;
use App\Models\ReturnRequest;
use App\Support\Money;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class RefundService
{
    /** Allowed next steps for a return. A finished return cannot be reopened. */
    public const RETURN_STEPS = [
        'requested' => ['approved', 'rejected'],
        'approved' => ['received', 'refunded', 'rejected'],
        'received' => ['refunded'],
        'rejected' => [],
        'refunded' => [],
    ];

    public function requestReturn(Order $order, int $userId, array $data): ReturnRequest
    {
        return DB::transaction(function () use ($order, $userId, $data) {
            $order = Order::with('items')->lockForUpdate()->findOrFail($order->id);
            if ($order->status !== 'delivered') {
                throw ValidationException::withMessages(['order' => 'A return can be requested after the order is delivered.']);
            }

            $wanted = collect($data['items'])->groupBy('order_item_id')->map(fn ($rows) => (int) $rows->sum('quantity'));
            $already = ReturnItem::query()
                ->whereIn('order_item_id', $order->items->pluck('id'))
                ->whereIn('return_id', ReturnRequest::where('order_id', $order->id)->where('status', '!=', 'rejected')->select('id'))
                ->selectRaw('order_item_id, SUM(quantity) as quantity')
                ->groupBy('order_item_id')
                ->pluck('quantity', 'order_item_id');

            foreach ($wanted as $itemId => $quantity) {
                $item = $order->items->firstWhere('id', $itemId);
                if (! $item) {
                    throw ValidationException::withMessages(['items' => 'One of the selected items is not part of this order.']);
                }
                if ($quantity > $item->quantity - (int) ($already[$itemId] ?? 0)) {
                    throw ValidationException::withMessages(['items' => $item->product_name . ' has already been returned in this quantity.']);
                }
            }

            $return = ReturnRequest::create([
                'return_number' => 'RT' . strtoupper(Str::random(8)),
                'order_id' => $order->id,
                'user_id' => $userId,
                'status' => 'requested',
                'reason' => $data['reason'],
                'notes' => $data['notes'] ?? null,
            ]);
            foreach ($wanted as $itemId => $quantity) {
                $return->items()->create(['order_item_id' => $itemId, 'quantity' => $quantity]);
            }

            return $return;
        });
    }

    public function refundedTotal(Order $order): string
    {
        return Money::of(Refund::where('order_id', $order->id)->where('status', 'processed')->sum('amount'));
    }

    public function refundable(Order $order): string
    {
        return $order->payment_status === 'paid'
            ? Money::max(Money::sub($order->grand_total, $this->refundedTotal($order)), '0')
            : '0.00';
    }

    /** Share of what the customer paid for the returned pieces: less discount, plus tax, without shipping. */
    public function suggestedAmount(ReturnRequest $return): string
    {
        $return->loadMissing(['items', 'order.items']);
        $order = $return->order;
        $returned = '0.00';
        foreach ($return->items as $item) {
            $line = $order->items->firstWhere('id', $item->order_item_id);
            if ($line) {
                $returned = Money::add($returned, Money::mul($line->unit_price, $item->quantity));
            }
        }
        if (Money::cmp($order->subtotal, '0') <= 0) {
            return '0.00';
        }
        $paidForGoods = Money::add(Money::sub($order->subtotal, $order->discount_amount), $order->tax_amount);
        $share = bcadd(bcdiv(bcmul($returned, $paidForGoods, 6), (string) $order->subtotal, 6), '0.005', 2);

        return Money::min($share, $this->refundable($order));
    }

    public function moveReturn(ReturnRequest $return, string $status, ?string $amount = null, ?string $reference = null): ReturnRequest
    {
        $return = DB::transaction(function () use ($return, $status, $amount, $reference) {
            $order = Order::lockForUpdate()->findOrFail($return->order_id);
            $return = ReturnRequest::with('items')->lockForUpdate()->findOrFail($return->id);
            if (! in_array($status, self::RETURN_STEPS[$return->status] ?? [], true)) {
                throw ValidationException::withMessages(['status' => 'A ' . $return->status . ' return cannot be changed to ' . $status . '.']);
            }
            if ($status === 'refunded') {
                $this->record($order, $amount ?? $this->suggestedAmount($return), $return->reason, $reference, $return->id);
            }
            $return->update(['status' => $status]);

            return $return;
        });

        $customer = $return->order?->user;
        $notifications = app(NotificationService::class);
        if ($status === 'refunded') {
            $notifications->notify($customer, 'Refund update', 'Your refund for return ' . $return->return_number . ' has been processed.', ['return_number' => $return->return_number]);
        } else {
            $notifications->notify($customer, 'Return update', 'Your return ' . $return->return_number . ' is now ' . $status . '.', ['return_number' => $return->return_number, 'status' => $status]);
        }

        return $return;
    }

    /** Must run inside a transaction that already holds the order lock. */
    public function record(Order $order, string $amount, string $reason, ?string $reference = null, ?int $returnId = null): Refund
    {
        $limit = $this->refundable($order);
        if (Money::cmp($amount, '0') <= 0 || Money::cmp($amount, $limit) > 0) {
            throw ValidationException::withMessages(['amount' => 'Enter a refund between ₹0.01 and ₹' . $limit . '. That is the amount still refundable on this order.']);
        }
        $payment = $order->payments()->where('status', 'paid')->latest('id')->first();
        // This system records refunds; the gateway or a cash refund moves the money.
        if ($payment && $payment->provider !== 'sandbox' && blank($reference)) {
            $where = match ($payment->provider) {
                'phonepe' => 'Refund this payment in the PhonePe dashboard first, then enter its refund ID here.',
                'cod' => 'Return the cash or bank refund first, then enter its reference here.',
                default => 'Refund this payment in the Razorpay dashboard first, then enter its refund ID here.',
            };
            throw ValidationException::withMessages(['reference' => $where]);
        }

        return Refund::create([
            'order_id' => $order->id,
            'payment_id' => $payment?->id,
            'return_id' => $returnId,
            'amount' => Money::of($amount),
            'status' => 'processed',
            'provider_refund_id' => $reference ?: null,
            'reason' => Str::limit($reason, 250, ''),
        ]);
    }
}
