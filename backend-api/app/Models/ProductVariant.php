<?php

namespace App\Models;

use App\Services\FulfilmentService;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ProductVariant extends Model
{
    protected $fillable = [
        'product_id', 'sku', 'size', 'colour', 'colour_hex', 'print_name', 'age_range', 'measurements', 'mrp', 'selling_price', 'is_active',
    ];

    protected function casts(): array
    {
        return [
            'mrp' => 'decimal:2',
            'selling_price' => 'decimal:2',
            'is_active' => 'boolean',
            'measurements' => 'array',
        ];
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    public function stocks(): HasMany
    {
        return $this->hasMany(SupplierVariantStock::class);
    }

    /**
     * One vendor ships the whole line, so this is the best single vendor, not
     * the sum. Paid orders that Admin has not assigned yet hold no stock at any
     * vendor, so their pieces are taken off here to avoid selling them twice.
     */
    public function availableQuantity(): int
    {
        $waiting = OrderItem::query()->toBase()
            ->join('orders', 'orders.id', '=', 'order_items.order_id')
            ->where('order_items.product_variant_id', $this->id)
            ->where(function ($query) {
                $query->where('orders.payment_status', 'paid')
                    ->orWhere('orders.status', 'pending_payment')
                    ->orWhere(function ($cod) {
                        $cod->where('orders.payment_method', 'cod')->where('orders.status', '!=', 'pending_payment');
                    });
            })
            ->where('orders.status', '!=', 'cancelled')
            ->whereNotExists(fn ($query) => $query->selectRaw('1')
                ->from('supplier_order_items')
                ->join('supplier_orders', 'supplier_orders.id', '=', 'supplier_order_items.supplier_order_id')
                ->whereColumn('supplier_order_items.order_item_id', 'order_items.id')
                ->whereNotIn('supplier_orders.status', FulfilmentService::CLOSED))
            ->selectRaw('COALESCE(SUM(order_items.quantity), 0)');

        $row = $this->stocks()
            ->whereHas('supplierProduct', fn ($q) => $q->where('is_active', true)->whereHas('vendor', fn ($v) => $v->where('status', 'active')))
            ->toBase()
            ->selectRaw('COALESCE(MAX(quantity - reserved_quantity), 0) as available')
            ->selectSub($waiting, 'waiting')
            ->first();

        return max(0, (int) $row->available - (int) $row->waiting);
    }
}
