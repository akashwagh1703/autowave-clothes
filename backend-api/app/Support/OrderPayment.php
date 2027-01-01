<?php

namespace App\Support;

use App\Models\Order;

class OrderPayment
{
    public static function methodLabel(?string $method, ?string $provider = null): string
    {
        if ($method === 'cod' || $provider === 'cod') {
            return 'Cash on delivery';
        }

        return match ($provider) {
            'razorpay' => 'Razorpay',
            'phonepe' => 'PhonePe',
            'sandbox' => 'Local test payment',
            default => 'Online payment',
        };
    }

    public static function statusLabel(Order $order): string
    {
        if ($order->payment_status === 'paid') {
            return 'Paid';
        }
        if ($order->payment_method === 'cod') {
            return 'Due on delivery';
        }

        return 'Not paid';
    }

    /** Paid online orders and confirmed COD orders can enter Admin review. */
    public static function readyForFulfilment(Order $order): bool
    {
        if ($order->status === 'cancelled') {
            return false;
        }
        if ($order->payment_status === 'paid') {
            return true;
        }

        return $order->payment_method === 'cod' && $order->status !== 'pending_payment';
    }
}
