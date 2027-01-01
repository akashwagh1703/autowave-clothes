<?php

namespace App\Services;

use App\Models\SupplierOrder;
use App\Models\SupplierSettlement;
use App\Models\Vendor;
use App\Support\Money;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class SettlementService
{
    /** Delivered supplier orders in the period that no settlement has paid for yet. */
    public function eligible(int $vendorId, Carbon $from, Carbon $to)
    {
        return SupplierOrder::query()
            ->with('shipment')
            ->where('vendor_id', $vendorId)
            ->where('status', 'delivered')
            ->whereHas('shipment', fn ($query) => $query->whereBetween('delivered_at', [$from, $to]))
            ->whereNotExists(fn ($query) => $query->selectRaw('1')
                ->from('supplier_settlement_items')
                ->whereColumn('supplier_settlement_items.supplier_order_id', 'supplier_orders.id'))
            ->orderBy('id');
    }

    public function total($orders): string
    {
        return $orders->reduce(fn ($sum, $order) => Money::add($sum, $order->supplier_cost_total), '0.00');
    }

    public function create(int $vendorId, string $start, string $end, Carbon $from, Carbon $to, string $adjustment): SupplierSettlement
    {
        return DB::transaction(function () use ($vendorId, $start, $end, $from, $to, $adjustment) {
            // Locking the vendor stops two settlements being raised for the same orders.
            Vendor::lockForUpdate()->findOrFail($vendorId);
            $orders = $this->eligible($vendorId, $from, $to)->get();
            if ($orders->isEmpty()) {
                throw ValidationException::withMessages(['period_start' => 'There are no unsettled delivered orders in this period.']);
            }
            $gross = $this->total($orders);
            $net = Money::add($gross, $adjustment);
            if (Money::cmp($net, '0') < 0) {
                throw ValidationException::withMessages(['adjustment_amount' => 'The deduction cannot be larger than the settlement amount of ₹' . $gross . '.']);
            }

            $settlement = SupplierSettlement::create([
                'settlement_number' => 'ST' . strtoupper(Str::random(8)),
                'vendor_id' => $vendorId,
                'period_start' => $start,
                'period_end' => $end,
                'gross_amount' => $gross,
                'adjustment_amount' => Money::of($adjustment),
                'net_amount' => $net,
                'status' => 'pending',
            ]);
            foreach ($orders as $order) {
                $settlement->items()->create(['supplier_order_id' => $order->id, 'amount' => $order->supplier_cost_total]);
            }

            return $settlement;
        });
    }

    public function markPaid(SupplierSettlement $settlement): SupplierSettlement
    {
        return $this->close($settlement, 'paid', ['paid_at' => now()]);
    }

    /** Cancelling frees the orders so they can go into a corrected settlement. */
    public function cancel(SupplierSettlement $settlement): SupplierSettlement
    {
        return $this->close($settlement, 'cancelled', [], fn ($locked) => $locked->items()->delete());
    }

    private function close(SupplierSettlement $settlement, string $status, array $extra, ?callable $after = null): SupplierSettlement
    {
        return DB::transaction(function () use ($settlement, $status, $extra, $after) {
            $locked = SupplierSettlement::lockForUpdate()->findOrFail($settlement->id);
            if ($locked->status !== 'pending') {
                throw ValidationException::withMessages(['status' => 'This settlement is already ' . $locked->status . '.']);
            }
            $locked->update(['status' => $status] + $extra);
            if ($after) {
                $after($locked);
            }

            return $locked;
        });
    }
}
