<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('vendor_terms', function (Blueprint $table) {
            $table->string('agreement_version', 20)->nullable();
            $table->timestamp('agreement_accepted_at')->nullable();
            $table->foreignId('agreement_accepted_by')->nullable()->constrained('users')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('vendor_terms', function (Blueprint $table) {
            $table->dropConstrainedForeignId('agreement_accepted_by');
            $table->dropColumn(['agreement_version', 'agreement_accepted_at']);
        });
    }
};
