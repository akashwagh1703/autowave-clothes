<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class LoginSetting extends Model
{
    protected $fillable = [
        'enabled',
        'google_enabled',
        'phone_enabled',
        'email_enabled',
        'require_email_verification',
        'password_reset_enabled',
        'credentials',
    ];

    protected function casts(): array
    {
        return [
            'enabled' => 'boolean',
            'google_enabled' => 'boolean',
            'phone_enabled' => 'boolean',
            'email_enabled' => 'boolean',
            'require_email_verification' => 'boolean',
            'password_reset_enabled' => 'boolean',
            'credentials' => 'encrypted:array',
        ];
    }
}
