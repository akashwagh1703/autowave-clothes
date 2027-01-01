<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Concerns\ListsRecords;
use App\Http\Controllers\Controller;
use App\Models\Category;
use App\Models\Product;
use App\Models\ProductMedia;
use App\Models\ProductVariant;
use App\Models\SupplierProduct;
use App\Models\SupplierVariantStock;
use App\Services\AuditService;
use App\Services\MediaService;
use App\Services\NotificationService;
use App\Support\ApiResponse;
use App\Support\Money;
use App\Support\PricePolicy;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** Vendors submit catalogue products. Only AutoWave can publish them. */
class VendorCatalogueController extends Controller
{
    use ListsRecords;

    private const EDITABLE = ['pending', 'rejected'];

    public function lookups()
    {
        return ApiResponse::success([
            'categories' => Category::where('is_active', true)->orderBy('audience')->orderBy('sort_order')->get(['id', 'name', 'audience', 'parent_id']),
            'price_range' => ['min' => PricePolicy::min(), 'max' => PricePolicy::max()],
        ]);
    }

    public function index(Request $request)
    {
        $query = Product::query()->with(['category:id,name', 'media.media'])->withCount('variants')
            ->where('submitted_by_vendor_id', $this->vendorId($request));
        $this->search($query, $request, fn ($q, $like) => $q->whereLike('name', $like)->orWhereLike('sku', $like));
        if ($request->filled('status')) {
            $query->where('status', $request->query('status'));
        }
        $this->sorted($query, $request, ['name', 'selling_price', 'created_at', 'updated_at', 'submitted_at']);

        return $this->listing($query, $request, fn ($product) => [
            ...$product->only(['id', 'name', 'sku', 'audience', 'selling_price', 'mrp', 'status', 'review_note', 'submitted_at', 'updated_at', 'variants_count']),
            'category' => $product->category?->name,
            'image_url' => ($product->media->firstWhere('is_primary', true) ?? $product->media->first())?->media?->url(),
            'can_edit' => in_array($product->status, self::EDITABLE, true),
        ]);
    }

    public function show(Request $request, Product $product)
    {
        return ApiResponse::success($this->present($this->owned($request, $product)));
    }

    public function store(Request $request, AuditService $audit, NotificationService $notifications)
    {
        $data = $this->productData($request);
        $vendorId = $this->vendorId($request);
        $product = DB::transaction(function () use ($data, $vendorId) {
            $product = Product::create([
                ...collect($data)->except(['variants', 'stocks', 'supplier_sku', 'supplier_cost'])->all(),
                'slug' => $this->uniqueSlug($data['name']),
                'status' => 'pending',
                'submitted_by_vendor_id' => $vendorId,
                'submitted_at' => now(),
                'review_note' => null,
                'is_featured' => false,
                'is_trending' => false,
                'is_new_arrival' => false,
                'is_best_seller' => false,
                'homepage_sort' => 0,
                'collections' => [],
            ]);
            $this->saveVariants($product, $data['variants']);
            $this->saveSupply($product->fresh('variants'), $vendorId, $data);

            return $product;
        });
        $audit->log($request, 'product.submitted', $product, null, $product->only(['name', 'sku', 'selling_price', 'status']));
        $notifications->notifyAdmins('Product waiting for approval', $product->name . ' was submitted by a vendor and needs review before it can be published.', [
            'product_id' => $product->id,
        ]);

        return ApiResponse::success($this->present($product->fresh()), 'Product sent for approval', [], 201);
    }

    public function update(Request $request, Product $product, AuditService $audit)
    {
        $product = $this->owned($request, $product);
        $this->assertEditable($product);
        $data = $this->productData($request, $product);
        DB::transaction(function () use ($request, $product, $data, $audit) {
            $audit->update($request, 'product.submission_updated', $product, collect($data)->except(['variants', 'stocks', 'supplier_sku', 'supplier_cost'])->all());
            $this->saveVariants($product, $data['variants'] ?? []);
            $this->saveSupply($product->fresh('variants'), $this->vendorId($request), $data, true);
        });

        return ApiResponse::success($this->present($product->fresh()), 'Product saved');
    }

