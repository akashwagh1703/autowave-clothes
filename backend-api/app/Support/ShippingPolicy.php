<?php

namespace App\Support;

use App\Models\SiteSetting;

class ShippingPolicy
{
    /** Admin settings win; config/autowave.php is the fallback. */
    public static function rates(): array
    {
        $saved = SiteSetting::where('setting_group', 'shipping')
            ->where('is_active', true)
            ->whereIn('setting_key', ['flat_rate', 'free_shipping_threshold'])
            ->get()
            ->pluck('setting_value', 'setting_key');

        return [
            'flat_rate' => self::amount($saved['flat_rate'] ?? null, 'flat_rate'),
            'free_above' => self::amount($saved['free_shipping_threshold'] ?? null, 'free_above'),
        ];
    }

    private static function amount(mixed $value, string $fallback): string
    {
        return is_numeric($value) && (float) $value >= 0
            ? Money::of($value)
            : Money::of(config('autowave.shipping.' . $fallback));
    }
}
