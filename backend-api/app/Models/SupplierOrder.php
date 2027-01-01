<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class SupplierOrder extends Model
{
    protected $fillable = [
        'supplier_order_number', 'order_id', 'vendor_id', 'status',
        'supplier_cost_total', 'assigned_at', 'accepted_at', 'rejected_at',
        'rejection_reason', 'dispatch_due_at', 'assigned_by', 'approved_at', 'approved_by', 'instructions',
    ];

    protected function casts(): array
    {
        return [
            'supplier_cost_total' => 'decimal:2',
            'assigned_at' => 'datetime',
            'accepted_at' => 'datetime',
            'rejected_at' => 'datetime',
            'approved_at' => 'datetime',
            'dispatch_due_at' => 'datetime',
        ];
    }

    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class);
    }

    public function vendor(): BelongsTo
    {
        return $this->belongsTo(Vendor::class);
    }

    public function items(): HasMany
    {
        return $this->hasMany(SupplierOrderItem::class);
    }

    public function statusHistory(): HasMany
    {
        return $this->hasMany(SupplierOrderStatusHistory::class);
    }

    public function shipment(): HasOne
    {
        return $this->hasOne(Shipment::class);
    }
}
