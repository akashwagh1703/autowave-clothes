<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Concerns\ListsRecords;
use App\Http\Controllers\Controller;
use App\Models\Conversation;
use App\Models\Product;
use App\Models\SiteSetting;
use App\Models\SupplierOrder;
use App\Models\SupplierProduct;
use App\Models\SupplierSettlement;
use App\Models\SupplierVariantStock;
use App\Models\Vendor;
use App\Services\AuditService;
use App\Services\FulfilmentService;
use App\Services\ProductOfferService;
use App\Support\ApiResponse;
use App\Support\Money;
use App\Support\VendorAgreement;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/** Everything here is limited to the signed-in vendor and never exposes customer prices or totals. */
class VendorController extends Controller
{
    use ListsRecords;

    private const LOW_STOCK = 5;

    private const GROUPS = [
        'new' => ['assigned'],
        'waiting' => ['accepted'],
        'progress' => FulfilmentService::IN_FULFILMENT,
        'dispatched' => ['dispatched'],
        'delivered' => ['delivered'],
        'closed' => ['rejected', 'cancelled'],
    ];

    public function dashboard(Request $request)
    {
        $vendorId = $this->vendorId($request);
        $settlements = SupplierSettlement::where('vendor_id', $vendorId)->toBase()->selectRaw('status, SUM(net_amount) as amount')->groupBy('status')->pluck('amount', 'status');
        $unsettled = SupplierOrder::where('vendor_id', $vendorId)->where('status', 'delivered')
            ->whereNotExists(fn ($q) => $q->selectRaw('1')->from('supplier_settlement_items')->whereColumn('supplier_settlement_items.supplier_order_id', 'supplier_orders.id'))
            ->sum('supplier_cost_total');

        return ApiResponse::success([
            'counts' => $this->counts($vendorId),
            'unsettled_amount' => Money::of($unsettled),
            'pending_amount' => Money::of($settlements['pending'] ?? 0),
            'paid_amount' => Money::of($settlements['paid'] ?? 0),
            'todo' => $this->orderQuery($vendorId)->whereIn('status', ['assigned', ...FulfilmentService::IN_FULFILMENT])->orderByRaw("CASE WHEN status = 'assigned' THEN 0 ELSE 1 END")->orderBy('dispatch_due_at')->orderBy('id')->limit(8)->get()
                ->map(fn ($order) => $this->presentOrder($order, false)),
        ]);
    }

    public function counters(Request $request)
    {
        return ApiResponse::success($this->counts($this->vendorId($request)));
    }

    public function orders(Request $request)
    {
        $vendorId = $this->vendorId($request);
        $query = $this->orderQuery($vendorId);
        $this->search($query, $request, fn ($q, $like) => $q->whereLike('supplier_order_number', $like)
            ->orWhereHas('items.orderItem', fn ($item) => $item->whereLike('product_name', $like)->orWhereLike('sku', $like))
            ->orWhereHas('shipment', fn ($shipment) => $shipment->whereLike('tracking_number', $like)));
        if (isset(self::GROUPS[$request->query('group')])) {
            $query->whereIn('status', self::GROUPS[$request->query('group')]);
        }
        if ($request->filled('status')) {
            $query->where('status', $request->query('status'));
        }
        if ($request->query('due') === 'overdue') {
            $query->whereIn('status', FulfilmentService::IN_FULFILMENT)->where('dispatch_due_at', '<', now());
        }
        $this->dateRange($query, $request);
        $this->sorted($query, $request, ['created_at', 'dispatch_due_at', 'supplier_cost_total']);

        return $this->listing($query, $request, fn ($order) => $this->presentOrder($order, false), ['counts' => $this->counts($vendorId)]);
    }

    public function order(Request $request, int $id)
    {
        return $this->orderResponse($request, $id);
    }

    /** The vendor's yes. AutoWave still has to approve before anything is packed. */
    public function accept(Request $request, int $id, FulfilmentService $fulfilment, AuditService $audit)
    {
        return $this->act($request, $id, $audit, 'approved', 'Approved. AutoWave will confirm before you pack.', fn ($order, $userId) => $fulfilment->accept($order, $userId));
    }

    public function reject(Request $request, int $id, FulfilmentService $fulfilment, AuditService $audit)
    {
        $data = $request->validate(['reason' => ['required', 'string', 'min:3', 'max:180']]);

        return $this->act($request, $id, $audit, 'rejected', 'Order rejected. AutoWave has been told.', fn ($order, $userId) => $fulfilment->reject($order, $userId, $data['reason']), $data);
    }

