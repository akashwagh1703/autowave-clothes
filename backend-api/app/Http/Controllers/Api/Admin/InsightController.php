<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Concerns\ListsRecords;
use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Category;
use App\Models\Conversation;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Product;
use App\Models\Refund;
use App\Models\ReturnRequest;
use App\Models\Review;
use App\Models\SupplierOrder;
use App\Models\SupplierSettlement;
use App\Models\SupplierVariantStock;
use App\Models\User;
use App\Models\Vendor;
use App\Services\FulfilmentService;
use App\Support\ApiResponse;
use App\Support\Money;
use Carbon\Carbon;
use Illuminate\Http\Request;

class InsightController extends Controller
{
    use ListsRecords;

    public function dashboard()
    {
        $today = now($this->displayTimezone)->toDateString();
        $weekStart = now($this->displayTimezone)->subDays(13)->toDateString();
        $previousStart = now($this->displayTimezone)->subDays(27)->toDateString();
        $previousEnd = now($this->displayTimezone)->subDays(14)->toDateString();

        return ApiResponse::success([
            'today' => $this->sales($today, $today),
            'current' => $this->sales($weekStart, $today),
            'previous' => $this->sales($previousStart, $previousEnd),
            'series' => $this->series($weekStart, $today),
            'counts' => $this->counts() + [
                'products' => Product::where('status', 'published')->count(),
                'customers' => User::where('user_type', 'customer')->count(),
                'vendors' => Vendor::where('status', 'active')->count(),
            ],
            'recent_orders' => Order::with('user:id,name')->latest()->limit(6)->get()->map(fn ($order) => [
                ...$order->only(['id', 'order_number', 'status', 'review_status', 'payment_status', 'grand_total', 'created_at']),
                'customer' => $order->user?->name,
            ]),
            'top_products' => $this->topProducts($weekStart, $today, 5),
            'low_stock' => SupplierVariantStock::query()
                ->with(['variant.product:id,name', 'supplierProduct.vendor:id,business_name'])
                ->whereHas('supplierProduct', fn ($q) => $q->where('is_active', true))
                ->whereRaw('quantity - reserved_quantity <= 5')
                ->orderByRaw('quantity - reserved_quantity')->limit(6)->get()
                ->map(fn ($stock) => [
                    'id' => $stock->id,
                    'product_id' => $stock->variant?->product_id,
                    'product' => $stock->variant?->product?->name,
                    'variant' => $stock->variant?->size . ' / ' . $stock->variant?->colour,
                    'vendor' => $stock->supplierProduct?->vendor?->business_name,
                    'available' => $stock->available(),
                ]),
        ]);
    }

    /** Small numbers shown next to the menu items. */
    public function counters()
    {
        return ApiResponse::success($this->counts());
    }

    /** Short lists for the select boxes used across the admin forms. */
    public function lookups()
    {
        return ApiResponse::success([
            'categories' => Category::orderBy('audience')->orderBy('sort_order')->get(['id', 'name', 'audience', 'parent_id', 'is_active']),
            'vendors' => Vendor::orderBy('business_name')->get(['id', 'business_name', 'status']),
            'price_range' => ['min' => \App\Support\PricePolicy::min(), 'max' => \App\Support\PricePolicy::max()],
        ]);
    }

    public function productLookup(Request $request)
    {
        $query = Product::query()->with('variants:id,product_id,size,colour')->where('status', '!=', 'archived');
        $this->search($query, $request, fn ($q, $like) => $q->whereLike('name', $like)->orWhereLike('sku', $like));

        return ApiResponse::success($query->orderBy('name')->limit(20)->get(['id', 'name', 'sku', 'selling_price']));
    }

