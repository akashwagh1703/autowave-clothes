<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Concerns\ListsRecords;
use App\Http\Controllers\Controller;
use App\Models\ProductVendorOffer;
use App\Models\SupplierProduct;
use App\Models\SupplierVariantStock;
use App\Models\Vendor;
use App\Services\AuditService;
use App\Services\NotificationService;
use App\Services\ProductOfferService;
use App\Support\ApiResponse;
use App\Support\Money;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class VendorOfferController extends Controller
{
    use ListsRecords;

    public function index(Request $request, ProductOfferService $offers)
    {
        $vendor = Vendor::findOrFail($this->vendorId($request));
        $offers->offerPublishedToVendor($vendor);
        $query = ProductVendorOffer::query()->with(['product.media.media', 'product.variants'])
            ->where('vendor_id', $vendor->id)
            ->whereHas('product', fn ($q) => $q->where('status', 'published'));
        $this->search($query, $request, fn ($q, $like) => $q->whereHas('product', fn ($product) => $product->whereLike('name', $like)->orWhereLike('sku', $like)));
        if ($request->filled('status')) {
            $query->where('status', $request->query('status'));
        }
        $this->sorted($query, $request, ['created_at', 'updated_at', 'accepted_at']);

        return $this->listing($query, $request, fn ($offer) => $this->present($offer));
    }

    public function show(Request $request, int $id)
    {
        return ApiResponse::success($this->present($this->owned($request, $id), true));
    }

    public function accept(Request $request, int $id, AuditService $audit, NotificationService $notifications)
    {
        $offer = $this->owned($request, $id);
        abort_unless(in_array($offer->status, ['offered', 'declined'], true), 422, 'This product is already waiting for AutoWave, or you already supply it.');
        $product = $offer->product()->with('variants')->firstOrFail();
        abort_unless($product->status === 'published', 422, 'This product is not available.');
        $data = $request->validate([
            'supplier_sku' => ['required', 'string', 'max:80', Rule::unique('supplier_products', 'supplier_sku')->where('vendor_id', $offer->vendor_id)],
            'supplier_cost' => ['required', 'numeric', 'gt:0', 'max:999999', 'decimal:0,2'],
            'stocks' => ['required', 'array', 'min:1', 'max:100'],
            'stocks.*.product_variant_id' => ['required', 'integer'],
            'stocks.*.quantity' => ['required', 'integer', 'min:0', 'max:1000000'],
        ]);
        if (Money::cmp($data['supplier_cost'], $product->selling_price) > 0) {
            throw ValidationException::withMessages(['supplier_cost' => 'Your cost cannot be higher than the selling price.']);
        }
        $variantIds = $product->variants->pluck('id');
        foreach ($data['stocks'] as $index => $row) {
            if (! $variantIds->contains($row['product_variant_id'])) {
                throw ValidationException::withMessages(["stocks.$index.quantity" => 'This size and colour is not on the product.']);
            }
        }

        DB::transaction(function () use ($offer, $product, $data) {
            $mapping = SupplierProduct::create([
                'vendor_id' => $offer->vendor_id,
                'product_id' => $product->id,
                'supplier_sku' => $data['supplier_sku'],
                'supplier_cost' => $data['supplier_cost'],
                'priority' => 1,
                'is_active' => false,
                'stock_verified_at' => now(),
            ]);
            $sent = collect($data['stocks'])->keyBy('product_variant_id');
            foreach ($product->variants as $variant) {
                SupplierVariantStock::create([
                    'supplier_product_id' => $mapping->id,
                    'product_variant_id' => $variant->id,
                    'quantity' => (int) ($sent[$variant->id]['quantity'] ?? 0),
                    'reserved_quantity' => 0,
                ]);
            }
            $offer->update([
                'status' => 'accepted',
                'supplier_sku' => $data['supplier_sku'],
                'supplier_cost' => $data['supplier_cost'],
                'accepted_at' => now(),
            ]);
        });
        $audit->log($request, 'product_offer.accepted', $offer, ['status' => 'offered'], ['status' => 'accepted']);
        $notifications->notifyAdmins('Vendor accepted a product', $offer->vendor->business_name . ' can supply ' . $product->name . '. Select the vendor before orders can go to them.', [
            'product_id' => $product->id,
        ]);

        return ApiResponse::success($this->present($offer->fresh(['product.media.media', 'product.variants', 'vendor']), true), 'Product accepted. AutoWave will select the vendor.');
    }

    public function decline(Request $request, int $id, AuditService $audit)
    {
        $offer = $this->owned($request, $id);
        abort_unless($offer->status === 'offered', 422, 'Only a new product request can be declined.');
        $offer->update(['status' => 'declined']);
        $audit->log($request, 'product_offer.declined', $offer, ['status' => 'offered'], ['status' => 'declined']);

        return ApiResponse::success($this->present($offer->fresh(['product.media.media', 'product.variants'])), 'Product declined');
    }

    private function present(ProductVendorOffer $offer, bool $detail = false): array
    {
        $offer->loadMissing(['product.media.media', 'product.variants']);
        $product = $offer->product;

        return [
            ...$offer->only(['id', 'status', 'supplier_sku', 'supplier_cost', 'accepted_at', 'selected_at', 'updated_at']),
            'product_id' => $product?->id,
            'name' => $product?->name,
            'sku' => $product?->sku,
            'selling_price' => $product?->selling_price,
            'image_url' => ($product?->media->firstWhere('is_primary', true) ?? $product?->media->first())?->media?->url(),
            'variants' => $detail ? $this->presentVariants($offer, $product) : null,
        ];
    }

    private function presentVariants(ProductVendorOffer $offer, $product)
    {
        $stocks = SupplierProduct::where('vendor_id', $offer->vendor_id)->where('product_id', $offer->product_id)->first()
            ?->stocks()->get()->keyBy('product_variant_id');

        return $product?->variants->map(fn ($variant) => [
            ...$variant->only(['id', 'size', 'colour']),
            'quantity' => (int) ($stocks[$variant->id]->quantity ?? 0),
        ])->values();
    }

    private function owned(Request $request, int $id): ProductVendorOffer
    {
        return ProductVendorOffer::with(['product', 'vendor'])->where('vendor_id', $this->vendorId($request))->findOrFail($id);
    }

    private function vendorId(Request $request): int
    {
        $vendorId = $request->user()->vendorId();
        abort_unless($vendorId, 403, 'Vendor identity could not be resolved.');

        return $vendorId;
    }
}
