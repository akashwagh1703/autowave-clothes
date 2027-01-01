<?php

namespace App\Services;

use App\Models\Invoice;
use App\Models\Order;
use App\Models\SiteSetting;
use App\Support\AmountInWords;
use App\Support\Money;
use App\Support\OrderPayment;
use Carbon\Carbon;

class InvoiceService
{
    public function issue(Order $order): Invoice
    {
        $order->loadMissing(['items', 'payments', 'user']);
        $invoice = Invoice::firstOrNew(['order_id' => $order->id]);
        if (! $invoice->exists) {
            $invoice->invoice_number = 'INV' . now()->format('ymd') . str_pad((string) $order->id, 6, '0', STR_PAD_LEFT);
            $invoice->issued_at = now();
        }
        $invoice->fill([
            'payment_method' => $order->payment_method,
            'payment_status' => $order->payment_status,
            'snapshot' => $this->snapshot($order, $invoice->invoice_number, $invoice->issued_at),
        ])->save();

        return $invoice->fresh();
    }

    public function present(Invoice $invoice): array
    {
        $invoice->loadMissing(['order.items', 'order.payments', 'order.user']);
        $snapshot = $invoice->order
            ? $this->snapshot($invoice->order, $invoice->invoice_number, $invoice->issued_at)
            : ($invoice->snapshot ?? []);
        $order = $invoice->order ?? new Order([
            'payment_status' => $invoice->payment_status,
            'payment_method' => $invoice->payment_method,
        ]);
        $snapshot['payment_status'] = $invoice->order?->payment_status ?? $invoice->payment_status;
        $snapshot['payment_status_label'] = OrderPayment::statusLabel($order);
        $snapshot['amount_paid'] = $snapshot['payment_status'] === 'paid' ? $snapshot['grand_total'] : '0.00';
        $snapshot['amount_due'] = $snapshot['payment_status'] === 'paid' ? '0.00' : $snapshot['grand_total'];
        $snapshot['amount_in_words'] = AmountInWords::rupees($snapshot['grand_total']);

        return $snapshot;
    }

    private function snapshot(Order $order, string $invoiceNumber, mixed $issuedAt): array
    {
        $payment = $order->payments->sortByDesc('id')->first();
        $billing = $this->address($order->billing_address ?: $order->shipping_address ?: [], $order);
        $shipping = $this->address($order->shipping_address ?: $order->billing_address ?: [], $order);
        $taxPercent = bcmul((string) config('autowave.tax_rate'), '100', 2);
        $taxPercent = rtrim(rtrim($taxPercent, '0'), '.');

        return [
            'invoice_number' => $invoiceNumber,
            'order_number' => $order->order_number,
            'issued_at' => $this->stamp($issuedAt),
            'placed_at' => $this->stamp($order->placed_at ?? $order->created_at),
            'store' => $this->store(),
            'customer' => $billing,
            'billing_address' => $billing,
            'shipping_address' => $shipping,
            'items' => $order->items->values()->map(fn ($item, $index) => [
                'sr' => $index + 1,
                'name' => $item->product_name,
                'variant' => $item->variant_label,
                'sku' => $item->sku,
                'quantity' => $item->quantity,
                'unit_price' => Money::of($item->unit_price),
                'mrp' => Money::of($item->mrp),
                'line_total' => Money::of($item->line_total),
            ])->all(),
            'subtotal' => Money::of($order->subtotal),
            'discount_amount' => Money::of($order->discount_amount),
            'shipping_amount' => Money::of($order->shipping_amount),
            'tax_amount' => Money::of($order->tax_amount),
            'tax_rate_percent' => $taxPercent,
            'grand_total' => Money::of($order->grand_total),
            'coupon_code' => $order->coupon_code,
            'payment_method' => $order->payment_method,
            'payment_method_label' => OrderPayment::methodLabel($order->payment_method, $payment?->provider),
            'payment_provider' => $payment?->provider,
            'payment_reference' => $payment?->provider_payment_id ?: $payment?->provider_order_id,
            'payment_status' => $order->payment_status,
            'customer_note' => $order->customer_note,
        ];
    }

    private function address(array $address, Order $order): array
    {
        return [
            'name' => $address['recipient_name'] ?? $order->user?->name,
            'mobile' => $address['mobile'] ?? $order->user?->mobile,
            'alternate_mobile' => $address['alternate_mobile'] ?? $order->user?->alternate_mobile,
            'email' => $order->user?->email,
            'line1' => $address['line1'] ?? '',
            'line2' => $address['line2'] ?? '',
            'landmark' => $address['landmark'] ?? '',
            'city' => $address['city'] ?? '',
            'state' => $address['state'] ?? '',
            'pincode' => $address['pincode'] ?? '',
            'country' => $address['country'] ?? 'India',
        ];
    }

    private function store(): array
    {
        $rows = SiteSetting::where('is_active', true)->whereIn('setting_key', ['support_email', 'support_phone', 'support_hours'])->get()->keyBy('setting_key');

        return [
            'name' => 'AutoWave Clothes',
            'email' => $rows->get('support_email')?->setting_value,
            'phone' => $rows->get('support_phone')?->setting_value,
            'hours' => $rows->get('support_hours')?->setting_value,
        ];
    }

    private function stamp(mixed $value): ?string
    {
        if (! $value) {
            return null;
        }

        return Carbon::parse($value)->timezone('Asia/Kolkata')->format('d M Y, h:i a');
    }
}
