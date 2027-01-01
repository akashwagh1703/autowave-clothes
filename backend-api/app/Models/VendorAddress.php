<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class VendorAddress extends Model
{
    protected $fillable = ['vendor_id', 'type', 'line1', 'line2', 'city', 'state', 'pincode', 'country'];
}
