<?php

namespace Database\Seeders;

use App\Models\Category;
use App\Models\Coupon;
use App\Models\MediaAsset;
use App\Models\Permission;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\Role;
use App\Models\SiteSetting;
use App\Models\SupplierProduct;
use App\Models\SupplierVariantStock;
use App\Models\User;
use App\Models\Vendor;
use App\Models\VendorUser;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $permissions = [
            ['Dashboard', 'dashboard.view', 'dashboard'],
            ['Manage catalogue', 'catalogue.manage', 'catalogue'],
            ['Manage orders', 'orders.manage', 'operations'],
            ['Manage vendors', 'vendors.manage', 'suppliers'],
            ['Manage settings', 'settings.manage', 'website'],
            ['View reports', 'reports.view', 'reports'],
            ['Manage users', 'users.manage', 'system'],
        ];

        foreach ($permissions as [$name, $slug, $group]) {
            Permission::create(['name' => $name, 'slug' => $slug, 'group_name' => $group]);
        }

        $role = Role::create(['name' => 'Super Admin', 'slug' => 'super-admin', 'guard' => 'admin']);
        $role->permissions()->sync(Permission::pluck('id'));

        $admin = User::create([
            'name' => 'AutoWave Admin',
            'email' => env('ADMIN_SEED_EMAIL', 'admin@autowaveclothes.local'),
            'password' => env('ADMIN_SEED_PASSWORD', 'ChangeMe@1703'),
            'user_type' => 'admin',
            'status' => 'active',
        ]);
        $admin->roles()->attach($role->id);

        $vendorUser = User::create([
            'name' => 'Northloom Contact',
            'email' => env('VENDOR_SEED_EMAIL', 'vendor@autowaveclothes.local'),
            'mobile' => '9876500001',
            'password' => env('VENDOR_SEED_PASSWORD', 'ChangeMe@1703'),
            'user_type' => 'vendor',
            'status' => 'active',
        ]);

        $vendorTwoUser = User::create([
            'name' => 'Little Loom Contact',
            'email' => 'vendor2@autowaveclothes.local',
            'mobile' => '9876500002',
            'password' => env('VENDOR_SEED_PASSWORD', 'ChangeMe@1703'),
            'user_type' => 'vendor',
            'status' => 'active',
        ]);

        $vendor = Vendor::create([
            'code' => 'VNDNORTH',
            'business_name' => 'Northloom Atelier',
            'contact_name' => 'Northloom Contact',
            'email' => $vendorUser->email,
            'mobile' => $vendorUser->mobile,
            'status' => 'active',
            'dispatch_sla_hours' => 36,
        ]);
        $vendorTwo = Vendor::create([
            'code' => 'VNDKIDS',
            'business_name' => 'Little Loom Works',
            'contact_name' => 'Little Loom Contact',
            'email' => $vendorTwoUser->email,
            'mobile' => $vendorTwoUser->mobile,
            'status' => 'active',
            'dispatch_sla_hours' => 48,
        ]);
        VendorUser::create(['vendor_id' => $vendor->id, 'user_id' => $vendorUser->id, 'is_primary' => true]);
        VendorUser::create(['vendor_id' => $vendorTwo->id, 'user_id' => $vendorTwoUser->id, 'is_primary' => true]);
        $vendor->terms()->create(['packaging_rules' => 'Use AutoWave branded or plain packaging only.']);
        $vendorTwo->terms()->create(['packaging_rules' => 'Use AutoWave branded or plain packaging only.']);

        Coupon::create([
            'code' => 'WAVE10',
            'name' => 'Welcome 10%',
            'discount_type' => 'percent',
            'discount_value' => 10,
            'min_order_amount' => 999,
            'max_discount_amount' => 400,
            'is_active' => true,
        ]);

        $settings = [
            ['general', 'brand_name', 'Brand name', 'text', 'AutoWave Clothes', true],
            ['contact', 'support_email', 'Support email', 'text', 'care@autowaveclothes.local', true],
            ['contact', 'support_phone', 'Support phone', 'text', '1800-000-1703', true],
            ['shipping', 'flat_rate', 'Flat shipping rate', 'text', '79', true],
        ];

        foreach ($settings as $i => [$group, $key, $label, $type, $value, $public]) {
            SiteSetting::create([
                'setting_group' => $group,
                'setting_key' => $key,
                'setting_label' => $label,
                'setting_type' => $type,
                'setting_value' => $value,
                'is_public' => $public,
                'is_active' => true,
                'sort_order' => $i,
            ]);
        }

        Artisan::call('autowave:align-nightwear');
    }

    private function storeRemoteImage(string $url, string $collection, int $userId): ?MediaAsset
    {
        try {
            $response = Http::timeout(20)->withoutVerifying()->get($url);
            if (! $response->successful()) {
                return null;
            }
            $objectKey = $collection . '/' . Str::uuid() . '.jpg';
            Storage::disk('s3')->put($objectKey, $response->body(), ['ContentType' => 'image/jpeg']);

            return MediaAsset::create([
                'disk' => 's3',
                'bucket' => config('filesystems.disks.s3.bucket'),
                'object_key' => $objectKey,
                'original_name' => basename(parse_url($url, PHP_URL_PATH)) ?: 'image.jpg',
                'mime_type' => 'image/jpeg',
                'size_bytes' => strlen($response->body()),
                'visibility' => 'public',
                'collection' => $collection,
                'uploaded_by' => $userId,
            ]);
        } catch (\Throwable $e) {
            report($e);

            return null;
        }
    }
}
