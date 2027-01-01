<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SupplierSettlementItem extends Model
{
    protected $fillable = ['supplier_settlement_id', 'supplier_order_id', 'amount'];

    protected function casts(): array
    {
        return ['amount' => 'decimal:2'];
    }

    public function supplierOrder(): \Illuminate\Database\Eloquent\Relations\BelongsTo
    {
        return $this->belongsTo(SupplierOrder::class);
    }
}