    public function reports(Request $request)
    {
        [$from, $to] = $this->period($request);
        $days = Carbon::parse($from)->diffInDays(Carbon::parse($to)) + 1;
        $previousTo = Carbon::parse($from)->subDay()->toDateString();
        $previousFrom = Carbon::parse($from)->subDays((int) $days)->toDateString();
        $range = [$this->startOfDay($from), $this->endOfDay($to)];

        return ApiResponse::success([
            'from' => $from,
            'to' => $to,
            'sales' => $this->sales($from, $to),
            'previous' => $this->sales($previousFrom, $previousTo),
            'series' => $this->series($from, $to),
            'top_products' => $this->topProducts($from, $to, 10),
            'categories' => $this->soldItems($from, $to)
                ->join('products', 'products.id', '=', 'order_items.product_id')
                ->join('categories', 'categories.id', '=', 'products.category_id')
                ->groupBy('categories.id', 'categories.name')
                ->selectRaw('categories.name, SUM(order_items.quantity) as pieces, SUM(order_items.line_total) as revenue')
                ->orderByDesc('revenue')->limit(10)->get(),
            'vendors' => $this->vendorReport($range),
            'order_status' => Order::whereBetween('created_at', $range)->selectRaw('status, COUNT(*) as total')->groupBy('status')->orderByDesc('total')->pluck('total', 'status'),
            'returns' => ReturnRequest::whereBetween('created_at', $range)->selectRaw('status, COUNT(*) as total')->groupBy('status')->pluck('total', 'status'),
            'settlements' => SupplierSettlement::whereBetween('created_at', $range)->selectRaw('status, COUNT(*) as total, SUM(net_amount) as amount')->groupBy('status')->get(),
            'new_customers' => User::where('user_type', 'customer')->whereBetween('created_at', $range)->count(),
            'inventory' => SupplierVariantStock::selectRaw('COALESCE(SUM(quantity), 0) as on_hand, COALESCE(SUM(reserved_quantity), 0) as reserved')->first(),
        ]);
    }

    public function exportReport(Request $request, string $type)
    {
        [$from, $to] = $this->period($request);
        $name = "$type-$from-to-$to.csv";

        return match ($type) {
            'sales' => $this->csv($name, ['Date', 'Paid orders', 'Revenue'], $this->series($from, $to)->map(fn ($row) => array_values($row))),
            'products' => $this->csv($name, ['Product', 'Pieces sold', 'Revenue'], $this->topProducts($from, $to, 1000)->map(fn ($row) => [$row->name, $row->pieces, $row->revenue])),
            'vendors' => $this->csv($name, ['Vendor', 'Orders', 'Delivered', 'Rejected', 'Late dispatches', 'Average hours to answer', 'Average hours to dispatch', 'Delivered value'],
                $this->vendorReport([$this->startOfDay($from), $this->endOfDay($to)])->map(fn ($row) => [$row->business_name, $row->orders, $row->delivered, $row->rejected, $row->late, $row->answer_hours, $row->dispatch_hours, $row->value])),
            default => abort(404),
        };
    }

    public function logs(Request $request)
    {
        $query = AuditLog::query()->with('user:id,name');
        $this->search($query, $request, fn ($q, $like) => $q->whereLike('action', $like)->orWhereHas('user', fn ($user) => $user->whereLike('name', $like)));
        if ($request->filled('actor')) {
            $query->where('actor_type', $request->query('actor'));
        }
        if ($request->filled('area')) {
            $query->whereLike('action', addcslashes((string) $request->query('area'), '%_\\') . '%');
        }
        $this->dateRange($query, $request);
        $this->sorted($query, $request, ['created_at']);

        return $this->listing($query, $request, fn ($log) => [
            ...$log->only(['id', 'action', 'actor_type', 'entity_id', 'old_values', 'new_values', 'ip_address', 'created_at']),
            'entity' => $log->entity_type ? class_basename($log->entity_type) : null,
            'user' => $log->user?->name,
        ]);
    }

    private function counts(): array
    {
        $stages = Order::whereNotNull('review_status')->toBase()->selectRaw('review_status, COUNT(*) as total')->groupBy('review_status')->pluck('total', 'review_status');

        return [
            'orders_attention' => (int) $stages->only(FulfilmentService::ADMIN_STAGES)->sum(),
            ...collect(FulfilmentService::ADMIN_STAGES)->mapWithKeys(fn ($stage) => ["orders_$stage" => (int) ($stages[$stage] ?? 0)]),
            'orders_vendor_pending' => (int) ($stages['vendor_pending'] ?? 0),
            'messages_waiting' => Conversation::where('waiting_on', 'admin')->count(),
            'cancellations_pending' => Conversation::where('topic', 'cancellation')->where('status', 'open')->count(),
            'returns_pending' => ReturnRequest::whereIn('status', ['requested', 'approved', 'received'])->count(),
            'reviews_pending' => Review::where('status', 'pending')->count(),
            'products_pending' => Product::where('status', 'pending')->count(),
            'product_offers_accepted' => \App\Models\ProductVendorOffer::where('status', 'accepted')->count(),
            'settlements_pending' => SupplierSettlement::where('status', 'pending')->count(),
            'dispatch_overdue' => SupplierOrder::whereIn('status', FulfilmentService::IN_FULFILMENT)->where('dispatch_due_at', '<', now())->count(),
        ];
    }

