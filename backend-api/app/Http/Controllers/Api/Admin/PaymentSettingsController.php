<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Services\AuditService;
use App\Services\PaymentConfig;
use App\Support\ApiResponse;
use Illuminate\Http\Request;

class PaymentSettingsController extends Controller
{
    public function show(PaymentConfig $config)
    {
        return ApiResponse::success($config->presentAdmin());
    }

    public function update(Request $request, PaymentConfig $config, AuditService $audit)
    {
        $data = $request->validate([
            'razorpay' => ['sometimes', 'array'],
            'razorpay.enabled' => ['sometimes', 'boolean'],
            'razorpay.mode' => ['sometimes', 'in:sandbox,live'],
            'razorpay.key_id' => ['nullable', 'string', 'max:120'],
            'razorpay.key_secret' => ['nullable', 'string', 'max:180'],
            'razorpay.webhook_secret' => ['nullable', 'string', 'max:180'],
            'phonepe' => ['sometimes', 'array'],
            'phonepe.enabled' => ['sometimes', 'boolean'],
            'phonepe.mode' => ['sometimes', 'in:sandbox,live'],
            'phonepe.merchant_id' => ['nullable', 'string', 'max:120'],
            'phonepe.client_id' => ['nullable', 'string', 'max:180'],
            'phonepe.client_secret' => ['nullable', 'string', 'max:180'],
            'phonepe.client_version' => ['nullable', 'string', 'max:40'],
            'phonepe.salt_key' => ['nullable', 'string', 'max:180'],
            'phonepe.salt_index' => ['nullable', 'string', 'max:10'],
            'phonepe.webhook_username' => ['nullable', 'string', 'max:120'],
            'phonepe.webhook_password' => ['nullable', 'string', 'max:180'],
            'phonepe.webhook_secret' => ['nullable', 'string', 'max:180'],
            'cod' => ['sometimes', 'array'],
            'cod.enabled' => ['sometimes', 'boolean'],
            'cod.max_amount' => ['nullable', 'numeric', 'min:0', 'max:999999'],
        ]);

        $saved = $config->save($data);
        $audit->log($request, 'payments.updated', null, null, [
            'razorpay_enabled' => $saved['razorpay']['enabled'],
            'phonepe_enabled' => $saved['phonepe']['enabled'],
            'cod_enabled' => $saved['cod']['enabled'],
        ]);

        return ApiResponse::success($saved, 'Payment settings saved');
    }
}
