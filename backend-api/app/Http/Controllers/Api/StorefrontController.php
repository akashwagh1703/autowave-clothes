<?php

namespace App\Http\Controllers\Api;

use App\Support\ShippingPolicy;
use App\Models\Coupon;
use App\Http\Controllers\Controller;
use App\Models\Category;
use App\Models\Product;
use App\Models\Review;
use App\Models\SeoMetadata;
use App\Models\SiteSetting;
use App\Support\ApiResponse;
use App\Support\PricePolicy;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;

class StorefrontController extends Controller
{
    public function auth(\App\Services\AuthConfig $auth)
    {
        return ApiResponse::success($auth->presentPublic());
    }

    public function settings()
    {
        return ApiResponse::success($this->rememberPublic('storefront.settings', fn () => $this->publicSettings()));
    }

    private function publicSettings()
    {
        $settings = SiteSetting::query()
            ->with('media')
            ->where('is_public', true)
            ->where('is_active', true)
            ->orderBy('sort_order')
            ->get()
            ->groupBy('setting_group')
            ->map(fn ($group) => $group->mapWithKeys(fn ($setting) => [
                $setting->setting_key => [
                    'label' => $setting->setting_label,
                    'type' => $setting->setting_type,
                    'value' => $setting->setting_value,
                    'media_url' => $setting->media?->url(),
                ],
            ]));

        // Always the rates checkout really uses, even before an admin saves them.
        $rates = ShippingPolicy::rates();
        $settings->put('shipping', collect([
            'flat_rate' => ['label' => 'Shipping charge', 'type' => 'number', 'value' => $rates['flat_rate'], 'media_url' => null],
            'free_shipping_threshold' => ['label' => 'Free shipping from', 'type' => 'number', 'value' => $rates['free_above'], 'media_url' => null],
        ]));

        return $settings->toArray();
    }

    /** Live coupons the admin chose to advertise. Other codes stay private. */
    public function offers()
    {
        $saved = SiteSetting::where('setting_group', 'offers')->where('setting_key', 'codes')->where('is_active', true)->first();
        $codes = collect(explode(',', (string) ($saved ? $saved->setting_value : config('autowave.advertised_coupons'))))
            ->map(fn ($code) => strtoupper(trim($code)))
            ->filter();

        return ApiResponse::success($this->rememberPublic('storefront.offers', function () use ($codes) {
            return Coupon::withCount('usages')
                ->whereIn('code', $codes)
                ->where('is_active', true)
                ->where(fn ($q) => $q->whereNull('starts_at')->orWhere('starts_at', '<=', now()))
                ->where(fn ($q) => $q->whereNull('ends_at')->orWhere('ends_at', '>=', now()))
                ->orderBy('code')
                ->get()
                ->reject(fn ($coupon) => $coupon->usage_limit && $coupon->usages_count >= $coupon->usage_limit)
                ->map(fn ($coupon) => $coupon->only(['code', 'name', 'discount_type', 'discount_value', 'min_order_amount', 'max_discount_amount', 'ends_at']))
                ->values()
                ->all();
        }));
    }

    public function home()
    {
        return ApiResponse::success($this->rememberPublic('storefront.home', fn () => $this->homePayload()));
    }

    private function homePayload()
    {
        $published = fn () => $this->publishedQuery()->orderBy('homepage_sort')->orderByDesc('id');
        $categories = Category::with('media')->where('is_active', true)->whereNull('parent_id')->orderBy('sort_order')->get();

        $collections = [
            'cotton' => $this->collectionCards('cotton'),
            'everyday' => $this->collectionCards('everyday'),
            'premium' => $this->collectionCards('premium'),
            'girls' => $this->productCards($published()->where('audience', 'girls')->limit(8)->get()),
            'kids' => $this->productCards($published()->where('audience', 'kids')->limit(8)->get()),
            'matching' => $this->collectionCards('matching'),
        ];

        $payload = [
            'women' => $this->productCards($published()->where('audience', 'women')->limit(8)->get()),
            'girls' => $collections['girls'],
            'kids' => $collections['kids'],
            'new_arrivals' => $this->productCards($published()->where('is_new_arrival', true)->limit(8)->get()),
            'best_sellers' => $this->productCards($published()->where('is_best_seller', true)->limit(8)->get()),
            'featured' => $this->productCards($published()->where('is_featured', true)->limit(8)->get()),
            'collections' => $collections,
            'categories' => $categories->map(fn ($category) => [
                'id' => $category->id,
                'name' => $category->name,
                'slug' => $category->slug,
                'audience' => $category->audience,
                'description' => $category->description,
                'image' => $category->media?->url(),
            ]),
            'reviews' => Review::with('product:id,name,slug')->where('status', 'approved')->latest()->limit(6)->get(['id', 'product_id', 'rating', 'title', 'body']),
        ];

        return json_decode(json_encode($payload), true);
    }