    public function resubmit(Request $request, Product $product, AuditService $audit, NotificationService $notifications)
    {
        $product = $this->owned($request, $product);
        abort_unless($product->status === 'rejected', 422, 'Only a rejected product can be sent again.');
        $product->update(['status' => 'pending', 'submitted_at' => now(), 'review_note' => null]);
        $audit->log($request, 'product.resubmitted', $product, ['status' => 'rejected'], ['status' => 'pending']);
        $notifications->notifyAdmins('Product sent again', $product->name . ' was updated by a vendor and is waiting for approval.', [
            'product_id' => $product->id,
        ]);

        return ApiResponse::success($this->present($product->fresh()), 'Product sent for approval');
    }

    public function attachMedia(Request $request, Product $product, MediaService $media, AuditService $audit)
    {
        $product = $this->owned($request, $product);
        $this->assertEditable($product);
        $request->validate(['file' => ['required', 'file', 'mimes:jpg,jpeg,png,webp,avif,mp4', 'max:15360']]);
        $asset = $media->upload($request->file('file'), 'products', $request->user()->id, 'public');
        $isVideo = str_starts_with($asset->mime_type, 'video/');
        $product->media()->create([
            'media_id' => $asset->id,
            'kind' => $isVideo ? 'video' : 'image',
            'sort_order' => (int) ProductMedia::where('product_id', $product->id)->max('sort_order') + 1,
            'is_primary' => ! $isVideo && ! $product->media()->where('is_primary', true)->exists(),
        ]);
        $audit->log($request, 'product.media_added', $product);

        return ApiResponse::success($this->presentMedia($product), 'Media uploaded', [], 201);
    }

    public function primaryMedia(Request $request, Product $product, int $mediaId, AuditService $audit)
    {
        $product = $this->owned($request, $product);
        $this->assertEditable($product);
        $item = $product->media()->where('kind', 'image')->findOrFail($mediaId);
        DB::transaction(function () use ($product, $item) {
            ProductMedia::where('product_id', $product->id)->update(['is_primary' => false]);
            $item->update(['is_primary' => true]);
        });
        $audit->log($request, 'product.primary_image', $product);

        return ApiResponse::success($this->presentMedia($product), 'Main image updated');
    }

    public function deleteMedia(Request $request, Product $product, int $mediaId, AuditService $audit)
    {
        $product = $this->owned($request, $product);
        $this->assertEditable($product);
        DB::transaction(function () use ($product, $mediaId) {
            $item = $product->media()->findOrFail($mediaId);
            $wasPrimary = $item->is_primary;
            $item->delete();
            if ($wasPrimary) {
                $product->media()->where('kind', 'image')->first()?->update(['is_primary' => true]);
            }
        });
        $audit->log($request, 'product.media_removed', $product);

        return ApiResponse::success($this->presentMedia($product), 'Media removed');
    }