    private function period(Request $request): array
    {
        $request->validate([
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:from'],
        ]);
        $to = $request->query('to') ?: now($this->displayTimezone)->toDateString();
        $from = $request->query('from') ?: Carbon::parse($to)->subDays(29)->toDateString();
        abort_if(Carbon::parse($from)->diffInDays(Carbon::parse($to)) > 366, 422, 'Choose a period of one year or less.');

        return [$from, $to];
    }

    private function paidOrders(string $from, string $to)
    {
        return Order::where('payment_status', 'paid')->whereBetween('orders.created_at', [$this->startOfDay($from), $this->endOfDay($to)]);
    }

    private function sales(string $from, string $to): array
    {
        $row = $this->paidOrders($from, $to)->toBase()->selectRaw('COUNT(*) as orders, COALESCE(SUM(grand_total), 0) as revenue')->first();
        $refunded = Refund::where('status', 'processed')->whereBetween('created_at', [$this->startOfDay($from), $this->endOfDay($to)])->sum('amount');

        return [
            'orders' => (int) $row->orders,
            'revenue' => Money::of($row->revenue),
            'refunded' => Money::of($refunded),
            'net' => Money::sub($row->revenue, $refunded),
            'average' => $row->orders ? bcdiv((string) $row->revenue, (string) $row->orders, 2) : '0.00',
        ];
    }

    /** One row per day, including days without orders. */
    private function series(string $from, string $to)
    {
        $query = $this->paidOrders($from, $to);
        $day = $this->localDay($query, 'orders.created_at');
        $rows = $query->toBase()->selectRaw("$day as day, COUNT(*) as orders, SUM(grand_total) as revenue")->groupByRaw($day)->get()->keyBy('day');

        return collect(Carbon::parse($from)->daysUntil(Carbon::parse($to)))->map(fn ($date) => [
            'day' => $date->toDateString(),
            'orders' => (int) ($rows[$date->toDateString()]->orders ?? 0),
            'revenue' => Money::of($rows[$date->toDateString()]->revenue ?? 0),
        ])->values();
    }

    private function soldItems(string $from, string $to)
    {
        return OrderItem::query()->toBase()
            ->join('orders', 'orders.id', '=', 'order_items.order_id')
            ->where('orders.payment_status', 'paid')
            ->where('orders.status', '!=', 'cancelled')
            ->whereBetween('orders.created_at', [$this->startOfDay($from), $this->endOfDay($to)]);
    }

    private function topProducts(string $from, string $to, int $limit)
    {
        return $this->soldItems($from, $to)
            ->groupBy('order_items.product_id')
            ->selectRaw('order_items.product_id as id, MAX(order_items.product_name) as name, SUM(order_items.quantity) as pieces, SUM(order_items.line_total) as revenue')
            ->orderByDesc('pieces')->orderBy('id')->limit($limit)->get();
    }

    private function vendorReport(array $range)
    {
        $query = SupplierOrder::query();
        $answer = $this->hoursBetween($query, 'supplier_orders.assigned_at', 'COALESCE(supplier_orders.accepted_at, supplier_orders.rejected_at)');
        $dispatch = $this->hoursBetween($query, 'supplier_orders.approved_at', 'shipments.dispatched_at');

        return $query->toBase()
            ->join('vendors', 'vendors.id', '=', 'supplier_orders.vendor_id')
            ->leftJoin('shipments', 'shipments.supplier_order_id', '=', 'supplier_orders.id')
            ->whereBetween('supplier_orders.created_at', $range)
            ->groupBy('vendors.id', 'vendors.business_name')
            ->selectRaw("vendors.id, vendors.business_name, COUNT(*) as orders,
                SUM(CASE WHEN supplier_orders.status = 'delivered' THEN 1 ELSE 0 END) as delivered,
                SUM(CASE WHEN supplier_orders.status = 'rejected' THEN 1 ELSE 0 END) as rejected,
                SUM(CASE WHEN shipments.dispatched_at > supplier_orders.dispatch_due_at THEN 1 ELSE 0 END) as late,
                ROUND(CAST(AVG($answer) AS NUMERIC), 1) as answer_hours, ROUND(CAST(AVG($dispatch) AS NUMERIC), 1) as dispatch_hours,
                SUM(CASE WHEN supplier_orders.status = 'delivered' THEN supplier_orders.supplier_cost_total ELSE 0 END) as value")
            ->orderByDesc('orders')->get();
    }

    private function hoursBetween($query, string $from, string $to): string
    {
        return $query->getConnection()->getDriverName() === 'sqlite'
            ? "((julianday($to) - julianday($from)) * 24)"
            : "(EXTRACT(EPOCH FROM ($to - $from)) / 3600)";
    }
}
