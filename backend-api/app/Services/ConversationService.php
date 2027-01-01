<?php

namespace App\Services;

use App\Models\Conversation;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Customer <-> Admin and Admin <-> Vendor. There is no path between a customer
 * and a vendor: a conversation has one channel, and each side only reads its own.
 */
class ConversationService
{
    public const CUSTOMER_TOPICS = ['order_help', 'complaint', 'cancellation', 'payment', 'other'];

    public const VENDOR_TOPICS = ['order', 'stock', 'return', 'settlement', 'other'];

    public function __construct(private NotificationService $notifications) {}

    /** @param array $attributes channel, topic and who or what the conversation is about */
    public function open(User $sender, array $attributes, string $body): Conversation
    {
        return DB::transaction(function () use ($sender, $attributes, $body) {
            $conversation = Conversation::create($attributes + ['reference' => 'AWM' . strtoupper(Str::random(8)), 'status' => 'open']);
            $this->post($conversation, $sender, $body);

            return $conversation;
        });
    }

    public function reply(Conversation $conversation, User $sender, string $body): Conversation
    {
        return DB::transaction(function () use ($conversation, $sender, $body) {
            $conversation = Conversation::lockForUpdate()->findOrFail($conversation->id);
            $this->post($conversation, $sender, $body);

            return $conversation;
        });
    }

    public function close(Conversation $conversation): void
    {
        $conversation->update(['status' => 'closed', 'waiting_on' => null, 'closed_at' => now()]);
    }

    /** One open cancellation request per order, and only while it can still be cancelled. */
    public function openCancellation(int $orderId): ?Conversation
    {
        return Conversation::where('order_id', $orderId)->where('channel', 'customer')->where('topic', 'cancellation')->where('status', 'open')->first();
    }

    private function post(Conversation $conversation, User $sender, string $body): void
    {
        $body = trim($body);
        if ($body === '') {
            throw ValidationException::withMessages(['message' => 'Write a message.']);
        }
        $conversation->messages()->create(['sender_id' => $sender->id, 'sender_type' => $sender->user_type, 'body' => $body]);
        // A new message always reopens the conversation, so nothing is lost.
        $conversation->update([
            'status' => 'open',
            'closed_at' => null,
            'waiting_on' => $sender->user_type === 'admin' ? $conversation->channel : 'admin',
            'last_message_at' => now(),
        ]);

        $payload = ['conversation_id' => $conversation->id];
        $preview = Str::limit($body, 140);
        if ($sender->user_type !== 'admin') {
            $title = match (true) {
                $sender->user_type === 'vendor' => 'Message from a vendor',
                $conversation->topic === 'cancellation' => 'Customer asked to cancel',
                $conversation->topic === 'complaint' => 'Customer complaint',
                default => 'Message from a customer',
            };
            $this->notifications->notifyAdmins($title, $preview, $payload);
        } elseif ($conversation->channel === 'vendor') {
            $this->notifications->notifyVendorUsers($conversation->vendor_id, 'Message from AutoWave', $preview, $payload);
        } else {
            $this->notifications->notify($conversation->user, 'Message from AutoWave Clothes', $preview, $payload);
        }
    }
}
