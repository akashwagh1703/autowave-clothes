<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->boolean('is_best_seller')->default(false)->after('is_new_arrival');
            $table->unsignedInteger('homepage_sort')->default(0)->after('is_best_seller');
            $table->string('print_name', 80)->nullable()->after('fabric');
            $table->string('wash_care')->nullable()->after('print_name');
            $table->string('shipping_info')->nullable()->after('wash_care');
            $table->boolean('return_eligible')->default(true)->after('shipping_info');
            $table->boolean('exchange_eligible')->default(true)->after('return_eligible');
            $table->string('seo_title')->nullable()->after('exchange_eligible');
            $table->string('seo_description', 320)->nullable()->after('seo_title');
            $table->jsonb('collections')->nullable()->after('seo_description');
        });

        Schema::table('product_variants', function (Blueprint $table) {
            $table->string('print_name', 80)->nullable()->after('colour_hex');
            $table->string('age_range', 40)->nullable()->after('print_name');
            $table->jsonb('measurements')->nullable()->after('age_range');
        });
    }

    public function down(): void
    {
        Schema::table('product_variants', function (Blueprint $table) {
            $table->dropColumn(['print_name', 'age_range', 'measurements']);
        });

        Schema::table('products', function (Blueprint $table) {
            $table->dropColumn([
                'is_best_seller', 'homepage_sort', 'print_name', 'wash_care', 'shipping_info',
                'return_eligible', 'exchange_eligible', 'seo_title', 'seo_description', 'collections',
            ]);
        });
    }
};
