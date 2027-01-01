<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Concerns\ListsRecords;
use App\Http\Controllers\Controller;
use App\Models\Conversation;
use App\Models\Order;
use App\Models\SupplierOrder;
use App\Models\Vendor;
use App\Services\AuditService;
use App\Services\ConversationService;
use App\Support\ApiResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Customers and vendors each talk to AutoWave Admin only. Every query below is
 * limited to one channel and to the signed-in person, so neither side can open,
 * list or even detect the other's conversations.
 */
class ConversationController extends Controller
{
    use ListsRecords;

    private const MESSAGE = ['required', 'string', 'min:2', 'max:2000'];

    public function __construct(private ConversationService $conversations) {}

    // ------------------------------------------------------------- Customer

    public function customerIndex(Request $request)
    {
        return $this->ownList($this->customerQuery($request), $request);
    }

    public function customerShow(Request $request, int $id)
    {
        return $this->ownThread($this->customerQuery($request)->findOrFail($id));
    }

    public function customerStore(Request $request)
    {
        $data = $request->validate([
            'topic' => ['required', Rule::in(ConversationService::CUSTOMER_TOPICS)],
            'order_id' => ['nullable', 'integer', 'required_if:topic,cancellation'],
            'message' => self::MESSAGE,
        ], ['order_id.required_if' => 'Choose the order you want to cancel.']);
        $order = isset($data['order_id']) ? Order::where('user_id', $request->user()->id)->findOrFail($data['order_id']) : null;
        if ($data['topic'] === 'cancellation') {
            if (! in_array($order->status, ['pending_payment', 'confirmed', 'processing'], true)) {
                throw ValidationException::withMessages(['order_id' => 'This order can no longer be cancelled. You can ask for a return after delivery.']);
            }
            if ($this->conversations->openCancellation($order->id)) {
                throw ValidationException::withMessages(['order_id' => 'You already asked to cancel this order. We will reply soon.']);
            }
        }

        return $this->ownThread($this->start($request, [
            'channel' => 'customer', 'topic' => $data['topic'], 'user_id' => $request->user()->id, 'order_id' => $order?->id,
        ], $data['message']), 'Message sent to AutoWave Clothes', 201);
    }

    public function customerReply(Request $request, int $id)
    {
        return $this->ownReply($request, $this->customerQuery($request)->findOrFail($id));
    }

    // --------------------------------------------------------------- Vendor

    public function vendorIndex(Request $request)
    {
        return $this->ownList($this->vendorQuery($request), $request);
    }

    public function vendorShow(Request $request, int $id)
    {
        return $this->ownThread($this->vendorQuery($request)->findOrFail($id));
    }

    public function vendorStore(Request $request)
    {
        $data = $request->validate([
            'topic' => ['required', Rule::in(ConversationService::VENDOR_TOPICS)],
            'supplier_order_id' => ['nullable', 'integer'],
            'message' => self::MESSAGE,
        ]);
        $vendorId = $this->vendorId($request);
        $order = isset($data['supplier_order_id']) ? SupplierOrder::where('vendor_id', $vendorId)->findOrFail($data['supplier_order_id']) : null;

        return $this->ownThread($this->start($request, [
            'channel' => 'vendor', 'topic' => $data['topic'], 'vendor_id' => $vendorId, 'supplier_order_id' => $order?->id, 'order_id' => $order?->order_id,
        ], $data['message']), 'Message sent to AutoWave', 201);
    }

    public function vendorReply(Request $request, int $id)
    {
        return $this->ownReply($request, $this->vendorQuery($request)->findOrFail($id));
    }

    // ---------------------------------------------------------------- Admin

    public function adminIndex(Request $request)
    {
        $query = Conversation::query()->with(['user:id,name,mobile', 'vendor:id,business_name', 'order:id,order_number', 'supplierOrder:id,supplier_order_number'])
            ->addSelect(['preview' => $this->latestBody()]);
        $this->search($query, $request, fn ($q, $like) => $q->whereLike('reference', $like)
            ->orWhereHas('order', fn ($order) => $order->whereLike('order_number', $like))
            ->orWhereHas('user', fn ($user) => $user->whereLike('name', $like)->orWhereLike('mobile', $like))
            ->orWhereHas('vendor', fn ($vendor) => $vendor->whereLike('business_name', $like)));
        foreach (['channel', 'topic', 'status', 'waiting_on', 'order_id', 'vendor_id'] as $filter) {
            if ($request->filled($filter)) {
                $query->where($filter, $request->query($filter));
            }
        }
        $this->dateRange($query, $request);
        $this->sorted($query, $request, ['last_message_at', 'created_at'], 'last_message_at');
        $waiting = Conversation::where('waiting_on', 'admin')->toBase()->selectRaw('channel, COUNT(*) as total')->groupBy('channel')->pluck('total', 'channel');

        return $this->listing($query, $request, fn ($row) => $this->adminRow($row), ['waiting' => $waiting]);
    }

    public function adminShow(int $id)
    {
        return $this->adminThread(Conversation::findOrFail($id));
    }

    /** Admin writes first: to a customer about an order, or to a vendor. */
    public function adminStore(Request $request)
    {
        $data = $request->validate([
            'channel' => ['required', 'in:customer,vendor'],
            'order_id' => ['nullable', 'integer', 'required_if:channel,customer'],
            'supplier_order_id' => ['nullable', 'integer'],
            'vendor_id' => ['nullable', 'integer'],
            'message' => self::MESSAGE,
        ]);
        if ($data['channel'] === 'customer') {
            $order = Order::findOrFail($data['order_id']);
            $target = ['topic' => 'order_help', 'user_id' => $order->user_id, 'order_id' => $order->id];
        } elseif (isset($data['supplier_order_id'])) {
            $supplierOrder = SupplierOrder::findOrFail($data['supplier_order_id']);
            $target = ['topic' => 'order', 'vendor_id' => $supplierOrder->vendor_id, 'supplier_order_id' => $supplierOrder->id, 'order_id' => $supplierOrder->order_id];
        } else {
            $target = ['topic' => 'other', 'vendor_id' => Vendor::findOrFail($data['vendor_id'] ?? 0)->id, 'supplier_order_id' => null, 'order_id' => null];
        }

        return $this->adminThread($this->start($request, ['channel' => $data['channel']] + $target, $data['message']), 'Message sent', 201);
    }

