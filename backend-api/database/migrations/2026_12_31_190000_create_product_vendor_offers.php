<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('product_vendor_offers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('product_id')->constrained()->cascadeOnDelete();
            $table->foreignId('vendor_id')->constrained()->cascadeOnDelete();
            $table->string('status', 20)->default('offered')->index();
            $table->string('supplier_sku', 80)->nullable();
            $table->decimal('supplier_cost', 12, 2)->nullable();
            $table->timestamp('accepted_at')->nullable();
            $table->timestamp('selected_at')->nullable();
            $table->timestamps();
            $table->unique(['product_id', 'vendor_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('product_vendor_offers');
    }
};