    public function seo(Request $request)
    {
        $path = (string) $request->query('path', '/');
        $seo = $this->rememberPublic('storefront.seo.' . md5($path), function () use ($path) {
            $row = SeoMetadata::where('path', $path)->first();

            return $row?->toArray();
        });

        return ApiResponse::success($seo);
    }

    public function newsletter(Request $request)
    {
        $data = $request->validate(['email' => ['required', 'email', 'max:120']]);
        DB::table('newsletter_subscribers')->updateOrInsert(
            ['email' => strtolower($data['email'])],
            ['status' => 'subscribed', 'updated_at' => now(), 'created_at' => now()]
        );

        return ApiResponse::success(null, 'Subscribed successfully');
    }

    public function categories()
    {
        return ApiResponse::success($this->rememberPublic('storefront.categories', function () {
            return Category::with(['children' => fn ($q) => $q->where('is_active', true)->orderBy('sort_order'), 'media'])
                ->where('is_active', true)
                ->whereNull('parent_id')
                ->orderBy('sort_order')
                ->get()
                ->map(fn ($category) => [
                    'id' => $category->id,
                    'name' => $category->name,
                    'slug' => $category->slug,
                    'audience' => $category->audience,
                    'description' => $category->description,
                    'image' => $category->media?->url(),
                    'children' => $category->children->map(fn ($child) => [
                        'id' => $child->id,
                        'name' => $child->name,
                        'slug' => $child->slug,
                        'audience' => $child->audience,
                    ])->values()->all(),
                ])
                ->values()
                ->all();
        }));
    }

    public function suggestions(Request $request)
    {
        $term = trim((string) $request->query('q', ''));
        if (strlen($term) < 2) {
            return ApiResponse::success([]);
        }

        $products = Product::query()
            ->where('status', 'published')
            ->whereBetween('selling_price', [PricePolicy::min(), PricePolicy::max()])
            ->where(fn ($q) => $q->whereLike('name', $this->likeTerm($term))->orWhereLike('sku', $this->likeTerm($term))->orWhereLike('fabric', $this->likeTerm($term))->orWhereLike('print_name', $this->likeTerm($term)))
            ->limit(6)
            ->get(['id', 'name', 'slug', 'selling_price']);

        return ApiResponse::success($products);
    }

    public function pincodeLookup(string $pincode)
    {
        if (! preg_match('/^[1-9][0-9]{5}$/', $pincode)) {
            return ApiResponse::error('Enter a valid 6-digit Indian PIN code.', 422);
        }

        $payload = Cache::remember('storefront.pincode.' . $pincode, 86400, function () use ($pincode) {
            return $this->lookupPostalPincode($pincode) ?? $this->lookupGithubPincode($pincode);
        });

        if ($payload === null) {
            Cache::forget('storefront.pincode.' . $pincode);

            return ApiResponse::error('Unable to look up this PIN code right now. Enter city and state yourself.', 503);
        }
        if (empty($payload['found'])) {
            return ApiResponse::error('No city or state was found for this PIN code.', 404);
        }

        return ApiResponse::success($payload);
    }

    public function deliveryEstimate(Request $request)
    {
        $data = $request->validate(['pincode' => ['required', 'regex:/^[1-9][0-9]{5}$/']]);
        $serviceable = (bool) preg_match('/^[1-9][0-9]{5}$/', $data['pincode']);

        return ApiResponse::success([
            'pincode' => $data['pincode'],
            'serviceable' => $serviceable,
            'estimate' => $serviceable ? 'Usually 3-7 days after dispatch' : null,
            'note' => $serviceable
                ? 'Delivery timing depends on the destination and courier availability.'
                : 'Enter a valid 6-digit Indian PIN code.',
        ]);
    }

