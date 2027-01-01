<?php

namespace App\Services;

use App\Models\CouponUsage;
use App\Models\Order;
use App\Models\OrderStatusHistory;
use App\Models\Shipment;
use App\Models\ShipmentTrackingEvent;
use App\Models\SupplierOrder;
use App\Models\SupplierOrderItem;
use App\Models\SupplierOrderStatusHistory;
use App\Models\SupplierVariantStock;
use App\Support\Money;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Customer -> Admin -> Vendor -> Admin -> Fulfilment -> Admin -> Customer.
 *
 * Nothing here moves an order past AutoWave Admin on its own: Admin picks the
 * vendor, approves the vendor's answer and confirms the dispatch details before
 * the customer sees them.
 */
class FulfilmentService
{
    /** Supplier orders in these states no longer count towards the customer order. */
    public const CLOSED = ['rejected', 'cancelled'];

    /** Not dispatched yet, so the order can still be moved or cancelled. */
    public const OPEN = ['assigned', 'accepted', 'approved', 'packing', 'ready_to_dispatch'];

    /** Approved by Admin: the vendor is working on it and the dispatch clock is running. */
    public const IN_FULFILMENT = ['approved', 'packing', 'ready_to_dispatch'];

    /** Review stages where AutoWave Admin has to act next. */
    public const ADMIN_STAGES = ['pending_review', 'action_required', 'approval_pending', 'dispatch_pending'];

    /** The customer's status only ever moves forward through these. */
    private const CUSTOMER_STEPS = ['confirmed', 'processing', 'partially_shipped', 'shipped', 'delivered'];

    public const COURIER_MESSAGES = ['tracking_number.regex' => 'Use only letters, numbers, dashes and slashes.'];

    public static function courierRules(): array
    {
        return [
            'courier_name' => ['required', 'string', 'min:2', 'max:80'],
            'tracking_number' => ['required', 'string', 'min:4', 'max:60', 'regex:/^[A-Za-z0-9\-\/]+$/'],
        ];
    }

    public function __construct(private NotificationService $notifications) {}

    // ---------------------------------------------------------------- Admin

    /**
     * Vendors who sell each order item, best choice first: enough stock, then
     * priority, cost and performance. Admin makes the final choice.
     *
     * @return Collection<int, Collection> keyed by order item id
     */
    public function vendorOptions(Order $order, Collection $items): Collection
    {
        if ($items->isEmpty()) {
            return collect();
        }
        $stocks = SupplierVariantStock::query()->with('supplierProduct.vendor')
            ->whereIn('product_variant_id', $items->pluck('product_variant_id')->unique())
            ->whereHas('supplierProduct', fn ($query) => $query->where('is_active', true)->whereHas('vendor', fn ($vendor) => $vendor->where('status', 'active')))
            ->get()->groupBy('product_variant_id');
        $rejected = SupplierOrderItem::query()
            ->join('supplier_orders', 'supplier_orders.id', '=', 'supplier_order_items.supplier_order_id')
            ->where('supplier_orders.order_id', $order->id)->where('supplier_orders.status', 'rejected')
            ->get(['supplier_order_items.order_item_id', 'supplier_orders.vendor_id'])
            ->map(fn ($row) => $row->order_item_id . '-' . $row->vendor_id)->flip();

        return $items->keyBy('id')->map(fn ($item) => ($stocks[$item->product_variant_id] ?? collect())
            ->map(fn ($stock) => [
                'vendor_id' => $stock->supplierProduct->vendor_id,
                'vendor' => $stock->supplierProduct->vendor->business_name,
                'available' => $stock->available(),
                'cost' => $stock->supplierProduct->supplier_cost,
                'priority' => $stock->supplierProduct->priority,
                'performance_score' => $stock->supplierProduct->vendor->performance_score,
                'dispatch_sla_hours' => $stock->supplierProduct->vendor->dispatch_sla_hours,
                'enough_stock' => $stock->available() >= $item->quantity,
                'rejected_before' => isset($rejected[$item->id . '-' . $stock->supplierProduct->vendor_id]),
            ])
            ->sort(fn ($a, $b) => $b['enough_stock'] <=> $a['enough_stock']
                ?: $a['rejected_before'] <=> $b['rejected_before']
                ?: $a['priority'] <=> $b['priority']
                ?: Money::cmp($a['cost'], $b['cost'])
                ?: Money::cmp($b['performance_score'], $a['performance_score'])
                ?: $a['vendor_id'] <=> $b['vendor_id'])
            ->values());
    }

