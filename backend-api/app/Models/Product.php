<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Product extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'category_id', 'name', 'slug', 'sku', 'audience', 'short_description',
        'description', 'fabric', 'print_name', 'wash_care', 'shipping_info', 'details', 'mrp', 'selling_price', 'status',
        'is_featured', 'is_trending', 'is_new_arrival', 'is_best_seller', 'homepage_sort',
        'return_eligible', 'exchange_eligible', 'seo_title', 'seo_description', 'collections', 'size_chart_media_id',
        'submitted_by_vendor_id', 'submitted_at', 'review_note',
    ];

    protected function casts(): array
    {
        return [
            'details' => 'array',
            'mrp' => 'decimal:2',
            'selling_price' => 'decimal:2',
            'is_featured' => 'boolean',
            'is_trending' => 'boolean',
            'is_new_arrival' => 'boolean',
            'is_best_seller' => 'boolean',
            'return_eligible' => 'boolean',
            'exchange_eligible' => 'boolean',
            'collections' => 'array',
            'submitted_at' => 'datetime',
        ];
    }

    public function submittedBy(): BelongsTo
    {
        return $this->belongsTo(Vendor::class, 'submitted_by_vendor_id');
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    public function variants(): HasMany
    {
        return $this->hasMany(ProductVariant::class);
    }

    public function media(): HasMany
    {
        return $this->hasMany(ProductMedia::class)->orderBy('sort_order');
    }

    public function supplierProducts(): HasMany
    {
        return $this->hasMany(SupplierProduct::class);
    }

    public function vendorOffers(): HasMany
    {
        return $this->hasMany(ProductVendorOffer::class);
    }

    public function reviews(): HasMany
    {
        return $this->hasMany(Review::class);
    }

    public function sizeChart(): BelongsTo
    {
        return $this->belongsTo(MediaAsset::class, 'size_chart_media_id');
    }
}
