<?php

namespace App\Services;

use App\Models\User;
use App\Notifications\GenericAppNotification;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;

class NotificationService
{
    public function notify(?User $user, string $title, string $body, array $payload = []): void
    {
        if ($user) {
            $user->notify(new GenericAppNotification($title, $body, $payload));
        }

        Log::info('AutoWave notification', [
            'user_id' => $user?->id,
            'title' => $title,
            'body' => $body,
            'payload' => $payload,
        ]);

        if ($user?->email) {
            try {
                Mail::raw($body, function ($message) use ($user, $title) {
                    $message->to($user->email)->subject($title);
                });
            } catch (\Throwable $e) {
                report($e);
            }
        }
    }

    public function notifyAdmins(string $title, string $body, array $payload = []): void
    {
        User::query()->where('user_type', 'admin')->where('status', 'active')->each(
            fn (User $admin) => $this->notify($admin, $title, $body, $payload)
        );
    }

    public function notifyVendorUsers(int $vendorId, string $title, string $body, array $payload = []): void
    {
        User::query()
            ->where('user_type', 'vendor')
            ->whereHas('vendorLink', fn ($q) => $q->where('vendor_id', $vendorId))
            ->each(fn (User $user) => $this->notify($user, $title, $body, $payload));
    }
}
