<?php

namespace App\Services;

use App\Models\Order;
use App\Models\Payment;
use App\Models\PaymentWebhookEvent;
use App\Support\Money;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Validation\ValidationException;
use Throwable;

class PaymentService
{
    public function __construct(private PaymentConfig $config, private CheckoutService $checkout) {}

    public function methods(?string $grandTotal = null): array
    {
        return $this->config->methods($grandTotal);
    }

    public function start(Order $order): array
    {
        $payment = $order->payments()->latest('id')->firstOrFail();
        $method = $order->payment_method;

        if ($method === 'cod') {
            $confirmed = $this->checkout->confirmCod($order);

            return [
                'provider' => 'cod',
                'method' => 'cod',
                'status' => 'confirmed',
                'order_id' => $confirmed->id,
                'order_number' => $confirmed->order_number,
                'amount' => $confirmed->grand_total,
                'currency' => 'INR',
            ];
        }

        if ($method === 'sandbox' || $payment->provider === 'sandbox') {
            if (! $this->config->sandboxAllowed()) {
                throw ValidationException::withMessages(['payment' => 'Local test payments are disabled.']);
            }
            $sandboxOrderId = 'sandbox_' . $order->order_number;
            $payment->update([
                'provider' => 'sandbox',
                'provider_order_id' => $sandboxOrderId,
                'status' => 'initiated',
            ]);

            return [
                'provider' => 'sandbox',
                'method' => 'sandbox',
                'sandbox_order_id' => $sandboxOrderId,
                'amount' => $order->grand_total,
                'currency' => 'INR',
                'order_number' => $order->order_number,
            ];
        }

        if ($payment->provider === 'razorpay') {
            return $this->startRazorpay($order, $payment);
        }
        if ($payment->provider === 'phonepe') {
            return $this->startPhonePe($order, $payment);
        }

        throw ValidationException::withMessages(['payment' => 'Payment gateway is not configured.']);
    }

    public function verify(Order $order, array $payload): Order
    {
        try {
            $payment = $order->payments()->latest('id')->firstOrFail();

            if ($payment->provider === 'cod') {
                return $order->fresh(['items', 'payments']);
            }

            if ($payment->provider === 'sandbox') {
                if (! $this->config->sandboxAllowed()) {
                    throw ValidationException::withMessages(['payment' => 'Sandbox payments are disabled.']);
                }
                if (($payload['sandbox_order_id'] ?? null) !== $payment->provider_order_id) {
                    throw ValidationException::withMessages(['payment' => 'Payment verification failed.']);
                }

                return $this->checkout->markPaid($order, 'sandbox_pay_' . $order->id);
            }

            if ($payment->provider === 'razorpay') {
                return $this->verifyRazorpay($order, $payment, $payload);
            }

            if ($payment->provider === 'phonepe') {
                return $this->verifyPhonePe($order, $payment);
            }

            throw ValidationException::withMessages(['payment' => 'Payment verification failed.']);
        } catch (ValidationException $e) {
            app(NotificationService::class)->notifyAdmins(
                'Payment failure',
                'Payment verification failed for order ' . $order->order_number . '.',
                ['order_number' => $order->order_number]
            );
            throw $e;
        } catch (Throwable $e) {
            app(NotificationService::class)->notifyAdmins(
                'Payment failure',
                'Payment verification failed for order ' . $order->order_number . '.',
                ['order_number' => $order->order_number]
            );
            throw $e;
        }
    }

    public function retry(Order $order): array
    {
        if ($order->payment_status === 'paid' || $order->status === 'cancelled') {
            throw ValidationException::withMessages(['order' => 'This order cannot be paid again.']);
        }
        if ($order->payment_method === 'cod' && $order->status !== 'pending_payment') {
            throw ValidationException::withMessages(['order' => 'Cash on delivery orders do not need an online payment.']);
        }

        return $this->start($order);
    }

    public function status(Order $order): array
    {
        $payment = $order->payments()->latest('id')->first();
        if ($order->payment_status !== 'paid' && $payment?->provider === 'phonepe' && $payment->provider_order_id) {
            try {
                $order = $this->verifyPhonePe($order, $payment);
            } catch (ValidationException) {
                $order = $order->fresh();
            }
        }

        return [
            'order_id' => $order->id,
            'order_number' => $order->order_number,
            'status' => $order->status,
            'payment_status' => $order->payment_status,
            'payment_method' => $order->payment_method,
            'paid' => $order->payment_status === 'paid',
        ];
    }

