<?php

namespace App\Models;

use App\Support\VendorAgreement;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Vendor extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'code', 'business_name', 'legal_name', 'gstin', 'contact_name', 'email',
        'mobile', 'logo_media_id', 'status', 'dispatch_sla_hours', 'performance_score', 'notes',
    ];

    protected function casts(): array
    {
        return ['performance_score' => 'decimal:2'];
    }

    public function logo(): BelongsTo
    {
        return $this->belongsTo(MediaAsset::class, 'logo_media_id');
    }

    public function users(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'vendor_users')->withPivot('is_primary')->withTimestamps();
    }

    public function addresses(): HasMany
    {
        return $this->hasMany(VendorAddress::class);
    }

    public function terms(): HasMany
    {
        return $this->hasMany(VendorTerm::class);
    }

    public function hasAcceptedAgreement(): bool
    {
        $terms = $this->relationLoaded('terms') ? $this->terms->first() : $this->terms()->first();

        return $terms
            && $terms->agreement_version === VendorAgreement::VERSION
            && $terms->agreement_accepted_at;
    }

    public function recordAgreement(int $userId): void
    {
        $terms = $this->terms()->first() ?: $this->terms()->create([]);
        $terms->update([
            'agreement_version' => VendorAgreement::VERSION,
            'agreement_accepted_at' => now(),
            'agreement_accepted_by' => $userId,
        ]);
        $this->unsetRelation('terms');
    }

    public function supplierProducts(): HasMany
    {
        return $this->hasMany(SupplierProduct::class);
    }
}
