<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->foreignId('submitted_by_vendor_id')->nullable()->after('status')->constrained('vendors')->nullOnDelete();
            $table->timestamp('submitted_at')->nullable()->after('submitted_by_vendor_id');
            $table->string('review_note', 500)->nullable()->after('submitted_at');
        });
    }

    public function down(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->dropConstrainedForeignId('submitted_by_vendor_id');
            $table->dropColumn(['submitted_at', 'review_note']);
        });
    }
};
