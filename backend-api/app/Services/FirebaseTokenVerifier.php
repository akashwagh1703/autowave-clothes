<?php

namespace App\Services;

use App\Contracts\FirebaseTokenVerifier as FirebaseTokenVerifierContract;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Validation\ValidationException;

class FirebaseTokenVerifier implements FirebaseTokenVerifierContract
{
    private const CERTS_URL = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

    public function __construct(private AuthConfig $config) {}

    public function verify(string $idToken): array
    {
        $projectId = $this->config->projectId();
        if ($projectId === '') {
            throw ValidationException::withMessages(['id_token' => 'Customer login is not configured.']);
        }

        $parts = explode('.', $idToken);
        if (count($parts) !== 3) {
            throw ValidationException::withMessages(['id_token' => 'Login could not be verified. Please try again.']);
        }

        $header = $this->decodeJson($parts[0]);
        $payload = $this->decodeJson($parts[1]);
        $kid = (string) ($header['kid'] ?? '');
        $alg = (string) ($header['alg'] ?? '');
        if ($alg !== 'RS256' || $kid === '') {
            throw ValidationException::withMessages(['id_token' => 'Login could not be verified. Please try again.']);
        }

        $certs = $this->certificates();
        $certificate = $certs[$kid] ?? null;
        if (! is_string($certificate) || $certificate === '') {
            $certs = $this->certificates(true);
            $certificate = $certs[$kid] ?? null;
        }
        if (! is_string($certificate) || $certificate === '') {
            throw ValidationException::withMessages(['id_token' => 'Login could not be verified. Please try again.']);
        }

        $signed = $parts[0] . '.' . $parts[1];
        $signature = $this->base64UrlDecode($parts[2]);
        $publicKey = openssl_pkey_get_public($certificate);
        if ($publicKey === false || openssl_verify($signed, $signature, $publicKey, OPENSSL_ALGO_SHA256) !== 1) {
            throw ValidationException::withMessages(['id_token' => 'Login could not be verified. Please try again.']);
        }

        $now = time();
        $audience = $payload['aud'] ?? null;
        $audienceOk = is_array($audience)
            ? in_array($projectId, $audience, true)
            : $audience === $projectId;
        $issuer = (string) ($payload['iss'] ?? '');
        $uid = (string) ($payload['sub'] ?? '');
        if (! $audienceOk
            || $issuer !== 'https://securetoken.google.com/' . $projectId
            || $uid === ''
            || (int) ($payload['exp'] ?? 0) <= $now - 60
            || (int) ($payload['iat'] ?? 0) > $now + 60) {
            throw ValidationException::withMessages(['id_token' => 'Login could not be verified. Please try again.']);
        }

        return [
            'uid' => $uid,
            'email' => filled($payload['email'] ?? null) ? strtolower((string) $payload['email']) : null,
            'email_verified' => (bool) ($payload['email_verified'] ?? false),
            'phone_number' => filled($payload['phone_number'] ?? null) ? (string) $payload['phone_number'] : null,
            'name' => filled($payload['name'] ?? null) ? (string) $payload['name'] : null,
            'provider' => (string) ($payload['firebase']['sign_in_provider'] ?? ''),
        ];
    }

    /** @return array<string, string> */
    private function certificates(bool $fresh = false): array
    {
        if ($fresh) {
            Cache::forget('firebase.securetoken.certs');
        }

        return Cache::remember('firebase.securetoken.certs', 3600, function () {
            $response = Http::timeout(10)->acceptJson()->get(self::CERTS_URL);
            if (! $response->successful() || ! is_array($response->json())) {
                throw ValidationException::withMessages(['id_token' => 'Login could not be verified. Please try again.']);
            }

            return $response->json();
        });
    }

    private function decodeJson(string $part): array
    {
        $json = json_decode($this->base64UrlDecode($part), true);

        return is_array($json) ? $json : [];
    }

    private function base64UrlDecode(string $value): string
    {
        $remainder = strlen($value) % 4;
        if ($remainder > 0) {
            $value .= str_repeat('=', 4 - $remainder);
        }

        return (string) base64_decode(strtr($value, '-_', '+/'), true);
    }
}
