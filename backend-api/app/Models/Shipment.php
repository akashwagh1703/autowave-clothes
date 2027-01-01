<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Shipment extends Model
{
    protected $fillable = [
        'order_id', 'supplier_order_id', 'courier_name', 'tracking_number',
        'status', 'dispatched_at', 'delivered_at', 'confirmed_at', 'confirmed_by',
    ];

    protected function casts(): array
    {
        return [
            'dispatched_at' => 'datetime',
            'delivered_at' => 'datetime',
            'confirmed_at' => 'datetime',
        ];
    }

    public function events(): HasMany
    {
        return $this->hasMany(ShipmentTrackingEvent::class);
    }

    public function supplierOrder(): BelongsTo
    {
        return $this->belongsTo(SupplierOrder::class);
    }
}
