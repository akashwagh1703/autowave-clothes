<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PaymentGateway extends Model
{
    protected $fillable = ['provider', 'enabled', 'mode', 'credentials', 'cod_max_amount'];

    protected function casts(): array
    {
        return [
            'enabled' => 'boolean',
            'credentials' => 'encrypted:array',
            'cod_max_amount' => 'decimal:2',
        ];
    }
}