    public function filters(Request $request)
    {
        $audience = $request->filled('audience') ? $request->string('audience')->toString() : '';

        return ApiResponse::success($this->rememberPublic('storefront.filters.' . md5($audience), function () use ($audience) {
            $query = $this->publishedQuery()->with(['variants' => fn ($q) => $q->where('is_active', true)]);
            if ($audience !== '') {
                $query->where('audience', $audience);
            }
            $products = $query->get();

            return [
                'sizes' => $products->flatMap->variants->pluck('size')->unique()->values()->all(),
                'colours' => $products->flatMap->variants->pluck('colour')->unique()->values()->all(),
                'fabrics' => $products->pluck('fabric')->filter()->unique()->values()->all(),
                'prints' => $products->pluck('print_name')->filter()->unique()->values()->all(),
                'min_price' => PricePolicy::min(),
                'max_price' => PricePolicy::max(),
            ];
        }));
    }

    public function products(Request $request)
    {
        $params = $request->only([
            'audience', 'category', 'new', 'trending', 'best_seller', 'featured', 'collection', 'q',
            'min_price', 'max_price', 'fabric', 'print', 'size', 'colour', 'available', 'sort', 'page', 'per_page',
        ]);
        ksort($params);
        $cached = $this->rememberPublic('storefront.products.' . md5(json_encode($params)), fn () => $this->productListing($request));

        return ApiResponse::success($cached['data'], 'Data fetched successfully', $cached['meta']);
    }

    private function productListing(Request $request): array
    {
        $query = $this->publishedQuery()
            ->with(['category', 'media.media', 'variants']);

        if ($request->filled('audience')) {
            $query->where('audience', $request->string('audience'));
        }
        if ($request->filled('category')) {
            $slug = $request->string('category')->toString();
            $query->whereHas('category', fn ($q) => $q->where('slug', $slug)->orWhereHas('parent', fn ($parent) => $parent->where('slug', $slug)));
        }
        if ($request->boolean('new')) {
            $query->where('is_new_arrival', true);
        }
        if ($request->boolean('trending') || $request->boolean('best_seller')) {
            $query->where('is_best_seller', true);
        }
        if ($request->boolean('featured')) {
            $query->where('is_featured', true);
        }
        if ($request->filled('collection')) {
            $query->whereJsonContains('collections', $request->string('collection')->toString());
        }
        if ($request->filled('q')) {
            $like = $this->likeTerm($request->string('q')->toString());
            $query->where(fn ($q) => $q->whereLike('name', $like)->orWhereLike('sku', $like)->orWhereLike('fabric', $like)->orWhereLike('print_name', $like));
        }
        if ($request->filled('min_price')) {
            $query->where('selling_price', '>=', $request->input('min_price'));
        }
        if ($request->filled('max_price')) {
            $query->where('selling_price', '<=', $request->input('max_price'));
        }
        if ($request->filled('fabric')) {
            $query->where('fabric', $request->string('fabric'));
        }
        if ($request->filled('print')) {
            $query->where('print_name', $request->string('print'));
        }
        if ($request->filled('size')) {
            $query->whereHas('variants', fn ($q) => $q->where('size', $request->string('size'))->where('is_active', true));
        }
        if ($request->filled('colour')) {
            $query->whereHas('variants', fn ($q) => $q->where('colour', $request->string('colour'))->where('is_active', true));
        }
        if ($request->boolean('available')) {
            $query->whereHas('variants.stocks', fn ($q) => $q->whereRaw('quantity > reserved_quantity')->whereHas('supplierProduct', fn ($mapping) => $mapping->where('is_active', true)->whereHas('vendor', fn ($vendor) => $vendor->where('status', 'active'))));
        }

        $sort = $request->input('sort', 'latest');
        match ($sort) {
            'price_asc' => $query->orderBy('selling_price'),
            'price_desc' => $query->orderByDesc('selling_price'),
            default => $query->orderBy('homepage_sort')->latest(),
        };

        $page = $query->paginate((int) $request->input('per_page', 12));

        return [
            'data' => collect($page->items())->map(fn ($product) => $this->card($product))->values()->all(),
            'meta' => [
                'current_page' => $page->currentPage(),
                'last_page' => $page->lastPage(),
                'per_page' => $page->perPage(),
                'total' => $page->total(),
            ],
        ];
    }

