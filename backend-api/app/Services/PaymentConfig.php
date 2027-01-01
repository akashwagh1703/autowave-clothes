<?php

namespace App\Services;

use App\Models\PaymentGateway;
use App\Support\Money;
use Illuminate\Validation\ValidationException;

class PaymentConfig
{
    public const SECRET_FIELDS = [
        'razorpay' => ['key_id', 'key_secret', 'webhook_secret'],
        'phonepe' => ['merchant_id', 'client_id', 'client_secret', 'client_version', 'salt_key', 'salt_index', 'webhook_username', 'webhook_password', 'webhook_secret'],
    ];

    public function gateway(string $provider): PaymentGateway
    {
        return PaymentGateway::firstOrCreate(
            ['provider' => $provider],
            ['enabled' => $provider === 'cod', 'mode' => $provider === 'cod' ? 'live' : 'sandbox']
        );
    }

    public function credentials(string $provider): array
    {
        $saved = $this->gateway($provider)->credentials ?? [];
        if ($provider === 'razorpay') {
            return [
                'key_id' => $saved['key_id'] ?? (string) config('autowave.payments.razorpay_key_id'),
                'key_secret' => $saved['key_secret'] ?? (string) config('autowave.payments.razorpay_key_secret'),
                'webhook_secret' => $saved['webhook_secret'] ?? (string) config('autowave.payments.razorpay_webhook_secret'),
            ];
        }

        return $saved;
    }

    public function razorpayReady(): bool
    {
        $row = $this->gateway('razorpay');
        $keys = $this->credentials('razorpay');

        return $row->enabled && filled($keys['key_id']) && filled($keys['key_secret']);
    }

    public function phonepeReady(): bool
    {
        $row = $this->gateway('phonepe');
        $keys = $this->credentials('phonepe');

        if (! $row->enabled || ! filled($keys['merchant_id'] ?? null)) {
            return false;
        }

        $oauth = filled($keys['client_id'] ?? null)
            && filled($keys['client_secret'] ?? null)
            && filled($keys['client_version'] ?? null);
        $sandboxSalt = $row->mode === 'sandbox'
            && filled($keys['salt_key'] ?? null)
            && filled($keys['salt_index'] ?? null);

        return $oauth || $sandboxSalt;
    }

    public function sandboxAllowed(): bool
    {
        return (bool) config('autowave.payments.allow_local_sandbox')
            && app()->environment('local')
            && ! $this->razorpayReady()
            && ! $this->phonepeReady();
    }

    public function methods(?string $grandTotal = null): array
    {
        $methods = [];
        if ($this->razorpayReady()) {
            $methods[] = [
                'id' => 'razorpay',
                'label' => 'Pay online with Razorpay',
                'hint' => 'UPI, cards, netbanking and wallets',
                'mode' => $this->gateway('razorpay')->mode,
            ];
        }
        if ($this->phonepeReady()) {
            $methods[] = [
                'id' => 'phonepe',
                'label' => 'Pay online with PhonePe',
                'hint' => 'UPI, cards and netbanking on PhonePe checkout',
                'mode' => $this->gateway('phonepe')->mode,
            ];
        }
        if ($this->sandboxAllowed()) {
            $methods[] = [
                'id' => 'sandbox',
                'label' => 'Local test payment',
                'hint' => 'For local testing only. No money is collected.',
                'mode' => 'sandbox',
            ];
        }
        $cod = $this->gateway('cod');
        if ($cod->enabled && $this->codAllowed($grandTotal, $cod->cod_max_amount)) {
            $methods[] = [
                'id' => 'cod',
                'label' => 'Cash on delivery',
                'hint' => 'Pay when the order is delivered',
                'mode' => 'live',
            ];
        }

        return $methods;
    }

    public function assertMethod(string $method, string $grandTotal): void
    {
        $allowed = collect($this->methods($grandTotal))->pluck('id');
        if (! $allowed->contains($method)) {
            throw ValidationException::withMessages(['payment_method' => 'That payment method is not available for this order.']);
        }
    }

    public function presentAdmin(): array
    {
        return [
            'razorpay' => $this->presentGateway('razorpay'),
            'phonepe' => $this->presentGateway('phonepe'),
            'cod' => [
                'enabled' => $this->gateway('cod')->enabled,
                'max_amount' => $this->gateway('cod')->cod_max_amount,
            ],
            'webhooks' => [
                'razorpay' => url('/api/v1/payments/webhook/razorpay'),
                'phonepe' => url('/api/v1/payments/webhook/phonepe'),
            ],
            'sandbox_fallback' => $this->sandboxAllowed(),
        ];
    }