    public function packing(Request $request, int $id, FulfilmentService $fulfilment, AuditService $audit)
    {
        return $this->act($request, $id, $audit, 'packing', 'Packing started', fn ($order, $userId) => $fulfilment->markPacking($order, $userId));
    }

    public function ready(Request $request, int $id, FulfilmentService $fulfilment, AuditService $audit)
    {
        return $this->act($request, $id, $audit, 'ready_to_dispatch', 'Ready to dispatch', fn ($order, $userId) => $fulfilment->markReady($order, $userId));
    }

    public function dispatch(Request $request, int $id, FulfilmentService $fulfilment, AuditService $audit)
    {
        $data = $request->validate(FulfilmentService::courierRules(), FulfilmentService::COURIER_MESSAGES);

        return $this->act($request, $id, $audit, 'dispatched', 'Dispatch sent to AutoWave', fn ($order, $userId) => $fulfilment->dispatch($order, $userId, trim($data['courier_name']), trim($data['tracking_number'])), $data);
    }

    /** Every vendor step is limited to the vendor's own order and written to the activity log. */
    private function act(Request $request, int $id, AuditService $audit, string $action, string $message, callable $step, array $details = [])
    {
        $order = $this->ownedOrder($request, $id);
        $from = $order->status;
        $updated = $step($order, $request->user()->id);
        $audit->log($request, 'vendor_order.' . $action, $order, ['status' => $from], ['status' => $updated->status] + $details);

        return $this->orderResponse($request, $id, $message);
    }
    public function products(Request $request)
    {
        $query = SupplierProduct::query()->with(['product.media.media', 'stocks.variant'])->where('vendor_id', $this->vendorId($request));
        $this->search($query, $request, fn ($q, $like) => $q->whereLike('supplier_sku', $like)
            ->orWhereHas('product', fn ($product) => $product->whereLike('name', $like)->orWhereLike('sku', $like)));
        match ($request->query('stock')) {
            'out' => $query->whereHas('stocks', fn ($q) => $q->whereRaw('quantity - reserved_quantity <= 0')),
            'low' => $query->whereHas('stocks', fn ($q) => $q->whereRaw('quantity - reserved_quantity BETWEEN 1 AND ' . self::LOW_STOCK)),
            default => null,
        };
        if ($request->filled('active')) {
            $query->where('is_active', $request->boolean('active'));
        }
        $this->sorted($query, $request, ['created_at', 'stock_verified_at', 'supplier_cost']);

        return $this->listing($query, $request, fn ($row) => [
            ...$row->only(['id', 'supplier_sku', 'supplier_cost', 'is_active', 'stock_verified_at']),
            'name' => $row->product?->name,
            'sku' => $row->product?->sku,
            'product_status' => $row->product?->status,
            'offer_status' => \App\Models\ProductVendorOffer::where('vendor_id', $row->vendor_id)->where('product_id', $row->product_id)->value('status'),
            'image_url' => ($row->product?->media->firstWhere('is_primary', true) ?? $row->product?->media->first())?->media?->url(),
            'stocks' => $row->stocks->sortBy('id')->values()->map(fn ($stock) => $this->presentStock($stock)),
        ]);
    }

    /** Saves many quantities at once: all of them, or none if one is not allowed. */
    public function updateStocks(Request $request, AuditService $audit)
    {
        $data = $request->validate([
            'items' => ['required', 'array', 'min:1', 'max:200'],
            'items.*.id' => ['required', 'integer', 'distinct'],
            'items.*.quantity' => ['required', 'integer', 'min:0', 'max:1000000'],
        ]);
        $vendorId = $this->vendorId($request);
        $wanted = collect($data['items'])->pluck('quantity', 'id');

        $stocks = DB::transaction(function () use ($request, $audit, $vendorId, $wanted) {
            $stocks = SupplierVariantStock::with('variant')->whereIn('id', $wanted->keys())
                ->whereHas('supplierProduct', fn ($q) => $q->where('vendor_id', $vendorId))
                ->orderBy('id')->lockForUpdate()->get();
            abort_unless($stocks->count() === $wanted->count(), 404);
            foreach ($stocks as $stock) {
                if ($wanted[$stock->id] < $stock->reserved_quantity) {
                    throw ValidationException::withMessages(['stock.' . $stock->id => $stock->reserved_quantity . ' piece(s) are reserved for orders, so stock cannot be lower than that.']);
                }
                $old = $stock->quantity;
                if ($old !== $wanted[$stock->id]) {
                    $stock->update(['quantity' => $wanted[$stock->id]]);
                    $audit->log($request, 'stock.updated', $stock, ['quantity' => $old], ['quantity' => $stock->quantity]);
                }
            }
            SupplierProduct::whereIn('id', $stocks->pluck('supplier_product_id')->unique())->update(['stock_verified_at' => now()]);

            return $stocks;
        });

        return ApiResponse::success($stocks->map(fn ($stock) => $this->presentStock($stock)), 'Stock saved');
    }