    public function product(string $slug)
    {
        return ApiResponse::success($this->rememberPublic('storefront.product.' . $slug, fn () => $this->productPayload($slug)));
    }

    private function productPayload(string $slug): array
    {
        $product = Product::with(['category', 'media.media', 'variants', 'sizeChart', 'reviews' => fn ($q) => $q->where('status', 'approved')])
            ->where('slug', $slug)
            ->where('status', 'published')
            ->whereBetween('selling_price', [PricePolicy::min(), PricePolicy::max()])
            ->firstOrFail();

        $related = $this->publishedQuery()->with(['media.media', 'variants'])
            ->where('id', '!=', $product->id)
            ->where(function ($query) use ($product) {
                $query->where('category_id', $product->category_id)
                    ->orWhere('audience', $product->audience);
            })
            ->orderByRaw('case when category_id = ? then 0 else 1 end', [$product->category_id])
            ->orderBy('homepage_sort')
            ->limit(8)
            ->get();

        return json_decode(json_encode([
            'id' => $product->id,
            'name' => $product->name,
            'slug' => $product->slug,
            'sku' => $product->sku,
            'audience' => $product->audience,
            'short_description' => $product->short_description,
            'description' => $product->description,
            'fabric' => $product->fabric,
            'print_name' => $product->print_name,
            'wash_care' => $product->wash_care,
            'shipping_info' => $product->shipping_info,
            'return_eligible' => $product->return_eligible,
            'exchange_eligible' => $product->exchange_eligible,
            'seo_title' => $product->seo_title,
            'seo_description' => $product->seo_description,
            'details' => $product->details,
            'collections' => $product->collections,
            'size_chart_url' => $product->sizeChart?->url(),
            'mrp' => $product->mrp,
            'selling_price' => $product->selling_price,
            'is_new_arrival' => $product->is_new_arrival,
            'is_best_seller' => $product->is_best_seller,
            'category' => $product->category,
            'images' => $product->media->map(fn ($item) => [
                'url' => $item->media?->url(),
                'kind' => $item->kind,
                'is_primary' => $item->is_primary,
            ]),
            'variants' => $product->variants->where('is_active', true)->values()->map(fn ($variant) => [
                'id' => $variant->id,
                'sku' => $variant->sku,
                'size' => $variant->size,
                'colour' => $variant->colour,
                'colour_hex' => $variant->colour_hex,
                'print_name' => $variant->print_name,
                'age_range' => $variant->age_range,
                'measurements' => $variant->measurements,
                'mrp' => $variant->mrp,
                'selling_price' => $variant->selling_price,
                'available' => $variant->availableQuantity(),
            ]),
            'reviews' => $product->reviews,
            'related' => $this->productCards($related),
        ]), true);
    }

    private function collectionCards(string $collection)
    {
        return $this->productCards(
            $this->publishedQuery()
                ->whereJsonContains('collections', $collection)
                ->orderBy('homepage_sort')
                ->limit(8)
                ->get()
        );
    }

    private function productCards($products)
    {
        return $products->loadMissing(['media.media', 'variants'])->map(fn ($product) => $this->card($product))->values();
    }

    private function card(Product $product): array
    {
        $primary = $product->media->firstWhere('is_primary', true) ?? $product->media->first();
        $hover = $product->media->first(fn ($item) => ! $item->is_primary) ?? $product->media->skip(1)->first();
        $activeVariants = $product->variants->where('is_active', true);
        $mrp = (string) $product->mrp;
        $price = (string) $product->selling_price;
        $discount = null;
        if (bccomp($mrp, $price, 2) > 0 && bccomp($mrp, '0', 2) > 0) {
            $discount = (int) bcmul(bcdiv(bcsub($mrp, $price, 2), $mrp, 4), '100', 0);
        }

        return [
            'id' => $product->id,
            'name' => $product->name,
            'slug' => $product->slug,
            'audience' => $product->audience,
            'mrp' => $product->mrp,
            'selling_price' => $product->selling_price,
            'discount_percent' => $discount,
            'is_new_arrival' => $product->is_new_arrival,
            'is_best_seller' => $product->is_best_seller,
            'image' => $primary?->media?->url(),
            'hover_image' => $hover?->media?->url(),
            'colours' => $activeVariants->pluck('colour')->unique()->values(),
            'sizes' => $activeVariants->pluck('size')->unique()->values(),
            'default_variant_id' => $activeVariants->first()?->id,
        ];
    }

