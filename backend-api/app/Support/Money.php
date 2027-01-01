<?php

namespace App\Support;

class Money
{
    public static function of(mixed $value): string
    {
        return bcadd((string) $value, '0', 2);
    }

    public static function add(mixed $left, mixed $right): string
    {
        return bcadd(self::of($left), self::of($right), 2);
    }

    public static function sub(mixed $left, mixed $right): string
    {
        return bcsub(self::of($left), self::of($right), 2);
    }

    public static function mul(mixed $left, mixed $right): string
    {
        return bcmul(self::of($left), self::of($right), 2);
    }

    public static function percent(mixed $amount, mixed $percent): string
    {
        return bcdiv(bcmul(self::of($amount), self::of($percent), 4), '100', 2);
    }

    public static function min(mixed $left, mixed $right): string
    {
        return bccomp(self::of($left), self::of($right), 2) <= 0 ? self::of($left) : self::of($right);
    }

    public static function max(mixed $left, mixed $right): string
    {
        return bccomp(self::of($left), self::of($right), 2) >= 0 ? self::of($left) : self::of($right);
    }

    public static function cmp(mixed $left, mixed $right): int
    {
        return bccomp(self::of($left), self::of($right), 2);
    }
}
