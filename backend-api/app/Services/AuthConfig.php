<?php

namespace App\Services;

use App\Models\LoginSetting;

class AuthConfig
{
    public const SECRET_FIELDS = ['api_key', 'service_account'];

    public function row(): LoginSetting
    {
        return LoginSetting::query()->firstOrCreate([], [
            'enabled' => false,
            'google_enabled' => true,
            'phone_enabled' => true,
            'email_enabled' => true,
            'require_email_verification' => true,
            'password_reset_enabled' => true,
        ]);
    }

    public function credentials(): array
    {
        $saved = $this->row()->credentials ?? [];

        return [
            'api_key' => (string) ($saved['api_key'] ?? ''),
            'auth_domain' => (string) ($saved['auth_domain'] ?? ''),
            'project_id' => (string) ($saved['project_id'] ?? ''),
            'app_id' => (string) ($saved['app_id'] ?? ''),
            'service_account' => (string) ($saved['service_account'] ?? ''),
        ];
    }

    public function projectId(): string
    {
        return trim($this->credentials()['project_id']);
    }

    public function ready(): bool
    {
        $row = $this->row();
        $keys = $this->credentials();

        return $row->enabled
            && filled($keys['api_key'])
            && filled($keys['auth_domain'])
            && filled($keys['project_id'])
            && filled($keys['app_id'])
            && ($row->google_enabled || $row->phone_enabled || $row->email_enabled);
    }

    public function presentPublic(): array
    {
        $row = $this->row();
        $keys = $this->credentials();
        $ready = $this->ready();

        return [
            'enabled' => $ready,
            'firebase' => $ready ? [
                'apiKey' => $keys['api_key'],
                'authDomain' => $keys['auth_domain'],
                'projectId' => $keys['project_id'],
                'appId' => $keys['app_id'],
            ] : null,
            'methods' => [
                'google' => $ready && $row->google_enabled,
                'phone' => $ready && $row->phone_enabled,
                'email' => $ready && $row->email_enabled,
                'email_verification' => $ready && $row->email_enabled && $row->require_email_verification,
                'password_reset' => $ready && $row->email_enabled && $row->password_reset_enabled,
            ],
        ];
    }

    public function presentAdmin(): array
    {
        $row = $this->row();
        $keys = $this->credentials();

        return [
            'enabled' => $row->enabled,
            'ready' => $this->ready(),
            'google_enabled' => $row->google_enabled,
            'phone_enabled' => $row->phone_enabled,
            'email_enabled' => $row->email_enabled,
            'require_email_verification' => $row->require_email_verification,
            'password_reset_enabled' => $row->password_reset_enabled,
            'api_key' => $this->mask($keys['api_key']),
            'api_key_set' => filled($keys['api_key']),
            'auth_domain' => $keys['auth_domain'],
            'project_id' => $keys['project_id'],
            'app_id' => $keys['app_id'],
            'service_account' => $this->mask($keys['service_account'] !== '' ? 'service-account-json' : ''),
            'service_account_set' => filled($keys['service_account']),
        ];
    }

    public function save(array $data): array
    {
        $row = $this->row();
        $current = $this->credentials();

        foreach (['api_key', 'auth_domain', 'project_id', 'app_id', 'service_account'] as $field) {
            if (! array_key_exists($field, $data)) {
                continue;
            }
            $value = trim((string) $data[$field]);
            if ($value === '' || str_contains($value, '•')) {
                continue;
            }
            $current[$field] = $value;
        }

        if (array_key_exists('service_account', $data)) {
            $json = trim((string) $data['service_account']);
            if ($json !== '' && ! str_contains($json, '•')) {
                $decoded = json_decode($json, true);
                if (! is_array($decoded) || ($decoded['type'] ?? '') !== 'service_account' || blank($decoded['project_id'] ?? null)) {
                    throw \Illuminate\Validation\ValidationException::withMessages([
                        'service_account' => 'Paste the full Firebase service-account JSON file.',
                    ]);
                }
                $current['service_account'] = $json;
                if (blank($current['project_id'])) {
                    $current['project_id'] = (string) $decoded['project_id'];
                }
            }
        }

        $row->fill([
            'enabled' => array_key_exists('enabled', $data) ? (bool) $data['enabled'] : $row->enabled,
            'google_enabled' => array_key_exists('google_enabled', $data) ? (bool) $data['google_enabled'] : $row->google_enabled,
            'phone_enabled' => array_key_exists('phone_enabled', $data) ? (bool) $data['phone_enabled'] : $row->phone_enabled,
            'email_enabled' => array_key_exists('email_enabled', $data) ? (bool) $data['email_enabled'] : $row->email_enabled,
            'require_email_verification' => array_key_exists('require_email_verification', $data) ? (bool) $data['require_email_verification'] : $row->require_email_verification,
            'password_reset_enabled' => array_key_exists('password_reset_enabled', $data) ? (bool) $data['password_reset_enabled'] : $row->password_reset_enabled,
            'credentials' => $current,
        ]);

        if ($row->enabled) {
            $this->assertComplete($row, $current);
        }

        $row->save();

        return $this->presentAdmin();
    }

    private function assertComplete(LoginSetting $row, array $keys): void
    {
        foreach ([
            'api_key' => 'Firebase API key',
            'auth_domain' => 'Auth domain',
            'project_id' => 'Project ID',
            'app_id' => 'App ID',
        ] as $field => $label) {
            if (! filled($keys[$field] ?? null)) {
                throw \Illuminate\Validation\ValidationException::withMessages([
                    $field => 'Enter the ' . $label . ' before switching Firebase login on.',
                ]);
            }
        }

        if (! $row->google_enabled && ! $row->phone_enabled && ! $row->email_enabled) {
            throw \Illuminate\Validation\ValidationException::withMessages([
                'methods' => 'Keep at least one customer login method switched on.',
            ]);
        }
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
}