    private function publishedQuery()
    {
        return Product::query()
            ->where('status', 'published')
            ->whereBetween('selling_price', [PricePolicy::min(), PricePolicy::max()]);
    }

    private function likeTerm(string $term): string
    {
        return '%' . addcslashes(trim($term), '%_\\') . '%';
    }

    private function rememberPublic(string $key, callable $callback)
    {
        if (app()->environment('testing')) {
            return $callback();
        }

        return Cache::remember($key, 30, $callback);
    }

    private function pincodeHttp()
    {
        $options = [
            'force_ip_resolve' => 'v4',
            'version' => 1.1,
        ];
        $caBundle = resource_path('certs/cacert.pem');
        if (is_file($caBundle)) {
            $options['verify'] = $caBundle;
        }

        return Http::timeout(8)
            ->acceptJson()
            ->withHeaders(['User-Agent' => 'AutoWaveClothes/1.0'])
            ->withOptions($options);
    }

    private function lookupPostalPincode(string $pincode): ?array
    {
        try {
            $response = $this->pincodeHttp()->get('https://api.postalpincode.in/pincode/' . $pincode);
        } catch (\Throwable) {
            return null;
        }
        if (! $response->ok()) {
            return null;
        }
        $body = $response->json();
        $row = is_array($body) ? ($body[0] ?? null) : null;
        $offices = collect(is_array($row) ? ($row['PostOffice'] ?? []) : [])->filter(fn ($office) => is_array($office))->values();
        $office = $offices->first(fn ($item) => ($item['DeliveryStatus'] ?? '') === 'Delivery')
            ?: $offices->first(fn ($item) => str_contains((string) ($item['BranchType'] ?? ''), 'Head'))
            ?: $offices->first();
        if (($row['Status'] ?? '') !== 'Success' || ! is_array($office)) {
            return ['found' => false];
        }

        return [
            'found' => true,
            'pincode' => $pincode,
            'city' => (string) ($office['District'] ?: $office['Block'] ?: $office['Name'] ?: ''),
            'state' => (string) ($office['State'] ?? ''),
            'country' => (string) ($office['Country'] ?? 'India'),
            'area' => (string) ($office['Name'] ?? ''),
            'areas' => $offices->pluck('Name')->filter()->unique()->values()->all(),
        ];
    }

    private function lookupGithubPincode(string $pincode): ?array
    {
        try {
            $response = $this->pincodeHttp()->get('https://aniket-thapa.github.io/india-pincode-api/pincodes/' . $pincode . '.json');
        } catch (\Throwable) {
            return null;
        }
        if ($response->status() === 404) {
            return ['found' => false];
        }
        if (! $response->ok()) {
            return null;
        }
        $body = $response->json();
        $offices = collect(is_array($body) ? ($body['offices'] ?? []) : [])->filter(fn ($office) => is_array($office))->values();
        $office = $offices->first(fn ($item) => ($item['deliveryStatus'] ?? '') === 'Delivery')
            ?: $offices->first(fn ($item) => ($item['officeType'] ?? '') === 'HO')
            ?: $offices->first();
        $city = (string) ($body['district'] ?? ($office['districtName'] ?? ''));
        $state = (string) ($body['state'] ?? ($office['stateName'] ?? ''));
        if ($city === '' || $state === '') {
            return ['found' => false];
        }

        return [
            'found' => true,
            'pincode' => $pincode,
            'city' => $this->titlePlace($city),
            'state' => $this->titlePlace($state),
            'country' => 'India',
            'area' => (string) ($office['officeName'] ?? ''),
            'areas' => $offices->pluck('officeName')->filter()->unique()->values()->all(),
        ];
    }

    private function titlePlace(string $value): string
    {
        return mb_convert_case(strtolower(trim($value)), MB_CASE_TITLE, 'UTF-8');
    }
}
