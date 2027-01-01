<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;

use App\Models\SupplierOrder;
use App\Services\FulfilmentService;
use App\Services\NotificationService;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Schedule::call(function () {
    $notifications = app(NotificationService::class);
    SupplierOrder::query()
        ->whereIn('status', FulfilmentService::IN_FULFILMENT)
        ->whereNotNull('dispatch_due_at')
        ->where('dispatch_due_at', '<', now())
        ->each(function (SupplierOrder $order) use ($notifications) {
            $notifications->notifyVendorUsers($order->vendor_id, 'Dispatch reminder', 'Fulfilment order ' . $order->supplier_order_number . ' is past its dispatch time.', ['supplier_order_id' => $order->id, 'supplier_order_number' => $order->supplier_order_number]);
            $notifications->notifyAdmins('Delayed fulfilment', 'Supplier order ' . $order->supplier_order_number . ' missed its dispatch time.', ['order_id' => $order->order_id]);
        });
})->hourly();
