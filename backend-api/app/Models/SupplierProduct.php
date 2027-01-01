<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class SupplierProduct extends Model
{
    protected $fillable = [
        'vendor_id', 'product_id', 'supplier_sku', 'supplier_cost',
        'priority', 'is_active', 'stock_verified_at',
    ];

    protected function casts(): array
    {
        return [
            'supplier_cost' => 'decimal:2',
            'is_active' => 'boolean',
            'stock_verified_at' => 'datetime',
        ];
    }

    public function vendor(): BelongsTo
    {
        return $this->belongsTo(Vendor::class);
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    public function stocks(): HasMany
    {
        return $this->hasMany(SupplierVariantStock::class);
    }
}