    /** Admin sends order items to the vendors Admin picked. @param array $items rows of order_item_id and vendor_id */
    public function assign(Order $order, int $adminId, array $items, ?string $instructions = null): Order
    {
        return DB::transaction(function () use ($order, $adminId, $items, $instructions) {
            $order = Order::lockForUpdate()->findOrFail($order->id);
            $this->ensureActive($order);
            $this->createSupplierOrders($order, $adminId, $items, $instructions);
            $this->sync($order, $adminId, 'Sent to vendor by AutoWave');

            return $order->fresh();
        });
    }

    /** Admin takes an order back from a vendor. Also used to turn down a vendor's approval. */
    public function withdraw(SupplierOrder $supplierOrder, int $adminId, string $reason): SupplierOrder
    {
        return DB::transaction(function () use ($supplierOrder, $adminId, $reason) {
            $supplierOrder = $this->lock($supplierOrder, self::OPEN);
            $this->takeBack($supplierOrder, $adminId, $reason);
            $this->sync($supplierOrder->order, $adminId, 'Taken back from the vendor: ' . $reason);

            return $supplierOrder->fresh();
        });
    }

    /** Takes the order back and gives it to another vendor in one step, or changes nothing. */
    public function reassign(SupplierOrder $supplierOrder, int $adminId, array $items, string $reason, ?string $instructions = null): Order
    {
        return DB::transaction(function () use ($supplierOrder, $adminId, $items, $reason, $instructions) {
            $supplierOrder = $this->lock($supplierOrder, self::OPEN);
            $own = $supplierOrder->items->pluck('order_item_id');
            if ($own->diff(array_column($items, 'order_item_id'))->isNotEmpty() || collect($items)->pluck('order_item_id')->diff($own)->isNotEmpty()) {
                throw ValidationException::withMessages(['items' => 'Choose a vendor for every item in this vendor order.']);
            }
            foreach ($items as $index => $row) {
                if ((int) $row['vendor_id'] === $supplierOrder->vendor_id) {
                    throw ValidationException::withMessages(["items.$index.vendor_id" => 'Choose a different vendor.']);
                }
            }
            $this->takeBack($supplierOrder, $adminId, $reason);
            $this->createSupplierOrders($supplierOrder->order, $adminId, $items, $instructions);
            $this->sync($supplierOrder->order, $adminId, 'Moved to another vendor: ' . $reason);

            return $supplierOrder->order->fresh();
        });
    }

    /** Admin's final approval. Only now may the vendor pack, and only now does the dispatch time start. */
    public function approve(SupplierOrder $supplierOrder, int $adminId, ?string $instructions = null): SupplierOrder
    {
        return DB::transaction(function () use ($supplierOrder, $adminId, $instructions) {
            $supplierOrder = $this->lock($supplierOrder, ['accepted']);
            $this->ensureActive($supplierOrder->order);
            if ($supplierOrder->vendor->status !== 'active') {
                throw ValidationException::withMessages(['status' => 'This vendor is not active. Assign another vendor.']);
            }
            $this->transition($supplierOrder, 'approved', $adminId, 'Approved by AutoWave');
            $supplierOrder->update([
                'approved_at' => now(),
                'approved_by' => $adminId,
                'dispatch_due_at' => now()->addHours($supplierOrder->vendor->dispatch_sla_hours),
                'instructions' => $instructions ?? $supplierOrder->instructions,
            ]);
            $this->sync($supplierOrder->order, $adminId, 'Vendor approved, order released for fulfilment');
            $this->tellVendor($supplierOrder, 'Order approved, start packing', 'AutoWave approved order ' . $supplierOrder->supplier_order_number . '. You can pack and dispatch it now.');

            return $supplierOrder->fresh();
        });
    }

