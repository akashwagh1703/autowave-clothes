<?php

namespace App\Support;

use Illuminate\Validation\ValidationException;

class PricePolicy
{
    public static function min(): string
    {
        return Money::of(config('autowave.pricing.min_selling_price', 399));
    }

    public static function max(): string
    {
        return Money::of(config('autowave.pricing.max_selling_price', 1599));
    }

    public static function assertSellingPrice(mixed $price, string $field = 'selling_price'): void
    {
        $value = Money::of($price);
        if (Money::cmp($value, self::min()) < 0 || Money::cmp($value, self::max()) > 0) {
            throw ValidationException::withMessages([
                $field => 'Selling price must be between ₹' . self::min() . ' and ₹' . self::max() . '.',
            ]);
        }
    }

    public static function assertPublishable(mixed $sellingPrice, mixed $mrp, string $status): void
    {
        self::assertSellingPrice($sellingPrice);
        if (Money::cmp($mrp, $sellingPrice) < 0) {
            throw ValidationException::withMessages([
                'mrp' => 'Original price cannot be lower than the selling price.',
            ]);
        }
        if ($status === 'published') {
            self::assertSellingPrice($sellingPrice);
        }
    }

    public static function maxDiscountForUnit(mixed $unitPrice): string
    {
        return Money::max(Money::sub($unitPrice, self::min()), '0');
    }

    public static function isSellable(mixed $price): bool
    {
        $value = Money::of($price);

        return Money::cmp($value, self::min()) >= 0 && Money::cmp($value, self::max()) <= 0;
    }
}