    private function productData(Request $request, ?Product $product = null): array
    {
        $required = $product ? 'sometimes' : 'required';
        $data = $request->validate([
            'category_id' => [$required, 'integer', 'exists:categories,id'],
            'name' => [$required, 'string', 'min:3', 'max:180'],
            'sku' => [$required, 'string', 'max:60', 'regex:/^[A-Za-z0-9\-_]+$/', Rule::unique('products', 'sku')->ignore($product?->id)],
            'audience' => [$required, 'in:women,girls,kids'],
            'short_description' => ['nullable', 'string', 'max:500'],
            'description' => ['nullable', 'string', 'max:5000'],
            'fabric' => ['nullable', 'string', 'max:180'],
            'print_name' => ['nullable', 'string', 'max:80'],
            'wash_care' => ['nullable', 'string', 'max:250'],
            'shipping_info' => ['nullable', 'string', 'max:250'],
            'mrp' => [$required, 'numeric', 'min:0', 'max:999999'],
            'selling_price' => [$required, 'numeric', 'min:0', 'max:999999'],
            'return_eligible' => ['boolean'],
            'exchange_eligible' => ['boolean'],
            'supplier_sku' => [$required, 'string', 'max:80'],
            'supplier_cost' => [$required, 'numeric', 'gt:0', 'max:999999', 'decimal:0,2'],
            'variants' => [$required, 'array', 'min:1', 'max:100'],
            'variants.*.id' => ['nullable', 'integer'],
            'variants.*.size' => ['required', 'string', 'max:30'],
            'variants.*.colour' => ['required', 'string', 'max:40'],
            'variants.*.colour_hex' => ['nullable', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'variants.*.selling_price' => ['nullable', 'numeric'],
            'variants.*.mrp' => ['nullable', 'numeric'],
            'stocks' => [$required, 'array', 'min:1', 'max:100'],
            'stocks.*.size' => ['required', 'string', 'max:30'],
            'stocks.*.colour' => ['required', 'string', 'max:40'],
            'stocks.*.quantity' => ['required', 'integer', 'min:0', 'max:1000000'],
        ], [
            'sku.regex' => 'Use only letters, numbers, dashes and underscores in the SKU.',
            'variants.*.size.required' => 'Enter a size.',
            'variants.*.colour.required' => 'Enter a colour.',
            'variants.*.colour_hex.regex' => 'Choose a valid colour.',
        ]);
        if ($request->has('status')) {
            throw ValidationException::withMessages(['status' => 'Only AutoWave can publish or change the store status of a product.']);
        }

        $audience = $data['audience'] ?? $product?->audience;
        $categoryId = $data['category_id'] ?? $product?->category_id;
        if ($categoryId && $audience) {
            $category = Category::find($categoryId);
            if (! $category || ! $category->is_active || $category->audience !== $audience) {
                throw ValidationException::withMessages(['category_id' => 'Choose a category for this audience.']);
            }
        }

        $price = $data['selling_price'] ?? $product?->selling_price;
        $mrp = $data['mrp'] ?? $product?->mrp;
        PricePolicy::assertPublishable($price, $mrp, 'draft');
        if (isset($data['supplier_cost']) && Money::cmp($data['supplier_cost'], $price) > 0) {
            throw ValidationException::withMessages(['supplier_cost' => 'Your cost cannot be higher than the selling price.']);
        }

        $seen = [];
        foreach ($data['variants'] ?? [] as $index => $variant) {
            $key = Str::lower(trim($variant['size']) . '|' . trim($variant['colour']));
            if (isset($seen[$key])) {
                throw ValidationException::withMessages(["variants.$index.size" => 'This size and colour is listed twice.']);
            }
            $seen[$key] = true;
            $variantPrice = $variant['selling_price'] ?? $price;
            PricePolicy::assertSellingPrice($variantPrice, "variants.$index.selling_price");
            if (Money::cmp($variant['mrp'] ?? $mrp, $variantPrice) < 0) {
                throw ValidationException::withMessages(["variants.$index.mrp" => 'Original price cannot be lower than the selling price.']);
            }
        }
        foreach ($data['stocks'] ?? [] as $index => $stock) {
            $key = Str::lower(trim($stock['size']) . '|' . trim($stock['colour']));
            if (! isset($seen[$key]) && isset($data['variants'])) {
                throw ValidationException::withMessages(["stocks.$index.size" => 'Stock must match a size and colour on this product.']);
            }
        }

        return $data;
    }

    private function saveVariants(Product $product, array $rows): void
    {
        $existing = $product->variants()->get()->keyBy('id');
        foreach ($rows as $index => $row) {
            $current = isset($row['id']) ? $existing->get($row['id']) : null;
            if (isset($row['id']) && ! $current) {
                throw ValidationException::withMessages(["variants.$index.size" => 'This variant does not belong to the product.']);
            }
            $size = trim($row['size']);
            $colour = trim($row['colour']);
            $values = [
                'size' => $size,
                'colour' => $colour,
                'colour_hex' => $row['colour_hex'] ?? null,
                'mrp' => $row['mrp'] ?? $product->mrp,
                'selling_price' => $row['selling_price'] ?? $product->selling_price,
                'is_active' => true,
            ];
            if ($current) {
                $current->update($values);
                continue;
            }
            $sku = Str::upper($product->sku . '-' . Str::slug($size) . '-' . Str::slug($colour));
            if (ProductVariant::where('sku', $sku)->exists()) {
                $sku .= '-' . Str::upper(Str::random(3));
            }
            $product->variants()->create($values + ['sku' => $sku]);
        }
    }

    private function saveSupply(Product $product, int $vendorId, array $data, bool $partial = false): void
    {
        $mapping = SupplierProduct::firstOrNew(['vendor_id' => $vendorId, 'product_id' => $product->id]);
        if (isset($data['supplier_sku'])) {
            $clash = SupplierProduct::where('vendor_id', $vendorId)->where('supplier_sku', $data['supplier_sku'])
                ->when($mapping->id, fn ($q) => $q->where('id', '!=', $mapping->id))->exists();
            if ($clash) {
                throw ValidationException::withMessages(['supplier_sku' => 'You already use this vendor SKU.']);
            }
            $mapping->supplier_sku = $data['supplier_sku'];
        }
        if (isset($data['supplier_cost'])) {
            $mapping->supplier_cost = $data['supplier_cost'];
        }
        if (! $mapping->exists && (! $mapping->supplier_sku || ! $mapping->supplier_cost)) {
            return;
        }
        $mapping->priority = $mapping->priority ?: 1;
        $mapping->is_active = true;
        $mapping->stock_verified_at = now();
        $mapping->save();

        $variants = $product->variants()->get();
        foreach ($variants as $variant) {
            SupplierVariantStock::firstOrCreate(
                ['supplier_product_id' => $mapping->id, 'product_variant_id' => $variant->id],
                ['quantity' => 0, 'reserved_quantity' => 0],
            );
        }
        foreach ($data['stocks'] ?? [] as $index => $row) {
            $variant = $variants->first(fn ($item) => strcasecmp($item->size, trim($row['size'])) === 0 && strcasecmp($item->colour, trim($row['colour'])) === 0);
            if (! $variant) {
                throw ValidationException::withMessages(["stocks.$index.size" => 'This size and colour is not on the product.']);
            }
            $stock = SupplierVariantStock::where('supplier_product_id', $mapping->id)->where('product_variant_id', $variant->id)->first();
            if ($row['quantity'] < $stock->reserved_quantity) {
                throw ValidationException::withMessages(["stocks.$index.quantity" => $stock->reserved_quantity . ' piece(s) are reserved for orders, so stock cannot be lower than that.']);
            }
            $stock->update(['quantity' => $row['quantity']]);
        }
        unset($partial);
    }

    private function present(Product $product): array
    {
        $product->load(['category:id,name', 'variants' => fn ($q) => $q->orderBy('id'), 'media.media']);
        $mapping = SupplierProduct::with('stocks')->where('product_id', $product->id)->where('vendor_id', $product->submitted_by_vendor_id)->first();
        $stocks = $mapping?->stocks->keyBy('product_variant_id') ?? collect();

        return [
            ...$product->only([
                'id', 'category_id', 'name', 'sku', 'audience', 'short_description', 'description', 'fabric', 'print_name',
                'wash_care', 'shipping_info', 'mrp', 'selling_price', 'status', 'return_eligible', 'exchange_eligible',
                'review_note', 'submitted_at', 'updated_at',
            ]),
            'category' => $product->category?->name,
            'can_edit' => in_array($product->status, self::EDITABLE, true),
            'supplier_sku' => $mapping?->supplier_sku,
            'supplier_cost' => $mapping?->supplier_cost,
            'variants' => $product->variants->map(fn ($variant) => [
                ...$variant->only(['id', 'sku', 'size', 'colour', 'colour_hex']),
                'selling_price' => Money::cmp($variant->selling_price, $product->selling_price) === 0 ? null : $variant->selling_price,
                'mrp' => Money::cmp($variant->mrp, $product->mrp) === 0 ? null : $variant->mrp,
                'quantity' => (int) ($stocks[$variant->id]->quantity ?? 0),
            ]),
            'media' => $this->presentMedia($product),
        ];
    }

    private function presentMedia(Product $product)
    {
        return $product->media()->with('media')->orderBy('id')->get()->map(fn ($item) => [
            'id' => $item->id,
            'kind' => $item->kind,
            'is_primary' => $item->is_primary,
            'url' => $item->media?->url(),
        ]);
    }

    private function uniqueSlug(string $name): string
    {
        $base = Str::slug($name) ?: 'item';

        return Product::withTrashed()->where('slug', $base)->exists() ? $base . '-' . Str::lower(Str::random(4)) : $base;
    }

    private function owned(Request $request, Product $product): Product
    {
        abort_unless((int) $product->submitted_by_vendor_id === $this->vendorId($request), 404);

        return $product;
    }

    private function assertEditable(Product $product): void
    {
        if (! in_array($product->status, self::EDITABLE, true)) {
            throw ValidationException::withMessages(['status' => 'This product is with AutoWave now. Ask them to change it, or update stock from Products and stock.']);
        }
    }

    private function vendorId(Request $request): int
    {
        $vendorId = $request->user()->vendorId();
        abort_unless($vendorId, 403, 'Vendor identity could not be resolved.');

        return $vendorId;
    }
}