    /** Admin checks the courier details. Until then the customer does not see the parcel. */
    public function confirmDispatch(SupplierOrder $supplierOrder, int $adminId, string $courier, string $tracking): SupplierOrder
    {
        return DB::transaction(function () use ($supplierOrder, $adminId, $courier, $tracking) {
            $supplierOrder = $this->lock($supplierOrder, ['dispatched']);
            $shipment = $supplierOrder->shipment;
            if (! $shipment || $shipment->confirmed_at) {
                throw ValidationException::withMessages(['status' => 'This dispatch is already confirmed.']);
            }
            $corrected = $shipment->courier_name !== $courier || $shipment->tracking_number !== $tracking;
            $before = $shipment->courier_name . ' ' . $shipment->tracking_number;
            $shipment->update(['courier_name' => $courier, 'tracking_number' => $tracking, 'confirmed_at' => now(), 'confirmed_by' => $adminId]);
            $this->transition($supplierOrder, 'dispatched', $adminId, $corrected ? "Tracking corrected by AutoWave (was $before) and shared with the customer" : 'Tracking checked by AutoWave and shared with the customer');

            $order = $supplierOrder->order;
            $this->sync($order, $adminId, 'Dispatch confirmed, customer informed');
            $this->notifications->notify(
                $order->user,
                'Order shipped',
                ($order->status === 'shipped' ? 'Your AutoWave Clothes order ' : 'Part of your AutoWave Clothes order ') . $order->order_number . ' is on its way with ' . $courier . '. Tracking number: ' . $tracking . '.',
                ['order_number' => $order->order_number, 'tracking_number' => $tracking, 'courier_name' => $courier]
            );

            return $supplierOrder->fresh(['shipment.events']);
        });
    }

    public function markDelivered(SupplierOrder $supplierOrder, int $adminId): SupplierOrder
    {
        return DB::transaction(function () use ($supplierOrder, $adminId) {
            $supplierOrder = $this->lock($supplierOrder, ['dispatched']);
            if (! $supplierOrder->shipment?->confirmed_at) {
                throw ValidationException::withMessages(['status' => 'Confirm the dispatch details first, so the customer knows the parcel is on its way.']);
            }
            $supplierOrder->shipment->update(['status' => 'delivered', 'delivered_at' => now()]);
            ShipmentTrackingEvent::create([
                'shipment_id' => $supplierOrder->shipment->id,
                'status' => 'delivered',
                'description' => 'Delivered',
                'occurred_at' => now(),
            ]);
            $this->transition($supplierOrder, 'delivered', $adminId, 'Delivered');
            $order = $supplierOrder->order;
            $this->sync($order, $adminId, 'Delivery recorded by AutoWave');
            $order->refresh();
            $this->notifications->notify(
                $order->user,
                'Order delivered',
                ($order->status === 'delivered' ? 'Your AutoWave Clothes order ' : 'Part of your AutoWave Clothes order ') . $order->order_number . ' has been delivered.',
                ['order_number' => $order->order_number]
            );
            $this->tellVendor($supplierOrder, 'Order delivered', 'Order ' . $supplierOrder->supplier_order_number . ' was delivered and can now be settled.');

            return $supplierOrder->fresh(['shipment.events']);
        });
    }

