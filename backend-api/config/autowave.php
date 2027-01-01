<?php

return [
    'brand' => 'AutoWave Clothes',
    'customer_url' => env('FRONTEND_CUSTOMER_URL', 'http://localhost:3000'),
    'payments' => [
        'allow_local_sandbox' => (bool) env('PAYMENTS_ALLOW_LOCAL_SANDBOX', false),
        'razorpay_key_id' => env('RAZORPAY_KEY_ID'),
        'razorpay_key_secret' => env('RAZORPAY_KEY_SECRET'),
        'razorpay_webhook_secret' => env('RAZORPAY_WEBHOOK_SECRET'),
    ],
    'shipping' => [
        'flat_rate' => 79,
        'free_above' => 1499,
    ],
    'pricing' => [
        'min_selling_price' => 399,
        'max_selling_price' => 1599,
    ],
    'tax_rate' => 0.05,
    // Codes on the Offers page until an admin changes them in Store settings.
    'advertised_coupons' => 'WAVE10',
];