    public function handleRazorpayWebhook(array $payload, ?string $signature, string $rawBody): void
    {
        $secret = $this->config->credentials('razorpay')['webhook_secret'] ?? '';
        if ($secret) {
            $expected = hash_hmac('sha256', $rawBody, $secret);
            if (! hash_equals($expected, (string) $signature)) {
                throw ValidationException::withMessages(['webhook' => 'Invalid webhook signature.']);
            }
        } elseif (! app()->environment(['local', 'testing'])) {
            throw ValidationException::withMessages(['webhook' => 'Razorpay webhook secret is not configured.']);
        }

        $eventId = $payload['id'] ?? ($payload['payload']['payment']['entity']['id'] ?? uniqid('evt_', true));
        $event = PaymentWebhookEvent::firstOrCreate(
            ['event_id' => $eventId],
            [
                'provider' => 'razorpay',
                'event_type' => $payload['event'] ?? 'unknown',
                'payload' => $payload,
                'status' => 'received',
            ]
        );

        if ($event->status === 'processed') {
            return;
        }

        $providerOrderId = $payload['payload']['payment']['entity']['order_id'] ?? null;
        $providerPaymentId = $payload['payload']['payment']['entity']['id'] ?? null;
        $amount = $payload['payload']['payment']['entity']['amount'] ?? null;

        if ($providerOrderId) {
            $payment = Payment::where('provider', 'razorpay')->where('provider_order_id', $providerOrderId)->first();
            if ($payment && ($payload['event'] ?? '') === 'payment.captured') {
                $this->assertPaise($payment->amount, $amount);
                $this->checkout->markPaid($payment->order, $providerPaymentId);
            }
        }

        $event->update(['status' => 'processed', 'processed_at' => now()]);
    }

    public function handlePhonePeWebhook(array $payload, string $rawBody, array $headers): void
    {
        $this->assertPhonePeWebhook($rawBody, $headers);

        $decoded = [];
        if (! empty($payload['response'])) {
            $decoded = json_decode(base64_decode((string) $payload['response']), true) ?: [];
        }
        $eventName = $payload['event'] ?? ($decoded['code'] ?? 'unknown');
        $body = $payload['payload'] ?? ($decoded['data'] ?? ($decoded ?: $payload));
        $merchantOrderId = $body['merchantOrderId'] ?? $body['merchantTransactionId'] ?? null;
        $eventId = ($body['orderId'] ?? $merchantOrderId ?? uniqid('ppe_', true)) . ':' . $eventName;

        $event = PaymentWebhookEvent::firstOrCreate(
            ['event_id' => $eventId],
            [
                'provider' => 'phonepe',
                'event_type' => $eventName,
                'payload' => $payload,
                'status' => 'received',
            ]
        );
        if ($event->status === 'processed') {
            return;
        }

        if ($merchantOrderId && in_array($eventName, ['checkout.order.completed', 'checkout.order.failed', 'PAYMENT_SUCCESS', 'PAYMENT_ERROR', 'PAYMENT_DECLINED'], true)) {
            $payment = Payment::where('provider', 'phonepe')->where('provider_order_id', $merchantOrderId)->first();
            if ($payment) {
                $this->verifyPhonePe($payment->order, $payment);
            }
        }

        $event->update(['status' => 'processed', 'processed_at' => now()]);
    }

    public function collectCod(Order $order): Order
    {
        if ($order->payment_method !== 'cod') {
            throw ValidationException::withMessages(['order' => 'Only cash on delivery orders can be marked collected.']);
        }
        if ($order->status === 'cancelled') {
            throw ValidationException::withMessages(['order' => 'A cancelled order cannot be marked collected.']);
        }

        return $this->checkout->markPaid($order, 'cod_' . $order->id);
    }

    private function startRazorpay(Order $order, Payment $payment): array
    {
        $keys = $this->config->credentials('razorpay');
        if (! filled($keys['key_id']) || ! filled($keys['key_secret'])) {
            throw ValidationException::withMessages(['payment' => 'Razorpay is not configured.']);
        }

        $response = Http::withBasicAuth($keys['key_id'], $keys['key_secret'])
            ->acceptJson()
            ->post('https://api.razorpay.com/v1/orders', [
                'amount' => $this->paise($order->grand_total),
                'currency' => 'INR',
                'receipt' => $order->order_number,
                'payment_capture' => 1,
            ]);

        if (! $response->successful() || ! $response->json('id')) {
            throw ValidationException::withMessages(['payment' => 'Unable to start Razorpay payment.']);
        }

        $payment->update([
            'provider' => 'razorpay',
            'provider_order_id' => $response->json('id'),
            'status' => 'initiated',
            'payload' => ['id' => $response->json('id'), 'amount' => $response->json('amount')],
        ]);

        return [
            'provider' => 'razorpay',
            'method' => 'razorpay',
            'key_id' => $keys['key_id'],
            'razorpay_order_id' => $response->json('id'),
            'amount' => $order->grand_total,
            'amount_paise' => $this->paise($order->grand_total),
            'currency' => 'INR',
            'order_number' => $order->order_number,
            'order_id' => $order->id,
            'name' => 'AutoWave Clothes',
        ];
    }