    /** Stops an order that has not shipped, and gives the reserved stock back. */
    public function cancelOrder(Order $order, int $adminId, string $reason): Order
    {
        return DB::transaction(function () use ($order, $adminId, $reason) {
            $order = Order::lockForUpdate()->findOrFail($order->id);
            $supplierOrders = SupplierOrder::with('items')->where('order_id', $order->id)->lockForUpdate()->get();
            $live = $supplierOrders->reject(fn ($row) => in_array($row->status, self::CLOSED, true));

            if ($order->status === 'cancelled') {
                throw ValidationException::withMessages(['status' => 'This order is already cancelled.']);
            }
            if ($live->contains(fn ($row) => ! in_array($row->status, self::OPEN, true))) {
                throw ValidationException::withMessages(['status' => 'Part of this order has already been dispatched, so it cannot be cancelled. Use a return instead.']);
            }

            foreach ($live as $supplierOrder) {
                $this->releaseStock($supplierOrder);
                // The vendor only learns that it stopped; the reason is between AutoWave and the customer.
                $this->transition($supplierOrder, 'cancelled', $adminId, 'Order cancelled by AutoWave');
                $this->tellVendor($supplierOrder, 'Order cancelled', 'Order ' . $supplierOrder->supplier_order_number . ' was cancelled. Please do not dispatch it.');
            }
            CouponUsage::where('order_id', $order->id)->delete();
            $this->setOrderStatus($order, 'cancelled', $adminId, $reason);
            $order->update(['review_status' => null]);

            return $order;
        });
    }

    // --------------------------------------------------------------- Vendor

    /** The vendor says yes. Nothing is packed until Admin gives the final approval. */
    public function accept(SupplierOrder $supplierOrder, int $userId): SupplierOrder
    {
        return DB::transaction(function () use ($supplierOrder, $userId) {
            $supplierOrder = $this->lock($supplierOrder, ['assigned']);
            $this->transition($supplierOrder, 'accepted', $userId, 'Approved by the vendor, waiting for AutoWave');
            $supplierOrder->update(['accepted_at' => now()]);
            $this->sync($supplierOrder->order, $userId, $supplierOrder->vendor->business_name . ' approved the order');
            $this->tellAdmins($supplierOrder, 'Final approval needed', $supplierOrder->vendor->business_name . ' approved order ' . $supplierOrder->supplier_order_number . '. Review it to start fulfilment.');

            return $supplierOrder->fresh();
        });
    }

    /** The vendor says no. The order goes back to Admin, never straight to another vendor. */
    public function reject(SupplierOrder $supplierOrder, int $userId, string $reason): SupplierOrder
    {
        return DB::transaction(function () use ($supplierOrder, $userId, $reason) {
            $supplierOrder = $this->lock($supplierOrder, ['assigned']);
            $this->releaseStock($supplierOrder);
            $this->transition($supplierOrder, 'rejected', $userId, $reason);
            $supplierOrder->update(['rejected_at' => now(), 'rejection_reason' => $reason]);
            $this->sync($supplierOrder->order, $userId, $supplierOrder->vendor->business_name . ' rejected the order: ' . $reason);
            $this->tellAdmins($supplierOrder, 'Vendor rejected an order', $supplierOrder->vendor->business_name . ' rejected order ' . $supplierOrder->supplier_order_number . ': ' . $reason . '. Assign another vendor.');

            return $supplierOrder->fresh();
        });
    }

    public function markPacking(SupplierOrder $supplierOrder, int $userId): SupplierOrder
    {
        return $this->step($supplierOrder, $userId, ['approved'], 'packing', 'Packing started');
    }

    public function markReady(SupplierOrder $supplierOrder, int $userId): SupplierOrder
    {
        return $this->step($supplierOrder, $userId, ['packing'], 'ready_to_dispatch', 'Packed and ready for dispatch');
    }

    private function step(SupplierOrder $supplierOrder, int $userId, array $from, string $to, string $note): SupplierOrder
    {
        return DB::transaction(function () use ($supplierOrder, $userId, $from, $to, $note) {
            $supplierOrder = $this->lock($supplierOrder, $from);
            $this->transition($supplierOrder, $to, $userId, $note);
            $this->sync($supplierOrder->order, $userId, $note);
            $this->tellAdmins($supplierOrder, 'Vendor update', $supplierOrder->vendor->business_name . ', order ' . $supplierOrder->supplier_order_number . ': ' . Str::lower($note) . '.');

            return $supplierOrder->fresh();
        });
    }

