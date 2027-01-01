<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('firebase_uid', 128)->nullable()->unique()->after('mobile');
        });

        Schema::create('login_settings', function (Blueprint $table) {
            $table->id();
            $table->boolean('enabled')->default(false);
            $table->boolean('google_enabled')->default(true);
            $table->boolean('phone_enabled')->default(true);
            $table->boolean('email_enabled')->default(true);
            $table->boolean('require_email_verification')->default(true);
            $table->boolean('password_reset_enabled')->default(true);
            $table->text('credentials')->nullable();
            $table->timestamps();
        });

        DB::table('users')
            ->where('user_type', 'customer')
            ->whereNotNull('mobile')
            ->whereNull('mobile_verified_at')
            ->update(['mobile_verified_at' => now()]);
    }

    public function down(): void
    {
        Schema::dropIfExists('login_settings');
        Schema::table('users', function (Blueprint $table) {
            $table->dropUnique(['firebase_uid']);
            $table->dropColumn('firebase_uid');
        });
    }
};
