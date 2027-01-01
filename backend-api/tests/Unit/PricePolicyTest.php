<?php

namespace Tests\Unit;

use App\Support\Money;
use App\Support\PricePolicy;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;

class PricePolicyTest extends TestCase
{
    public function test_money_uses_two_decimal_strings(): void
    {
        $this->assertSame('799.00', Money::of(799));
        $this->assertSame('1598.00', Money::mul('799', 2));
        $this->assertSame('79.90', Money::percent('799', 10));
    }

    public function test_selling_price_must_stay_within_approved_range(): void
    {
        PricePolicy::assertSellingPrice(399);
        PricePolicy::assertSellingPrice(1599);

        $this->expectException(ValidationException::class);
        PricePolicy::assertSellingPrice(398);
    }

    public function test_selling_price_cannot_exceed_maximum(): void
    {
        $this->expectException(ValidationException::class);
        PricePolicy::assertSellingPrice(1600);
    }

    public function test_coupon_cannot_discount_a_unit_below_the_floor(): void
    {
        $this->assertSame('400.00', PricePolicy::maxDiscountForUnit(799));
        $this->assertSame('0.00', PricePolicy::maxDiscountForUnit(399));
    }

    public function test_line_totals_are_not_limited_by_the_unit_price_band(): void
    {
        $this->assertTrue(PricePolicy::isSellable(799));
        $this->assertSame('3196.00', Money::mul(799, 4));
        $this->assertFalse(PricePolicy::isSellable(2499));
    }
}
