<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * AutoWave Admin sits between customers and vendors.
 *
 * orders.status           what the customer sees
 * orders.review_status    whose turn it is: AutoWave Admin or the vendor
 * supplier_orders.status  the vendor's own fulfilment steps
 */
return new class extends Migration
{
    private const CLOSED = ['rejected', 'cancelled'];

    public function up(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->string('review_status', 30)->nullable()->index();
        });

        Schema::table('order_status_history', function (Blueprint $table) {
            $table->string('stage', 20)->default('order')->index();
        });

        Schema::table('supplier_orders', function (Blueprint $table) {
            $table->foreignId('assigned_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('approved_at')->nullable();
            $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('instructions', 500)->nullable();
        });

        Schema::table('shipments', function (Blueprint $table) {
            $table->timestamp('confirmed_at')->nullable();
            $table->foreignId('confirmed_by')->nullable()->constrained('users')->nullOnDelete();
        });

        Schema::create('conversations', function (Blueprint $table) {
            $table->id();
            $table->string('reference', 30)->unique();
            $table->string('channel', 20)->index();
            $table->string('topic', 30)->index();
            $table->string('status', 20)->default('open')->index();
            $table->string('waiting_on', 20)->nullable()->index();
            $table->foreignId('user_id')->nullable()->constrained()->cascadeOnDelete();
            $table->foreignId('vendor_id')->nullable()->constrained()->cascadeOnDelete();
            $table->foreignId('order_id')->nullable()->constrained()->cascadeOnDelete();
            $table->foreignId('supplier_order_id')->nullable()->constrained()->cascadeOnDelete();
            $table->timestamp('last_message_at')->nullable()->index();
            $table->timestamp('closed_at')->nullable();
            $table->timestamps();
        });

        Schema::create('conversation_messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('conversation_id')->constrained()->cascadeOnDelete();
            $table->foreignId('sender_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('sender_type', 20);
            $table->text('body');
            $table->timestamps();
        });

        $this->moveExistingOrders();
    }

    /** Orders created under the old flow join the new one at the matching stage. */
    private function moveExistingOrders(): void
    {
        DB::table('shipments')->whereNotNull('dispatched_at')->update(['confirmed_at' => DB::raw('dispatched_at')]);
        DB::table('supplier_orders')->whereIn('status', ['packing', 'ready_to_dispatch', 'dispatched', 'delivered'])
            ->update(['approved_at' => DB::raw('COALESCE(accepted_at, assigned_at, created_at)')]);

        DB::table('orders')->where('payment_status', 'paid')->where('status', '!=', 'cancelled')->orderBy('id')->each(function ($order) {
            $live = DB::table('supplier_orders')->where('order_id', $order->id)->whereNotIn('status', self::CLOSED)->pluck('status');
            $uncovered = DB::table('order_items')->where('order_id', $order->id)->whereNotExists(fn ($query) => $query->selectRaw('1')
                ->from('supplier_order_items')
                ->join('supplier_orders', 'supplier_orders.id', '=', 'supplier_order_items.supplier_order_id')
                ->whereColumn('supplier_order_items.order_item_id', 'order_items.id')
                ->whereNotIn('supplier_orders.status', self::CLOSED))->exists();
            $stage = match (true) {
                $order->status === 'delivered' => 'completed',
                $uncovered => $order->status === 'fulfilment_exception' ? 'action_required' : 'pending_review',
                $live->contains('accepted') => 'approval_pending',
                $live->contains('assigned') => 'vendor_pending',
                default => 'in_fulfilment',
            };
            DB::table('orders')->where('id', $order->id)->update([
                'review_status' => $stage,
                'status' => $order->status === 'fulfilment_exception' ? 'confirmed' : $order->status,
            ]);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('conversation_messages');
        Schema::dropIfExists('conversations');
        Schema::table('shipments', function (Blueprint $table) {
            $table->dropConstrainedForeignId('confirmed_by');
            $table->dropColumn('confirmed_at');
        });
        Schema::table('supplier_orders', function (Blueprint $table) {
            $table->dropConstrainedForeignId('assigned_by');
            $table->dropConstrainedForeignId('approved_by');
            $table->dropColumn(['approved_at', 'instructions']);
        });
        Schema::table('order_status_history', function (Blueprint $table) {
            $table->dropIndex(['stage']);
            $table->dropColumn('stage');
        });
        Schema::table('orders', function (Blueprint $table) {
            $table->dropIndex(['review_status']);
            $table->dropColumn('review_status');
        });
    }
};
