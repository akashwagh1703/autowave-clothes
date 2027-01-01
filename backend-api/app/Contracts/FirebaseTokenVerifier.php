<?php

namespace App\Contracts;

interface FirebaseTokenVerifier
{
    /** @return array{uid: string, email: ?string, email_verified: bool, phone_number: ?string, name: ?string, provider: ?string} */
    public function verify(string $idToken): array;
}
