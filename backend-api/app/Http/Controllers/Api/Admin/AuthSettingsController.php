<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Services\AuditService;
use App\Services\AuthConfig;
use App\Support\ApiResponse;
use Illuminate\Http\Request;

class AuthSettingsController extends Controller
{
    public function show(AuthConfig $config)
    {
        return ApiResponse::success($config->presentAdmin());
    }

    public function update(Request $request, AuthConfig $config, AuditService $audit)
    {
        $data = $request->validate([
            'enabled' => ['sometimes', 'boolean'],
            'google_enabled' => ['sometimes', 'boolean'],
            'phone_enabled' => ['sometimes', 'boolean'],
            'email_enabled' => ['sometimes', 'boolean'],
            'require_email_verification' => ['sometimes', 'boolean'],
            'password_reset_enabled' => ['sometimes', 'boolean'],
            'api_key' => ['nullable', 'string', 'max:180'],
            'auth_domain' => ['nullable', 'string', 'max:180'],
            'project_id' => ['nullable', 'string', 'max:120'],
            'app_id' => ['nullable', 'string', 'max:180'],
            'service_account' => ['nullable', 'string', 'max:20000'],
        ]);

        $saved = $config->save($data);
        $audit->log($request, 'login_settings.updated', null, null, [
            'enabled' => $saved['enabled'],
            'google_enabled' => $saved['google_enabled'],
            'phone_enabled' => $saved['phone_enabled'],
            'email_enabled' => $saved['email_enabled'],
        ]);

        return ApiResponse::success($saved, 'Login settings saved');
    }
}