    private function startPhonePe(Order $order, Payment $payment): array
    {
        if ($this->phonePeUsesSalt()) {
            return $this->startPhonePeSalt($order, $payment);
        }

        $merchantOrderId = $this->phonePeMerchantOrderId($order, $payment);
        $redirect = $this->customerReturnUrl($order);

        $response = Http::withHeaders([
            'Authorization' => 'O-Bearer ' . $this->phonePeToken(),
            'Content-Type' => 'application/json',
        ])->post($this->phonePeBase() . '/checkout/v2/pay', [
            'merchantOrderId' => $merchantOrderId,
            'amount' => $this->paise($order->grand_total),
            'expireAfter' => 1200,
            'paymentFlow' => [
                'type' => 'PG_CHECKOUT',
                'message' => 'AutoWave Clothes order ' . $order->order_number,
                'merchantUrls' => ['redirectUrl' => $redirect],
            ],
        ]);

        if (! $response->successful() || ! $response->json('redirectUrl')) {
            throw ValidationException::withMessages(['payment' => 'Unable to start PhonePe payment.']);
        }

        $payment->update([
            'provider' => 'phonepe',
            'provider_order_id' => $merchantOrderId,
            'status' => 'initiated',
            'payload' => [
                'phonepe_order_id' => $response->json('orderId'),
                'redirect_url' => $response->json('redirectUrl'),
            ],
        ]);

        return [
            'provider' => 'phonepe',
            'method' => 'phonepe',
            'redirect_url' => $response->json('redirectUrl'),
            'merchant_order_id' => $merchantOrderId,
            'amount' => $order->grand_total,
            'currency' => 'INR',
            'order_number' => $order->order_number,
            'order_id' => $order->id,
        ];
    }

    private function verifyRazorpay(Order $order, Payment $payment, array $payload): Order
    {
        $secret = $this->config->credentials('razorpay')['key_secret'] ?? '';
        $expected = hash_hmac(
            'sha256',
            ($payload['razorpay_order_id'] ?? '') . '|' . ($payload['razorpay_payment_id'] ?? ''),
            (string) $secret
        );

        if (! hash_equals($expected, (string) ($payload['razorpay_signature'] ?? ''))) {
            throw ValidationException::withMessages(['payment' => 'Payment signature verification failed.']);
        }
        if (($payload['razorpay_order_id'] ?? null) !== $payment->provider_order_id) {
            throw ValidationException::withMessages(['payment' => 'Payment order mismatch.']);
        }

        return $this->checkout->markPaid($order, $payload['razorpay_payment_id']);
    }

    private function verifyPhonePe(Order $order, Payment $payment): Order
    {
        if (! $payment->provider_order_id) {
            throw ValidationException::withMessages(['payment' => 'PhonePe payment was not started.']);
        }
        if ($this->phonePeUsesSalt()) {
            return $this->verifyPhonePeSalt($order, $payment);
        }

        $response = Http::withHeaders([
            'Authorization' => 'O-Bearer ' . $this->phonePeToken(),
            'Content-Type' => 'application/json',
        ])->get($this->phonePeBase() . '/checkout/v2/order/' . $payment->provider_order_id . '/status', [
            'details' => 'false',
        ]);

        if (! $response->successful()) {
            throw ValidationException::withMessages(['payment' => 'Unable to confirm PhonePe payment yet.']);
        }

        $state = strtoupper((string) $response->json('state'));
        if ($state === 'FAILED') {
            $payment->update(['status' => 'failed', 'payload' => $response->json()]);
            throw ValidationException::withMessages(['payment' => 'PhonePe payment failed. You can try again.']);
        }
        if ($state !== 'COMPLETED') {
            throw ValidationException::withMessages(['payment' => 'PhonePe payment is not complete yet.']);
        }

        $this->assertPaise($payment->amount, $response->json('amount'));
        $txn = $response->json('paymentDetails.0.transactionId') ?: $response->json('orderId');

        return $this->checkout->markPaid($order, $txn);
    }

