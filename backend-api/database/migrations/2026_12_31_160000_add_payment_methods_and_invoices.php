<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('orders', function (Blueprint $table) {
            $table->string('payment_method', 20)->default('online')->index();
        });

        Schema::create('payment_gateways', function (Blueprint $table) {
            $table->id();
            $table->string('provider', 20)->unique();
            $table->boolean('enabled')->default(false);
            $table->string('mode', 20)->default('sandbox');
            $table->text('credentials')->nullable();
            $table->decimal('cod_max_amount', 12, 2)->nullable();
            $table->timestamps();
        });

        Schema::create('invoices', function (Blueprint $table) {
            $table->id();
            $table->foreignId('order_id')->unique()->constrained()->cascadeOnDelete();
            $table->string('invoice_number', 40)->unique();
            $table->string('payment_method', 20);
            $table->string('payment_status', 30);
            $table->json('snapshot');
            $table->timestamp('issued_at');
            $table->timestamps();
        });

        $now = now();
        DB::table('payment_gateways')->insert([
            ['provider' => 'razorpay', 'enabled' => false, 'mode' => 'sandbox', 'credentials' => null, 'cod_max_amount' => null, 'created_at' => $now, 'updated_at' => $now],
            ['provider' => 'phonepe', 'enabled' => false, 'mode' => 'sandbox', 'credentials' => null, 'cod_max_amount' => null, 'created_at' => $now, 'updated_at' => $now],
            ['provider' => 'cod', 'enabled' => true, 'mode' => 'live', 'credentials' => null, 'cod_max_amount' => null, 'created_at' => $now, 'updated_at' => $now],
        ]);
    }

    public function down(): void
    {
        Schema::dropIfExists('invoices');
        Schema::dropIfExists('payment_gateways');
        Schema::table('orders', function (Blueprint $table) {
            $table->dropColumn('payment_method');
        });
    }
};
