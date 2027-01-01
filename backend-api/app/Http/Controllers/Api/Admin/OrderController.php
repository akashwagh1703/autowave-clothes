<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Concerns\ListsRecords;
use App\Http\Controllers\Controller;
use App\Models\Conversation;
use App\Models\Order;
use App\Models\ReturnRequest;
use App\Models\SupplierOrder;
use App\Models\User;
use App\Services\AuditService;
use App\Services\ConversationService;
use App\Services\FulfilmentService;
use App\Services\NotificationService;
use App\Services\InvoiceService;
use App\Services\PaymentService;
use App\Services\RefundService;
use App\Support\ApiResponse;
use App\Support\Money;
use App\Support\OrderPayment;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class OrderController extends Controller
{
    use ListsRecords;

    public function index(Request $request)
    {
        $query = $this->filtered($request)->with(['user:id,name,mobile', 'supplierOrders:id,order_id,vendor_id,status', 'supplierOrders.vendor:id,business_name'])->withCount('items')->withSum('items', 'quantity');
        $this->sorted($query, $request, ['created_at', 'grand_total', 'order_number']);

        return $this->listing($query, $request, fn ($order) => [
            ...$order->only(['id', 'order_number', 'status', 'review_status', 'payment_status', 'payment_method', 'grand_total', 'created_at', 'items_count']),
            'pieces' => (int) $order->items_sum_quantity,
            'customer' => $order->user?->name,
            'mobile' => $order->user?->mobile,
            'vendors' => $order->supplierOrders->whereNotIn('status', FulfilmentService::CLOSED)->map(fn ($row) => $row->vendor?->business_name)->filter()->unique()->values(),
        ], [
            'counts' => $this->filtered($request, false)->toBase()->selectRaw('status, COUNT(*) as total')->groupBy('status')->pluck('total', 'status'),
            'stages' => $this->filtered($request, false)->toBase()->whereNotNull('review_status')->selectRaw('review_status, COUNT(*) as total')->groupBy('review_status')->pluck('total', 'review_status'),
        ]);
    }

    public function export(Request $request)
    {
        $query = $this->filtered($request)->with(['user:id,name,mobile'])->withSum('items', 'quantity');

        return $this->csv('orders-' . now($this->displayTimezone)->format('Y-m-d') . '.csv',
            ['Order number', 'Placed on (IST)', 'Customer', 'Mobile', 'Pieces', 'Status', 'Payment', 'Subtotal', 'Discount', 'Shipping', 'Tax', 'Total', 'Coupon'],
            $query->lazyByIdDesc(500)->map(fn ($order) => [
                $order->order_number, $order->created_at->timezone($this->displayTimezone)->format('Y-m-d H:i'), $order->user?->name, $order->user?->mobile,
                (int) $order->items_sum_quantity, $order->status, $order->payment_status, $order->subtotal, $order->discount_amount,
                $order->shipping_amount, $order->tax_amount, $order->grand_total, $order->coupon_code,
            ]));
    }

    private function filtered(Request $request, bool $withStatus = true)
    {
        $query = Order::query();
        $this->search($query, $request, fn ($q, $like) => $q->whereLike('order_number', $like)
            ->orWhereHas('user', fn ($user) => $user->whereLike('name', $like)->orWhereLike('mobile', $like)));
        if ($withStatus && $request->filled('status')) {
            $query->whereIn('status', explode(',', (string) $request->query('status')));
        }
        if ($withStatus && $request->filled('stage')) {
            $query->whereIn('review_status', explode(',', (string) $request->query('stage')));
        }
        if ($request->filled('payment_status')) {
            $query->where('payment_status', $request->query('payment_status'));
        }
        if ($request->filled('vendor_id')) {
            $query->whereHas('supplierOrders', fn ($q) => $q->where('vendor_id', (int) $request->query('vendor_id')));
        }

        return $this->dateRange($query, $request);
    }

    public function show(Order $order, FulfilmentService $fulfilment, RefundService $refunds)
    {
        $order->load([
            'user:id,name,mobile,email', 'items', 'payments', 'refunds', 'statusHistory.actor:id,name,user_type',
            'supplierOrders' => fn ($q) => $q->orderBy('id'), 'supplierOrders.vendor:id,business_name,mobile,email', 'supplierOrders.statusHistory.actor:id,name,user_type',
            'supplierOrders.items.orderItem', 'supplierOrders.shipment.events',
        ]);
        $uncovered = OrderPayment::readyForFulfilment($order)
            ? $fulfilment->uncoveredItems($order)->get(['id', 'product_variant_id', 'product_name', 'variant_label', 'quantity'])
            : collect();
        $live = $order->supplierOrders->whereNotIn('status', FulfilmentService::CLOSED);
        // Vendor choices are needed for items without a vendor and for orders that can still be moved.
        $movable = $live->whereIn('status', FulfilmentService::OPEN)->flatMap->items->pluck('order_item_id');
        $choices = $fulfilment->vendorOptions($order, $order->items->whereIn('id', $uncovered->pluck('id')->merge($movable)));

        return ApiResponse::success([
            ...$order->only([
                'id', 'order_number', 'status', 'review_status', 'payment_status', 'payment_method', 'subtotal', 'discount_amount', 'shipping_amount', 'tax_amount',
                'grand_total', 'coupon_code', 'shipping_address', 'customer_note', 'created_at', 'user', 'items',
            ]),
            'payment_method_label' => OrderPayment::methodLabel($order->payment_method, $order->payments->last()?->provider),
            'payment_status_label' => OrderPayment::statusLabel($order),
            'can_collect_cod' => $order->payment_method === 'cod' && $order->payment_status !== 'paid' && $order->status !== 'cancelled',
            'invoice_available' => $order->status !== 'pending_payment',
            'payments' => $order->payments->map->only(['id', 'provider', 'provider_order_id', 'provider_payment_id', 'amount', 'status', 'paid_at', 'created_at']),
            'refunds' => $order->refunds->map->only(['id', 'amount', 'status', 'provider_refund_id', 'reason', 'created_at']),
            'history' => $this->activity($order),
            'supplier_orders' => $order->supplierOrders->map(fn ($row) => [
                ...$row->only([
                    'id', 'vendor_id', 'supplier_order_number', 'status', 'supplier_cost_total', 'rejection_reason', 'instructions',
                    'assigned_at', 'accepted_at', 'rejected_at', 'approved_at', 'dispatch_due_at',
                ]),
                'overdue' => in_array($row->status, FulfilmentService::IN_FULFILMENT, true) && (bool) $row->dispatch_due_at?->isPast(),
                'vendor' => $row->vendor?->business_name,
                'vendor_mobile' => $row->vendor?->mobile,
                'items' => $row->items->map(fn ($item) => [
                    'order_item_id' => $item->order_item_id,
                    'name' => $item->orderItem?->product_name, 'variant' => $item->orderItem?->variant_label, 'quantity' => $item->quantity,
                ]),
                'shipment' => $row->shipment,
                'can_move' => in_array($row->status, FulfilmentService::OPEN, true),
            ]),
            'vendor_options' => (object) $choices->all(),
            'conversations' => Conversation::where('order_id', $order->id)->with('vendor:id,business_name')->orderByDesc('last_message_at')->get()->map(fn ($row) => [
                ...$row->only(['id', 'reference', 'channel', 'topic', 'status', 'waiting_on', 'last_message_at']),
                'party' => $row->channel === 'vendor' ? $row->vendor?->business_name : $order->user?->name,
            ]),
            'returns' => ReturnRequest::where('order_id', $order->id)->latest()->get(['id', 'return_number', 'status', 'reason', 'created_at']),
            'uncovered_items' => $uncovered,
            'refunded_total' => $refunds->refundedTotal($order),
            'refundable' => $refunds->refundable($order),
            'needs_refund_reference' => $this->needsReference($order),
            'can_cancel' => $order->status !== 'cancelled' && $live->every(fn ($row) => in_array($row->status, FulfilmentService::OPEN, true)),
        ]);
    }

    public function cancel(Request $request, Order $order, FulfilmentService $fulfilment, RefundService $refunds, AuditService $audit, NotificationService $notifications, ConversationService $conversations)
    {
        $data = $request->validate([
            'reason' => ['required', 'string', 'min:3', 'max:180'],
            'reference' => ['nullable', 'string', 'max:100'],
        ]);
        // The cancellation and its refund are saved together or not at all.
        $order = DB::transaction(function () use ($request, $order, $data, $fulfilment, $refunds, $audit) {
            $order = $fulfilment->cancelOrder($order, $request->user()->id, $data['reason']);
            $amount = $refunds->refundable($order);
            if (Money::cmp($amount, '0') > 0) {
                $refunds->record($order, $amount, 'Order cancelled: ' . $data['reason'], $data['reference'] ?? null);
            }
            $audit->log($request, 'order.cancelled', $order, null, ['reason' => $data['reason'], 'refunded' => $amount]);

            return $order;
        });
        $notifications->notify($order->user, 'Order cancelled', 'Your AutoWave Clothes order ' . $order->order_number . ' has been cancelled.', ['order_number' => $order->order_number]);
        if ($asked = $conversations->openCancellation($order->id)) {
            $conversations->close($asked);
        }

        return $this->show($order->fresh(), $fulfilment, $refunds);
    }

    public function collectCod(Request $request, Order $order, FulfilmentService $fulfilment, RefundService $refunds, PaymentService $payments, AuditService $audit)
    {
        $payments->collectCod($order);
        $audit->log($request, 'order.cod_collected', $order, null, ['order_number' => $order->order_number]);

        return $this->show($order->fresh(), $fulfilment, $refunds);
    }

    public function invoice(Order $order, InvoiceService $invoices)
    {
        abort_unless($order->status !== 'pending_payment', 404);
        $invoice = $order->invoice ?: $invoices->issue($order);

        return ApiResponse::success($invoices->present($invoice));
    }

    public function refund(Request $request, Order $order, FulfilmentService $fulfilment, RefundService $refunds, AuditService $audit, NotificationService $notifications)
    {
        $data = $request->validate([
            'amount' => ['required', 'numeric', 'gt:0', 'decimal:0,2'],
            'reason' => ['required', 'string', 'min:3', 'max:180'],
            'reference' => ['nullable', 'string', 'max:100'],
        ]);
        DB::transaction(function () use ($request, $order, $data, $refunds, $audit) {
            $order = Order::lockForUpdate()->findOrFail($order->id);
            $refunds->record($order, (string) $data['amount'], $data['reason'], $data['reference'] ?? null);
            $audit->log($request, 'order.refunded', $order, null, ['amount' => $data['amount'], 'reason' => $data['reason']]);
        });
        $notifications->notify($order->user, 'Refund update', 'A refund of ₹' . Money::of($data['amount']) . ' for order ' . $order->order_number . ' has been processed.', ['order_number' => $order->order_number]);

        return $this->show($order->fresh(), $fulfilment, $refunds);
    }

    /** Admin chooses the vendor for each item and sends it to them. */
    public function assign(Request $request, Order $order, FulfilmentService $fulfilment, RefundService $refunds, AuditService $audit)
    {
        $data = $request->validate($this->assignmentRules());
        $fulfilment->assign($order, $request->user()->id, $data['items'], $data['instructions'] ?? null);
        $audit->log($request, 'order.vendor_assigned', $order, null, ['items' => $data['items']]);

        return $this->show($order->fresh(), $fulfilment, $refunds);
    }

    public function reassign(Request $request, int $id, FulfilmentService $fulfilment, RefundService $refunds, AuditService $audit)
    {
        $data = $request->validate($this->assignmentRules() + ['reason' => ['required', 'string', 'min:3', 'max:180']]);
        $supplierOrder = SupplierOrder::findOrFail($id);
        $order = $fulfilment->reassign($supplierOrder, $request->user()->id, $data['items'], $data['reason'], $data['instructions'] ?? null);
        $audit->log($request, 'supplier_order.reassigned', $supplierOrder, null, ['reason' => $data['reason'], 'items' => $data['items']]);

        return $this->show($order, $fulfilment, $refunds);
    }

    /** Turns down a vendor's approval, or takes an order back at any time before dispatch. */
    public function withdraw(Request $request, int $id, FulfilmentService $fulfilment, RefundService $refunds, AuditService $audit)
    {
        $data = $request->validate(['reason' => ['required', 'string', 'min:3', 'max:180']]);
        $supplierOrder = SupplierOrder::with('order')->findOrFail($id);
        $from = $supplierOrder->status;
        $fulfilment->withdraw($supplierOrder, $request->user()->id, $data['reason']);
        $audit->log($request, 'supplier_order.withdrawn', $supplierOrder, ['status' => $from], ['reason' => $data['reason']]);

        return $this->show($supplierOrder->order->fresh(), $fulfilment, $refunds);
    }

    public function approve(Request $request, int $id, FulfilmentService $fulfilment, RefundService $refunds, AuditService $audit)
    {
        $data = $request->validate(['instructions' => ['nullable', 'string', 'max:500']]);
        $supplierOrder = SupplierOrder::with('order')->findOrFail($id);
        $fulfilment->approve($supplierOrder, $request->user()->id, $data['instructions'] ?? null);
        $audit->log($request, 'supplier_order.approved', $supplierOrder, ['status' => 'accepted'], ['status' => 'approved']);

        return $this->show($supplierOrder->order->fresh(), $fulfilment, $refunds);
    }

    public function confirmDispatch(Request $request, int $id, FulfilmentService $fulfilment, RefundService $refunds, AuditService $audit)
    {
        $data = $request->validate(FulfilmentService::courierRules(), FulfilmentService::COURIER_MESSAGES);
        $supplierOrder = SupplierOrder::with(['order', 'shipment'])->findOrFail($id);
        $before = $supplierOrder->shipment?->only(['courier_name', 'tracking_number']);
        $fulfilment->confirmDispatch($supplierOrder, $request->user()->id, trim($data['courier_name']), trim($data['tracking_number']));
        $audit->log($request, 'supplier_order.dispatch_confirmed', $supplierOrder, $before, $data);

        return $this->show($supplierOrder->order->fresh(), $fulfilment, $refunds);
    }

    public function deliver(Request $request, int $id, FulfilmentService $fulfilment, RefundService $refunds, AuditService $audit)
    {
        $supplierOrder = SupplierOrder::with('order')->findOrFail($id);
        $fulfilment->markDelivered($supplierOrder, $request->user()->id);
        $audit->log($request, 'supplier_order.delivered', $supplierOrder);

        return $this->show($supplierOrder->order->fresh(), $fulfilment, $refunds);
    }

    private function assignmentRules(): array
    {
        return [
            'items' => ['required', 'array', 'min:1', 'max:100'],
            'items.*.order_item_id' => ['required', 'integer', 'distinct'],
            'items.*.vendor_id' => ['required', 'integer'],
            'instructions' => ['nullable', 'string', 'max:500'],
        ];
    }

    /** Customer status, Admin review and every vendor step in one timeline, newest first. */
    private function activity(Order $order): array
    {
        $rows = $order->statusHistory->map(fn ($row) => [
            'key' => 'o' . $row->id, 'area' => $row->stage === 'review' ? 'review' : 'customer', 'reference' => null, 'row' => $row, 'sort' => 1,
        ])->toBase()->merge($order->supplierOrders->flatMap(fn ($supplierOrder) => $supplierOrder->statusHistory->map(fn ($row) => [
            'key' => 'v' . $row->id, 'area' => 'vendor', 'reference' => $supplierOrder->vendor?->business_name, 'row' => $row, 'sort' => 0,
        ])));

        return $rows->sort(fn ($a, $b) => $b['row']->created_at <=> $a['row']->created_at ?: $b['sort'] <=> $a['sort'] ?: $b['row']->id <=> $a['row']->id)
            ->values()->map(fn ($entry) => [
                'id' => $entry['key'], 'area' => $entry['area'], 'reference' => $entry['reference'],
                ...$entry['row']->only(['from_status', 'to_status', 'note', 'created_at']),
                'by' => $entry['row']->actor?->name,
                'by_type' => $entry['row']->actor?->user_type,
            ])->all();
    }
    // --------------------------------------------------------------- Returns

    public function returns(Request $request)
    {
        $query = ReturnRequest::query()->with(['order:id,order_number,grand_total', 'user:id,name,mobile'])->withSum('items', 'quantity');
        $this->search($query, $request, fn ($q, $like) => $q->whereLike('return_number', $like)
            ->orWhereHas('order', fn ($order) => $order->whereLike('order_number', $like))
            ->orWhereHas('user', fn ($user) => $user->whereLike('name', $like)->orWhereLike('mobile', $like)));
        if ($request->filled('status')) {
            $query->where('status', $request->query('status'));
        }
        $this->dateRange($query, $request);
        $this->sorted($query, $request, ['created_at']);

        return $this->listing($query, $request, fn ($return) => [
            ...$return->only(['id', 'return_number', 'status', 'reason', 'created_at', 'order_id']),
            'order_number' => $return->order?->order_number,
            'customer' => $return->user?->name,
            'mobile' => $return->user?->mobile,
            'pieces' => (int) $return->items_sum_quantity,
        ]);
    }

    public function showReturn(ReturnRequest $returnRequest, RefundService $refunds)
    {
        $returnRequest->load(['items.orderItem', 'order.items', 'user:id,name,mobile']);
        $order = $returnRequest->order;

        return ApiResponse::success([
            ...$returnRequest->only(['id', 'return_number', 'status', 'reason', 'notes', 'created_at', 'order_id']),
            'order_number' => $order->order_number,
            'order_total' => $order->grand_total,
            'customer' => $returnRequest->user?->only(['name', 'mobile']),
            'items' => $returnRequest->items->map(fn ($item) => [
                'id' => $item->id, 'quantity' => $item->quantity,
                ...($item->orderItem?->only(['product_name', 'variant_label', 'sku', 'unit_price']) ?? []),
            ]),
            'refunds' => $order->refunds()->where('return_id', $returnRequest->id)->get(['id', 'amount', 'provider_refund_id', 'created_at']),
            'refundable' => $refunds->refundable($order),
            'suggested_refund' => $refunds->suggestedAmount($returnRequest),
            'needs_refund_reference' => $this->needsReference($order),
            'next' => RefundService::RETURN_STEPS[$returnRequest->status] ?? [],
        ]);
    }

    public function updateReturn(Request $request, ReturnRequest $returnRequest, RefundService $refunds, AuditService $audit)
    {
        $data = $request->validate([
            'status' => ['required', 'in:approved,rejected,received,refunded'],
            'amount' => ['nullable', 'numeric', 'gt:0', 'decimal:0,2'],
            'reference' => ['nullable', 'string', 'max:100'],
        ]);
        $from = $returnRequest->status;
        $updated = $refunds->moveReturn($returnRequest, $data['status'], isset($data['amount']) ? (string) $data['amount'] : null, $data['reference'] ?? null);
        $audit->log($request, 'return.' . $data['status'], $updated, ['status' => $from], $data);

        return $this->showReturn($updated->fresh(), $refunds);
    }

    private function needsReference(Order $order): bool
    {
        $payment = $order->payments()->where('status', 'paid')->latest('id')->first();

        return $payment !== null && $payment->provider !== 'sandbox';
    }

    // ------------------------------------------------------------- Customers

    public function customers(Request $request)
    {
        $query = User::query()->where('user_type', 'customer')
            ->withCount(['orders as orders_count' => fn ($q) => $q->where('payment_status', 'paid')])
            ->withSum(['orders as spent' => fn ($q) => $q->where('payment_status', 'paid')], 'grand_total');
        $this->search($query, $request, fn ($q, $like) => $q->whereLike('name', $like)->orWhereLike('mobile', $like)->orWhereLike('email', $like));
        if ($request->filled('status')) {
            $query->where('status', $request->query('status'));
        }
        match ($request->query('activity')) {
            'buyers' => $query->whereHas('orders', fn ($q) => $q->where('payment_status', 'paid')),
            'none' => $query->whereDoesntHave('orders', fn ($q) => $q->where('payment_status', 'paid')),
            default => null,
        };
        $this->dateRange($query, $request);
        $this->sorted($query, $request, ['name', 'created_at', 'orders_count', 'last_login_at']);

        return $this->listing($query, $request, fn ($user) => [
            ...$user->only(['id', 'name', 'mobile', 'email', 'status', 'created_at', 'last_login_at', 'orders_count']),
            'spent' => Money::of($user->spent ?? 0),
        ]);
    }

    public function customer(int $id)
    {
        $user = User::where('user_type', 'customer')->with('addresses')->findOrFail($id);

        return ApiResponse::success([
            ...$user->only(['id', 'name', 'mobile', 'email', 'status', 'created_at', 'last_login_at', 'addresses']),
            'orders' => $user->orders()->latest()->limit(10)->get(['id', 'order_number', 'status', 'payment_status', 'grand_total', 'created_at']),
            'spent' => Money::of($user->orders()->where('payment_status', 'paid')->sum('grand_total')),
            'orders_count' => $user->orders()->where('payment_status', 'paid')->count(),
        ]);
    }

    public function updateCustomer(Request $request, int $id, AuditService $audit)
    {
        $data = $request->validate(['status' => ['required', 'in:active,blocked']]);
        $user = User::where('user_type', 'customer')->findOrFail($id);
        $audit->update($request, 'customer.updated', $user, $data);
        if ($data['status'] === 'blocked') {
            $user->tokens()->delete();
        }

        return ApiResponse::success($user->only(['id', 'status']), $data['status'] === 'blocked' ? 'Customer blocked' : 'Customer unblocked');
    }
}
