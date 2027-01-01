<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Concerns\ListsRecords;
use App\Http\Controllers\Controller;
use App\Models\Category;
use App\Models\Coupon;
use App\Models\Product;
use App\Models\ProductMedia;
use App\Models\ProductVariant;
use App\Models\ProductVendorOffer;
use App\Models\Review;
use App\Models\SupplierProduct;
use App\Models\SupplierVariantStock;
use App\Services\AuditService;
use App\Services\MediaService;
use App\Services\NotificationService;
use App\Services\ProductOfferService;
use App\Support\ApiResponse;
use App\Support\Money;
use App\Support\PricePolicy;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class CatalogueController extends Controller
{
    use ListsRecords;

    // ------------------------------------------------------------ Categories

    public function categories(Request $request)
    {
        $query = Category::query()->with(['parent:id,name', 'media'])->withCount(['products', 'children']);
        $this->search($query, $request, fn ($q, $like) => $q->whereLike('name', $like)->orWhereLike('slug', $like));
        if ($request->filled('audience')) {
            $query->where('audience', $request->query('audience'));
        }
        if ($request->filled('active')) {
            $query->where('is_active', $request->boolean('active'));
        }
        if (! $request->filled('sort')) {
            // Each main category, followed by its subcategories.
            $query->orderByRaw('COALESCE(parent_id, id)')->orderByRaw('CASE WHEN parent_id IS NULL THEN 0 ELSE 1 END');
        }
        $this->sorted($query, $request, ['name', 'sort_order', 'products_count', 'created_at'], 'sort_order', 'asc');

        return $this->listing($query, $request, fn ($category) => $this->presentCategory($category));
    }

    public function storeCategory(Request $request, AuditService $audit)
    {
        $data = $this->categoryData($request);
        $data['slug'] = $this->uniqueSlug(Category::class, $data['name']);
        $category = Category::create($data);
        $audit->log($request, 'category.created', $category, null, ['name' => $category->name]);

        return ApiResponse::success($this->presentCategory($category), 'Category created', [], 201);
    }

    public function updateCategory(Request $request, Category $category, AuditService $audit)
    {
        $audit->update($request, 'category.updated', $category, $this->categoryData($request, $category));

        return ApiResponse::success($this->presentCategory($category->fresh('media')), 'Category updated');
    }

    public function deleteCategory(Request $request, Category $category, AuditService $audit)
    {
        // Archived and soft-deleted products still point at their category.
        if (Product::withTrashed()->where('category_id', $category->id)->exists() || $category->children()->exists()) {
            throw ValidationException::withMessages(['category' => 'This category has products or sub-categories. Move them first, or hide the category instead.']);
        }
        $audit->log($request, 'category.deleted', $category, ['name' => $category->name]);
        $category->delete();

        return ApiResponse::success(null, 'Category deleted');
    }

    private function categoryData(Request $request, ?Category $category = null): array
    {
        $required = $category ? 'sometimes' : 'required';
        $data = $request->validate([
            'name' => [$required, 'string', 'min:2', 'max:120'],
            'audience' => [$required, 'in:women,girls,kids'],
            'parent_id' => ['nullable', 'integer', 'exists:categories,id'],
            'description' => ['nullable', 'string', 'max:500'],
            'image_media_id' => ['nullable', 'integer', 'exists:media_assets,id'],
            'sort_order' => ['nullable', 'integer', 'min:0', 'max:9999'],
            'is_active' => ['boolean'],
        ]);
        if (array_key_exists('sort_order', $data)) {
            $data['sort_order'] ??= 0;
        }

        // The storefront menu shows two levels: a main category and its children.
        if (! empty($data['parent_id'])) {
            $parent = Category::find($data['parent_id']);
            if ($category && ($parent->id === $category->id || $category->children()->exists())) {
                throw ValidationException::withMessages(['parent_id' => 'A category that has sub-categories must stay a main category.']);
            }
            if ($parent->parent_id) {
                throw ValidationException::withMessages(['parent_id' => 'Choose a main category as the parent.']);
            }
            if ($parent->audience !== ($data['audience'] ?? $category?->audience)) {
                throw ValidationException::withMessages(['parent_id' => 'The parent category must be for the same audience.']);
            }
        }

        return $data;
    }

    private function presentCategory(Category $category): array
    {
        return [
            ...$category->only(['id', 'name', 'slug', 'audience', 'description', 'parent_id', 'image_media_id', 'sort_order', 'is_active', 'products_count', 'children_count']),
            'parent_name' => $category->parent?->name,
            'image_url' => $category->media?->url(),
        ];
    }

    // -------------------------------------------------------------- Products

    public function products(Request $request)
    {
        $query = Product::query()->with(['category:id,name', 'media.media', 'submittedBy:id,business_name'])->withCount('variants');
        $query->addSelect(['stock' => $this->stockQuery()]);
        $this->search($query, $request, fn ($q, $like) => $q->whereLike('name', $like)->orWhereLike('sku', $like));
        foreach (['status', 'audience', 'category_id'] as $field) {
            if ($request->filled($field)) {
                $query->where($field, $request->query($field));
            }
        }
        if (in_array($request->query('flag'), ['is_featured', 'is_trending', 'is_new_arrival', 'is_best_seller'], true)) {
            $query->where($request->query('flag'), true);
        }
        match ($request->query('stock')) {
            'out' => $query->where($this->stockQuery(), '<=', 0),
            'low' => $query->where($this->stockQuery(), '>', 0)->where($this->stockQuery(), '<=', 10),
            'in' => $query->where($this->stockQuery(), '>', 0),
            default => null,
        };
        if ($request->query('offers') === 'accepted') {
            $query->whereHas('vendorOffers', fn ($offer) => $offer->where('status', 'accepted'));
        }
        $this->sorted($query, $request, ['name', 'selling_price', 'created_at', 'updated_at', 'homepage_sort', 'stock']);

        return $this->listing($query, $request, fn ($product) => [
            ...$product->only(['id', 'name', 'slug', 'sku', 'audience', 'mrp', 'selling_price', 'status', 'is_featured', 'is_trending', 'is_new_arrival', 'is_best_seller', 'variants_count', 'updated_at', 'submitted_at', 'review_note']),
            'category' => $product->category?->name,
            'submitted_by' => $product->submittedBy?->business_name,
            'stock' => (int) $product->stock,
            'image_url' => ($product->media->firstWhere('is_primary', true) ?? $product->media->first())?->media?->url(),
        ]);
    }

    public function product(Product $product)
    {
        return ApiResponse::success($this->presentProduct($product));
    }

    public function storeProduct(Request $request, AuditService $audit, ProductOfferService $offers)
    {
        $data = $this->productData($request);
        $product = DB::transaction(function () use ($data) {
            $product = Product::create([
                ...collect($data)->except('variants')->all(),
                'slug' => $this->uniqueSlug(Product::class, $data['name']),
            ]);
            $this->saveVariants($product, $data['variants'], null);

            return $product;
        });
        $audit->log($request, 'product.created', $product, null, $product->only(['name', 'sku', 'selling_price', 'status']));
        $offers->offerProduct($product->fresh());

        return ApiResponse::success($this->presentProduct($product->fresh()), 'Product created', [], 201);
    }

    public function updateProduct(Request $request, Product $product, AuditService $audit, NotificationService $notifications, ProductOfferService $offers)
    {
        $data = $this->productData($request, $product);
        $wasPublished = $product->status === 'published';
        DB::transaction(function () use ($request, $product, $data, $audit) {
            $before = $product->only(['selling_price', 'mrp']);
            $payload = collect($data)->except('variants')->all();
            if (($payload['status'] ?? $product->status) === 'published') {
                $payload['review_note'] = null;
            }
            $audit->update($request, 'product.updated', $product, $payload);
            $this->saveVariants($product, $data['variants'] ?? [], $before);
        });
        $product->refresh();
        if (! $wasPublished && $product->status === 'published') {
            $offers->offerProduct($product);
            if ($product->submitted_by_vendor_id) {
                $notifications->notifyVendorUsers($product->submitted_by_vendor_id, 'Product published', $product->name . ' is now on the AutoWave Clothes store.', [
                    'product_id' => $product->id,
                ]);
            }
        }

        return ApiResponse::success($this->presentProduct($product->fresh()), 'Product saved');
    }

    public function selectVendorOffer(Request $request, Product $product, ProductVendorOffer $offer, AuditService $audit, ProductOfferService $offers)
    {
        abort_unless((int) $offer->product_id === (int) $product->id, 404);
        abort_unless($offer->status === 'accepted', 422, 'Select a vendor only after they accept this product.');
        $mapping = SupplierProduct::where('product_id', $product->id)->where('vendor_id', $offer->vendor_id)->firstOrFail();
        DB::transaction(function () use ($mapping, $offers, $product, $offer) {
            $mapping->update(['is_active' => true, 'stock_verified_at' => now()]);
            $offers->markSelected($product->id, $offer->vendor_id);
        });
        $audit->log($request, 'product_offer.selected', $offer, ['status' => 'accepted'], ['status' => 'selected', 'vendor_id' => $offer->vendor_id]);
        app(NotificationService::class)->notifyVendorUsers($offer->vendor_id, 'You were selected to supply a product', $product->name . ' is now linked to you. Keep the stock up to date.', [
            'product_id' => $product->id,
        ]);

        return ApiResponse::success($this->presentProduct($product->fresh()), 'Vendor selected for this product');
    }

    public function rejectProduct(Request $request, Product $product, AuditService $audit, NotificationService $notifications)
    {
        $data = $request->validate([
            'review_note' => ['required', 'string', 'min:3', 'max:500'],
        ]);
        abort_unless(in_array($product->status, ['pending', 'rejected'], true), 422, 'Only a product waiting for approval can be sent back to the vendor.');
        $before = $product->only(['status', 'review_note']);
        $product->update(['status' => 'rejected', 'review_note' => $data['review_note']]);
        $audit->log($request, 'product.rejected', $product, $before, $product->only(['status', 'review_note']));
        if ($product->submitted_by_vendor_id) {
            $notifications->notifyVendorUsers($product->submitted_by_vendor_id, 'Product needs changes', $product->name . ' was not approved. ' . $data['review_note'], [
                'product_id' => $product->id,
            ]);
        }

        return ApiResponse::success($this->presentProduct($product->fresh()), 'Product sent back to the vendor');
    }

    public function bulkProducts(Request $request, AuditService $audit, NotificationService $notifications, ProductOfferService $offers)
    {
        $data = $request->validate([
            'ids' => ['required', 'array', 'min:1', 'max:100'],
            'ids.*' => ['integer'],
            'status' => ['required', 'in:draft,published,archived'],
        ]);
        $products = Product::whereIn('id', $data['ids'])->get();
        if ($data['status'] === 'published') {
            foreach ($products as $product) {
                PricePolicy::assertPublishable($product->selling_price, $product->mrp, 'published');
            }
        }
        $count = Product::whereIn('id', $data['ids'])->update([
            'status' => $data['status'],
            ...($data['status'] === 'published' ? ['review_note' => null] : []),
        ]);
        $audit->log($request, 'product.bulk_status', null, null, ['ids' => $data['ids'], 'status' => $data['status']]);
        if ($data['status'] === 'published') {
            foreach ($products as $product) {
                if ($product->status !== 'published') {
                    $offers->offerProduct($product->fresh());
                }
                if ($product->status !== 'published' && $product->submitted_by_vendor_id) {
                    $notifications->notifyVendorUsers($product->submitted_by_vendor_id, 'Product published', $product->name . ' is now on the AutoWave Clothes store.', [
                        'product_id' => $product->id,
                    ]);
                }
            }
        }

        return ApiResponse::success(['updated' => $count], $count . ' product(s) updated');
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
            'status' => [$required, 'in:draft,pending,rejected,published,archived'],
            'is_featured' => ['boolean'],
            'is_trending' => ['boolean'],
            'is_new_arrival' => ['boolean'],
            'is_best_seller' => ['boolean'],
            'return_eligible' => ['boolean'],
            'exchange_eligible' => ['boolean'],
            'homepage_sort' => ['nullable', 'integer', 'min:0', 'max:9999'],
            'seo_title' => ['nullable', 'string', 'max:180'],
            'seo_description' => ['nullable', 'string', 'max:320'],
            'collections' => ['nullable', 'array', 'max:20'],
            'collections.*' => ['string', 'max:40'],
            'variants' => [$required, 'array', 'min:1', 'max:100'],
            'variants.*.id' => ['nullable', 'integer'],
            'variants.*.size' => ['required', 'string', 'max:30'],
            'variants.*.colour' => ['required', 'string', 'max:40'],
            'variants.*.colour_hex' => ['nullable', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'variants.*.selling_price' => ['nullable', 'numeric'],
            'variants.*.mrp' => ['nullable', 'numeric'],
            'variants.*.is_active' => ['boolean'],
        ], [
            'sku.regex' => 'Use only letters, numbers, dashes and underscores in the SKU.',
            'variants.*.size.required' => 'Enter a size.',
            'variants.*.colour.required' => 'Enter a colour.',
            'variants.*.colour_hex.regex' => 'Choose a valid colour.',
        ]);
        if (array_key_exists('homepage_sort', $data)) {
            $data['homepage_sort'] ??= 0;
        }

        $price = $data['selling_price'] ?? $product?->selling_price;
        $mrp = $data['mrp'] ?? $product?->mrp;
        PricePolicy::assertPublishable($price, $mrp, $data['status'] ?? $product?->status ?? 'draft');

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

        return $data;
    }

    /**
     * Checkout charges the variant price, so variants without their own price
     * must always follow the product price.
     */
    private function saveVariants(Product $product, array $rows, ?array $before): void
    {
        $existing = $product->variants()->get()->keyBy('id');
        $sent = collect($rows)->pluck('id')->filter()->all();

        foreach ($rows as $index => $row) {
            $current = isset($row['id']) ? $existing->get($row['id']) : null;
            if (isset($row['id']) && ! $current) {
                throw ValidationException::withMessages(["variants.$index.size" => 'This variant does not belong to the product.']);
            }
            $size = trim($row['size']);
            $colour = trim($row['colour']);
            $clash = $existing->first(fn ($item) => $item->id !== $current?->id
                && ! in_array($item->id, $sent, true)
                && strcasecmp($item->size, $size) === 0 && strcasecmp($item->colour, $colour) === 0);
            if ($clash) {
                throw ValidationException::withMessages(["variants.$index.size" => 'This size and colour already exists.']);
            }

            $values = [
                'size' => $size,
                'colour' => $colour,
                'colour_hex' => $row['colour_hex'] ?? null,
                'mrp' => $row['mrp'] ?? $product->mrp,
                'selling_price' => $row['selling_price'] ?? $product->selling_price,
                'is_active' => $row['is_active'] ?? true,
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

        if ($before) {
            foreach ($existing->except($sent) as $variant) {
                $variant->update([
                    'selling_price' => Money::cmp($variant->selling_price, $before['selling_price']) === 0 ? $product->selling_price : $variant->selling_price,
                    'mrp' => Money::cmp($variant->mrp, $before['mrp']) === 0 ? $product->mrp : $variant->mrp,
                ]);
            }
        }
    }

    private function presentProduct(Product $product): array
    {
        $product->load(['category:id,name', 'variants' => fn ($q) => $q->orderBy('id'), 'variants.stocks.supplierProduct', 'media.media', 'supplierProducts.vendor:id,business_name', 'submittedBy:id,business_name', 'vendorOffers.vendor:id,business_name']);

        return [
            ...$product->only([
                'id', 'category_id', 'name', 'slug', 'sku', 'audience', 'short_description', 'description', 'fabric', 'print_name',
                'wash_care', 'shipping_info', 'mrp', 'selling_price', 'status', 'is_featured', 'is_trending', 'is_new_arrival',
                'is_best_seller', 'return_eligible', 'exchange_eligible', 'homepage_sort', 'seo_title', 'seo_description', 'updated_at',
                'submitted_by_vendor_id', 'submitted_at', 'review_note',
            ]),
            'submitted_by' => $product->submittedBy?->business_name,
            'collections' => $product->collections ?? [],
            'variants' => $product->variants->map(fn ($variant) => [
                ...$variant->only(['id', 'sku', 'size', 'colour', 'colour_hex', 'is_active']),
                // null means "same as the product price"
                'selling_price' => Money::cmp($variant->selling_price, $product->selling_price) === 0 ? null : $variant->selling_price,
                'mrp' => Money::cmp($variant->mrp, $product->mrp) === 0 ? null : $variant->mrp,
                'stock' => $variant->stocks->filter(fn ($stock) => $stock->supplierProduct?->is_active)->sum(fn ($stock) => $stock->available()),
            ]),
            'media' => $this->presentMedia($product),
            'suppliers' => $product->supplierProducts->map(fn ($row) => [
                'id' => $row->id,
                'vendor_id' => $row->vendor_id,
                'vendor' => $row->vendor?->business_name,
                'supplier_cost' => $row->supplier_cost,
                'priority' => $row->priority,
                'is_active' => $row->is_active,
            ]),
            'offers' => $product->vendorOffers->sortBy('id')->values()->map(fn ($offer) => [
                'id' => $offer->id,
                'vendor_id' => $offer->vendor_id,
                'vendor' => $offer->vendor?->business_name,
                'status' => $offer->status,
                'supplier_sku' => $offer->supplier_sku,
                'supplier_cost' => $offer->supplier_cost,
                'accepted_at' => $offer->accepted_at,
            ]),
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

    /** Pieces that active suppliers can still ship. */
    private function stockQuery()
    {
        return SupplierVariantStock::query()
            ->join('supplier_products', 'supplier_products.id', '=', 'supplier_variant_stock.supplier_product_id')
            ->join('vendors', 'vendors.id', '=', 'supplier_products.vendor_id')
            ->whereColumn('supplier_products.product_id', 'products.id')
            ->where('supplier_products.is_active', true)
            ->where('vendors.status', 'active')
            ->selectRaw('COALESCE(SUM(supplier_variant_stock.quantity - supplier_variant_stock.reserved_quantity), 0)');
    }

    // --------------------------------------------------------- Product media

    public function attachMedia(Request $request, Product $product, MediaService $media, AuditService $audit)
    {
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

    // ---------------------------------------------------------------- Import

    public function importTemplate()
    {
        $category = Category::where('is_active', true)->orderBy('id')->first();

        return $this->csv('product-import-template.csv', ['name', 'sku', 'audience', 'category_id', 'mrp', 'selling_price', 'size', 'colour', 'status'], [
            ['Cotton Night Suit', 'AW9001', $category?->audience ?? 'women', $category?->id ?? 1, 999, 799, 'M', 'Ivory', 'draft'],
            ['Cotton Night Suit', 'AW9001', $category?->audience ?? 'women', $category?->id ?? 1, 999, 799, 'L', 'Ivory', 'draft'],
        ]);
    }

    /** One row per variant; rows that share a SKU become one product. Nothing is saved if any row is wrong. */
    public function importProducts(Request $request, AuditService $audit, ProductOfferService $offers)
    {
        $request->validate(['file' => ['required', 'file', 'mimes:csv,txt', 'max:2048']]);
        $handle = fopen($request->file('file')->getRealPath(), 'r');
        $header = array_map(fn ($name) => Str::lower(trim((string) preg_replace('/^\xEF\xBB\xBF/', '', (string) $name))), fgetcsv($handle, null, ',', '"', '') ?: []);
        $missing = array_diff(['name', 'sku', 'audience', 'category_id', 'mrp', 'selling_price', 'size', 'colour'], $header);
        if ($missing) {
            fclose($handle);
            throw ValidationException::withMessages(['file' => 'Missing column(s): ' . implode(', ', $missing) . '. Download the template and try again.']);
        }

        $errors = [];
        $products = [];
        $line = 1;
        while (($row = fgetcsv($handle, null, ',', '"', '')) !== false) {
            $line++;
            if ($row === [null] || trim(implode('', $row)) === '') {
                continue;
            }
            if (count($row) !== count($header)) {
                $errors[] = ['row' => $line, 'error' => 'This row has ' . count($row) . ' columns instead of ' . count($header) . '.'];
                continue;
            }
            $data = array_map('trim', array_combine($header, $row));
            $data['status'] = ($data['status'] ?? '') ?: 'draft';
            $validator = validator($data, [
                'name' => ['required', 'string', 'min:3', 'max:180'],
                'sku' => ['required', 'string', 'max:60', 'regex:/^[A-Za-z0-9\-_]+$/'],
                'audience' => ['required', 'in:women,girls,kids'],
                'category_id' => ['required', 'integer'],
                'mrp' => ['required', 'numeric'],
                'selling_price' => ['required', 'numeric'],
                'size' => ['required', 'max:30'],
                'colour' => ['required', 'max:40'],
                'status' => ['in:draft,published,archived'],
            ]);
            if ($validator->fails()) {
                $errors[] = ['row' => $line, 'error' => $validator->errors()->first()];
                continue;
            }
            try {
                PricePolicy::assertPublishable($data['selling_price'], $data['mrp'], $data['status']);
            } catch (ValidationException $e) {
                $errors[] = ['row' => $line, 'error' => collect($e->errors())->flatten()->first()];
                continue;
            }
            $sku = Str::upper($data['sku']);
            $variantKey = Str::lower($data['size'] . '|' . $data['colour']);
            if (isset($products[$sku]['variants'][$variantKey])) {
                $errors[] = ['row' => $line, 'error' => "Size {$data['size']} / {$data['colour']} is repeated for SKU {$data['sku']}."];
                continue;
            }
            $products[$sku]['row'] ??= $line;
            $products[$sku]['product'] ??= $data;
            $products[$sku]['variants'][$variantKey] = $data;
            if (count($products) > 1000) {
                $errors[] = ['row' => $line, 'error' => 'Import up to 1,000 products at a time.'];
                break;
            }
        }
        fclose($handle);

        $categories = Category::pluck('id')->flip();
        $taken = Product::withTrashed()->whereIn(DB::raw('UPPER(sku)'), array_map('strval', array_keys($products)))->pluck('sku')->map(fn ($sku) => Str::upper($sku))->flip();
        foreach ($products as $sku => $entry) {
            if (isset($taken[$sku])) {
                $errors[] = ['row' => $entry['row'], 'error' => 'SKU ' . $entry['product']['sku'] . ' already exists.'];
            }
            if (! isset($categories[(int) $entry['product']['category_id']])) {
                $errors[] = ['row' => $entry['row'], 'error' => 'Category ' . $entry['product']['category_id'] . ' does not exist.'];
            }
        }
        if ($errors) {
            return ApiResponse::error('Nothing was imported. Fix the rows below and upload the file again.', 422, collect($errors)->sortBy('row')->take(100)->values());
        }
        if (! $products) {
            throw ValidationException::withMessages(['file' => 'The file has no product rows.']);
        }

        $created = [];
        DB::transaction(function () use ($products, &$created) {
            foreach ($products as $entry) {
                $product = Product::create([
                    ...collect($entry['product'])->only(['name', 'sku', 'audience', 'category_id', 'mrp', 'selling_price', 'status'])->all(),
                    'slug' => $this->uniqueSlug(Product::class, $entry['product']['name']),
                ]);
                $this->saveVariants($product, array_map(fn ($row) => collect($row)->only(['size', 'colour', 'mrp', 'selling_price'])->all(), array_values($entry['variants'])), null);
                $created[] = $product;
            }
        });
        foreach ($created as $product) {
            $offers->offerProduct($product->fresh());
        }
        $audit->log($request, 'products.imported', null, null, ['created' => count($products)]);

        return ApiResponse::success(['created' => count($products)], count($products) . ' product(s) imported');
    }

    // --------------------------------------------------------------- Reviews

    public function reviews(Request $request)
    {
        $query = Review::query()->with(['product:id,name', 'user:id,name']);
        $this->search($query, $request, fn ($q, $like) => $q->whereLike('title', $like)->orWhereLike('body', $like)
            ->orWhereHas('product', fn ($product) => $product->whereLike('name', $like)));
        foreach (['status', 'rating'] as $field) {
            if ($request->filled($field)) {
                $query->where($field, $request->query($field));
            }
        }
        $this->dateRange($query, $request);
        $this->sorted($query, $request, ['created_at', 'rating']);

        return $this->listing($query, $request, fn ($review) => [
            ...$review->only(['id', 'rating', 'title', 'body', 'status', 'created_at', 'order_id']),
            'product' => $review->product?->name,
            'customer' => $review->user?->name,
        ]);
    }

    public function updateReview(Request $request, Review $review, AuditService $audit)
    {
        $data = $request->validate(['status' => ['required', 'in:pending,approved,rejected']]);
        $audit->update($request, 'review.updated', $review, $data);

        return ApiResponse::success($review->only(['id', 'status']), 'Review ' . $data['status']);
    }

    // --------------------------------------------------------------- Coupons

    public function coupons(Request $request)
    {
        $query = Coupon::query()->withCount('usages');
        $this->search($query, $request, fn ($q, $like) => $q->whereLike('code', $like)->orWhereLike('name', $like));
        match ($request->query('state')) {
            'active' => $query->where('is_active', true)->where(fn ($q) => $q->whereNull('ends_at')->orWhere('ends_at', '>=', now())),
            'expired' => $query->where('ends_at', '<', now()),
            'disabled' => $query->where('is_active', false),
            default => null,
        };
        $this->sorted($query, $request, ['code', 'created_at', 'ends_at', 'usages_count']);

        return $this->listing($query, $request);
    }

    public function storeCoupon(Request $request, AuditService $audit)
    {
        $coupon = Coupon::create($this->couponData($request));
        $audit->log($request, 'coupon.created', $coupon, null, $coupon->only(['code', 'discount_type', 'discount_value']));

        return ApiResponse::success($coupon, 'Coupon created', [], 201);
    }

    public function updateCoupon(Request $request, Coupon $coupon, AuditService $audit)
    {
        $audit->update($request, 'coupon.updated', $coupon, $request->has('code')
            ? $this->couponData($request, $coupon)
            : $request->validate(['is_active' => ['required', 'boolean']]));

        return ApiResponse::success($coupon->fresh(), 'Coupon saved');
    }

    public function deleteCoupon(Request $request, Coupon $coupon, AuditService $audit)
    {
        if ($coupon->usages()->exists()) {
            throw ValidationException::withMessages(['coupon' => 'This coupon has been used in orders. Turn it off instead of deleting it.']);
        }
        $audit->log($request, 'coupon.deleted', $coupon, $coupon->only(['code', 'name']));
        $coupon->delete();

        return ApiResponse::success(null, 'Coupon deleted');
    }

    private function couponData(Request $request, ?Coupon $coupon = null): array
    {
        $request->merge(['code' => Str::upper(trim((string) $request->input('code')))]);
        $data = $request->validate([
            'code' => ['required', 'string', 'min:3', 'max:40', 'regex:/^[A-Z0-9_\-]+$/', Rule::unique('coupons', 'code')->ignore($coupon?->id)],
            'name' => ['required', 'string', 'max:120'],
            'discount_type' => ['required', 'in:percent,flat'],
            'discount_value' => ['required', 'numeric', 'gt:0', $request->input('discount_type') === 'percent' ? 'max:100' : 'max:999999'],
            'min_order_amount' => ['nullable', 'numeric', 'min:0'],
            'max_discount_amount' => ['nullable', 'numeric', 'gt:0'],
            'usage_limit' => ['nullable', 'integer', 'min:1'],
            'per_customer_limit' => ['nullable', 'integer', 'min:1'],
            'starts_at' => ['nullable', 'date'],
            'ends_at' => ['nullable', 'date', 'after_or_equal:starts_at'],
            'is_active' => ['boolean'],
        ], ['code.regex' => 'Use only letters, numbers, dashes and underscores.']);

        $data['min_order_amount'] ??= 0;
        $data['per_customer_limit'] ??= 1;
        $data['starts_at'] = empty($data['starts_at']) ? null : $this->startOfDay($data['starts_at']);
        $data['ends_at'] = empty($data['ends_at']) ? null : $this->endOfDay($data['ends_at']);

        return $data;
    }

    private function uniqueSlug(string $model, string $name): string
    {
        $base = Str::slug($name) ?: 'item';
        $query = in_array(\Illuminate\Database\Eloquent\SoftDeletes::class, class_uses_recursive($model), true) ? $model::withTrashed() : $model::query();

        return $query->where('slug', $base)->exists() ? $base . '-' . Str::lower(Str::random(4)) : $base;
    }
}