    public function settlements(Request $request)
    {
        $query = SupplierSettlement::query()->withCount('items')->where('vendor_id', $this->vendorId($request));
        $this->search($query, $request, fn ($q, $like) => $q->whereLike('settlement_number', $like));
        if ($request->filled('status')) {
            $query->where('status', $request->query('status'));
        }
        $this->dateRange($query, $request);
        $this->sorted($query, $request, ['created_at', 'net_amount']);

        return $this->listing($query, $request, fn ($row) => $this->presentSettlement($row));
    }

    public function settlement(Request $request, int $id)
    {
        $row = SupplierSettlement::with('items.supplierOrder.shipment')->withCount('items')->where('vendor_id', $this->vendorId($request))->findOrFail($id);

        return ApiResponse::success([
            ...$this->presentSettlement($row),
            'items' => $row->items->map(fn ($item) => [
                'id' => $item->id,
                'supplier_order_number' => $item->supplierOrder?->supplier_order_number,
                'delivered_at' => $item->supplierOrder?->shipment?->delivered_at,
                'amount' => $item->amount,
            ]),
        ]);
    }

    public function profile(Request $request)
    {
        $vendor = $request->user()->vendorLink->vendor->load(['logo', 'terms', 'addresses']);
        $terms = $vendor->terms->first();
        $pickup = $vendor->addresses->firstWhere('type', 'pickup') ?? $vendor->addresses->first();

        return ApiResponse::success([
            ...$vendor->only(['code', 'business_name', 'legal_name', 'gstin', 'contact_name', 'email', 'mobile', 'status', 'dispatch_sla_hours']),
            'logo_url' => $vendor->logo?->url(),
            'settlement_cycle_days' => $terms?->settlement_cycle_days,
            'return_window_days' => $terms?->return_window_days,
            'packaging_rules' => $terms?->packaging_rules,
            'pickup' => $pickup ? $pickup->only(['line1', 'line2', 'city', 'state', 'pincode', 'country']) : null,
            'agreement_accepted' => $vendor->hasAcceptedAgreement(),
            'agreement_version' => $terms?->agreement_version,
            'agreement_accepted_at' => optional($terms?->agreement_accepted_at)?->timezone('Asia/Kolkata')?->format('d M Y, h:i a'),
        ]);
    }

    public function agreement(Request $request)
    {
        $vendor = $request->user()->vendorLink->vendor->load('terms');
        $terms = $vendor->terms->first();

        return ApiResponse::success([
            ...VendorAgreement::document([
                'dispatch_sla_hours' => $vendor->dispatch_sla_hours,
                'settlement_cycle_days' => $terms?->settlement_cycle_days,
                'return_window_days' => $terms?->return_window_days,
                'packaging_rules' => $terms?->packaging_rules,
            ]),
            'accepted' => $vendor->hasAcceptedAgreement(),
            'accepted_at' => optional($terms?->agreement_accepted_at)?->timezone('Asia/Kolkata')?->format('d M Y, h:i a'),
        ]);
    }

    public function acceptAgreement(Request $request, AuditService $audit)
    {
        $request->validate([
            'accepted' => ['accepted'],
            'version' => ['required', 'in:' . VendorAgreement::VERSION],
        ], [
            'accepted.accepted' => 'Confirm that you accept the vendor terms.',
            'version.in' => 'These vendor terms have changed. Read the current version and accept again.',
        ]);
        $vendor = $request->user()->vendorLink->vendor;
        $vendor->recordAgreement($request->user()->id);
        $audit->log($request, 'vendor.agreement_accepted', $vendor, null, ['version' => VendorAgreement::VERSION]);

        return $this->agreement($request);
    }