    private function phonePeToken(): string
    {
        $mode = $this->config->gateway('phonepe')->mode;
        $keys = $this->config->credentials('phonepe');
        $cacheKey = 'phonepe.token.' . $mode . '.' . sha1(($keys['client_id'] ?? '') . ($keys['client_version'] ?? ''));

        return Cache::remember($cacheKey, 3000, function () use ($keys, $mode) {
            $url = $mode === 'live'
                ? 'https://api.phonepe.com/apis/identity-manager/v1/oauth/token'
                : 'https://api-preprod.phonepe.com/apis/pg-sandbox/v1/oauth/token';
            $response = Http::asForm()->post($url, [
                'client_id' => $keys['client_id'] ?? '',
                'client_version' => $keys['client_version'] ?? '',
                'client_secret' => $keys['client_secret'] ?? '',
                'grant_type' => 'client_credentials',
            ]);
            $token = $response->json('access_token');
            if (! $response->successful() || ! $token) {
                throw ValidationException::withMessages(['payment' => 'Unable to connect to PhonePe.']);
            }

            return $token;
        });
    }

    private function customerReturnUrl(Order $order): string
    {
        return rtrim((string) config('autowave.customer_url', 'http://localhost:3000'), '/')
            . '/checkout/return?order=' . $order->id;
    }

    private function phonePeBase(): string
    {
        return $this->config->gateway('phonepe')->mode === 'live'
            ? 'https://api.phonepe.com/apis/pg'
            : 'https://api-preprod.phonepe.com/apis/pg-sandbox';
    }

    private function phonePeMerchantOrderId(Order $order, Payment $payment): string
    {
        if ($payment->provider_order_id && $payment->status === 'initiated') {
            return $payment->provider_order_id;
        }
        $attempt = $order->payments()->count();

        $id = $order->order_number . '-' . $payment->id . '-' . $attempt;

        return substr($id, 0, $this->phonePeUsesSalt() ? 35 : 63);
    }

    private function phonePeUsesSalt(): bool
    {
        $keys = $this->config->credentials('phonepe');
        $oauth = filled($keys['client_id'] ?? null) && filled($keys['client_secret'] ?? null) && filled($keys['client_version'] ?? null);

        return ! $oauth
            && $this->config->gateway('phonepe')->mode === 'sandbox'
            && filled($keys['salt_key'] ?? null)
            && filled($keys['salt_index'] ?? null);
    }

    private function startPhonePeSalt(Order $order, Payment $payment): array
    {
        $keys = $this->config->credentials('phonepe');
        $merchantOrderId = $this->phonePeMerchantOrderId($order, $payment);
        if ($payment->provider_order_id === $merchantOrderId && $payment->status === 'initiated' && filled($payment->payload['redirect_url'] ?? null)) {
            return [
                'provider' => 'phonepe',
                'method' => 'phonepe',
                'redirect_url' => $payment->payload['redirect_url'],
                'merchant_order_id' => $merchantOrderId,
                'amount' => $order->grand_total,
                'currency' => 'INR',
                'order_number' => $order->order_number,
                'order_id' => $order->id,
            ];
        }

        $redirect = $this->customerReturnUrl($order);
        $payload = [
            'merchantId' => $keys['merchant_id'],
            'merchantTransactionId' => $merchantOrderId,
            'merchantUserId' => 'U' . $order->user_id,
            'amount' => $this->paise($order->grand_total),
            'redirectUrl' => $redirect,
            'redirectMode' => 'REDIRECT',
            'callbackUrl' => url('/api/v1/payments/webhook/phonepe'),
            'paymentInstrument' => ['type' => 'PAY_PAGE'],
        ];
        $encoded = base64_encode(json_encode($payload));
        $response = Http::withHeaders([
            'Content-Type' => 'application/json',
            'X-VERIFY' => $this->phonePeSaltChecksum($encoded . '/pg/v1/pay', $keys),
            'X-MERCHANT-ID' => $keys['merchant_id'],
        ])->post($this->phonePeBase() . '/pg/v1/pay', ['request' => $encoded]);

        $redirectUrl = $response->json('data.instrumentResponse.redirectInfo.url');
        if (! $response->successful() || ! $redirectUrl) {
            throw ValidationException::withMessages(['payment' => 'Unable to start PhonePe payment.']);
        }

        $payment->update([
            'provider' => 'phonepe',
            'provider_order_id' => $merchantOrderId,
            'status' => 'initiated',
            'payload' => [
                'redirect_url' => $redirectUrl,
                'code' => $response->json('code'),
            ],
        ]);

        return [
            'provider' => 'phonepe',
            'method' => 'phonepe',
            'redirect_url' => $redirectUrl,
            'merchant_order_id' => $merchantOrderId,
            'amount' => $order->grand_total,
            'currency' => 'INR',
            'order_number' => $order->order_number,
            'order_id' => $order->id,
        ];
    }