    public function adminReply(Request $request, int $id)
    {
        $data = $request->validate(['message' => self::MESSAGE]);

        return $this->adminThread($this->conversations->reply(Conversation::findOrFail($id), $request->user(), $data['message']), 'Message sent');
    }

    public function adminClose(Request $request, int $id, AuditService $audit)
    {
        $conversation = Conversation::findOrFail($id);
        $this->conversations->close($conversation);
        $audit->log($request, 'conversation.closed', $conversation, null, ['reference' => $conversation->reference]);

        return $this->adminThread($conversation, 'Conversation closed');
    }

    // --------------------------------------------------------------- Shared

    /** Continues an open conversation about the same thing instead of starting a second one. */
    private function start(Request $request, array $attributes, string $message): Conversation
    {
        $open = Conversation::where('status', 'open')->where($attributes)->latest('id')->first();

        return $open
            ? $this->conversations->reply($open, $request->user(), $message)
            : $this->conversations->open($request->user(), $attributes, $message);
    }

    private function customerQuery(Request $request)
    {
        return Conversation::query()->where('channel', 'customer')->where('user_id', $request->user()->id);
    }

    private function vendorQuery(Request $request)
    {
        return Conversation::query()->where('channel', 'vendor')->where('vendor_id', $this->vendorId($request));
    }

    private function vendorId(Request $request): int
    {
        $vendorId = $request->user()->vendorId();
        abort_unless($vendorId, 403, 'Vendor identity could not be resolved.');

        return $vendorId;
    }

    private function latestBody()
    {
        return \App\Models\ConversationMessage::query()->select('body')->whereColumn('conversation_id', 'conversations.id')->latest('id')->limit(1);
    }

    private function ownList($query, Request $request)
    {
        if ($request->filled('status')) {
            $query->where('status', $request->query('status'));
        }
        if ($request->filled('order_id')) {
            $query->where($query->getModel()->getTable() . '.' . ($request->user()->user_type === 'vendor' ? 'supplier_order_id' : 'order_id'), (int) $request->query('order_id'));
        }
        $query->with(['order:id,order_number', 'supplierOrder:id,supplier_order_number'])->addSelect(['preview' => $this->latestBody()]);

        return $this->listing($query->orderByDesc('last_message_at')->orderByDesc('id'), $request, fn ($row) => $this->ownRow($row));
    }

    /** Customers and vendors see "AutoWave Clothes", never the name of a staff member. */
    private function ownRow(Conversation $row): array
    {
        return [
            ...$row->only(['id', 'reference', 'topic', 'status', 'last_message_at', 'created_at']),
            'needs_reply' => $row->waiting_on === $row->channel,
            'preview' => $row->preview,
            ...($row->channel === 'vendor'
                ? ['supplier_order_id' => $row->supplier_order_id, 'supplier_order_number' => $row->supplierOrder?->supplier_order_number]
                : ['order_id' => $row->order_id, 'order_number' => $row->order?->order_number]),
        ];
    }

    private function ownThread(Conversation $conversation, string $message = 'Data fetched successfully', int $status = 200)
    {
        $conversation = $conversation->fresh(['messages', 'order:id,order_number', 'supplierOrder:id,supplier_order_number']);

        return ApiResponse::success($this->ownRow($conversation) + [
            'messages' => $conversation->messages->sortBy('id')->values()->map(fn ($row) => [
                ...$row->only(['id', 'body', 'created_at']),
                'mine' => $row->sender_type !== 'admin',
                'from' => $row->sender_type === 'admin' ? 'AutoWave Clothes' : 'You',
            ]),
        ], $message, [], $status);
    }

    private function ownReply(Request $request, Conversation $conversation)
    {
        $data = $request->validate(['message' => self::MESSAGE]);

        return $this->ownThread($this->conversations->reply($conversation, $request->user(), $data['message']), 'Message sent');
    }

    private function adminRow(Conversation $row): array
    {
        return [
            ...$row->only(['id', 'reference', 'channel', 'topic', 'status', 'waiting_on', 'order_id', 'supplier_order_id', 'last_message_at', 'created_at', 'closed_at']),
            'party' => $row->channel === 'vendor' ? $row->vendor?->business_name : $row->user?->name,
            'mobile' => $row->channel === 'customer' ? $row->user?->mobile : null,
            'order_number' => $row->supplierOrder?->supplier_order_number ?? $row->order?->order_number,
            'preview' => $row->preview,
        ];
    }

    private function adminThread(Conversation $conversation, string $message = 'Data fetched successfully', int $status = 200)
    {
        $conversation = $conversation->fresh(['messages.sender:id,name', 'user:id,name,mobile', 'vendor:id,business_name', 'order:id,order_number', 'supplierOrder:id,supplier_order_number']);

        return ApiResponse::success($this->adminRow($conversation) + [
            'messages' => $conversation->messages->sortBy('id')->values()->map(fn ($row) => [
                ...$row->only(['id', 'body', 'created_at', 'sender_type']),
                'mine' => $row->sender_type === 'admin',
                'from' => $row->sender?->name,
            ]),
        ], $message, [], $status);
    }
}
