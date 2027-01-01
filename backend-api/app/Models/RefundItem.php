<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class RefundItem extends Model
{
    protected $fillable = ['refund_id', 'order_item_id', 'quantity', 'amount'];

    protected function casts(): array
    {
        return ['amount' => 'decimal:2'];
    }
}