    public function dispatch(SupplierOrder $supplierOrder, int $userId, string $courier, string $tracking): SupplierOrder
    {
        return DB::transaction(function () use ($supplierOrder, $userId, $courier, $tracking) {
            $supplierOrder = $this->lock($supplierOrder, ['ready_to_dispatch', 'packing']);
            foreach ($supplierOrder->items as $item) {
                $stock = $this->stockFor($supplierOrder, $item->product_variant_id);
                if ($stock) {
                    $stock->decrement('reserved_quantity', min($stock->reserved_quantity, $item->quantity));
                    $stock->decrement('quantity', min($stock->quantity, $item->quantity));
                }
            }

            $shipment = Shipment::updateOrCreate(
                ['supplier_order_id' => $supplierOrder->id],
                [
                    'order_id' => $supplierOrder->order_id,
                    'courier_name' => $courier,
                    'tracking_number' => $tracking,
                    'status' => 'dispatched',
                    'dispatched_at' => now(),
                ]
            );
            ShipmentTrackingEvent::create([
                'shipment_id' => $shipment->id,
                'status' => 'dispatched',
                'description' => 'Handed to the courier',
                'occurred_at' => now(),
            ]);

            $this->transition($supplierOrder, 'dispatched', $userId, 'Dispatched with ' . $courier . ', ' . $tracking);
            $this->sync($supplierOrder->order, $userId, $supplierOrder->vendor->business_name . ' dispatched the order');
            $this->tellAdmins($supplierOrder, 'Check dispatch details', $supplierOrder->vendor->business_name . ' dispatched order ' . $supplierOrder->supplier_order_number . ' with ' . $courier . ' (' . $tracking . '). Confirm it to inform the customer.');

            return $supplierOrder->fresh(['shipment.events', 'items.orderItem']);
        });
    }

    // --------------------------------------------------------------- Shared

    /** Order items without a live supplier order. */
    public function uncoveredItems(Order $order)
    {
        return $order->items()->whereNotExists(fn ($query) => $query->selectRaw('1')
            ->from('supplier_order_items')
            ->join('supplier_orders', 'supplier_orders.id', '=', 'supplier_order_items.supplier_order_id')
            ->whereColumn('supplier_order_items.order_item_id', 'order_items.id')
            ->whereNotIn('supplier_orders.status', self::CLOSED));
    }

    /** A paid order enters Admin's review queue. No vendor knows about it yet. */
    public function openReview(Order $order, ?int $userId): void
    {
        $this->setStage($order, 'pending_review', $userId, 'Received by AutoWave, waiting for review');
    }

