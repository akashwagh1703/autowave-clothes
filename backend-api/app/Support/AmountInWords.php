<?php

namespace App\Support;

class AmountInWords
{
    private const ONES = [
        '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
        'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen',
    ];

    private const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

    public static function rupees(mixed $amount): string
    {
        $amount = Money::of($amount);
        [$rupees, $paise] = array_pad(explode('.', $amount), 2, '00');
        $words = self::indian((int) $rupees) . ' Rupees';
        if ((int) $paise > 0) {
            $words .= ' and ' . self::indian((int) $paise) . ' Paise';
        }

        return $words . ' Only';
    }

    private static function indian(int $number): string
    {
        if ($number === 0) {
            return 'Zero';
        }

        $parts = [];
        $crore = intdiv($number, 10000000);
        $number %= 10000000;
        $lakh = intdiv($number, 100000);
        $number %= 100000;
        $thousand = intdiv($number, 1000);
        $number %= 1000;
        $hundred = intdiv($number, 100);
        $rest = $number % 100;

        if ($crore) {
            $parts[] = self::belowThousand($crore) . ' Crore';
        }
        if ($lakh) {
            $parts[] = self::belowThousand($lakh) . ' Lakh';
        }
        if ($thousand) {
            $parts[] = self::belowThousand($thousand) . ' Thousand';
        }
        if ($hundred) {
            $parts[] = self::ONES[$hundred] . ' Hundred';
        }
        if ($rest) {
            $parts[] = self::belowThousand($rest);
        }

        return implode(' ', $parts);
    }

    private static function belowThousand(int $number): string
    {
        if ($number < 20) {
            return self::ONES[$number];
        }
        if ($number < 100) {
            return trim(self::TENS[intdiv($number, 10)] . ' ' . self::ONES[$number % 10]);
        }

        return trim(self::ONES[intdiv($number, 100)] . ' Hundred ' . self::belowThousand($number % 100));
    }
}
