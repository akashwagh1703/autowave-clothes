<?php

namespace App\Support;

class VendorAgreement
{
    public const VERSION = '2026-12-31';

    public static function document(array $terms = []): array
    {
        $dispatch = $terms['dispatch_sla_hours'] ?? 48;
        $cycle = $terms['settlement_cycle_days'] ?? 15;
        $returns = $terms['return_window_days'] ?? 7;
        $packaging = trim((string) ($terms['packaging_rules'] ?? ''));

        return [
            'version' => self::VERSION,
            'title' => 'Vendor terms',
            'effective' => '31 Dec 2026',
            'sections' => [
                [
                    'heading' => 'The parties',
                    'body' => [
                        'AutoWave Clothes sells nightwear to customers. The vendor supplies and dispatches only the pieces AutoWave assigns.',
                        'The customer buys from AutoWave Clothes. The vendor name, cost and settlement stay between the vendor and AutoWave.',
                    ],
                ],
                [
                    'heading' => 'Customer contact',
                    'body' => [
                        'The vendor does not contact the customer. Questions, returns and delivery updates go through AutoWave Clothes.',
                    ],
                ],
                [
                    'heading' => 'Orders',
                    'body' => [
                        'The vendor may approve or reject an assigned order. A rejected order goes back to AutoWave, who decides what happens next.',
                        'Packing starts only after AutoWave gives the final approval. The delivery address is shown after that approval.',
                    ],
                ],
                [
                    'heading' => 'Dispatch and packaging',
                    'body' => [
                        "After AutoWave's approval, the vendor dispatches within {$dispatch} hours.",
                        $packaging !== '' ? $packaging : 'Packaging follows the rules recorded on the vendor profile.',
                        'The vendor enters the courier and tracking number. AutoWave checks those details before the customer is told.',
                    ],
                ],
                [
                    'heading' => 'Stock',
                    'body' => [
                        'The vendor keeps stock quantities accurate for the products they supply.',
                        'Stock cannot go below the pieces already reserved for orders.',
                    ],
                ],
                [
                    'heading' => 'Returns',
                    'body' => [
                        "Customer returns follow AutoWave's published return policy. The return window recorded for this vendor is {$returns} days.",
                    ],
                ],
                [
                    'heading' => 'Settlement',
                    'body' => [
                        "AutoWave records settlement after delivery, every {$cycle} days, for the vendor cost of those orders.",
                        'The vendor sees paid and pending settlements in the vendor portal.',
                    ],
                ],
                [
                    'heading' => 'Access',
                    'body' => [
                        'The vendor sees only their own orders, stock, messages and settlements.',
                        'AutoWave may suspend the account. A suspended vendor is signed out and receives no new orders.',
                    ],
                ],
                [
                    'heading' => 'Acceptance',
                    'body' => [
                        'Accepting these terms records the version, the time and the signed-in vendor user.',
                        'If AutoWave publishes a later version, the vendor must accept it before using orders, stock, messages or settlements.',
                    ],
                ],
            ],
        ];
    }
}
