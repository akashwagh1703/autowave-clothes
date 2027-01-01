<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Refund extends Model
{
    protected $fillable = [
        'order_id', 'payment_id', 'return_id', 'amount', 'status', 'provider_refund_id', 'reason',
    ];

    protected function casts(): array
    {
        return ['amount' => 'decimal:2'];
    }

    public function items(): HasMany
    {
        return $this->hasMany(RefundItem::class);
    }
}
