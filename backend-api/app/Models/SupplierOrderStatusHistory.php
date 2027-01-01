<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SupplierOrderStatusHistory extends Model
{
    protected $table = 'supplier_order_status_history';

    protected $fillable = ['supplier_order_id', 'from_status', 'to_status', 'changed_by', 'note'];

    public function actor(): \Illuminate\Database\Eloquent\Relations\BelongsTo
    {
        return $this->belongsTo(User::class, 'changed_by');
    }
}
