<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Concerns\ListsRecords;
use App\Http\Controllers\Controller;
use App\Models\SupplierOrder;
use App\Models\SupplierProduct;
use App\Models\SupplierSettlement;
use App\Models\SupplierVariantStock;
use App\Models\User;
use App\Models\Vendor;
use App\Models\VendorUser;
use App\Services\AuditService;
use App\Services\FulfilmentService;
use App\Services\MediaService;
use App\Services\NotificationService;
use App\Services\ProductOfferService;
use App\Services\SettlementService;
use App\Support\ApiResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class PartnerController extends Controller
{
    use ListsRecords;

    // --------------------------------------------------------------- Vendors

    public function vendors(Request $request)
    {
        $query = Vendor::query()->with('logo')->withCount('supplierProducts')->addSelect(['open_orders' => SupplierOrder::query()
            ->selectRaw('COUNT(*)')->whereColumn('vendor_id', 'vendors.id')->whereIn('status', FulfilmentService::OPEN)]);
        $this->search($query, $request, fn ($q, $like) => $q->whereLike('business_name', $like)->orWhereLike('contact_name', $like)
            ->orWhereLike('code', $like)->orWhereLike('mobile', $like)->orWhereLike('email', $like));
        if ($request->filled('status')) {
            $query->where('status', $request->query('status'));
        }
        $this->sorted($query, $request, ['business_name', 'created_at', 'performance_score', 'supplier_products_count']);

        return $this->listing($query, $request, fn ($vendor) => [
            ...$vendor->only(['id', 'code', 'business_name', 'contact_name', 'email', 'mobile', 'status', 'dispatch_sla_hours', 'performance_score', 'supplier_products_count']),
            'open_orders' => (int) $vendor->open_orders,
            'logo_url' => $vendor->logo?->url(),
        ]);
    }

    public function vendor(Vendor $vendor)
    {
        $vendor->load(['logo', 'terms', 'addresses']);
        $terms = $vendor->terms->first();
        $pickup = $vendor->addresses->firstWhere('type', 'pickup') ?? $vendor->addresses->first();

        return ApiResponse::success([
            ...$vendor->only(['id', 'code', 'business_name', 'legal_name', 'gstin', 'contact_name', 'email', 'mobile', 'status', 'dispatch_sla_hours', 'performance_score', 'notes', 'created_at']),
            'logo_url' => $vendor->logo?->url(),
            'settlement_cycle_days' => $terms?->settlement_cycle_days,
            'return_window_days' => $terms?->return_window_days,
            'packaging_rules' => $terms?->packaging_rules,
            'pickup_line1' => $pickup?->line1,
            'pickup_line2' => $pickup?->line2,
            'pickup_city' => $pickup?->city,
            'pickup_state' => $pickup?->state,
            'pickup_pincode' => $pickup?->pincode,
            'agreement_accepted' => $vendor->hasAcceptedAgreement(),
            'agreement_accepted_at' => optional($terms?->agreement_accepted_at)?->timezone('Asia/Kolkata')?->format('d M Y, h:i a'),
            'orders' => SupplierOrder::where('vendor_id', $vendor->id)->selectRaw('status, COUNT(*) as total')->groupBy('status')->pluck('total', 'status'),
        ]);
    }

    public function storeVendor(Request $request, AuditService $audit, ProductOfferService $offers)
    {
        $data = $this->vendorData($request);
        $vendor = DB::transaction(function () use ($data) {
            $vendor = Vendor::create([
                ...collect($data)->except($this->termFields())->all(),
                'code' => 'VND' . strtoupper(Str::random(6)),
                'status' => 'active',
            ]);
            $user = User::create([
                'name' => $data['contact_name'],
                'email' => $data['email'],
                'mobile' => $data['mobile'],
                'password' => $data['password'],
                'user_type' => 'vendor',
                'status' => 'active',
            ]);
            VendorUser::create(['vendor_id' => $vendor->id, 'user_id' => $user->id, 'is_primary' => true]);
            $this->saveTerms($vendor, $data);
            $this->savePickup($vendor, $data);

            return $vendor;
        });
        $audit->log($request, 'vendor.created', $vendor, null, ['business_name' => $vendor->business_name]);
        $offers->offerPublishedToVendor($vendor->fresh());

        return ApiResponse::success($vendor->only(['id', 'code', 'business_name']), 'Vendor created', [], 201);
    }

    public function updateVendor(Request $request, Vendor $vendor, AuditService $audit)
    {
        $data = $this->vendorData($request, $vendor);
        DB::transaction(function () use ($request, $vendor, $data, $audit) {
            $audit->update($request, 'vendor.updated', $vendor, collect($data)->except($this->termFields())->all());
            $this->saveTerms($vendor, $data);
            $this->savePickup($vendor, $data);
            $user = $this->primaryUser($vendor);
            $user?->update([
                'name' => $data['contact_name'],
                'email' => $data['email'],
                'mobile' => $data['mobile'],
                ...(empty($data['password']) ? [] : ['password' => $data['password']]),
            ]);
            if ($user && ! empty($data['password'])) {
                $user->tokens()->delete();
                $audit->log($request, 'vendor.password_reset', $vendor);
            }
        });

        return $this->vendor($vendor->fresh());
    }

    public function vendorStatus(Request $request, Vendor $vendor, AuditService $audit)
    {
        $data = $request->validate(['status' => ['required', 'in:active,suspended']]);
        $audit->update($request, 'vendor.status', $vendor, $data);
        if ($data['status'] !== 'active') {
            $vendor->users->each(fn ($user) => $user->tokens()->delete());
        } else {
            app(ProductOfferService::class)->offerPublishedToVendor($vendor->fresh());
        }

        return ApiResponse::success($vendor->only(['id', 'status']), $data['status'] === 'active' ? 'Vendor activated' : 'Vendor suspended');
    }

    public function uploadLogo(Request $request, Vendor $vendor, MediaService $media, AuditService $audit)
    {
        $request->validate(['file' => ['required', 'file', 'mimes:jpg,jpeg,png,webp', 'max:5120']]);
        $asset = $media->upload($request->file('file'), 'vendor-logos', $request->user()->id, 'public');
        $vendor->update(['logo_media_id' => $asset->id]);
        $audit->log($request, 'vendor.logo_updated', $vendor);

        return ApiResponse::success(['logo_url' => $asset->url()], 'Vendor logo uploaded');
    }

    private function vendorData(Request $request, ?Vendor $vendor = null): array
    {
        $userId = $vendor ? $this->primaryUser($vendor)?->id : null;
        $data = $request->validate([
            'business_name' => ['required', 'string', 'min:2', 'max:160'],
            'legal_name' => ['nullable', 'string', 'max:160'],
            'gstin' => ['nullable', 'regex:/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/i'],
            'contact_name' => ['required', 'string', 'min:2', 'max:120'],
            'email' => ['required', 'email', 'max:120', Rule::unique('users', 'email')->ignore($userId)],
            'mobile' => ['required', 'regex:/^[6-9]\d{9}$/', Rule::unique('users', 'mobile')->ignore($userId)],
            'password' => [$vendor ? 'nullable' : 'required', 'string', 'min:8', 'max:100'],
            'dispatch_sla_hours' => ['nullable', 'integer', 'min:1', 'max:720'],
            'settlement_cycle_days' => ['nullable', 'integer', 'min:1', 'max:120'],
            'return_window_days' => ['nullable', 'integer', 'min:1', 'max:60'],
            'packaging_rules' => ['nullable', 'string', 'max:1000'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'pickup_line1' => [$vendor ? 'nullable' : 'required', 'string', 'max:180'],
            'pickup_line2' => ['nullable', 'string', 'max:180'],
            'pickup_city' => [$vendor ? 'nullable' : 'required', 'string', 'max:80'],
            'pickup_state' => [$vendor ? 'nullable' : 'required', 'string', 'max:80'],
            'pickup_pincode' => [$vendor ? 'nullable' : 'required', 'regex:/^[1-9][0-9]{5}$/'],
        ], [
            'gstin.regex' => 'Enter a valid 15-character GSTIN.',
            'mobile.regex' => 'Enter a valid 10-digit Indian mobile number.',
            'email.unique' => 'Another account already uses this email.',
            'mobile.unique' => 'Another account already uses this mobile number.',
            'pickup_pincode.regex' => 'Enter a valid 6-digit PIN code.',
        ]);
        $data['dispatch_sla_hours'] ??= 48;
        if (! empty($data['gstin'])) {
            $data['gstin'] = Str::upper($data['gstin']);
        }

        return $data;
    }

    private function saveTerms(Vendor $vendor, array $data): void
    {
        $values = [
            'settlement_cycle_days' => $data['settlement_cycle_days'] ?? 15,
            'return_window_days' => $data['return_window_days'] ?? 7,
            'packaging_rules' => $data['packaging_rules'] ?? null,
        ];
        $terms = $vendor->terms()->first();
        $terms ? $terms->update($values) : $vendor->terms()->create($values);
    }

    private function savePickup(Vendor $vendor, array $data): void
    {
        if (empty($data['pickup_line1'])) {
            return;
        }
        $values = [
            'type' => 'pickup',
            'line1' => $data['pickup_line1'],
            'line2' => $data['pickup_line2'] ?? null,
            'city' => $data['pickup_city'],
            'state' => $data['pickup_state'],
            'pincode' => $data['pickup_pincode'],
            'country' => 'India',
        ];
        $pickup = $vendor->addresses()->where('type', 'pickup')->first();
        $pickup ? $pickup->update($values) : $vendor->addresses()->create($values);
    }

    private function termFields(): array
    {
        return [
            'password', 'settlement_cycle_days', 'return_window_days', 'packaging_rules',
            'pickup_line1', 'pickup_line2', 'pickup_city', 'pickup_state', 'pickup_pincode',
        ];
    }

    private function primaryUser(Vendor $vendor): ?User
    {
        return $vendor->users()->orderByDesc('vendor_users.is_primary')->first();
    }

    // ----------------------------------------------------- Supplier products

    public function supplierProducts(Request $request)
    {
        $query = SupplierProduct::query()
            ->with(['vendor:id,business_name,status', 'product:id,name,sku,selling_price,status', 'stocks.variant:id,size,colour'])
            ->withSum('stocks as on_hand', 'quantity')->withSum('stocks as reserved', 'reserved_quantity');
        $this->search($query, $request, fn ($q, $like) => $q->whereLike('supplier_sku', $like)
            ->orWhereHas('product', fn ($product) => $product->whereLike('name', $like)->orWhereLike('sku', $like)));
        foreach (['vendor_id', 'product_id'] as $field) {
            if ($request->filled($field)) {
                $query->where($field, (int) $request->query($field));
            }
        }
        if ($request->filled('active')) {
            $query->where('is_active', $request->boolean('active'));
        }
        if ($request->query('stock') === 'low') {
            $query->whereHas('stocks', fn ($q) => $q->whereRaw('quantity - reserved_quantity <= 5'));
        }
        $this->sorted($query, $request, ['created_at', 'supplier_cost', 'priority', 'stock_verified_at']);

        return $this->listing($query, $request, fn ($row) => $this->presentMapping($row));
    }

    public function mapSupplierProduct(Request $request, AuditService $audit)
    {
        $data = $request->validate([
            'vendor_id' => ['required', 'integer', Rule::exists('vendors', 'id')->whereNull('deleted_at')],
            'product_id' => ['required', 'integer', Rule::exists('products', 'id')->whereNull('deleted_at')],
        ] + $this->mappingRules($request, (int) $request->input('vendor_id')));
        if (SupplierProduct::where('vendor_id', $data['vendor_id'])->where('product_id', $data['product_id'])->exists()) {
            throw ValidationException::withMessages(['product_id' => 'This vendor already supplies this product. Edit the existing entry instead.']);
        }

        $mapping = DB::transaction(function () use ($data) {
            $mapping = SupplierProduct::create([
                ...collect($data)->except('stocks')->all(),
                'priority' => $data['priority'] ?? 1,
                'is_active' => $data['is_active'] ?? true,
                'stock_verified_at' => now(),
            ]);
            $this->saveStocks($mapping, $data['stocks'] ?? []);

            return $mapping;
        });
        $audit->log($request, 'supplier_product.mapped', $mapping, null, $mapping->only(['vendor_id', 'product_id', 'supplier_cost']));
        app(ProductOfferService::class)->markSelected($mapping->product_id, $mapping->vendor_id);

        return ApiResponse::success($this->presentMapping($mapping->fresh()), 'Product linked to vendor', [], 201);
    }

    public function updateSupplierProduct(Request $request, SupplierProduct $supplierProduct, AuditService $audit)
    {
        $data = $request->validate($this->mappingRules($request, $supplierProduct->vendor_id, $supplierProduct));
        DB::transaction(function () use ($request, $supplierProduct, $data, $audit) {
            $audit->update($request, 'supplier_product.updated', $supplierProduct, collect($data)->except('stocks')->all());
            if (isset($data['stocks'])) {
                $this->saveStocks($supplierProduct, $data['stocks']);
                $supplierProduct->update(['stock_verified_at' => now()]);
            }
        });

        return ApiResponse::success($this->presentMapping($supplierProduct->fresh()), 'Supplier product saved');
    }

    private function mappingRules(Request $request, int $vendorId, ?SupplierProduct $mapping = null): array
    {
        $required = $mapping ? 'sometimes' : 'required';

        return [
            'supplier_sku' => [$required, 'string', 'max:80', Rule::unique('supplier_products', 'supplier_sku')->where('vendor_id', $vendorId)->ignore($mapping?->id)],
            'supplier_cost' => [$required, 'numeric', 'gt:0', 'max:999999', 'decimal:0,2'],
            'priority' => ['sometimes', 'integer', 'min:1', 'max:99'],
            'is_active' => ['sometimes', 'boolean'],
            'stocks' => ['sometimes', 'array', 'max:100'],
            'stocks.*.product_variant_id' => ['required', 'integer'],
            'stocks.*.quantity' => ['required', 'integer', 'min:0', 'max:1000000'],
        ];
    }

    private function saveStocks(SupplierProduct $mapping, array $stocks): void
    {
        $variants = $mapping->product->variants()->pluck('id');
        foreach ($stocks as $index => $row) {
            if (! $variants->contains($row['product_variant_id'])) {
                throw ValidationException::withMessages(["stocks.$index.quantity" => 'This variant does not belong to the product.']);
            }
            $stock = SupplierVariantStock::where('supplier_product_id', $mapping->id)->where('product_variant_id', $row['product_variant_id'])->lockForUpdate()->first();
            if ($stock && $row['quantity'] < $stock->reserved_quantity) {
                throw ValidationException::withMessages(["stocks.$index.quantity" => $stock->reserved_quantity . ' piece(s) are reserved for orders, so stock cannot be lower than that.']);
            }
            $stock
                ? $stock->update(['quantity' => $row['quantity']])
                : SupplierVariantStock::create(['supplier_product_id' => $mapping->id] + $row);
        }
    }

    private function presentMapping(SupplierProduct $row): array
    {
        $row->loadMissing(['vendor:id,business_name,status', 'product:id,name,sku,selling_price,status', 'stocks.variant:id,size,colour']);

        return [
            ...$row->only(['id', 'vendor_id', 'product_id', 'supplier_sku', 'supplier_cost', 'priority', 'is_active', 'stock_verified_at']),
            'vendor' => $row->vendor?->business_name,
            'vendor_status' => $row->vendor?->status,
            'product' => $row->product?->only(['id', 'name', 'sku', 'selling_price', 'status']),
            'on_hand' => (int) $row->stocks->sum('quantity'),
            'reserved' => (int) $row->stocks->sum('reserved_quantity'),
            'stocks' => $row->stocks->sortBy('id')->values()->map(fn ($stock) => [
                ...$stock->only(['id', 'product_variant_id', 'quantity', 'reserved_quantity']),
                'size' => $stock->variant?->size,
                'colour' => $stock->variant?->colour,
            ]),
        ];
    }

    // ----------------------------------------------------------- Settlements

    public function settlements(Request $request)
    {
        $query = SupplierSettlement::query()->with('vendor:id,business_name')->withCount('items');
        $this->search($query, $request, fn ($q, $like) => $q->whereLike('settlement_number', $like)
            ->orWhereHas('vendor', fn ($vendor) => $vendor->whereLike('business_name', $like)));
        if ($request->filled('status')) {
            $query->where('status', $request->query('status'));
        }
        if ($request->filled('vendor_id')) {
            $query->where('vendor_id', (int) $request->query('vendor_id'));
        }
        $this->dateRange($query, $request);
        $this->sorted($query, $request, ['created_at', 'net_amount', 'period_end']);

        return $this->listing($query, $request, fn ($row) => $this->presentSettlement($row));
    }

    public function settlement(SupplierSettlement $settlement)
    {
        $settlement->load(['vendor:id,business_name', 'items.supplierOrder.shipment'])->loadCount('items');

        return ApiResponse::success([
            ...$this->presentSettlement($settlement),
            'items' => $settlement->items->map(fn ($item) => [
                'id' => $item->id,
                'supplier_order_number' => $item->supplierOrder?->supplier_order_number,
                'delivered_at' => $item->supplierOrder?->shipment?->delivered_at,
                'amount' => $item->amount,
            ]),
        ]);
    }

    public function previewSettlement(Request $request, SettlementService $settlements)
    {
        $data = $this->settlementPeriod($request);
        $orders = $settlements->eligible($data['vendor_id'], $this->startOfDay($data['period_start']), $this->endOfDay($data['period_end']))->get();

        return ApiResponse::success([
            'count' => $orders->count(),
            'gross_amount' => $settlements->total($orders),
            'orders' => $orders->take(100)->map(fn ($order) => [
                ...$order->only(['id', 'supplier_order_number', 'supplier_cost_total']),
                'delivered_at' => $order->shipment?->delivered_at,
            ])->values(),
        ]);
    }

    public function createSettlement(Request $request, SettlementService $settlements, AuditService $audit, NotificationService $notifications)
    {
        $data = $this->settlementPeriod($request) + $request->validate(['adjustment_amount' => ['nullable', 'numeric', 'between:-9999999,9999999', 'decimal:0,2']]);
        $settlement = $settlements->create(
            $data['vendor_id'], $data['period_start'], $data['period_end'],
            $this->startOfDay($data['period_start']), $this->endOfDay($data['period_end']),
            (string) ($data['adjustment_amount'] ?? '0')
        );
        $audit->log($request, 'settlement.created', $settlement, null, $settlement->only(['settlement_number', 'vendor_id', 'net_amount']));
        $notifications->notifyVendorUsers($settlement->vendor_id, 'New settlement', 'Settlement ' . $settlement->settlement_number . ' has been created for you.', ['settlement_number' => $settlement->settlement_number]);

        return ApiResponse::success($this->presentSettlement($settlement->load('vendor')->loadCount('items')), 'Settlement created', [], 201);
    }

    public function updateSettlement(Request $request, SupplierSettlement $settlement, SettlementService $settlements, AuditService $audit, NotificationService $notifications)
    {
        $data = $request->validate(['status' => ['required', 'in:paid,cancelled']]);
        $settlement = $data['status'] === 'paid' ? $settlements->markPaid($settlement) : $settlements->cancel($settlement);
        $audit->log($request, 'settlement.' . $data['status'], $settlement, ['status' => 'pending'], $data);
        $notifications->notifyVendorUsers($settlement->vendor_id, 'Settlement update', 'Settlement ' . $settlement->settlement_number . ' is now ' . $data['status'] . '.', ['settlement_number' => $settlement->settlement_number]);

        return ApiResponse::success($this->presentSettlement($settlement->load('vendor')->loadCount('items')), 'Settlement marked ' . $data['status']);
    }

    private function settlementPeriod(Request $request): array
    {
        $data = $request->validate([
            'vendor_id' => ['required', 'integer', 'exists:vendors,id'],
            'period_start' => ['required', 'date_format:Y-m-d'],
            'period_end' => ['required', 'date_format:Y-m-d', 'after_or_equal:period_start'],
        ]);
        $data['vendor_id'] = (int) $data['vendor_id'];

        return $data;
    }

    private function presentSettlement(SupplierSettlement $row): array
    {
        return [
            ...$row->only(['id', 'settlement_number', 'vendor_id', 'gross_amount', 'adjustment_amount', 'net_amount', 'status', 'paid_at', 'created_at', 'items_count']),
            'period_start' => $row->period_start->toDateString(),
            'period_end' => $row->period_end->toDateString(),
            'vendor' => $row->vendor?->business_name,
        ];
    }
}
