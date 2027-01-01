<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class VendorTerm extends Model
{
    protected $table = 'vendor_terms';

    protected $fillable = [
        'vendor_id', 'settlement_cycle_days', 'return_window_days', 'packaging_rules', 'notes',
        'agreement_version', 'agreement_accepted_at', 'agreement_accepted_by',
    ];

    protected function casts(): array
    {
        return ['agreement_accepted_at' => 'datetime'];
    }
}
