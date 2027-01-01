<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SupplierVariantStock extends Model
{
    protected $table = 'supplier_variant_stock';

    protected $fillable = ['supplier_product_id', 'product_variant_id', 'quantity', 'reserved_quantity'];

    public function supplierProduct(): BelongsTo
    {
        return $this->belongsTo(SupplierProduct::class);
    }

    public function variant(): BelongsTo
    {
        return $this->belongsTo(ProductVariant::class, 'product_variant_id');
    }

    public function available(): int
    {
        return max(0, $this->quantity - $this->reserved_quantity);
    }
}