    private function counts(int $vendorId): array
    {
        if ($vendor = Vendor::find($vendorId)) {
            app(ProductOfferService::class)->offerPublishedToVendor($vendor);
        }
        $byStatus = SupplierOrder::where('vendor_id', $vendorId)->toBase()->selectRaw('status, COUNT(*) as total')->groupBy('status')->pluck('total', 'status');
        $groups = collect(self::GROUPS)->map(fn ($statuses) => (int) $byStatus->only($statuses)->sum())->all();

        return $groups + [
            'all' => (int) $byStatus->sum(),
            'ready_to_dispatch' => (int) ($byStatus['ready_to_dispatch'] ?? 0),
            'overdue' => SupplierOrder::where('vendor_id', $vendorId)->whereIn('status', FulfilmentService::IN_FULFILMENT)->where('dispatch_due_at', '<', now())->count(),
            'messages' => Conversation::where('channel', 'vendor')->where('vendor_id', $vendorId)->where('waiting_on', 'vendor')->count(),
            'low_stock' => SupplierVariantStock::whereHas('supplierProduct', fn ($q) => $q->where('vendor_id', $vendorId)->where('is_active', true))
                ->whereRaw('quantity - reserved_quantity <= ' . self::LOW_STOCK)->count(),
            'products_pending' => Product::where('submitted_by_vendor_id', $vendorId)->where('status', 'pending')->count(),
            'products_rejected' => Product::where('submitted_by_vendor_id', $vendorId)->where('status', 'rejected')->count(),
            'product_offers' => \App\Models\ProductVendorOffer::where('vendor_id', $vendorId)->where('status', 'offered')->whereHas('product', fn ($q) => $q->where('status', 'published'))->count(),
        ];
    }

    private function vendorId(Request $request): int
    {
        $vendorId = $request->user()->vendorId();
        abort_unless($vendorId, 403, 'Vendor identity could not be resolved.');

        return $vendorId;
    }

    private function orderQuery(int $vendorId)
    {
        return SupplierOrder::query()->with(['items.orderItem', 'order:id,shipping_address', 'shipment'])->where('vendor_id', $vendorId);
    }

    private function ownedOrder(Request $request, int $id): SupplierOrder
    {
        return SupplierOrder::where('vendor_id', $this->vendorId($request))->findOrFail($id);
    }

    private function orderResponse(Request $request, int $id, string $message = 'Data fetched successfully')
    {
        return ApiResponse::success($this->presentOrder($this->orderQuery($this->vendorId($request))->with('shipment.events')->findOrFail($id)), $message);
    }

    private function presentOrder(SupplierOrder $order, bool $detail = true): array
    {
        $address = $order->order->shipping_address ?? [];
        // The full address is only for the parcel label, so it appears after Admin's approval
        // and goes away on delivery. The customer's phone and email are never sent to a vendor.
        $closed = in_array($order->status, FulfilmentService::CLOSED, true);
        $shipping = $detail && in_array($order->status, [...FulfilmentService::IN_FULFILMENT, 'dispatched'], true);
        $fields = $shipping ? ['recipient_name', 'line1', 'line2', 'landmark', 'city', 'state', 'pincode'] : ['city', 'state', 'pincode'];

        return [
            ...$order->only(['id', 'supplier_order_number', 'status', 'created_at', 'accepted_at', 'approved_at', 'dispatch_due_at', 'rejection_reason', 'instructions']),
            'overdue' => in_array($order->status, FulfilmentService::IN_FULFILMENT, true) && (bool) $order->dispatch_due_at?->isPast(),
            'delivery' => $closed ? null : collect($fields)->mapWithKeys(fn ($field) => [$field => $address[$field] ?? null]),
            'label_phone' => $shipping ? SiteSetting::where('setting_group', 'contact')->where('setting_key', 'support_phone')->where('is_active', true)->first()?->setting_value : null,
            'items' => $order->items->map(fn ($item) => [
                'id' => $item->id,
                'name' => $item->orderItem?->product_name,
                'variant' => $item->orderItem?->variant_label,
                'sku' => $item->orderItem?->sku,
                'quantity' => $item->quantity,
                'cost' => $item->supplier_cost,
            ]),
            'pieces' => (int) $order->items->sum('quantity'),
            'shipment' => $order->shipment ? [
                ...$order->shipment->only(['courier_name', 'tracking_number', 'status', 'dispatched_at', 'delivered_at']),
                'events' => $detail ? $order->shipment->events->map->only(['id', 'status', 'description', 'occurred_at']) : [],
            ] : null,
            'settlement_amount' => $order->supplier_cost_total,
        ];
    }

    private function presentStock(SupplierVariantStock $stock): array
    {
        return [
            ...$stock->only(['id', 'quantity', 'reserved_quantity']),
            'available' => $stock->available(),
            'size' => $stock->variant?->size,
            'colour' => $stock->variant?->colour,
            'sku' => $stock->variant?->sku,
        ];
    }

    private function presentSettlement(SupplierSettlement $row): array
    {
        return [
            ...$row->only(['id', 'settlement_number', 'gross_amount', 'adjustment_amount', 'net_amount', 'status', 'paid_at', 'created_at', 'items_count']),
            'period_start' => $row->period_start->toDateString(),
            'period_end' => $row->period_end->toDateString(),
        ];
    }
}