    private function verifyPhonePeSalt(Order $order, Payment $payment): Order
    {
        $keys = $this->config->credentials('phonepe');
        $path = '/pg/v1/status/' . $keys['merchant_id'] . '/' . $payment->provider_order_id;
        $response = Http::withHeaders([
            'Content-Type' => 'application/json',
            'X-VERIFY' => $this->phonePeSaltChecksum($path, $keys),
            'X-MERCHANT-ID' => $keys['merchant_id'],
        ])->get($this->phonePeBase() . $path);

        if (! $response->successful()) {
            throw ValidationException::withMessages(['payment' => 'Unable to confirm PhonePe payment yet.']);
        }

        $code = strtoupper((string) $response->json('code'));
        $state = strtoupper((string) $response->json('data.state'));
        if (in_array($code, ['PAYMENT_ERROR', 'PAYMENT_DECLINED'], true) || $state === 'FAILED') {
            $payment->update(['status' => 'failed', 'payload' => $response->json()]);
            throw ValidationException::withMessages(['payment' => 'PhonePe payment failed. You can try again.']);
        }
        if ($code !== 'PAYMENT_SUCCESS' && $state !== 'COMPLETED') {
            throw ValidationException::withMessages(['payment' => 'PhonePe payment is not complete yet.']);
        }

        $this->assertPaise($payment->amount, $response->json('data.amount'));
        $txn = $response->json('data.transactionId') ?: $payment->provider_order_id;

        return $this->checkout->markPaid($order, $txn);
    }

    private function phonePeSaltChecksum(string $value, array $keys): string
    {
        return hash('sha256', $value . ($keys['salt_key'] ?? '')) . '###' . ($keys['salt_index'] ?? '1');
    }

    private function assertPhonePeWebhook(string $rawBody, array $headers): void
    {
        $keys = $this->config->credentials('phonepe');
        $username = $keys['webhook_username'] ?? '';
        $password = $keys['webhook_password'] ?? '';
        $secret = $keys['webhook_secret'] ?? '';
        $authorization = $headers['authorization'] ?? $headers['Authorization'] ?? '';
        $signature = $headers['x-phonepe-checksum-signature'] ?? $headers['X-Phonepe-Checksum-Signature'] ?? '';
        $saltKey = $keys['salt_key'] ?? '';
        $verify = $headers['x-verify'] ?? $headers['X-VERIFY'] ?? '';
        $encoded = json_decode($rawBody, true)['response'] ?? '';

        if ($saltKey && $verify && $encoded) {
            $expected = hash('sha256', $encoded . $saltKey) . '###' . ($keys['salt_index'] ?? '1');
            if (! hash_equals($expected, (string) $verify)) {
                throw ValidationException::withMessages(['webhook' => 'Invalid PhonePe webhook signature.']);
            }

            return;
        }

        if ($username && $password) {
            $expected = hash('sha256', $username . ':' . $password);
            $presented = preg_replace('/^(SHA256\s+|Bearer\s+)/i', '', (string) $authorization) ?? '';
            if (! hash_equals($expected, $presented)) {
                throw ValidationException::withMessages(['webhook' => 'Invalid PhonePe webhook credentials.']);
            }

            return;
        }

        if ($secret && $signature) {
            $hex = hash_hmac('sha256', $rawBody, $secret);
            $base64 = base64_encode(hash_hmac('sha256', $rawBody, $secret, true));
            if (! hash_equals($hex, $signature) && ! hash_equals($base64, $signature)) {
                throw ValidationException::withMessages(['webhook' => 'Invalid PhonePe webhook signature.']);
            }

            return;
        }

        throw ValidationException::withMessages(['webhook' => 'PhonePe webhook verification is not configured.']);
    }

    private function paise(mixed $amount): int
    {
        return (int) bcmul(Money::of($amount), '100', 0);
    }

    private function assertPaise(mixed $rupees, mixed $paise): void
    {
        if ($paise === null || $paise === '') {
            return;
        }
        if ((int) $paise !== $this->paise($rupees)) {
            throw ValidationException::withMessages(['payment' => 'Paid amount does not match this order.']);
        }
    }
}