    public function save(array $data): array
    {
        foreach (['razorpay', 'phonepe'] as $provider) {
            if (! isset($data[$provider])) {
                continue;
            }
            $row = $this->gateway($provider);
            $incoming = $data[$provider];
            $current = $row->credentials ?? [];
            foreach (self::SECRET_FIELDS[$provider] as $field) {
                if (! array_key_exists($field, $incoming)) {
                    continue;
                }
                $value = trim((string) $incoming[$field]);
                if ($value === '' || str_contains($value, '•')) {
                    continue;
                }
                $current[$field] = $value;
            }
            $enabled = array_key_exists('enabled', $incoming) ? (bool) $incoming['enabled'] : $row->enabled;
            $mode = $incoming['mode'] ?? $row->mode;
            if ($enabled) {
                $this->assertComplete($provider, $current, in_array($mode, ['sandbox', 'live'], true) ? $mode : 'sandbox');
            }
            $row->fill([
                'enabled' => $enabled,
                'mode' => in_array($mode, ['sandbox', 'live'], true) ? $mode : 'sandbox',
                'credentials' => $current,
            ])->save();
        }

        if (isset($data['cod'])) {
            $cod = $this->gateway('cod');
            $cod->enabled = (bool) ($data['cod']['enabled'] ?? $cod->enabled);
            $max = $data['cod']['max_amount'] ?? $cod->cod_max_amount;
            $cod->cod_max_amount = $max === '' || $max === null ? null : Money::of($max);
            $cod->save();
        }

        if (! $this->gateway('cod')->enabled && ! $this->razorpayReady() && ! $this->phonepeReady() && ! $this->sandboxAllowed()) {
            throw ValidationException::withMessages(['payments' => 'Keep at least one payment method switched on.']);
        }

        return $this->presentAdmin();
    }

    private function presentGateway(string $provider): array
    {
        $row = $this->gateway($provider);
        $keys = $this->credentials($provider);
        $masked = [];
        foreach (self::SECRET_FIELDS[$provider] as $field) {
            $masked[$field] = $this->mask($keys[$field] ?? '');
            $masked[$field . '_set'] = filled($keys[$field] ?? null);
        }

        return [
            'enabled' => $row->enabled,
            'mode' => $row->mode,
            'ready' => $provider === 'razorpay' ? $this->razorpayReady() : $this->phonepeReady(),
            ...$masked,
        ];
    }

    private function mask(?string $value): string
    {
        $value = (string) $value;
        if ($value === '') {
            return '';
        }
        $keep = min(4, strlen($value));

        return str_repeat('•', max(8, strlen($value) - $keep)) . substr($value, -$keep);
    }

    private function assertComplete(string $provider, array $credentials, string $mode = 'sandbox'): void
    {
        $needed = $provider === 'razorpay'
            ? ['key_id' => 'Key ID', 'key_secret' => 'Key secret', 'webhook_secret' => 'Webhook secret']
            : ['merchant_id' => 'Merchant ID'];
        $sandboxSalt = $provider === 'phonepe'
            && $mode === 'sandbox'
            && filled($credentials['salt_key'] ?? null)
            && filled($credentials['salt_index'] ?? null);
        if ($provider === 'phonepe' && ! $sandboxSalt) {
            $needed += [
                'client_id' => 'Client ID',
                'client_secret' => 'Client secret',
                'client_version' => 'Client version',
            ];
        }
        foreach ($needed as $field => $label) {
            $value = $credentials[$field] ?? ($provider === 'razorpay' ? ($this->credentials('razorpay')[$field] ?? '') : '');
            if (! filled($value)) {
                throw ValidationException::withMessages([$provider . '.' . $field => 'Enter the ' . $label . ' before switching this gateway on.']);
            }
        }
        if ($provider === 'phonepe' && ! $sandboxSalt) {
            $sha = filled($credentials['webhook_username'] ?? null) && filled($credentials['webhook_password'] ?? null);
            if (! $sha && ! filled($credentials['webhook_secret'] ?? null)) {
                throw ValidationException::withMessages(['phonepe.webhook_secret' => 'Enter the PhonePe webhook username and password, or the HMAC secret, before switching this gateway on.']);
            }
        }
    }

    private function codAllowed(?string $grandTotal, mixed $max): bool
    {
        if ($grandTotal === null || $max === null || $max === '') {
            return true;
        }

        return Money::cmp($grandTotal, $max) <= 0;
    }
}