    private function createSupplierOrders(Order $order, int $adminId, array $items, ?string $instructions): void
    {
        $uncovered = $this->uncoveredItems($order)->get()->keyBy('id');
        $groups = [];
        foreach ($items as $index => $row) {
            $item = $uncovered->pull((int) $row['order_item_id']);
            if (! $item) {
                throw ValidationException::withMessages(["items.$index.order_item_id" => 'This item is not part of the order or already has a vendor.']);
            }
            $vendorId = (int) $row['vendor_id'];
            $stock = SupplierVariantStock::query()->with('supplierProduct.vendor')
                ->where('product_variant_id', $item->product_variant_id)
                ->whereHas('supplierProduct', fn ($query) => $query->where('vendor_id', $vendorId)->where('is_active', true)
                    ->whereHas('vendor', fn ($vendor) => $vendor->where('status', 'active')))
                ->lockForUpdate()->first();
            if (! $stock) {
                throw ValidationException::withMessages(["items.$index.vendor_id" => 'This vendor does not supply ' . $item->product_name . ' (' . $item->variant_label . ').']);
            }
            if ($stock->available() < $item->quantity) {
                throw ValidationException::withMessages(["items.$index.vendor_id" => $stock->supplierProduct->vendor->business_name . ' has only ' . $stock->available() . ' of ' . $item->product_name . ' (' . $item->variant_label . ') free.']);
            }
            $stock->increment('reserved_quantity', $item->quantity);
            $groups[$vendorId][] = [$item, $stock->supplierProduct->supplier_cost];
        }

        $sequence = SupplierOrder::where('order_id', $order->id)->count();
        foreach ($groups as $vendorId => $rows) {
            $supplierOrder = SupplierOrder::create([
                'supplier_order_number' => $order->order_number . '-V' . $vendorId . ($sequence > 0 ? '-R' . $sequence : ''),
                'order_id' => $order->id,
                'vendor_id' => $vendorId,
                'status' => 'assigned',
                'assigned_at' => now(),
                'assigned_by' => $adminId,
                'instructions' => $instructions,
                'supplier_cost_total' => array_reduce($rows, fn ($sum, $row) => Money::add($sum, Money::mul($row[1], $row[0]->quantity)), '0.00'),
            ]);
            foreach ($rows as [$item, $cost]) {
                $supplierOrder->items()->create([
                    'order_item_id' => $item->id,
                    'product_variant_id' => $item->product_variant_id,
                    'quantity' => $item->quantity,
                    'supplier_cost' => $cost,
                ]);
            }
            SupplierOrderStatusHistory::create([
                'supplier_order_id' => $supplierOrder->id,
                'to_status' => 'assigned',
                'changed_by' => $adminId,
                'note' => 'Assigned by AutoWave',
            ]);
            $this->tellVendor($supplierOrder, 'New order to review', 'AutoWave sent you order ' . $supplierOrder->supplier_order_number . '. Approve or reject it.');
        }
    }

    private function takeBack(SupplierOrder $supplierOrder, int $adminId, string $reason): void
    {
        $this->releaseStock($supplierOrder);
        $this->transition($supplierOrder, 'cancelled', $adminId, ($supplierOrder->status === 'accepted' ? 'Vendor approval declined by AutoWave: ' : 'Taken back by AutoWave: ') . $reason);
        $supplierOrder->update(['rejection_reason' => $reason]);
        $this->tellVendor($supplierOrder, 'Order taken back', 'AutoWave took back order ' . $supplierOrder->supplier_order_number . '. Please do not pack or dispatch it. Reason: ' . $reason);
    }

    /** Works out what the customer sees and who has to act next from the vendor orders. */
    private function sync(Order $order, int $userId, string $note): void
    {
        $all = $order->supplierOrders()->with('shipment')->get();
        $live = $all->whereNotIn('status', self::CLOSED);
        $uncovered = $this->uncoveredItems($order)->exists();
        $unconfirmed = $live->filter(fn ($row) => $row->status === 'dispatched' && ! $row->shipment?->confirmed_at);
        $shipped = $live->filter(fn ($row) => $row->status === 'delivered' || ($row->status === 'dispatched' && $row->shipment?->confirmed_at));
        $complete = ! $uncovered && $live->isNotEmpty();

        $status = match (true) {
            $complete && $live->every(fn ($row) => $row->status === 'delivered') => 'delivered',
            $complete && $shipped->count() === $live->count() => 'shipped',
            $shipped->isNotEmpty() => 'partially_shipped',
            $live->whereIn('status', [...self::IN_FULFILMENT, 'dispatched'])->isNotEmpty() => 'processing',
            default => 'confirmed',
        };
        $stage = match (true) {
            $uncovered => $all->count() > $live->count() ? 'action_required' : 'pending_review',
            $live->contains('status', 'accepted') => 'approval_pending',
            $unconfirmed->isNotEmpty() => 'dispatch_pending',
            $live->contains('status', 'assigned') => 'vendor_pending',
            $status === 'delivered' => 'completed',
            default => 'in_fulfilment',
        };

        $this->setStage($order, $stage, $userId, $note);
        if (array_search($status, self::CUSTOMER_STEPS, true) > array_search($order->status, self::CUSTOMER_STEPS, true)) {
            $this->setOrderStatus($order, $status, $userId, $note);
            if ($status === 'processing') {
                $this->notifications->notify($order->user, 'Order is being prepared', 'We are preparing your AutoWave Clothes order ' . $order->order_number . '.', ['order_number' => $order->order_number]);
            }
        }
    }

    private function setStage(Order $order, string $next, ?int $userId, string $note): void
    {
        if ($next === $order->review_status) {
            return;
        }
        $this->history($order, 'review', $order->review_status, $next, $userId, $note);
        $order->update(['review_status' => $next]);
    }

    private function setOrderStatus(Order $order, string $next, ?int $userId, string $note): void
    {
        if ($next === $order->status) {
            return;
        }
        $this->history($order, 'order', $order->status, $next, $userId, $note);
        $order->update(['status' => $next]);
    }

    private function history(Order $order, string $stage, ?string $from, string $to, ?int $userId, string $note): void
    {
        OrderStatusHistory::create([
            'order_id' => $order->id,
            'stage' => $stage,
            'from_status' => $from,
            'to_status' => $to,
            'changed_by' => $userId,
            'note' => Str::limit($note, 250, ''),
        ]);
    }

    private function transition(SupplierOrder $supplierOrder, string $to, int $userId, string $note): void
    {
        SupplierOrderStatusHistory::create([
            'supplier_order_id' => $supplierOrder->id,
            'from_status' => $supplierOrder->status,
            'to_status' => $to,
            'changed_by' => $userId,
            'note' => Str::limit($note, 250, ''),
        ]);
        $supplierOrder->update(['status' => $to]);
    }

    private function releaseStock(SupplierOrder $supplierOrder): void
    {
        foreach ($supplierOrder->items as $item) {
            $stock = $this->stockFor($supplierOrder, $item->product_variant_id);
            $stock?->decrement('reserved_quantity', min($stock->reserved_quantity, $item->quantity));
        }
    }

    private function stockFor(SupplierOrder $supplierOrder, int $variantId): ?SupplierVariantStock
    {
        return SupplierVariantStock::query()
            ->where('product_variant_id', $variantId)
            ->whereHas('supplierProduct', fn ($q) => $q->where('vendor_id', $supplierOrder->vendor_id))
            ->lockForUpdate()
            ->first();
    }

    private function ensureActive(Order $order): void
    {
        if (! \App\Support\OrderPayment::readyForFulfilment($order)) {
            throw ValidationException::withMessages(['status' => 'Only paid or cash-on-delivery orders can be sent to vendors.']);
        }
    }

    private function tellAdmins(SupplierOrder $supplierOrder, string $title, string $body): void
    {
        $this->notifications->notifyAdmins($title, $body, [
            'order_id' => $supplierOrder->order_id,
            'order_number' => $supplierOrder->order->order_number,
        ]);
    }

    private function tellVendor(SupplierOrder $supplierOrder, string $title, string $body): void
    {
        $this->notifications->notifyVendorUsers($supplierOrder->vendor_id, $title, $body, [
            'supplier_order_id' => $supplierOrder->id,
            'supplier_order_number' => $supplierOrder->supplier_order_number,
        ]);
    }

    /**
     * Re-reads the row under a lock, so a double click or two people acting at
     * once can never apply the same step twice. The parent order is locked
     * first to keep the lock order identical everywhere.
     */
    private function lock(SupplierOrder $supplierOrder, array $allowed): SupplierOrder
    {
        Order::whereKey($supplierOrder->order_id)->lockForUpdate()->first();
        $locked = SupplierOrder::with(['items', 'order.user', 'shipment', 'vendor'])->lockForUpdate()->findOrFail($supplierOrder->id);
        if (! in_array($locked->status, $allowed, true)) {
            throw ValidationException::withMessages(['status' => $locked->status === 'accepted'
                ? 'This order is waiting for AutoWave approval.'
                : 'This action is not allowed for the current order status.']);
        }

        return $locked;
    }
}
